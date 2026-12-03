<?php
require_once __DIR__ . '/../includes/sesion_seguridad.php';
require_once '../configuracion/conexion.php';
require_once '../configuracion/permiso.php';

// Incluimos Composer y la clase Logger
require_once __DIR__ . '/../vendor/autoload.php';
require_once __DIR__ . '/../src/Reserva/RoomRateSchemaMigrator.php';
require_once __DIR__ . '/../src/Database/AdminReservationHistoryMigrator.php';
require_once __DIR__ . '/../src/Admin/AdminReservationHistoryRepository.php';
use App\Logger;

/**
 * Noches de una estancia contando solo las fechas (ignora la hora).
 * Las reservas se guardan con check-in 15:00 y check-out 12:00: con horas, DateTime::diff()->days
 * devuelve 0 para una noche (solo pasan 21 h). Se comparan las fechas a medianoche.
 */
if (!function_exists('calcularNochesEstancia')) {
    function calcularNochesEstancia(string $entrada, string $salida): int
    {
        $desde = (new DateTimeImmutable($entrada))->setTime(0, 0, 0);
        $hasta = (new DateTimeImmutable($salida))->setTime(0, 0, 0);
        return max(1, (int) $desde->diff($hasta)->days);
    }
}

header('Content-Type: application/json; charset=utf-8');
/**@var mysqli $conexion */
exigir_permiso($conexion, 'reservas.editar');
\App\Reserva\RoomRateSchemaMigrator::ensure($conexion);
\App\Database\AdminReservationHistoryMigrator::ensure($conexion);

