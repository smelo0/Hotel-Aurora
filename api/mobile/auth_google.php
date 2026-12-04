<?php
declare(strict_types=1);

require_once __DIR__ . '/cors_helper.php';
require_once __DIR__ . '/../../configuracion/conexion.php';
require_once __DIR__ . '/../../vendor/autoload.php';
require_once __DIR__ . '/../../src/Logger.php';

use App\Logger;
use Dotenv\Dotenv;

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    responderJson(false, 'Método HTTP no permitido.', null, 405);
}

$dotenv = Dotenv::createImmutable(__DIR__ . '/../../');
$dotenv->safeLoad();

$body = leerJsonBody();
$credential = trim((string) ($body['credential'] ?? $body['id_token'] ?? ''));

if ($credential === '') {
    responderJson(false, 'No se recibió el token de Google. Utiliza el botón oficial de Google para continuar.', null, 422);
}

$clientId = trim((string) (
    getenv('GOOGLE_CLIENT_ID')
    ?: ($_ENV['GOOGLE_CLIENT_ID'] ?? $_SERVER['GOOGLE_CLIENT_ID'] ?? '')
));

if ($clientId === '') {
    Logger::registrarLog('ERROR', 'Inicio de sesión Google móvil no disponible: falta GOOGLE_CLIENT_ID');
    responderJson(false, 'Inicio de sesión con Google no configurado en el servidor.', null, 500);
}

try {
    $client = new Google_Client(['client_id' => $clientId]);
    $payload = $client->verifyIdToken($credential);
} catch (\Throwable $e) {
    Logger::registrarLog('ERROR', 'Excepción al verificar token Google en API móvil', ['error' => $e->getMessage()]);
    responderJson(false, 'No se pudo verificar tu cuenta con Google. Intenta nuevamente.', null, 401);
}

if (!$payload) {
    responderJson(false, 'Credencial de Google inválida o expirada.', null, 401);
}

$email = filter_var($payload['email'] ?? '', FILTER_VALIDATE_EMAIL);
if (!$email || ($payload['email_verified'] ?? false) !== true) {
    responderJson(false, 'El correo de Google no está verificado.', null, 422);
}
$name = trim((string) ($payload['name'] ?? ''));

// Buscar si el usuario ya existe (igual que controladores/callBack.php)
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
    // Igual que la web: si no existe aún, enviar a completar el registro con consentimiento y documento
    responderJson(true, 'Para crear una cuenta con Google, completa el registro y acepta el tratamiento de datos.', [
        'needs_registration' => true,
        'email' => (string) $email,
        'name' => $name,
    ]);
}

$usuario = $res->fetch_assoc();
$stmt->close();

if ((int) $usuario['est_usu'] !== 1) {
    Logger::registrarLog('WARN', 'Acceso Google móvil rechazado por cuenta inactiva', ['id_usu' => $usuario['id_usu']]);
    responderJson(false, 'Esta cuenta se encuentra inactiva. Contacta a administración.', null, 403);
}

$codRol = (int) $usuario['cod_rol_usu'];
if ($codRol !== 6 && $codRol !== 1) {
    Logger::registrarLog('WARN', 'Acceso Google móvil rechazado por rol', ['id_usu' => $usuario['id_usu'], 'rol' => $codRol]);
    responderJson(false, 'Esta cuenta no pertenece al acceso móvil de Hotel Aurora.', null, 403);
}

$token = bin2hex(random_bytes(32));
$expira = date('Y-m-d H:i:s', strtotime('+30 days'));
$userId = (int) $usuario['id_usu'];

$stmtTok = $conexion->prepare('UPDATE usuario SET token_movil = ?, token_expira = ? WHERE id_usu = ?');
$stmtTok->bind_param('ssi', $token, $expira, $userId);
$stmtTok->execute();
$stmtTok->close();

Logger::registrarLog('INFO', 'Inicio de sesión con Google exitoso vía API móvil', ['id_usu' => $userId]);

responderJson(true, 'Inicio de sesión con Google exitoso.', [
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
    ]
]);
