<?php
declare(strict_types=1);

require_once __DIR__ . '/cors_helper.php';
require_once __DIR__ . '/../../configuracion/conexion.php';
require_once __DIR__ . '/../../src/Billing/BillingRegistrar.php';
require_once __DIR__ . '/../../src/Pago/PagoSimulado.php';
require_once __DIR__ . '/../../src/Database/AdminReservationHistoryMigrator.php';
require_once __DIR__ . '/../../src/Admin/AdminReservationHistoryRepository.php';
require_once __DIR__ . '/../../src/Logger.php';

use App\Billing\BillingRegistrar;
use App\Pago\PagoSimulado;
use App\Logger;

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    responderJson(false, 'Método HTTP no permitido.', null, 405);
}

$auth = autenticarToken($conexion);
$body = leerJsonBody();

$idUsuario = $auth['id_usu'];
$codRol = $auth['cod_rol_usu'];

$codRes = (int) ($body['cod_res'] ?? 0);
$porcentaje = (int) ($body['porcentaje'] ?? 100); // 50 = pagar 50% (si aún debe todo), 100 = pagar todo el saldo pendiente
$metodoRaw = trim((string) ($body['metodo_pago'] ?? 'Wompi'));

if ($codRes <= 0) {
    responderJson(false, 'Código de reserva inválido.', null, 422);
}

BillingRegistrar::asegurarEsquema($conexion);
\App\Database\AdminReservationHistoryMigrator::ensure($conexion);

// Normalizar y validar pasarela si aplica
$metodoPago = 'Wompi';
$refSimulada = null;
$lowerMetodo = strtolower($metodoRaw);
if (str_contains($lowerMetodo, 'tarjeta')) {
    $metodoPago = 'Tarjeta';
    try {
        $sim = PagoSimulado::procesar('tarjeta', [
            'numero' => $body['tarjeta_numero'] ?? '',
            'vencimiento' => $body['tarjeta_vencimiento'] ?? '',
            'cvc' => $body['tarjeta_cvc'] ?? '',
            'titular' => $body['tarjeta_titular'] ?? '',
        ]);
        $refSimulada = $sim['referencia'];
    } catch (\RuntimeException $e) {
        responderJson(false, 'Pago no aprobado: ' . $e->getMessage(), null, 422);
    }
} elseif (str_contains($lowerMetodo, 'transferencia')) {
    $metodoPago = 'Transferencia';
    try {
        $sim = PagoSimulado::procesar('transferencia', [
            'banco' => $body['banco'] ?? '',
        ]);
        $refSimulada = $sim['referencia'];
    } catch (\RuntimeException $e) {
        responderJson(false, 'Pago no aprobado: ' . $e->getMessage(), null, 422);
    }
}

