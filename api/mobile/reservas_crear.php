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
require_once __DIR__ . '/../../src/Pago/PagoSimulado.php';
require_once __DIR__ . '/../../src/Database/ReceptionGuestSchemaMigrator.php';
require_once __DIR__ . '/../../src/Database/AdminReservationHistoryMigrator.php';
require_once __DIR__ . '/../../src/Admin/AdminReservationHistoryRepository.php';
require_once __DIR__ . '/../../src/Logger.php';

use App\Reserva\RoomAvailabilityService;
use App\Reserva\RoomRateCalculator;
use App\Reserva\RoomRateSchemaMigrator;
use App\Billing\BillingRegistrar;
use App\Pago\PagoSimulado;
use App\Database\ReceptionGuestSchemaMigrator;
use App\Logger;

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    responderJson(false, 'Método HTTP no permitido.', null, 405);
}

$auth = autenticarToken($conexion);
$body = leerJsonBody();

$id_usu_solicitante = $auth['id_usu'];
$cod_rol = $auth['cod_rol_usu'];
$esAdmin = ($cod_rol === 1);

$fec_ent_res = trim((string) ($body['fec_ent_res'] ?? ''));
$fec_sal_res = trim((string) ($body['fec_sal_res'] ?? ''));
$adultos = max(1, (int) ($body['adultos'] ?? 1));
$ninos = max(0, (int) ($body['ninos'] ?? 0));
$edadesNinosRaw = $body['edades_ninos'] ?? [];
$edadesNinos = [];
if ($ninos > 0 && is_array($edadesNinosRaw)) {
    foreach (array_slice($edadesNinosRaw, 0, $ninos) as $ed) {
        $edadInt = (int) $ed;
        if ($edadInt < 0 || $edadInt > 17) {
            responderJson(false, 'Las edades de los niños deben estar entre 0 y 17 años.', null, 422);
        }
        $edadesNinos[] = $edadInt;
    }
}
if ($ninos > 0 && count($edadesNinos) !== $ninos) {
    responderJson(false, 'Por favor indica la edad de cada niño (0 a 17 años).', null, 422);
}
$habitaciones_solicitadas = $body['habitaciones'] ?? [];
$metodo_pago_raw = trim((string) ($body['metodo_pago'] ?? 'Wompi'));
$porcentaje_pago = (int) ($body['porcentaje_pago'] ?? 100);
if ($porcentaje_pago !== 50 && $porcentaje_pago !== 100) {
    $porcentaje_pago = 100;
}
$peticion_especial = trim((string) ($body['peticion_especial'] ?? $body['notas'] ?? ''));

// Admin: 'guardar' (deja pendiente para cobrar luego) o 'cobrar' (efectivo/tarjeta/transferencia)
$accion = $esAdmin ? trim((string) ($body['accion'] ?? 'cobrar')) : 'cobrar';
if (!in_array($accion, ['guardar', 'cobrar'], true)) {
    responderJson(false, 'Acción no válida (guardar o cobrar).', null, 422);
}

$tipoHuesped = $esAdmin ? trim((string) ($body['tipo_huesped'] ?? 'existente')) : 'cliente';
$datosNuevoHuesped = null;
$id_usu_res = $id_usu_solicitante;

if ($esAdmin) {
    if ($tipoHuesped === 'nuevo') {
        $nombreNuevo = trim((string) ($body['nuevo_nombre'] ?? ''));
        $correoNuevo = trim((string) ($body['nuevo_correo'] ?? ''));
        $tipoDocNuevo = strtoupper(trim((string) ($body['nuevo_tipo_documento'] ?? '')));
        $docNuevo = trim((string) ($body['nuevo_documento'] ?? ''));
        $telNuevo = trim((string) ($body['nuevo_telefono'] ?? ''));
        $tiposPermitidos = ['CC', 'CE', 'PAS', 'PPT', 'PEP'];

        if (
            $nombreNuevo === ''
            || preg_match('//u', $nombreNuevo) !== 1
            || preg_match('/[\x00-\x1F\x7F]/u', $nombreNuevo) === 1
            || mb_strlen($nombreNuevo, 'UTF-8') > 100
            || ($correoNuevo !== '' && (!filter_var($correoNuevo, FILTER_VALIDATE_EMAIL) || strlen($correoNuevo) > 100))
            || !in_array($tipoDocNuevo, $tiposPermitidos, true)
            || $docNuevo === ''
            || preg_match('/^[0-9]{3,12}$/', $docNuevo) !== 1
            || ($telNuevo !== '' && preg_match('/^\+?[0-9 ]{7,20}$/', $telNuevo) !== 1)
        ) {
            responderJson(
                false,
                'El nombre, tipo y número de documento son obligatorios; el documento debe tener solo números, entre 3 y 12 dígitos. El correo y teléfono también deben tener un formato válido si los ingresas.',
                null,
                422
            );
        }

        ReceptionGuestSchemaMigrator::ensure($conexion);
        $datosNuevoHuesped = [
            'nombre' => $nombreNuevo,
            'correo' => $correoNuevo !== '' ? $correoNuevo : null,
            'tipo_documento' => $tipoDocNuevo,
            'documento' => $docNuevo,
            'telefono' => $telNuevo !== '' ? $telNuevo : null,
        ];
    } else {
        $idSeleccionado = (int) ($body['id_usu_res'] ?? 0);
        if ($idSeleccionado <= 0) {
            responderJson(false, 'Selecciona un huésped o registra uno nuevo.', null, 422);
        }
        $id_usu_res = $idSeleccionado;
    }
}

