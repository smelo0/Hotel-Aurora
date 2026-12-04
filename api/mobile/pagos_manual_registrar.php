<?php
declare(strict_types=1);

require_once __DIR__ . '/cors_helper.php';
require_once __DIR__ . '/../../configuracion/conexion.php';
require_once __DIR__ . '/../../src/Billing/BillingRegistrar.php';
require_once __DIR__ . '/../../src/Logger.php';

use App\Billing\BillingRegistrar;
use App\Logger;

$auth = autenticarToken($conexion, 1); // Exclusivo rol 1 (Administrador)
$body = leerJsonBody();

$codRes = (int)($body['cod_res'] ?? 0);
$monto = (float)($body['monto'] ?? 0);
$metodo = trim((string)($body['metodo_pago'] ?? 'Efectivo'));
$referenciaManual = trim((string)($body['referencia'] ?? ''));

if ($codRes <= 0 || $monto <= 0) {
    responderJson(false, 'Indique un código de reserva y un monto válido a abonar.', null, 422);
}

// Consultar saldo real de alojamiento
$stmtRes = $conexion->prepare(
    "SELECT r.cod_res, r.est_res, r.fec_ent_res, r.fec_sal_res, u.nom_usu, u.corr_usu,
            (
                COALESCE((
                    SELECT SUM(COALESCE(d.precio_noche_det, NULLIF(h.pre_hab, 0), h.precio_hab, 0))
                    FROM detalle d
                    INNER JOIN habitacion h ON h.cod_hab = d.cod_hab_det
                    WHERE d.cod_res_det = r.cod_res
                ), 0) * GREATEST(1, DATEDIFF(r.fec_sal_res, r.fec_ent_res)) * 1.19
            ) AS total_alojamiento,
            COALESCE((SELECT SUM(monto) FROM pagos WHERE cod_res_pago = r.cod_res AND estado_pago = 'Aprobado' AND concepto = 'alojamiento'), 0) AS total_pagado
     FROM reservas r
     INNER JOIN usuario u ON u.id_usu = r.id_usu_res
     WHERE r.cod_res = ? LIMIT 1"
);
$stmtRes->bind_param('i', $codRes);
$stmtRes->execute();
$dataRes = $stmtRes->get_result()->fetch_assoc();
$stmtRes->close();

if (!$dataRes) {
    responderJson(false, 'Reserva no encontrada.', null, 404);
}

$total = round((float)$dataRes['total_alojamiento'], 2);
$pagado = round((float)$dataRes['total_pagado'], 2);
$saldo = max(0.0, round($total - $pagado, 2));

if ($monto > $saldo + 0.01) {
    responderJson(false, "El monto máximo a abonar es de $" . number_format($saldo, 0, ',', '.') . " COP (saldo actual).", null, 422);
}

$conexion->begin_transaction();
try {
    BillingRegistrar::asegurarEsquema($conexion);

    $ref = $referenciaManual !== '' ? $referenciaManual : ('MAN-' . time() . '-' . $codRes);
    $adminId = $auth['id_usu'];

    // Insertar pago aprobado con concepto 'alojamiento'
    $stmtPago = $conexion->prepare(
        "INSERT INTO pagos (cod_res_pago, monto, metodo_pago, referencia_pago, estado_pago, fecha_pago, concepto)
         VALUES (?, ?, ?, ?, 'Aprobado', NOW(), 'alojamiento')"
    );
    $stmtPago->bind_param('idss', $codRes, $monto, $metodo, $ref);
    $stmtPago->execute();
    $idPagoNuevo = (int)$conexion->insert_id;
    $stmtPago->close();

    $nuevoPagado = $pagado + $monto;
    $nuevoSaldo = max(0.0, round($total - $nuevoPagado, 2));

    $conexion->query("UPDATE reservas SET est_res = 'Confirmada' WHERE cod_res = {$codRes} AND est_res = 'Pendiente'");

    BillingRegistrar::registrarFactura(
        $conexion,
        'FAC-' . $idPagoNuevo,
        'alojamiento',
        $codRes,
        (float)$monto,
        $metodo,
        [
            'folio' => 'FAC-' . $idPagoNuevo,
            'cod_reserva' => $codRes,
            'huesped' => (string)$dataRes['nom_usu'],
            'correo' => (string)$dataRes['corr_usu'],
            'fecha_entrada' => (string)$dataRes['fec_ent_res'],
            'fecha_salida' => (string)$dataRes['fec_sal_res'],
            'metodo_pago' => $metodo,
            'monto' => (float)$monto,
            'saldo_pendiente' => (float)$nuevoSaldo,
        ]
    );

    $conexion->commit();

    Logger::registrarLog('INFO', 'Pago manual registrado por Administrador', [
        'cod_res' => $codRes,
        'monto' => $monto,
        'admin_id' => $adminId,
        'nuevo_saldo' => $nuevoSaldo
    ]);

    responderJson(true, 'Abono / Pago registrado exitosamente.', [
        'cod_res' => $codRes,
        'abono' => $monto,
        'total' => $total,
        'nuevo_saldo' => $nuevoSaldo,
        'liquidado' => $nuevoSaldo <= 0
    ]);
} catch (\Throwable $e) {
    $conexion->rollback();
    responderJson(false, 'Error al registrar pago manual: ' . $e->getMessage(), null, 500);
}