$conexion->begin_transaction();
try {
    // Consultar reserva, titular, habitaciones y saldo real de alojamiento
    $stmt = $conexion->prepare(
        "SELECT r.cod_res, r.id_usu_res, r.est_res, r.fec_ent_res, r.fec_sal_res,
                u.nom_usu, u.corr_usu,
                (
                    COALESCE((
                        SELECT SUM(COALESCE(d.precio_noche_det, NULLIF(h.pre_hab, 0), h.precio_hab, 0))
                        FROM detalle d
                        INNER JOIN habitacion h ON h.cod_hab = d.cod_hab_det
                        WHERE d.cod_res_det = r.cod_res
                    ), 0) * GREATEST(1, DATEDIFF(r.fec_sal_res, r.fec_ent_res)) * 1.19
                ) AS total_alojamiento,
                COALESCE((
                    SELECT SUM(p.monto) FROM pagos p
                    WHERE p.cod_res_pago = r.cod_res AND p.estado_pago = 'Aprobado' AND p.concepto = 'alojamiento'
                ), 0) AS total_pagado,
                (
                    SELECT GROUP_CONCAT(DISTINCT h2.num_hab ORDER BY h2.num_hab SEPARATOR ', ')
                    FROM detalle d2
                    INNER JOIN habitacion h2 ON h2.cod_hab = d2.cod_hab_det
                    WHERE d2.cod_res_det = r.cod_res
                ) AS habitaciones_num
         FROM reservas r
         INNER JOIN usuario u ON u.id_usu = r.id_usu_res
         WHERE r.cod_res = ?
         LIMIT 1 FOR UPDATE"
    );
    $stmt->bind_param('i', $codRes);
    $stmt->execute();
    $res = $stmt->get_result()->fetch_assoc();
    $stmt->close();

    if (!$res) {
        $conexion->rollback();
        responderJson(false, 'Reserva no encontrada.', null, 404);
    }

    if ($codRol === 6 && (int) $res['id_usu_res'] !== $idUsuario) {
        $conexion->rollback();
        responderJson(false, 'No tienes autorización para pagar esta reserva.', null, 403);
    }

    $estadoActual = strtolower(trim((string) $res['est_res']));
    if (in_array($estadoActual, ['cancelada', 'cancelado', 'finalizada'], true)) {
        $conexion->rollback();
        responderJson(false, 'Esta reserva no admite nuevos pagos en su estado actual.', null, 422);
    }

    $total = round((float) $res['total_alojamiento'], 2);
    $pagado = round((float) $res['total_pagado'], 2);
    $saldo = max(0.0, round($total - $pagado, 2));

    if ($saldo <= 0) {
        $conexion->rollback();
        responderJson(false, 'Esta reserva ya se encuentra al día sin saldo pendiente.', null, 422);
    }

    // Calcular monto a cobrar: si eligió 50% y el saldo permite pagar el 50% del total (o la mitad del saldo)
    if (isset($body['monto']) && (float) $body['monto'] > 0) {
        $montoCobrar = round((float) $body['monto'], 2);
    } elseif ($porcentaje === 50 && $pagado <= 0.01) {
        $montoCobrar = round($total * 0.5, 2);
    } elseif ($porcentaje === 50 && $saldo > round($total * 0.5, 2) + 1) {
        $montoCobrar = round($saldo * 0.5, 2);
    } else {
        $montoCobrar = $saldo;
    }

    if ($montoCobrar <= 0 || $montoCobrar > $saldo + 0.01) {
        $conexion->rollback();
        responderJson(false, 'El monto calculado no es válido para el saldo pendiente.', null, 422);
    }
    $montoCobrar = min($montoCobrar, $saldo);

    // Reutilizar pago Pendiente existente (por ej. reservas viejas de móvil que quedaron pendientes) o insertar nuevo Aprobado
    $stmtPend = $conexion->prepare(
        "SELECT id_pago FROM pagos
         WHERE cod_res_pago = ? AND estado_pago = 'Pendiente' AND concepto <> 'adicional'
         ORDER BY id_pago ASC LIMIT 1 FOR UPDATE"
    );
    $stmtPend->bind_param('i', $codRes);
    $stmtPend->execute();
    $rowPend = $stmtPend->get_result()->fetch_assoc();
    $stmtPend->close();

    $referencia = $refSimulada ?? ('MOB-' . strtoupper(bin2hex(random_bytes(5))) . '-' . $codRes);

    if ($rowPend) {
        $idPago = (int) $rowPend['id_pago'];
        $stmtUpP = $conexion->prepare(
            "UPDATE pagos
             SET monto = ?, metodo_pago = ?, referencia_pago = ?, estado_pago = 'Aprobado', fecha_pago = NOW(), concepto = 'alojamiento'
             WHERE id_pago = ?"
        );
        $stmtUpP->bind_param('dssi', $montoCobrar, $metodoPago, $referencia, $idPago);
        $stmtUpP->execute();
        $stmtUpP->close();
    } else {
        $stmtInsP = $conexion->prepare(
            "INSERT INTO pagos (cod_res_pago, monto, metodo_pago, referencia_pago, estado_pago, fecha_pago, concepto)
             VALUES (?, ?, ?, ?, 'Aprobado', NOW(), 'alojamiento')"
        );
        $stmtInsP->bind_param('idss', $codRes, $montoCobrar, $metodoPago, $referencia);
        $stmtInsP->execute();
        $idPago = (int) $conexion->insert_id;
        $stmtInsP->close();
    }

    // Confirmar reserva si estaba Pendiente
    if ($estadoActual === 'pendiente') {
        $stmtUpR = $conexion->prepare("UPDATE reservas SET est_res = 'Confirmada' WHERE cod_res = ?");
        $stmtUpR->bind_param('i', $codRes);
        $stmtUpR->execute();
        $stmtUpR->close();
    }

    $nuevoPagado = round($pagado + $montoCobrar, 2);
    $nuevoSaldo = max(0.0, round($total - $nuevoPagado, 2));

    $dEnt = new DateTimeImmutable((string) $res['fec_ent_res']);
    $dSal = new DateTimeImmutable((string) $res['fec_sal_res']);
    $noches = max(1, (int) $dEnt->setTime(0, 0)->diff($dSal->setTime(0, 0))->days);

    $folio = 'FAC-' . $idPago;
    BillingRegistrar::registrarFactura(
        $conexion,
        $folio,
        'alojamiento',
        $codRes,
        (float) $montoCobrar,
        $metodoPago,
        [
            'folio' => $folio,
            'cod_reserva' => $codRes,
            'huesped' => (string) $res['nom_usu'],
            'correo' => (string) $res['corr_usu'],
            'habitacion' => (string) ($res['habitaciones_num'] ?: 'Sin asignar'),
            'fecha_entrada' => (string) $res['fec_ent_res'],
            'fecha_salida' => (string) $res['fec_sal_res'],
            'noches' => $noches,
            'metodo_pago' => $metodoPago,
            'monto' => (float) $montoCobrar,
            'saldo_pendiente' => (float) $nuevoSaldo,
        ]
    );

    \App\Admin\AdminReservationHistoryRepository::registrarEvento(
        $conexion,
        $codRes,
        'reserva',
        'Pago desde App Móvil: ' . number_format($montoCobrar, 0, ',', '.') . ' COP mediante ' . $metodoPago . '.',
        $idUsuario
    );

    $conexion->commit();

    Logger::registrarLog('INFO', 'Pago de cliente procesado vía API móvil', [
        'cod_res' => $codRes,
        'monto' => $montoCobrar,
        'nuevo_saldo' => $nuevoSaldo,
        'metodo' => $metodoPago
    ]);

    responderJson(true, 'Pago registrado exitosamente.', [
        'cod_res' => $codRes,
        'folio' => $folio,
        'monto_pagado' => $montoCobrar,
        'total_pagado' => $nuevoPagado,
        'nuevo_saldo' => $nuevoSaldo,
        'metodo_pago' => $metodoPago,
        'referencia_pago' => $referencia,
        'liquidado' => $nuevoSaldo <= 0,
    ]);
} catch (\Throwable $e) {
    $conexion->rollback();
    Logger::registrarLog('ERROR', 'Error en pagos_cliente_pagar', ['error' => $e->getMessage()]);
    responderJson(false, 'Error al procesar el pago: ' . $e->getMessage(), null, 500);
}