// Obtenemos el ID del usuario actual de la sesión para auditoría
$idUsuarioLog = $_SESSION['emp_auth']['id_usuario'] ?? $_SESSION['user_auth']['id_usuario'] ?? 0;

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
    exigir_csrf();
    $transaccionIniciada = false;
    try {
        $cod_res = filter_var($_POST['cod_res'] ?? null, FILTER_VALIDATE_INT);
        $habitacion = trim((string) ($_POST['habitacion'] ?? ''));
        $estadoSolicitado = trim((string) ($_POST['estado'] ?? ''));
        $notas = '';
        $accion = trim((string) ($_POST['accion'] ?? 'guardar'));
        $metodoPago = trim((string) ($_POST['metodo_pago'] ?? ''));

        if (!$cod_res || !in_array($accion, ['guardar', 'cobrar'], true)) {
            throw new RuntimeException('datos_invalidos');
        }

        if ($accion === 'cobrar') {
            // Los cobros se registran únicamente desde el modal de la reserva (controladores/cuenta_reserva.php).
            throw new RuntimeException('cobro_en_modal');
        }

        if ($accion === 'cobrar' && !in_array($metodoPago, ['Efectivo', 'Tarjeta', 'Transferencia'], true)) {
            throw new RuntimeException('metodo_pago_invalido');
        }

        if ($accion === 'guardar' && !in_array($estadoSolicitado, ['Pendiente', 'Confirmada', 'En Casa', 'Cancelada', 'Finalizada', 'No-show'], true)) {
            throw new RuntimeException('estado_invalido');
        }

        $conexion->begin_transaction();
        $transaccionIniciada = true;

        $sqlReserva = "SELECT r.est_res, r.fec_ent_res, r.fec_sal_res, r.not_res, u.nom_usu, u.corr_usu,
                              d.cod_hab_det, h.num_hab, h.tipo_hab,
                              COALESCE(NULLIF(h.pre_hab, 0), h.precio_hab, 0) AS precio_habitacion
                       FROM reservas r
                       INNER JOIN usuario u ON u.id_usu = r.id_usu_res
                       LEFT JOIN detalle d ON d.cod_res_det = r.cod_res
                       LEFT JOIN habitacion h ON h.cod_hab = d.cod_hab_det
                       WHERE r.cod_res = ?
                       LIMIT 1
                       FOR UPDATE";
        $stmtReserva = $conexion->prepare($sqlReserva);
        $stmtReserva->bind_param('i', $cod_res);
        $stmtReserva->execute();
        $reservaResult = $stmtReserva->get_result();
        $reservaActual = $reservaResult->fetch_assoc();
        $stmtReserva->close();

        if (!$reservaActual) {
            throw new RuntimeException('reserva_no_encontrada');
        }
        $notas = (string) ($reservaActual['not_res'] ?? '');
        if ($estadoSolicitado === 'No-show') {
            if (!in_array(mb_strtolower(trim((string) $reservaActual['est_res'])), ['pendiente', 'confirmada'], true)) {
                throw new RuntimeException('no_show_estado_invalido');
            }
            if (new DateTimeImmutable((string) $reservaActual['fec_ent_res']) > new DateTimeImmutable('now')) {
                throw new RuntimeException('no_show_antes_del_checkin');
            }
        }

        if (
            $accion === 'guardar'
            && $estadoSolicitado === 'Cancelada'
            && $reservaActual['est_res'] !== 'Cancelada'
        ) {
            $stmtCobroExistente = $conexion->prepare(
                "SELECT 1
                 FROM pagos pg
                 WHERE pg.cod_res_pago = ? AND pg.estado_pago = 'Aprobado'
                 UNION ALL
                 SELECT 1
                 FROM agenda_actividad a
                 INNER JOIN reservas r ON r.cod_res = ?
                 WHERE a.estado_pago_experiencia = 'Pagada'
                   AND (
                       a.cod_res_agenda = r.cod_res
                   )
                 LIMIT 1"
            );
            $stmtCobroExistente->bind_param('ii', $cod_res, $cod_res);
            $stmtCobroExistente->execute();
            $stmtCobroExistente->store_result();
            $tieneCobro = $stmtCobroExistente->num_rows > 0;
            $stmtCobroExistente->close();
            if ($tieneCobro) {
                throw new RuntimeException('reserva_con_cobros');
            }
        }

        // Se puede cobrar mientras la reserva no esté cancelada: así también se registra el saldo
        // restante de una reserva ya confirmada (p. ej. pagó 50 % por adelantado) o en curso.
        if ($accion === 'cobrar' && $reservaActual['est_res'] === 'Cancelada') {
            throw new RuntimeException('reserva_cancelada');
        }

        // Las habitaciones de las nuevas reservas se asignan automáticamente por tipo/cantidad.
        // No se permite que la edición convierta una reserva múltiple en una sola habitación.
        $hab_final = null;

        $estadoFinal = $accion === 'cobrar'
            ? ($reservaActual['est_res'] === 'Pendiente' ? 'Confirmada' : (string) $reservaActual['est_res'])
            : $estadoSolicitado;
        if (
            $accion === 'guardar'
            && $estadoFinal === 'Confirmada'
            && $reservaActual['est_res'] !== 'Confirmada'
        ) {
            $stmtPagoAprobado = $conexion->prepare(
                "SELECT 1 FROM pagos WHERE cod_res_pago = ? AND estado_pago = 'Aprobado' LIMIT 1"
            );
            $stmtPagoAprobado->bind_param('i', $cod_res);
            $stmtPagoAprobado->execute();
            $stmtPagoAprobado->store_result();
            $tienePagoAprobado = $stmtPagoAprobado->num_rows > 0;
            $stmtPagoAprobado->close();
            if (!$tienePagoAprobado) {
                throw new RuntimeException('pago_no_confirmado');
            }
        }

        $factura = null;
        if ($accion === 'cobrar') {
            $pagosPendientes = $conexion->prepare(
                "SELECT id_pago, monto FROM pagos WHERE cod_res_pago = ? AND estado_pago = 'Pendiente' AND concepto <> 'adicional' FOR UPDATE"
            );
            $pagosPendientes->bind_param('i', $cod_res);
            $pagosPendientes->execute();
            $pagosResult = $pagosPendientes->get_result();
            $idsPagosPendientes = [];
            $montoCobrado = 0.0;
            while ($pagoPendiente = $pagosResult->fetch_assoc()) {
                $idsPagosPendientes[] = (int) $pagoPendiente['id_pago'];
                $montoCobrado += (float) $pagoPendiente['monto'];
            }
            $pagosPendientes->close();

            if ($montoCobrado <= 0) {
                $stmtPagosAprobados = $conexion->prepare(
                    "SELECT COALESCE(SUM(monto), 0) FROM pagos WHERE cod_res_pago = ? AND estado_pago = 'Aprobado'"
                );
                $stmtPagosAprobados->bind_param('i', $cod_res);
                $stmtPagosAprobados->execute();
                $stmtPagosAprobados->bind_result($montoYaPagado);
                $stmtPagosAprobados->fetch();
                $stmtPagosAprobados->close();

                $noches = calcularNochesEstancia((string) $reservaActual['fec_ent_res'], (string) $reservaActual['fec_sal_res']);
                $stmtTotalHabitaciones = $conexion->prepare(
                    'SELECT COALESCE(SUM(COALESCE(d.precio_noche_det, NULLIF(h.pre_hab, 0), h.precio_hab, 0)), 0)
                     FROM detalle d INNER JOIN habitacion h ON h.cod_hab = d.cod_hab_det
                     WHERE d.cod_res_det = ?'
                );
                $stmtTotalHabitaciones->bind_param('i', $cod_res);
                $stmtTotalHabitaciones->execute();
                $stmtTotalHabitaciones->bind_result($precioNocheTotal);
                $stmtTotalHabitaciones->fetch();
                $stmtTotalHabitaciones->close();
                $totalReserva = round((float) $precioNocheTotal * $noches * 1.19, 2);
                $montoCobrado = round(max(0, $totalReserva - (float) $montoYaPagado), 2);
            }

            if ($montoCobrado <= 0) {
                throw new RuntimeException('sin_saldo_pendiente');
            }

            if ($idsPagosPendientes !== []) {
                $stmtActualizarPagos = $conexion->prepare(
                    "UPDATE pagos SET metodo_pago = ?, estado_pago = 'Aprobado', fecha_pago = CURRENT_TIMESTAMP
                     WHERE cod_res_pago = ? AND estado_pago = 'Pendiente' AND concepto <> 'adicional'"
                );
                $stmtActualizarPagos->bind_param('si', $metodoPago, $cod_res);
                $stmtActualizarPagos->execute();
                $idPagoFactura = end($idsPagosPendientes);
                $stmtActualizarPagos->close();
            } else {
                $referenciaPago = 'REF-' . bin2hex(random_bytes(16));
                $estadoPago = 'Aprobado';
                $stmtInsertarPago = $conexion->prepare(
                    'INSERT INTO pagos (cod_res_pago, monto, metodo_pago, referencia_pago, estado_pago) VALUES (?, ?, ?, ?, ?)'
                );
                $stmtInsertarPago->bind_param('idsss', $cod_res, $montoCobrado, $metodoPago, $referenciaPago, $estadoPago);
                $stmtInsertarPago->execute();
                $idPagoFactura = (int) $conexion->insert_id;
                $stmtInsertarPago->close();
            }
        }

        $registrarCheckinReal = $estadoFinal === 'En Casa' && $reservaActual['est_res'] !== 'En Casa' ? 1 : 0;
        $registrarCheckoutReal = $estadoFinal === 'Finalizada' && $reservaActual['est_res'] !== 'Finalizada' ? 1 : 0;
        $sqlActualizarReserva = "UPDATE reservas
                                 SET fec_ent_real = CASE WHEN ? = 1 THEN COALESCE(fec_ent_real, CURRENT_TIMESTAMP) ELSE fec_ent_real END,
                                     fec_sal_real = CASE WHEN ? = 1 THEN COALESCE(fec_sal_real, CURRENT_TIMESTAMP) ELSE fec_sal_real END,
                                     est_res = ?, not_res = ?
                                 WHERE cod_res = ?";
        $stmtActualizarReserva = $conexion->prepare($sqlActualizarReserva);
        $stmtActualizarReserva->bind_param('iissi', $registrarCheckinReal, $registrarCheckoutReal, $estadoFinal, $notas, $cod_res);
        $stmtActualizarReserva->execute();
        $stmtActualizarReserva->close();
        if ((string) $reservaActual['est_res'] !== $estadoFinal) {
            \App\Admin\AdminReservationHistoryRepository::registrarEvento(
                $conexion,
                $cod_res,
                'reserva',
                'Estado actualizado: ' . (string) $reservaActual['est_res'] . ' → ' . $estadoFinal . '.',
                (int) $idUsuarioLog > 0 ? (int) $idUsuarioLog : null
            );
        }

        $sqlActualizada = "SELECT r.cod_res, u.nom_usu, u.corr_usu, r.fec_ent_res, r.fec_sal_res,
                                  r.est_res, r.not_res, d.cod_hab_det, h.num_hab, h.tipo_hab
                           FROM reservas r
                           INNER JOIN usuario u ON u.id_usu = r.id_usu_res
                           LEFT JOIN detalle d ON d.cod_res_det = r.cod_res
                           LEFT JOIN habitacion h ON h.cod_hab = d.cod_hab_det
                           WHERE r.cod_res = ?
                           LIMIT 1";
        $stmtActualizada = $conexion->prepare($sqlActualizada);
        $stmtActualizada->bind_param('i', $cod_res);
        $stmtActualizada->execute();
        $reservaResult = $stmtActualizada->get_result();
        $reserva_actualizada = $reservaResult->fetch_assoc();
        $stmtActualizada->close();

        if (!$reserva_actualizada) {
            throw new RuntimeException('reserva_no_encontrada');
        }

        $habitacionesActualizadas = [];
        $stmtHabitaciones = $conexion->prepare(
            'SELECT h.cod_hab, h.num_hab, h.tipo_hab
             FROM detalle d
             INNER JOIN habitacion h ON h.cod_hab = d.cod_hab_det
             WHERE d.cod_res_det = ?
             ORDER BY h.num_hab ASC'
        );
        $stmtHabitaciones->bind_param('i', $cod_res);
        $stmtHabitaciones->execute();
        $resultadoHabitaciones = $stmtHabitaciones->get_result();
        while ($filaHabitacion = $resultadoHabitaciones->fetch_assoc()) {
            $habitacionesActualizadas[] = [
                'cod_hab' => (int) $filaHabitacion['cod_hab'],
                'num_hab' => (int) $filaHabitacion['num_hab'],
                'tipo_hab' => (string) $filaHabitacion['tipo_hab'],
            ];
        }
        $stmtHabitaciones->close();

        if ($accion === 'cobrar') {
            $factura = [
                'folio' => 'FAC-' . $idPagoFactura,
                'cod_reserva' => (int) $reserva_actualizada['cod_res'],
                'fecha' => date('Y-m-d H:i:s'),
                'huesped' => (string) $reserva_actualizada['nom_usu'],
                'correo' => (string) $reserva_actualizada['corr_usu'],
                'habitacion' => (string) ($reserva_actualizada['num_hab'] ?? 'Sin asignar'),
                'tipo_habitacion' => (string) ($reserva_actualizada['tipo_hab'] ?? ''),
                'fecha_entrada' => (string) $reserva_actualizada['fec_ent_res'],
                'fecha_salida' => (string) $reserva_actualizada['fec_sal_res'],
                'noches' => calcularNochesEstancia((string) $reserva_actualizada['fec_ent_res'], (string) $reserva_actualizada['fec_sal_res']),
                'metodo_pago' => $metodoPago,
                'monto' => $montoCobrado,
            ];
        }

        if ($factura !== null) {
            $folioFactura = (string) $factura['folio'];
            $totalFactura = (float) $factura['monto'];
            $codReservaFactura = (int) $factura['cod_reserva'];
            $detalleFactura = json_encode($factura, JSON_UNESCAPED_UNICODE);
            $stmtFactura = $conexion->prepare(
                "INSERT INTO factura (tot_fac, est_fac, cod_res_fac, folio, tipo_fac, metodo_pago_fac, detalle_fac)
                 VALUES (?, 'Pagada', ?, ?, 'alojamiento', ?, ?)"
            );
            $stmtFactura->bind_param('disss', $totalFactura, $codReservaFactura, $folioFactura, $metodoPago, $detalleFactura);
            $stmtFactura->execute();
            $stmtFactura->close();
        }

        $conexion->commit();

        Logger::registrarLog('INFO', $accion === 'cobrar' ? 'Pago de reserva registrado y confirmado' : 'Reserva actualizada con éxito', [
            'id_usuario' => $idUsuarioLog,
            'cod_res' => $cod_res,
            'nuevo_estado' => $estadoFinal,
            'habitacion_asignada' => $hab_final,
            'metodo_pago' => $accion === 'cobrar' ? $metodoPago : null,
            'monto_cobrado' => $accion === 'cobrar' ? $montoCobrado : null,
        ]);

        echo json_encode([
            'status' => 'exito',
            'mensaje' => $accion === 'cobrar' ? 'Pago registrado y reserva confirmada.' : 'Reserva actualizada correctamente.',
            'reserva' => [
                'cod_res' => (int) $reserva_actualizada['cod_res'],
                'nom_usu' => $reserva_actualizada['nom_usu'],
                'fec_ent_res' => $reserva_actualizada['fec_ent_res'],
                'fec_sal_res' => $reserva_actualizada['fec_sal_res'],
                'est_res' => $reserva_actualizada['est_res'],
                'not_res' => $reserva_actualizada['not_res'] ?? '',
                'cod_hab_det' => $reserva_actualizada['cod_hab_det'],
                'habitaciones' => $habitacionesActualizadas,
                'habitacion' => [
                    'num_hab' => $reserva_actualizada['num_hab'],
                    'tipo_hab' => $reserva_actualizada['tipo_hab'],
                ],
                'pago' => $accion === 'cobrar' ? [
                    'monto' => $montoCobrado,
                    'metodo' => $metodoPago,
                    'estado' => 'Aprobado',
                ] : null,
                'factura' => $factura,
            ],
        ]);
        exit();
    } catch (Throwable $e) {
        if ($transaccionIniciada) {
            try {
                $conexion->rollback();
            } catch (Throwable $rollbackError) {
            }
        }

        Logger::registrarLog('ERROR', 'Fallo al actualizar la reserva en base de datos', [
            'id_usuario' => $idUsuarioLog,
            'cod_res' => $_POST['cod_res'] ?? null,
            'error_excepcion' => $e->getMessage(),
            'error_db' => $conexion->error
        ]);

        $mensajes = [
            'datos_invalidos' => 'Los datos enviados para la reserva no son válidos.',
            'reserva_no_encontrada' => 'No se encontró la reserva seleccionada.',
            'reserva_con_cobros' => 'No se puede cancelar una reserva que ya tiene cobros registrados.',
            'reserva_cancelada' => 'No se puede cobrar una reserva cancelada.',
            'metodo_pago_invalido' => 'Selecciona un método de pago válido.',
            'cobro_en_modal' => 'Los cobros se hacen desde el modal de la reserva (Reservas > Editar).',
            'estado_invalido' => 'Selecciona un estado válido.',
            'no_show_estado_invalido' => 'Solo puedes marcar como No-show una reserva pendiente o confirmada.',
            'no_show_antes_del_checkin' => 'No puedes marcar como No-show antes de la fecha y hora de check-in.',
            'habitacion_invalida' => 'La habitación indicada no es válida.',
            'habitacion_no_disponible' => 'La habitación no está disponible para las fechas de esta reserva.',
            'habitacion_no_existe' => 'La habitación indicada no es válida.',
            'habitacion_reservada' => 'La habitación ya está reservada para estas fechas.',
            'pago_no_confirmado' => 'No se puede confirmar la reserva sin un pago aprobado.',
            'sin_saldo_pendiente' => 'La reserva no tiene un saldo pendiente por cobrar.',
        ];
        $razon = $e->getMessage();
        http_response_code(isset($mensajes[$razon]) ? 422 : 400);
        echo json_encode([
            'status' => 'error',
            'mensaje' => $mensajes[$razon] ?? 'No se pudo actualizar la reserva.',
        ], JSON_UNESCAPED_UNICODE);
        exit();
    }
}

Logger::registrarLog('WARN', 'Intento de acceso por método no permitido al módulo de editar reservas', [
    'id_usuario' => $idUsuarioLog,
    'metodo' => $_SERVER['REQUEST_METHOD']
]);

http_response_code(405);
echo json_encode(['status' => 'error', 'mensaje' => 'Metodo no permitido']);