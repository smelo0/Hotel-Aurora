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

// Consultar saldo actual
$stmtRes = $conexion->prepare(
    "SELECT r.cod_res, r.est_res,
            COALESCE((SELECT tot_fac FROM factura WHERE cod_res_fac = r.cod_res LIMIT 1), 0) AS total_factura,
            COALESCE((SELECT SUM(monto) FROM pagos WHERE cod_res_pago = r.cod_res AND estado_pago = 'Aprobado'), 0) AS total_pagado
     FROM reservas r WHERE r.cod_res = ? LIMIT 1"
);
$stmtRes->bind_param('i', $codRes);
$stmtRes->execute();
$dataRes = $stmtRes->get_result()->fetch_assoc();
$stmtRes->close();

if (!$dataRes) {
    responderJson(false, 'Reserva no encontrada.', null, 404);
}

$total = (float)$dataRes['total_factura'];
$pagado = (float)$dataRes['total_pagado'];
$saldo = max(0.0, round($total - $pagado, 2));

if ($monto > $saldo + 0.01) {
    responderJson(false, "El monto máximo a abonar es de $" . number_format($saldo, 0, ',', '.') . " COP (saldo actual).", null, 422);
}

$conexion->begin_transaction();
try {
    BillingRegistrar::asegurarEsquema($conexion);

    $ref = $referenciaManual !== '' ? $referenciaManual : ('MAN-' . time() . '-' . $codRes);
    $adminId = $auth['id_usu'];

    // Insertar pago aprobado
    $stmtPago = $conexion->prepare(
        "INSERT INTO pagos (cod_res_pago, monto, metodo_pago, referencia_pago, estado_pago, fecha_pago, concepto, registrado_por)
         VALUES (?, ?, ?, ?, 'Aprobado', NOW(), 'alojamiento', ?)"
    );
    $stmtPago->bind_param('idssi', $codRes, $monto, $metodo, $ref, $adminId);
    $stmtPago->execute();
    $stmtPago->close();

    $nuevoPagado = $pagado + $monto;
    $nuevoSaldo = max(0.0, round($total - $nuevoPagado, 2));

    // Si salda la reserva o estaba Pendiente, pasar a Confirmada / Factura Pagada
    if ($nuevoSaldo <= 0) {
        $conexion->query("UPDATE reservas SET est_res = 'Confirmada' WHERE cod_res = {$codRes} AND est_res = 'Pendiente'");
        $conexion->query("UPDATE factura SET est_fac = 'Pagada', metodo_pago_fac = '{$metodo}' WHERE cod_res_fac = {$codRes}");
    }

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
