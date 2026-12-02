<?php
declare(strict_types=1);

require_once __DIR__ . '/cors_helper.php';
require_once __DIR__ . '/../../configuracion/conexion.php';
require_once __DIR__ . '/../../src/Cancelacion/PoliticaCancelacion.php';
require_once __DIR__ . '/../../src/Logger.php';

use App\Logger;

$auth = autenticarToken($conexion);
$idUsu = $auth['id_usu'];
$codRol = $auth['cod_rol_usu'];

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    // Listar reembolsos
    $where = [];
    $params = [];
    $types = '';

    if ($codRol === 6) {
        $where[] = "rb.id_usu_reemb = ?";
        $params[] = $idUsu;
        $types .= 'i';
    }

    $whereSql = count($where) > 0 ? ('WHERE ' . implode(' AND ', $where)) : '';
    $sql = "SELECT rb.id_reembolso, rb.cod_res_reemb, rb.id_usu_reemb, rb.monto_pagado, 
                   rb.porcentaje, rb.monto_reembolso, rb.motivo, rb.estado, rb.estado_previo_res,
                   rb.nota_admin, rb.referencia_devolucion, rb.creado_en, rb.resuelto_en,
                   u.nom_usu AS cliente, u.corr_usu AS correo
            FROM reembolsos rb
            LEFT JOIN usuario u ON u.id_usu = rb.id_usu_reemb
            {$whereSql}
            ORDER BY rb.id_reembolso DESC";

    $stmt = $conexion->prepare($sql);
    if ($types !== '') {
        $stmt->bind_param($types, ...$params);
    }
    $stmt->execute();
    $filas = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
    $stmt->close();

    responderJson(true, 'Listado de reembolsos obtenido.', $filas);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $body = leerJsonBody();
    $accion = trim((string)($body['accion'] ?? 'solicitar'));

    if ($accion === 'solicitar') {
        $codRes = (int)($body['cod_res'] ?? 0);
        $motivo = trim((string)($body['motivo'] ?? 'Cancelación solicitada por huésped'));

        // Validar propiedad de la reserva si es cliente
        $stmtChk = $conexion->prepare("SELECT cod_res, id_usu_res, est_res, fec_ent_res FROM reservas WHERE cod_res = ? LIMIT 1");
        $stmtChk->bind_param('i', $codRes);
        $stmtChk->execute();
        $reserva = $stmtChk->get_result()->fetch_assoc();
        $stmtChk->close();

        if (!$reserva) {
            responderJson(false, 'Reserva no encontrada.', null, 404);
        }

        if ($codRol === 6 && (int)$reserva['id_usu_res'] !== $idUsu) {
            responderJson(false, 'No tienes autorización sobre esta reserva.', null, 403);
        }

        // Obtener monto pagado
        $stmtP = $conexion->prepare("SELECT COALESCE(SUM(monto), 0) AS pagado FROM pagos WHERE cod_res_pago = ? AND estado_pago = 'Aprobado'");
        $stmtP->bind_param('i', $codRes);
        $stmtP->execute();
        $pagado = (float)$stmtP->get_result()->fetch_assoc()['pagado'];
        $stmtP->close();

        // Política de cancelación: > 48h = 80%, < 48h = 50%
        $fecEnt = new DateTimeImmutable((string)$reserva['fec_ent_res']);
        $ahora = new DateTimeImmutable('now', new DateTimeZone('America/Bogota'));
        $horasRestantes = ($fecEnt->getTimestamp() - $ahora->getTimestamp()) / 3600;

        $porcentaje = ($horasRestantes >= 48) ? 80 : 50;
        $montoReembolso = round($pagado * ($porcentaje / 100), 2);

        $conexion->begin_transaction();
        try {
            $estadoPrevio = (string)$reserva['est_res'];

            // Insertar solicitud de reembolso
            $stmtIns = $conexion->prepare(
                "INSERT INTO reembolsos (cod_res_reemb, id_usu_reemb, monto_pagado, porcentaje, monto_reembolso, motivo, estado, estado_previo_res, creado_en)
                 VALUES (?, ?, ?, ?, ?, ?, 'Solicitado', ?, NOW())"
            );
            $idTitular = (int)$reserva['id_usu_res'];
            $stmtIns->bind_param('iididss', $codRes, $idTitular, $pagado, $porcentaje, $montoReembolso, $motivo, $estadoPrevio);
            $stmtIns->execute();
            $idReemb = $conexion->insert_id;
            $stmtIns->close();

            // Marcar reserva Cancelada
            $conexion->query("UPDATE reservas SET est_res = 'Cancelada' WHERE cod_res = {$codRes}");
            // Liberar habitaciones
            $conexion->query("UPDATE habitacion SET est_hab = 'Disponible' WHERE cod_hab IN (SELECT cod_hab_det FROM detalle WHERE cod_res_det = {$codRes})");

            $conexion->commit();

            responderJson(true, 'Cancelación procesada y reembolso solicitado.', [
                'id_reembolso' => $idReemb,
                'cod_res' => $codRes,
                'monto_pagado' => $pagado,
                'porcentaje_aplicado' => $porcentaje,
                'monto_reembolso' => $montoReembolso
            ]);
        } catch (\Throwable $ex) {
            $conexion->rollback();
            responderJson(false, 'Error al solicitar reembolso: ' . $ex->getMessage(), null, 500);
        }
    }

    if ($accion === 'resolver') {
        // Solo Admin
        if ($codRol !== 1) {
            responderJson(false, 'Solo administradores pueden resolver solicitudes de reembolso.', null, 403);
        }

        $idReemb = (int)($body['id_reembolso'] ?? 0);
        $decision = trim((string)($body['decision'] ?? '')); // 'Aprobado' o 'Rechazado'
        $notaAdmin = trim((string)($body['nota_admin'] ?? ''));
        $referenciaDevolucion = trim((string)($body['referencia_devolucion'] ?? ''));

        if (!in_array($decision, ['Aprobado', 'Rechazado'], true)) {
            responderJson(false, 'Decisión inválida (Aprobado / Rechazado).', null, 422);
        }

        $stmtUp = $conexion->prepare(
            "UPDATE reembolsos 
             SET estado = ?, nota_admin = ?, referencia_devolucion = ?, id_admin_reemb = ?, resuelto_en = NOW()
             WHERE id_reembolso = ? AND estado = 'Solicitado'"
        );
        $stmtUp->bind_param('sssii', $decision, $notaAdmin, $referenciaDevolucion, $idUsu, $idReemb);
        $stmtUp->execute();
        $afectadas = $stmtUp->affected_rows;
        $stmtUp->close();

        if ($afectadas === 0) {
            responderJson(false, 'El reembolso no existe o ya ha sido resuelto previamente.', null, 400);
        }

        responderJson(true, "Reembolso {$decision} correctamente.", [
            'id_reembolso' => $idReemb,
            'estado' => $decision
        ]);
    }
}