// Normalizar método de pago y validar pasarela simulada si aplica
$metodo_pago = 'Wompi';
$refPagoSimulado = null;
if ($esAdmin && $accion === 'guardar') {
    $metodo_pago = 'Recepción';
} else {
    $lowerMetodo = strtolower($metodo_pago_raw);
    if ($esAdmin) {
        if (str_contains($lowerMetodo, 'efectivo')) {
            $metodo_pago = 'Efectivo';
        } elseif (str_contains($lowerMetodo, 'tarjeta')) {
            $metodo_pago = 'Tarjeta';
        } elseif (str_contains($lowerMetodo, 'transferencia')) {
            $metodo_pago = 'Transferencia';
        } else {
            responderJson(false, 'Selecciona un método de pago válido (Efectivo, Tarjeta o Transferencia).', null, 422);
        }
    } else {
        if (str_contains($lowerMetodo, 'tarjeta')) {
            $metodo_pago = 'Tarjeta';
            try {
                $sim = PagoSimulado::procesar('tarjeta', [
                    'numero' => $body['tarjeta_numero'] ?? '',
                    'vencimiento' => $body['tarjeta_vencimiento'] ?? '',
                    'cvc' => $body['tarjeta_cvc'] ?? '',
                    'titular' => $body['tarjeta_titular'] ?? '',
                ]);
                $refPagoSimulado = $sim['referencia'];
            } catch (\RuntimeException $e) {
                responderJson(false, 'Pago no aprobado: ' . $e->getMessage(), null, 422);
            }
        } elseif (str_contains($lowerMetodo, 'transferencia')) {
            $metodo_pago = 'Transferencia';
            try {
                $sim = PagoSimulado::procesar('transferencia', [
                    'banco' => $body['banco'] ?? '',
                ]);
                $refPagoSimulado = $sim['referencia'];
            } catch (\RuntimeException $e) {
                responderJson(false, 'Pago no aprobado: ' . $e->getMessage(), null, 422);
            }
        }
    }
}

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
\App\Database\AdminReservationHistoryMigrator::ensure($conexion);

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
    // Si Admin registra huésped nuevo, crearlo o reutilizarlo si el correo coincide con un huésped rol 6
    if ($esAdmin && $datosNuevoHuesped !== null) {
        $id_usu_res = 0;
        if ($datosNuevoHuesped['correo'] !== null) {
            $stmtEx = $conexion->prepare('SELECT id_usu, cod_rol_usu FROM usuario WHERE corr_usu = ? LIMIT 1');
            $stmtEx->bind_param('s', $datosNuevoHuesped['correo']);
            $stmtEx->execute();
            $rowEx = $stmtEx->get_result()->fetch_assoc();
            $stmtEx->close();
            if ($rowEx) {
                if ((int) $rowEx['cod_rol_usu'] !== 6) {
                    $conexion->rollback();
                    responderJson(false, 'El correo pertenece a una cuenta del hotel y no puede usarse para un huésped.', null, 422);
                }
                $id_usu_res = (int) $rowEx['id_usu'];
            }
        }
        if ($id_usu_res === 0) {
            $passGen = password_hash(bin2hex(random_bytes(32)), PASSWORD_BCRYPT);
            $rolHuesped = 6;
            $stmtNew = $conexion->prepare(
                'INSERT INTO usuario (nom_usu, doc_usu, tipo_doc_usu, tel_usu, corr_usu, psw_usu, cod_rol_usu, est_usu)
                 VALUES (?, ?, ?, ?, ?, ?, ?, 1)'
            );
            $stmtNew->bind_param(
                'ssssssi',
                $datosNuevoHuesped['nombre'],
                $datosNuevoHuesped['documento'],
                $datosNuevoHuesped['tipo_documento'],
                $datosNuevoHuesped['telefono'],
                $datosNuevoHuesped['correo'],
                $passGen,
                $rolHuesped
            );
            $stmtNew->execute();
            $id_usu_res = (int) $conexion->insert_id;
            $stmtNew->close();
        }
    }

    // Obtener datos del huésped para factura y verificar que esté activo
    $stmtU = $conexion->prepare('SELECT nom_usu, corr_usu FROM usuario WHERE id_usu = ? AND est_usu = 1 LIMIT 1');
    $stmtU->bind_param('i', $id_usu_res);
    $stmtU->execute();
    $userRow = $stmtU->get_result()->fetch_assoc();
    $stmtU->close();
    if (!$userRow) {
        $conexion->rollback();
        responderJson(false, 'El huésped seleccionado no existe o está inactivo.', null, 422);
    }
    $nombreHuesped = (string) ($userRow['nom_usu'] ?? 'Huésped');
    $correoHuesped = (string) ($userRow['corr_usu'] ?? '');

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
    $totalPersonas = $adultos + $ninos;

    while ($row = $resHab->fetch_assoc()) {
        $codH = (int) $row['cod_hab'];
        $basePrice = (float) $row['pre_hab'];
        $offerPrice = RoomRateCalculator::activeOfferPrice(
            $row['oferta_precio'] !== null ? (float) $row['oferta_precio'] : null,
            $row['oferta_inicio'],
            $row['oferta_fin'],
            $todayStr
        );
        $precioBase = ($offerPrice !== null && $offerPrice > 0) ? $offerPrice : $basePrice;

        $detallesPorHabitacion[$codH] = [
            'cod_hab' => $codH,
            'num_hab' => $row['num_hab'],
            'tipo_hab' => $row['tipo_hab'],
            'precio_noche' => $precioBase
        ];
    }
    $stmtHab->close();

    // Validar capacidad estricta de ocupación (según configuracion/capacidad_habitaciones.php)
    if ($totalPersonas > 5) {
        $conexion->rollback();
        responderJson(false, 'El número total de personas no puede superar 5 (capacidad máxima de Suite y Suite Premium).', null, 422);
    }

    $subtotalNeto = 0.0;
    $numerosHab = [];
    foreach ($habIds as $roomId) {
        $tipo = (string) ($detallesPorHabitacion[$roomId]['tipo_hab'] ?? '');
        $capInfo = capacidad_habitacion($tipo);
        $maxCap = (int) $capInfo['personas'];
        if ($totalPersonas > $maxCap) {
            $conexion->rollback();
            $numHab = $detallesPorHabitacion[$roomId]['num_hab'] ?? $roomId;
            responderJson(false, "La habitación {$numHab} ({$tipo}) admite hasta {$maxCap} personas en total. Tu selección es de {$totalPersonas} personas ({$adultos} adultos y {$ninos} niños).", null, 422);
        }
        $precioNoche = (float) ($detallesPorHabitacion[$roomId]['precio_noche'] ?? 90000);
        $subtotalNeto += ($precioNoche * $noches);
        $numerosHab[] = (string) ($detallesPorHabitacion[$roomId]['num_hab'] ?? $roomId);
    }

    $iva = round($subtotalNeto * 0.19, 2);
    $totalGeneral = round($subtotalNeto + $iva, 2);

    $esGuardadaSinCobro = ($esAdmin && $accion === 'guardar');
    $montoCobrado = $esGuardadaSinCobro
        ? 0.0
        : (($porcentaje_pago === 50) ? round($totalGeneral * 0.5, 2) : $totalGeneral);
    $montoRegistroPago = $esGuardadaSinCobro ? $totalGeneral : $montoCobrado;
    $saldoPendiente = round($totalGeneral - $montoCobrado, 2);
    $modalidadDesc = $esGuardadaSinCobro
        ? 'Pendiente de pago (Recepción)'
        : (($porcentaje_pago === 50) ? 'Abono inicial (50%)' : 'Pago Total (100%)');

    $notasData = [
        'adultos' => $adultos,
        'ninos' => $ninos,
        'edades_ninos' => $edadesNinos,
        'noches' => $noches,
        'porcentaje_pago' => $esGuardadaSinCobro ? 0 : $porcentaje_pago,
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

    // 3. Insertar reserva (Confirmada si se cobra, Pendiente si Admin elige guardar)
    $fecEntStr = $fec_ent_res . ' 15:00:00';
    $fecSalStr = $fec_sal_res . ' 12:00:00';
    $estadoInicial = $esGuardadaSinCobro ? 'Pendiente' : 'Confirmada';
    $estadoPago = $esGuardadaSinCobro ? 'Pendiente' : 'Aprobado';
    $origen = $esAdmin ? 'Admin' : 'Web';

    $stmtRes = $conexion->prepare(
        "INSERT INTO reservas (fec_res, fec_ent_res, fec_sal_res, est_res, not_res, origen_res, id_usu_res, eliminada) 
         VALUES (NOW(), ?, ?, ?, ?, ?, ?, 0)"
    );
    $stmtRes->bind_param('sssssi', $fecEntStr, $fecSalStr, $estadoInicial, $notasJson, $origen, $id_usu_res);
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

    // 5. Registrar pago en tabla pagos con concepto = 'alojamiento'
    $referencia = $refPagoSimulado ?? ('MOB-' . strtoupper(bin2hex(random_bytes(5))) . '-' . $cod_res);
    $stmtPago = $conexion->prepare(
        "INSERT INTO pagos (cod_res_pago, monto, metodo_pago, referencia_pago, estado_pago, fecha_pago, concepto) 
         VALUES (?, ?, ?, ?, ?, NOW(), 'alojamiento')"
    );
    $stmtPago->bind_param('idsss', $cod_res, $montoRegistroPago, $metodo_pago, $referencia, $estadoPago);
    $stmtPago->execute();
    $idPagoNuevo = (int) $conexion->insert_id;
    $stmtPago->close();

    // 6. Registrar factura Pagada si hubo cobro (igual que guardar_reserva.php)
    $folio = 'FAC-' . $idPagoNuevo;
    if ($estadoPago === 'Aprobado') {
        BillingRegistrar::registrarFactura(
            $conexion,
            $folio,
            'alojamiento',
            $cod_res,
            (float) $montoCobrado,
            $metodo_pago,
            [
                'folio' => $folio,
                'cod_reserva' => $cod_res,
                'huesped' => $nombreHuesped,
                'correo' => $correoHuesped,
                'habitacion' => implode(', ', $numerosHab),
                'fecha_entrada' => $fecEntStr,
                'fecha_salida' => $fecSalStr,
                'noches' => $noches,
                'metodo_pago' => $metodo_pago,
                'porcentaje_pago' => $porcentaje_pago,
                'monto' => (float) $montoCobrado,
                'total_estancia' => (float) $totalGeneral,
                'saldo_pendiente' => (float) $saldoPendiente,
            ]
        );
    }

    \App\Admin\AdminReservationHistoryRepository::registrarEvento(
        $conexion,
        $cod_res,
        'reserva',
        $esGuardadaSinCobro
            ? 'Reserva guardada por Administrador desde la app (pendiente de cobro).'
            : "Reserva creada desde App ({$modalidadDesc}: " . number_format($montoCobrado, 0, ',', '.') . " COP vía {$metodo_pago}).",
        $id_usu_solicitante
    );

    $conexion->commit();

    Logger::registrarLog('INFO', 'Reserva móvil creada', [
        'cod_res' => $cod_res,
        'folio' => $folio,
        'total' => $totalGeneral,
        'estado' => $estadoInicial,
        'monto_cobrado' => $montoCobrado,
        'actor' => $id_usu_solicitante
    ]);

    responderJson(true, $esGuardadaSinCobro ? 'Reserva guardada como Pendiente.' : 'Reserva confirmada y pago registrado exitosamente.', [
        'cod_res' => $cod_res,
        'folio' => $folio,
        'huesped' => $nombreHuesped,
        'fec_ent_res' => $fec_ent_res,
        'fec_sal_res' => $fec_sal_res,
        'noches' => $noches,
        'total' => $totalGeneral,
        'porcentaje_pago' => $esGuardadaSinCobro ? 0 : $porcentaje_pago,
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
