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
$nombre = trim((string) ($body['nom_usu'] ?? ''));
$correo = trim((string) ($body['corr_usu'] ?? ''));
$password = (string) ($body['psw_usu'] ?? '');
$telefono = trim((string) ($body['tel_usu'] ?? '3000000000'));
$documento = trim((string) ($body['doc_usu'] ?? ''));
$tipoDoc = strtoupper(trim((string) ($body['tipo_doc_usu'] ?? 'CC')));

if ($nombre === '' || $correo === '' || $password === '') {
    responderJson(false, 'Por favor completa todos los campos obligatorios: nombre, correo y contraseña.', null, 422);
}

if (!filter_var($correo, FILTER_VALIDATE_EMAIL)) {
    responderJson(false, 'El correo electrónico ingresado no tiene un formato válido.', null, 422);
}

if (strlen($password) < 6) {
    responderJson(false, 'La contraseña debe tener al menos 6 caracteres.', null, 422);
}

// Verificar si el correo ya existe
$stmtCheck = $conexion->prepare('SELECT id_usu FROM usuario WHERE corr_usu = ? LIMIT 1');
if (!$stmtCheck) {
    responderJson(false, 'Error interno del servidor al verificar correo.', null, 500);
}
$stmtCheck->bind_param('s', $correo);
$stmtCheck->execute();
$resCheck = $stmtCheck->get_result();
if ($resCheck->num_rows > 0) {
    $stmtCheck->close();
    responderJson(false, 'Este correo electrónico ya está registrado. Por favor inicia sesión.', null, 409);
}
$stmtCheck->close();

// Encriptar contraseña con bcrypt estándar del sistema
$hashPsw = password_hash($password, PASSWORD_BCRYPT);
$codRolCliente = 6; // Rol Huésped / Cliente
$estActivo = 1;

// Generar token móvil de 30 días
$token = bin2hex(random_bytes(32));
$expira = date('Y-m-d H:i:s', strtotime('+30 days'));

// Insertar nuevo usuario cliente
$stmtIns = $conexion->prepare(
    'INSERT INTO usuario (nom_usu, corr_usu, psw_usu, tel_usu, doc_usu, tipo_doc_usu, cod_rol_usu, est_usu, token_movil, token_expira) 
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
);

if (!$stmtIns) {
    // Si la tabla no tiene tipo_doc_usu, intentar sin esa columna
    $stmtIns = $conexion->prepare(
        'INSERT INTO usuario (nom_usu, corr_usu, psw_usu, tel_usu, doc_usu, cod_rol_usu, est_usu, token_movil, token_expira) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    if (!$stmtIns) {
        responderJson(false, 'Error al preparar inserción de usuario: ' . $conexion->error, null, 500);
    }
    $stmtIns->bind_param('sssssiiss', $nombre, $correo, $hashPsw, $telefono, $documento, $codRolCliente, $estActivo, $token, $expira);
} else {
    $stmtIns->bind_param('ssssssiiss', $nombre, $correo, $hashPsw, $telefono, $documento, $tipoDoc, $codRolCliente, $estActivo, $token, $expira);
}

$stmtIns->execute();
$nuevoId = (int) $conexion->insert_id;
$stmtIns->close();

Logger::registrarLog('INFO', 'Nuevo cliente registrado desde la aplicación móvil', [
    'id_usu' => $nuevoId,
    'correo' => $correo
]);

responderJson(true, '¡Cuenta creada exitosamente! Bienvenido a Hotel Aurora.', [
    'token' => $token,
    'token_expira' => $expira,
    'usuario' => [
        'id_usu' => $nuevoId,
        'nom_usu' => $nombre,
        'corr_usu' => $correo,
        'cod_rol_usu' => $codRolCliente,
        'rol_nombre' => 'Cliente',
        'est_usu' => $estActivo,
    ]
], 201);
