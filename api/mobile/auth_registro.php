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
$telefono = trim((string) ($body['tel_usu'] ?? ''));
$documento = trim((string) ($body['doc_usu'] ?? ''));
$tipoDoc = strtoupper(trim((string) ($body['tipo_doc_usu'] ?? '')));
$dataConsent = (int) ($body['data_consent'] ?? 1);
$consentIp = $_SERVER['REMOTE_ADDR'] ?? '';

if ($nombre === '' || $correo === '' || $password === '' || $tipoDoc === '' || $documento === '' || $telefono === '') {
    responderJson(false, 'Por favor completa todos los campos obligatorios (nombre, tipo y número de documento, celular, correo y contraseña).', null, 422);
}

if ($dataConsent !== 1) {
    responderJson(false, 'Debes aceptar el tratamiento de tus datos personales para continuar.', null, 422);
}

if (mb_strlen($nombre) > 140 || preg_match('/^[\p{L}\p{M}]+(?: [\p{L}\p{M}]+)*$/uD', $nombre) !== 1) {
    responderJson(false, 'El nombre solo puede contener letras y espacios.', null, 422);
}

if (!filter_var($correo, FILTER_VALIDATE_EMAIL)) {
    responderJson(false, 'El correo electrónico ingresado no tiene un formato válido.', null, 422);
}

$tiposValidos = ['CC', 'CE', 'PAS', 'PPT', 'PEP'];
if (!in_array($tipoDoc, $tiposValidos, true)) {
    responderJson(false, 'Selecciona un tipo de documento válido (CC, CE, PAS, PPT o PEP).', null, 422);
}

if (preg_match('/^[0-9]{4,20}$/D', $documento) !== 1) {
    responderJson(false, 'Ingresa un número de documento válido (entre 4 y 20 dígitos, sin puntos ni espacios).', null, 422);
}

if (preg_match('/^\+?[0-9]{7,15}$/D', $telefono) !== 1) {
    responderJson(false, 'Ingresa un número de celular válido (entre 7 y 15 dígitos; + opcional al inicio).', null, 422);
}

if (mb_strlen($password) < 12 || strlen($password) > 72) {
    responderJson(false, 'La contraseña debe tener al menos 12 caracteres y máximo 72.', null, 422);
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

// Verificar si el documento ya existe
$stmtDoc = $conexion->prepare('SELECT id_usu FROM usuario WHERE tipo_doc_usu = ? AND doc_usu = ? LIMIT 1');
if ($stmtDoc) {
    $stmtDoc->bind_param('ss', $tipoDoc, $documento);
    $stmtDoc->execute();
    $stmtDoc->store_result();
    $docDup = $stmtDoc->num_rows > 0;
    $stmtDoc->close();
    if ($docDup) {
        responderJson(false, 'Ya existe una cuenta registrada con ese tipo y número de documento.', null, 409);
    }
}

$hashPsw = password_hash($password, PASSWORD_BCRYPT);
$codRolCliente = 6;
$estActivo = 1;
$token = bin2hex(random_bytes(32));
$expira = date('Y-m-d H:i:s', strtotime('+30 days'));

$stmtIns = $conexion->prepare(
    'INSERT INTO usuario (nom_usu, tipo_doc_usu, doc_usu, tel_usu, corr_usu, psw_usu, cod_rol_usu, est_usu, data_consent, consent_date, consent_ip, token_movil, token_expira)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?, ?, ?)'
);

if (!$stmtIns) {
    responderJson(false, 'Error al preparar inserción de usuario: ' . $conexion->error, null, 500);
}

$stmtIns->bind_param('ssssssiiisss', $nombre, $tipoDoc, $documento, $telefono, $correo, $hashPsw, $codRolCliente, $estActivo, $dataConsent, $consentIp, $token, $expira);
$stmtIns->execute();
$nuevoId = (int) $conexion->insert_id;
$stmtIns->close();

Logger::registrarLog('INFO', 'Nuevo cliente registrado desde la aplicación móvil con consentimiento', [
    'id_usu' => $nuevoId,
    'correo' => $correo,
    'consentimiento_ip' => $consentIp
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
