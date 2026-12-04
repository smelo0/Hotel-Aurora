<?php
declare(strict_types=1);

require_once __DIR__ . '/../../configuracion/conexion.php';
require_once __DIR__ . '/../../vendor/autoload.php';
require_once __DIR__ . '/../../src/Logger.php';

use App\Logger;
use Dotenv\Dotenv;

header('Content-Type: text/html; charset=utf-8');

function renderRedirectPage(array $payload): never
{
    $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_HEX_AMP);
    echo <<<HTML
<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Autenticando con Google...</title>
</head>
<body>
  <p style="font-family: sans-serif; text-align: center; margin-top: 40px;">Redirigiendo a Hotel Aurora...</p>
  <script>
    try {
      sessionStorage.setItem('aurora_google_redirect_result', JSON.stringify({$json}));
    } catch (e) {}
    window.location.replace('/Hotel-Aurora/movil/#/login');
  </script>
</body>
</html>
HTML;
    exit();
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    header('Location: /Hotel-Aurora/movil/#/login');
    exit();
}

$dotenv = Dotenv::createImmutable(__DIR__ . '/../../');
$dotenv->safeLoad();

$credential = trim((string) ($_POST['credential'] ?? ''));
if ($credential === '') {
    renderRedirectPage(['ok' => false, 'mensaje' => 'Google no devolvió la credencial de acceso.', 'data' => null]);
}

$clientId = trim((string) (
    getenv('GOOGLE_CLIENT_ID')
    ?: ($_ENV['GOOGLE_CLIENT_ID'] ?? $_SERVER['GOOGLE_CLIENT_ID'] ?? '')
));

if ($clientId === '') {
    Logger::registrarLog('ERROR', 'Redirect Google móvil sin GOOGLE_CLIENT_ID');
    renderRedirectPage(['ok' => false, 'mensaje' => 'Google no está configurado en el servidor.', 'data' => null]);
}

try {
    $client = new Google_Client(['client_id' => $clientId]);
    $payload = $client->verifyIdToken($credential);
} catch (\Throwable $e) {
    Logger::registrarLog('ERROR', 'Error verificando token Google redirect móvil', ['error' => $e->getMessage()]);
    renderRedirectPage(['ok' => false, 'mensaje' => 'No se pudo verificar tu cuenta con Google.', 'data' => null]);
}

if (!$payload) {
    renderRedirectPage(['ok' => false, 'mensaje' => 'Credencial de Google inválida o expirada.', 'data' => null]);
}

$email = filter_var($payload['email'] ?? '', FILTER_VALIDATE_EMAIL);
if (!$email || ($payload['email_verified'] ?? false) !== true) {
    renderRedirectPage(['ok' => false, 'mensaje' => 'El correo de Google no está verificado.', 'data' => null]);
}
$name = trim((string) ($payload['name'] ?? ''));

$stmt = $conexion->prepare(
    'SELECT u.id_usu, u.nom_usu, u.corr_usu, u.cod_rol_usu, u.est_usu, r.des_rol AS rol_nombre
     FROM usuario u
     LEFT JOIN rol r ON r.cod_rol = u.cod_rol_usu
     WHERE u.corr_usu = ? LIMIT 1'
);
$stmt->bind_param('s', $email);
$stmt->execute();
$res = $stmt->get_result();

if ($res->num_rows !== 1) {
    $stmt->close();
    renderRedirectPage([
        'ok' => true,
        'mensaje' => 'Completa el registro y acepta el tratamiento de datos.',
        'data' => [
            'needs_registration' => true,
            'email' => (string) $email,
            'name' => $name,
        ],
    ]);
}

$usuario = $res->fetch_assoc();
$stmt->close();

if ((int) $usuario['est_usu'] !== 1) {
    renderRedirectPage(['ok' => false, 'mensaje' => 'Esta cuenta se encuentra inactiva. Contacta a administración.', 'data' => null]);
}

$codRol = (int) $usuario['cod_rol_usu'];
if ($codRol !== 6 && $codRol !== 1) {
    renderRedirectPage(['ok' => false, 'mensaje' => 'Esta cuenta no pertenece al acceso móvil de Hotel Aurora.', 'data' => null]);
}

$token = bin2hex(random_bytes(32));
$expira = date('Y-m-d H:i:s', strtotime('+30 days'));
$userId = (int) $usuario['id_usu'];

$stmtTok = $conexion->prepare('UPDATE usuario SET token_movil = ?, token_expira = ? WHERE id_usu = ?');
$stmtTok->bind_param('ssi', $token, $expira, $userId);
$stmtTok->execute();
$stmtTok->close();

Logger::registrarLog('INFO', 'Inicio de sesión con Google (redirect) exitoso vía API móvil', ['id_usu' => $userId]);

renderRedirectPage([
    'ok' => true,
    'mensaje' => 'Inicio de sesión con Google exitoso.',
    'data' => [
        'needs_registration' => false,
        'token' => $token,
        'token_expira' => $expira,
        'usuario' => [
            'id_usu' => $userId,
            'nom_usu' => (string) $usuario['nom_usu'],
            'corr_usu' => (string) $usuario['corr_usu'],
            'cod_rol_usu' => $codRol,
            'rol_nombre' => (string) ($usuario['rol_nombre'] ?? ($codRol === 1 ? 'Gerente General' : 'Cliente')),
            'est_usu' => (int) $usuario['est_usu'],
        ],
    ],
]);
