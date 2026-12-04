<?php
declare(strict_types=1);

require_once __DIR__ . '/cors_helper.php';
require_once __DIR__ . '/../../configuracion/conexion.php';
require_once __DIR__ . '/../../src/Database/ReceptionGuestSchemaMigrator.php';
require_once __DIR__ . '/../../src/Logger.php';

use App\Database\ReceptionGuestSchemaMigrator;
use App\Logger;

$auth = autenticarToken($conexion, 1); // Solo Admin
ReceptionGuestSchemaMigrator::ensure($conexion);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $q = trim((string) ($_GET['q'] ?? ''));
    $sql = "SELECT id_usu, nom_usu, corr_usu, tel_usu, tipo_doc_usu, doc_usu
            FROM usuario
            WHERE cod_rol_usu = 6 AND est_usu = 1";
    $params = [];
    $types = '';
    if ($q !== '') {
        $sql .= " AND (nom_usu LIKE ? OR corr_usu LIKE ? OR doc_usu LIKE ?)";
        $like = '%' . $q . '%';
        $params = [$like, $like, $like];
        $types = 'sss';
    }
    $sql .= " ORDER BY nom_usu ASC LIMIT 100";

    $stmt = $conexion->prepare($sql);
    if (!$stmt) {
        responderJson(false, 'Error al consultar huéspedes.', null, 500);
    }
    if ($types !== '') {
        $stmt->bind_param($types, ...$params);
    }
    $stmt->execute();
    $rows = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
    $stmt->close();

    responderJson(true, 'Listado de huéspedes cargado.', $rows);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $body = leerJsonBody();
    $nombre = trim((string) ($body['nom_usu'] ?? $body['nuevo_nombre'] ?? ''));
    $tipoDoc = strtoupper(trim((string) ($body['tipo_doc_usu'] ?? $body['nuevo_tipo_documento'] ?? '')));
    $documento = trim((string) ($body['doc_usu'] ?? $body['nuevo_documento'] ?? ''));
    $telefono = trim((string) ($body['tel_usu'] ?? $body['nuevo_telefono'] ?? ''));
    $correo = trim((string) ($body['corr_usu'] ?? $body['nuevo_correo'] ?? ''));

    $tiposPermitidos = ['CC', 'CE', 'PAS', 'PPT', 'PEP'];
    if (
        $nombre === ''
        || preg_match('//u', $nombre) !== 1
        || preg_match('/[\x00-\x1F\x7F]/u', $nombre) === 1
        || mb_strlen($nombre, 'UTF-8') > 100
        || !in_array($tipoDoc, $tiposPermitidos, true)
        || $documento === ''
        || preg_match('/^[0-9]{3,12}$/', $documento) !== 1
        || ($correo !== '' && (!filter_var($correo, FILTER_VALIDATE_EMAIL) || strlen($correo) > 100))
        || ($telefono !== '' && preg_match('/^\+?[0-9 ]{7,20}$/', $telefono) !== 1)
    ) {
        responderJson(
            false,
            'El nombre, tipo y número de documento son obligatorios; el documento debe tener solo números, entre 3 y 12 dígitos. El correo y teléfono también deben tener un formato válido si los ingresas.',
            null,
            422
        );
    }

    if ($correo !== '') {
        $stmtChk = $conexion->prepare('SELECT id_usu, cod_rol_usu, nom_usu, corr_usu, tel_usu, tipo_doc_usu, doc_usu FROM usuario WHERE corr_usu = ? LIMIT 1');
        $stmtChk->bind_param('s', $correo);
        $stmtChk->execute();
        $ex = $stmtChk->get_result()->fetch_assoc();
        $stmtChk->close();
        if ($ex) {
            if ((int) $ex['cod_rol_usu'] !== 6) {
                responderJson(false, 'Este correo pertenece a un empleado y no puede registrarse como huésped.', null, 409);
            }
            responderJson(true, 'Se encontró un huésped registrado con este correo.', $ex, 200);
        }
    }

    $correoVal = $correo !== '' ? $correo : null;
    $telVal = $telefono !== '' ? $telefono : null;
    $pswHash = password_hash(bin2hex(random_bytes(32)), PASSWORD_BCRYPT);
    $rolHuesped = 6;

    $stmtIns = $conexion->prepare(
        'INSERT INTO usuario (nom_usu, doc_usu, tipo_doc_usu, tel_usu, corr_usu, psw_usu, cod_rol_usu, est_usu)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)'
    );
    $stmtIns->bind_param('ssssssi', $nombre, $documento, $tipoDoc, $telVal, $correoVal, $pswHash, $rolHuesped);
    if (!$stmtIns->execute()) {
        $err = $stmtIns->error;
        $stmtIns->close();
        responderJson(false, 'No se pudo registrar el huésped: ' . $err, null, 500);
    }
    $nuevoId = (int) $conexion->insert_id;
    $stmtIns->close();

    Logger::registrarLog('INFO', 'Huésped registrado por Admin desde la app móvil', [
        'admin_id' => $auth['id_usu'],
        'id_usu' => $nuevoId,
        'nombre' => $nombre
    ]);

    responderJson(true, 'Huésped registrado exitosamente.', [
        'id_usu' => $nuevoId,
        'nom_usu' => $nombre,
        'corr_usu' => $correoVal,
        'tel_usu' => $telVal,
        'tipo_doc_usu' => $tipoDoc,
        'doc_usu' => $documento,
    ], 201);
}

responderJson(false, 'Método HTTP no permitido.', null, 405);
