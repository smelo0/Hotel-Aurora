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
$email = trim((string) ($body['email'] ?? $body['corr_usu'] ?? ''));
$name = trim((string) ($body['name'] ?? $body['nom_usu'] ?? ''));

if ($email === '') {
    responderJson(false, 'Correo de Google no proporcionado.', null, 422);
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    responderJson(false, 'Correo electrónico inválido.', null, 422);
}

// Buscar si el usuario ya existe
$stmt = $conexion->prepare(
    'SELECT u.id_usu, u.nom_usu, u.corr_usu, u.cod_rol_usu, u.est_usu, r.des_rol AS rol_nombre 
     FROM usuario u 
     LEFT JOIN rol r ON r.cod_rol = u.cod_rol_usu 
     WHERE u.corr_usu = ? LIMIT 1'
);
$stmt->bind_param('s', $email);
$stmt->execute();
$res = $stmt->get_result();

$token = bin2hex(random_bytes(32));
$expira = date('Y-m-d H:i:s', strtotime('+30 days'));

if ($res->num_rows === 1) {
    // Usuario existente
    $usuario = $res->fetch_assoc();
    $stmt->close();

    if ((int) $usuario['est_usu'] !== 1) {
        responderJson(false, 'Esta cuenta se encuentra inactiva. Contacta a administración.', null, 403);
    }

    $userId = (int) $usuario['id_usu'];
    $codRol = (int) $usuario['cod_rol_usu'];

    // Actualizar token móvil
    $stmtTok = $conexion->prepare('UPDATE usuario SET token_movil = ?, token_expira = ? WHERE id_usu = ?');
    $stmtTok->bind_param('ssi', $token, $expira, $userId);
    $stmtTok->execute();
    $stmtTok->close();

    Logger::registrarLog('INFO', 'Inicio de sesión con Google exitoso vía API móvil', ['id_usu' => $userId]);

    responderJson(true, 'Inicio de sesión con Google exitoso.', [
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
} else {
    // Usuario nuevo -> auto-registrar como Cliente (Rol 6)
    $stmt->close();

    $nombreFinal = $name !== '' ? $name : explode('@', $email)[0];
    $codRolCliente = 6;
    $estActivo = 1;
    $dummyHash = password_hash(bin2hex(random_bytes(16)), PASSWORD_BCRYPT);

    $stmtIns = $conexion->prepare(
        'INSERT INTO usuario (nom_usu, corr_usu, psw_usu, cod_rol_usu, est_usu, token_movil, token_expira) 
         VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    $stmtIns->bind_param('sssiiss', $nombreFinal, $email, $dummyHash, $codRolCliente, $estActivo, $token, $expira);
    $stmtIns->execute();
    $nuevoId = (int) $conexion->insert_id;
    $stmtIns->close();

    Logger::registrarLog('INFO', 'Nuevo cliente registrado mediante Google Sign-In móvil', ['id_usu' => $nuevoId]);

    responderJson(true, '¡Registro con Google exitoso! Bienvenido a Hotel Aurora.', [
        'token' => $token,
        'token_expira' => $expira,
        'usuario' => [
            'id_usu' => $nuevoId,
            'nom_usu' => $nombreFinal,
            'corr_usu' => $email,
            'cod_rol_usu' => $codRolCliente,
            'rol_nombre' => 'Cliente',
            'est_usu' => $estActivo,
        ]
    ], 201);
}
