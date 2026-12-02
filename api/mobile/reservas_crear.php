<?php
declare(strict_types=1);

require_once __DIR__ . '/cors_helper.php';
require_once __DIR__ . '/../../configuracion/conexion.php';
require_once __DIR__ . '/../../configuracion/capacidad_habitaciones.php';
require_once __DIR__ . '/../../src/Reserva/RoomAvailabilityService.php';
require_once __DIR__ . '/../../src/Reserva/RoomRateCalculator.php';
require_once __DIR__ . '/../../src/Reserva/RoomRateSchemaMigrator.php';
require_once __DIR__ . '/../../src/Reserva/RoomRateSettings.php';
require_once __DIR__ . '/../../src/Billing/BillingRegistrar.php';
require_once __DIR__ . '/../../src/Logger.php';

use App\Reserva\RoomAvailabilityService;
use App\Reserva\RoomRateCalculator;
use App\Reserva\RoomRateSchemaMigrator;
use App\Reserva\RoomRateSettings;
use App\Billing\BillingRegistrar;
use App\Logger;

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    responderJson(false, 'Método HTTP no permitido.', null, 405);
}

$auth = autenticarToken($conexion);
$body = leerJsonBody();

$id_usu_solicitante = $auth['id_usu'];
$cod_rol = $auth['cod_rol_usu'];

// Si es admin, puede reservar para otro cliente indicando id_usu_res
$id_usu_res = ($cod_rol === 1 && isset($body['id_usu_res']) && (int)$body['id_usu_res'] > 0)
    ? (int) $body['id_usu_res']
    : $id_usu_solicitante;

$fec_ent_res = trim((string) ($body['fec_ent_res'] ?? ''));
$fec_sal_res = trim((string) ($body['fec_sal_res'] ?? ''));
$adultos = max(1, (int) ($body['adultos'] ?? 1));
$ninos = max(0, (int) ($body['ninos'] ?? 0));
$habitaciones_solicitadas = $body['habitaciones'] ?? [];
$metodo_pago = trim((string) ($body['metodo_pago'] ?? 'Wompi'));
$porcentaje_pago = (int) ($body['porcentaje_pago'] ?? 100);
if ($porcentaje_pago !== 50 && $porcentaje_pago !== 100) {
    $porcentaje_pago = 100;
}
$peticion_especial = trim((string) ($body['peticion_especial'] ?? $body['notas'] ?? ''));

if ($fec_ent_res === '' || $fec_sal_res === '' || empty($habitaciones_solicitadas)) {
    responderJson(false, 'Datos incompletos: especifique fechas y al menos una habitación.', null, 422);
}

$dEnt = DateTimeImmutable::createFromFormat('Y-m-d', $fec_ent_res);
$dSal = DateTimeImmutable::createFromFormat('Y-m-d', $fec_sal_res);
if (!$dEnt || !$dSal || $dSal <= $dEnt) {
    responderJson(false, 'Fechas inválidas: la salida debe ser posterior a la entrada.', null, 422);
}

$hoy = new DateTimeImmutable(date('Y-m-d'));
if ($dEnt < $hoy) {
    responderJson(false, 'No se permiten reservas con fechas en el pasado.', null, 422);
}

$noches = (int) $dEnt->diff($dSal)->days;
$checkInDateTime = new DateTimeImmutable($fec_ent_res . ' 15:00:00');
$checkOutDateTime = new DateTimeImmutable($fec_sal_res . ' 12:00:00');

RoomRateSchemaMigrator::ensure($conexion);
RoomRateSchemaMigrator::ensureOffers($conexion);
BillingRegistrar::asegurarEsquema($conexion);

// Extraer IDs únicos de habitaciones solicitadas
$habIds = [];
foreach ($habitaciones_solicitadas as $h) {
    $id = is_array($h) ? (int) ($h['cod_hab'] ?? 0) : (int) $h;
    if ($id > 0) {
        $habIds[] = $id;
    }
}
$habIds = array_values(array_unique($habIds));

if (empty($habIds)) {
    responderJson(false, 'No se especificaron habitaciones válidas.', null, 422);
}

// INICIAR TRANSACCIÓN ATÓMICA CON BLOQUEO FOR UPDATE
$conexion->begin_transaction();

