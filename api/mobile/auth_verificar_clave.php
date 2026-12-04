<?php
declare(strict_types=1);

require_once __DIR__ . '/cors_helper.php';
require_once __DIR__ . '/../../configuracion/conexion.php';
require_once __DIR__ . '/../../src/Logger.php';

use App\Logger;

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    responderJson(false, 'Método HTTP no permitido.', null, 405);
}

$auth = autenticarToken($conexion);
$body = leerJsonBody();
$password = (string) ($body['psw_usu'] ?? $body['password'] ?? '');

if ($password === '') {
    responderJson(false, 'Ingresa tu contraseña para continuar.', null, 422);
}

$idUsu = $auth['id_usu'];
$stmt = $conexion->prepare('SELECT psw_usu, est_usu FROM usuario WHERE id_usu = ? LIMIT 1');
if (!$stmt) {
    responderJson(false, 'Error interno al verificar contraseña.', null, 500);
}
$stmt->bind_param('i', $idUsu);
$stmt->execute();
$row = $stmt->get_result()->fetch_assoc();
$stmt->close();

if (!$row || (int) $row['est_usu'] !== 1) {
    responderJson(false, 'Usuario no válido o inactivo.', null, 403);
}

if (!password_verify($password, (string) $row['psw_usu'])) {
    Logger::registrarLog('WARNING', 'Desbloqueo por inactividad fallido en móvil', ['id_usu' => $idUsu]);
    responderJson(false, 'Contraseña incorrecta. Verifica e intenta de nuevo.', null, 401);
}

// Renovar expiración del token móvil
$nuevaExpira = date('Y-m-d H:i:s', strtotime('+30 days'));
$stmtUp = $conexion->prepare('UPDATE usuario SET token_expira = ? WHERE id_usu = ?');
if ($stmtUp) {
    $stmtUp->bind_param('si', $nuevaExpira, $idUsu);
    $stmtUp->execute();
    $stmtUp->close();
}

responderJson(true, 'Sesión desbloqueada.', ['desbloqueado' => true]);
