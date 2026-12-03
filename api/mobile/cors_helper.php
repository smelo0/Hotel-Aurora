<?php
declare(strict_types=1);

// Helper estándar para APIs móviles de Hotel Aurora
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(200);
    exit();
}

header('Content-Type: application/json; charset=utf-8');

// Registrar actividad de la app móvil para el indicador en tiempo real
try {
    @file_put_contents(__DIR__ . '/app_activity.json', json_encode([
        'last_activity' => time(),
        'endpoint' => $_SERVER['REQUEST_URI'] ?? '',
        'ip' => $_SERVER['REMOTE_ADDR'] ?? ''
    ]), LOCK_EX);
} catch (\Throwable) {
    // Ignorar si hay conflicto de archivo
}

function responderJson(bool $ok, string $mensaje, mixed $data = null, int $codigoHttp = 200): never
{
    http_response_code($codigoHttp);
    echo json_encode([
        'ok' => $ok,
        'mensaje' => $mensaje,
        'data' => $data
    ], JSON_UNESCAPED_UNICODE);
    exit();
}

function leerJsonBody(): array
{
    $raw = file_get_contents('php://input');
    if (!$raw) {
        return $_POST;
    }
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        return $_POST;
    }
    return array_merge($_POST, $decoded);
}

function obtenerBearerToken(): ?string
{
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';

    if (!$header) {
        if (function_exists('getallheaders')) {
            $headers = getallheaders();
            foreach ($headers as $key => $val) {
                if (strcasecmp((string) $key, 'Authorization') === 0) {
                    $header = (string) $val;
                    break;
                }
            }
        } elseif (function_exists('apache_request_headers')) {
            $headers = apache_request_headers();
            foreach ($headers as $key => $val) {
                if (strcasecmp((string) $key, 'Authorization') === 0) {
                    $header = (string) $val;
                    break;
                }
            }
        }
    }

    if (preg_match('/Bearer\s+(\S+)/i', $header, $matches)) {
        return $matches[1];
    }
    if (isset($_GET['token']) && is_string($_GET['token']) && trim($_GET['token']) !== '') {
        return trim($_GET['token']);
    }
    if (isset($_POST['token']) && is_string($_POST['token']) && trim($_POST['token']) !== '') {
        return trim($_POST['token']);
    }
    return null;
}

function autenticarToken(mysqli $conexion, ?int $rolEsperado = null): array
{
    $token = obtenerBearerToken();
    if (!$token) {
        responderJson(false, 'Token de autenticación no proporcionado.', null, 401);
    }

    $stmt = $conexion->prepare(
        'SELECT u.id_usu, u.nom_usu, u.corr_usu, u.cod_rol_usu, u.est_usu, u.token_expira, r.des_rol AS rol_nombre
         FROM usuario u
         LEFT JOIN rol r ON r.cod_rol = u.cod_rol_usu
         WHERE u.token_movil = ? LIMIT 1'
    );
    if (!$stmt) {
        responderJson(false, 'Error en base de datos al autenticar.', null, 500);
    }
    $stmt->bind_param('s', $token);
    $stmt->execute();
    $res = $stmt->get_result();
    $usuario = $res->fetch_assoc();
    $stmt->close();

    if (!$usuario) {
        responderJson(false, 'Sesión no válida o expirada. Inicie sesión nuevamente.', null, 401);
    }

    if ((int) $usuario['est_usu'] !== 1) {
        responderJson(false, 'Usuario inactivo. Contacte a la administración.', null, 403);
    }

    if (!empty($usuario['token_expira']) && strtotime((string)$usuario['token_expira']) < time()) {
        responderJson(false, 'La sesión ha expirado. Por favor ingrese de nuevo.', null, 401);
    }

    $codRol = (int) $usuario['cod_rol_usu'];
    if ($rolEsperado !== null && $codRol !== $rolEsperado && $codRol !== 1) {
        // Rol 1 (Admin) tiene acceso a endpoints de rol esperado salvo cuando se valide pertenencia
        responderJson(false, 'Acceso denegado: no cuenta con el rol requerido.', null, 403);
    }

    return [
        'id_usu' => (int) $usuario['id_usu'],
        'nom_usu' => (string) $usuario['nom_usu'],
        'corr_usu' => (string) $usuario['corr_usu'],
        'cod_rol_usu' => $codRol,
        'rol_nombre' => (string) ($usuario['rol_nombre'] ?? ($codRol === 1 ? 'Gerente General' : 'Cliente')),
    ];
}