try {
    // 1. Validar disponibilidad con RoomAvailabilityService (SELECT FOR UPDATE)
    foreach ($habIds as $roomId) {
        try {
            RoomAvailabilityService::validar($conexion, $roomId, $checkInDateTime, $checkOutDateTime);
        } catch (\Throwable $e) {
            $msg = match ($e->getMessage()) {
                'habitacion_no_existe' => "La habitación {$roomId} no existe.",
                'habitacion_no_disponible' => "La habitación {$roomId} no está disponible (mantenimiento o aseo).",
                'habitacion_reservada' => "La habitación {$roomId} ya no está disponible para las fechas seleccionadas.",
                default => 'Conflicto de disponibilidad en una o más habitaciones.'
            };
            $conexion->rollback();
            responderJson(false, $msg, null, 409);
        }
    }

    // 2. Recalcular precio en servidor usando RoomRateCalculator
    $subtotalHabitaciones = 0.0;
    $detallesPorHabitacion = [];

    $sqlHab = "SELECT cod_hab, num_hab, tipo_hab, 
                      COALESCE(NULLIF(pre_hab, 0), precio_hab, 90000) AS pre_hab,
                      oferta_precio, oferta_inicio, oferta_fin
               FROM habitacion 
               WHERE cod_hab IN (" . implode(',', array_fill(0, count($habIds), '?')) . ")";
    $stmtHab = $conexion->prepare($sqlHab);
    $types = str_repeat('i', count($habIds));
    $stmtHab->bind_param($types, ...$habIds);
    $stmtHab->execute();
    $resHab = $stmtHab->get_result();

    $todayStr = RoomRateCalculator::today();
    while ($row = $resHab->fetch_assoc()) {
        $codH = (int) $row['cod_hab'];
        $basePrice = (float) $row['pre_hab'];
        $offerPrice = RoomRateCalculator::activeOfferPrice(
            $row['oferta_precio'] !== null ? (float) $row['oferta_precio'] : null,
            $row['oferta_inicio'],
            $row['oferta_fin'],
            $todayStr
        );
        $precioNoche = ($offerPrice !== null && $offerPrice > 0) ? $offerPrice : $basePrice;
        $subtotalHabitaciones += ($precioNoche * $noches);

        $detallesPorHabitacion[$codH] = [
            'cod_hab' => $codH,
            'num_hab' => $row['num_hab'],
            'tipo_hab' => $row['tipo_hab'],
            'precio_noche' => $precioNoche
        ];
    }
    $stmtHab->close();

    // Validar capacidad estricta de ocupación (según configuracion/capacidad_habitaciones.php)
    $totalPersonas = $adultos + $ninos;
    if ($totalPersonas > 5) {
        $conexion->rollback();
        responderJson(false, 'El número total de personas no puede superar 5 (capacidad máxima de Suite y Suite Premium).', null, 422);
    }

    foreach ($habIds as $roomId) {
        $tipo = (string) ($detallesPorHabitacion[$roomId]['tipo_hab'] ?? '');
        $capInfo = capacidad_habitacion($tipo);
        $maxCap = (int) $capInfo['personas'];
        if ($totalPersonas > $maxCap) {
            $conexion->rollback();
            $numHab = $detallesPorHabitacion[$roomId]['num_hab'] ?? $roomId;
            responderJson(false, "La habitación {$numHab} ({$tipo}) admite hasta {$maxCap} personas en total. Tu selección es de {$totalPersonas} personas ({$adultos} adultos y {$ninos} niños).", null, 422);
        }
    }

    $suplementoNinosTotal = 0.0;
    try {
        $suplementoTarifa = RoomRateSettings::additionalPersonSupplement($conexion);
        if ($ninos > 0) {
            $suplementoNinosTotal = $ninos * $suplementoTarifa * $noches;
        }
    } catch (\Throwable) {
        $suplementoNinosTotal = 0.0;
    }

    $subtotalNeto = $subtotalHabitaciones + $suplementoNinosTotal;
    $iva = round($subtotalNeto * 0.19, 2);
    $totalGeneral = round($subtotalNeto + $iva, 2);

    $montoCobrado = ($porcentaje_pago === 50) ? round($totalGeneral * 0.5, 2) : $totalGeneral;
    $saldoPendiente = round($totalGeneral - $montoCobrado, 2);
    $modalidadDesc = ($porcentaje_pago === 50) ? 'Abono inicial (50%)' : 'Pago Total (100%)';

    $notasData = [
        'adultos' => $adultos,
        'ninos' => $ninos,
        'noches' => $noches,
        'porcentaje_pago' => $porcentaje_pago,
        'modalidad_pago' => $modalidadDesc,
        'monto_cobrado' => $montoCobrado,
        'saldo_pendiente' => $saldoPendiente,
        'metodo_pago' => $metodo_pago,
        'peticion_especial' => $peticion_especial,
        'subtotal' => $subtotalNeto,
        'iva' => $iva,
        'total' => $totalGeneral
    ];
    $notasJson = json_encode($notasData, JSON_UNESCAPED_UNICODE);

    // 3. Insertar reserva
    $fecEntStr = $fec_ent_res . ' 15:00:00';
    $fecSalStr = $fec_sal_res . ' 12:00:00';
    $estadoInicial = 'Pendiente';

    $stmtRes = $conexion->prepare(
        "INSERT INTO reservas (fec_res, fec_ent_res, fec_sal_res, est_res, not_res, id_usu_res, eliminada) 
         VALUES (NOW(), ?, ?, ?, ?, ?, 0)"
    );
    $stmtRes->bind_param('ssssi', $fecEntStr, $fecSalStr, $estadoInicial, $notasJson, $id_usu_res);
    $stmtRes->execute();
    $cod_res = (int) $conexion->insert_id;
    $stmtRes->close();

    // 4. Insertar detalles de habitaciones con precio_noche_det congelado
    $stmtDet = $conexion->prepare(
        "INSERT INTO detalle (can_noc_det, cod_res_det, cod_hab_det, precio_noche_det) VALUES (?, ?, ?, ?)"
    );
    foreach ($habIds as $hId) {
        $precioSnapshot = $detallesPorHabitacion[$hId]['precio_noche'] ?? 90000.0;
        $stmtDet->bind_param('iiid', $noches, $cod_res, $hId, $precioSnapshot);
        $stmtDet->execute();
    }
    $stmtDet->close();

    // 5. Insertar folio preliminar de factura
    $folio = 'FAC-' . $cod_res;
    $stmtFac = $conexion->prepare(
        "INSERT INTO factura (fech_fac, tot_fac, est_fac, cod_res_fac, folio, tipo_fac, metodo_pago_fac, detalle_fac)
         VALUES (NOW(), ?, 'Pendiente', ?, ?, 'alojamiento', ?, ?)"
    );
    $stmtFac->bind_param('disss', $totalGeneral, $cod_res, $folio, $metodo_pago, $notasJson);
    $stmtFac->execute();
    $stmtFac->close();

    // 6. Registrar pago (porcentaje 100% o abono 50%)
    $referencia = 'REF-MOB-' . time() . '-' . $cod_res;
    $stmtPago = $conexion->prepare(
        "INSERT INTO pagos (cod_res_pago, monto, metodo_pago, referencia_pago, estado_pago, fecha_pago, concepto) 
         VALUES (?, ?, ?, ?, 'Pendiente', NOW(), ?)"
    );
    $stmtPago->bind_param('idsss', $cod_res, $montoCobrado, $metodo_pago, $referencia, $modalidadDesc);
    $stmtPago->execute();
    $stmtPago->close();

    $conexion->commit();

    Logger::registrarLog('INFO', 'Reserva creada exitosamente vía API móvil', [
        'cod_res' => $cod_res,
        'folio' => $folio,
        'total' => $totalGeneral,
        'porcentaje_pago' => $porcentaje_pago,
        'monto_cobrado' => $montoCobrado,
        'id_usu' => $id_usu_res
    ]);

    responderJson(true, 'Reserva creada exitosamente.', [
        'cod_res' => $cod_res,
        'folio' => $folio,
        'fec_ent_res' => $fec_ent_res,
        'fec_sal_res' => $fec_sal_res,
        'noches' => $noches,
        'total' => $totalGeneral,
        'porcentaje_pago' => $porcentaje_pago,
        'modalidad_pago' => $modalidadDesc,
        'monto_cobrado' => $montoCobrado,
        'saldo_pendiente' => $saldoPendiente,
        'subtotal' => $subtotalNeto,
        'iva' => $iva,
        'metodo_pago' => $metodo_pago,
        'referencia_pago' => $referencia,
        'estado' => $estadoInicial
    ], 201);

} catch (\Throwable $ex) {
    $conexion->rollback();
    Logger::registrarLog('ERROR', 'Fallo al guardar reserva móvil', ['error' => $ex->getMessage()]);
    responderJson(false, 'Error al procesar la reserva: ' . $ex->getMessage(), null, 500);
}
