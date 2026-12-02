<?php
declare(strict_types=1);

require_once __DIR__ . '/cors_helper.php';
require_once __DIR__ . '/../../configuracion/conexion.php';
require_once __DIR__ . '/../../src/Logger.php';

use App\Logger;

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    responderJson(false, 'Método HTTP no permitido.', null, 405);
}

$body = leerJsonBody();
$correo = trim((string) ($body['corr_usu'] ?? ''));
$password = (string) ($body['psw_usu'] ?? '');

if ($correo === '' || $password === '') {
    responderJson(false, 'Por favor ingrese correo electrónico y contraseña.', null, 422);
}

$stmt = $conexion->prepare(
    'SELECT u.id_usu, u.nom_usu, u.corr_usu, u.psw_usu, u.cod_rol_usu, u.est_usu, r.des_rol AS rol_nombre 
     FROM usuario u 
     LEFT JOIN rol r ON r.cod_rol = u.cod_rol_usu 
     WHERE u.corr_usu = ? LIMIT 1'
);

if (!$stmt) {
    Logger::registrarLog('ERROR', 'Error al preparar consulta auth_login', ['error' => $conexion->error]);
    responderJson(false, 'Error interno del servidor.', null, 500);
}

$stmt->bind_param('s', $correo);
$stmt->execute();
$resultado = $stmt->get_result();

if ($resultado->num_rows !== 1) {
    Logger::registrarLog('WARNING', 'Intento de login fallido: correo no encontrado', ['correo' => $correo]);
    responderJson(false, 'El correo electrónico no se encuentra registrado.', null, 401);
}

$usuario = $resultado->fetch_assoc();
$stmt->close();

if ((int) $usuario['est_usu'] !== 1) {
    Logger::registrarLog('WARNING', 'Intento de login fallido: usuario inactivo', ['correo' => $correo]);
    responderJson(false, 'Usuario inactivo. Contacte a la administración del hotel.', null, 403);
}

if (!password_verify($password, (string) $usuario['psw_usu'])) {
    Logger::registrarLog('WARNING', 'Intento de login fallido: contraseña incorrecta', ['correo' => $correo]);
    responderJson(false, 'Contraseña incorrecta. Verifique sus credenciales.', null, 401);
}

$codRol = (int) $usuario['cod_rol_usu'];
if ($codRol !== 1 && $codRol !== 6) {
    Logger::registrarLog('WARNING', 'Intento de login fallido: rol no permitido en móvil', ['correo' => $correo, 'rol' => $codRol]);
    responderJson(false, 'Este rol no está habilitado para la aplicación móvil (solo Clientes y Administradores).', null, 403);
}

// Generar token criptográfico seguro
$token = bin2hex(random_bytes(32));
$expira = date('Y-m-d H:i:s', strtotime('+30 days'));

$stmtToken = $conexion->prepare('UPDATE usuario SET token_movil = ?, token_expira = ? WHERE id_usu = ?');
$stmtToken->bind_param('ssi', $token, $expira, $usuario['id_usu']);
$stmtToken->execute();
$stmtToken->close();

Logger::registrarLog('INFO', 'Inicio de sesión móvil exitoso', [
    'id_usu' => $usuario['id_usu'],
    'rol' => $codRol
]);

responderJson(true, 'Inicio de sesión exitoso.', [
    'token' => $token,
    'token_expira' => $expira,
    'usuario' => [
        'id_usu' => (int) $usuario['id_usu'],
        'nom_usu' => (string) $usuario['nom_usu'],
        'corr_usu' => (string) $usuario['corr_usu'],
        'cod_rol_usu' => $codRol,
        'rol_nombre' => (string) ($usuario['rol_nombre'] ?? ($codRol === 1 ? 'Gerente General' : 'Cliente')),
        'est_usu' => (int) $usuario['est_usu'],
    ]
], 200);
