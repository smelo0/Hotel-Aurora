<?php
require_once __DIR__ . '/../includes/sesion_seguridad.php';
require_once __DIR__ . '/../configuracion/conexion.php';
require_once __DIR__ . '/../configuracion/permiso.php';
require_once __DIR__ . '/../src/Billing/BillingRegistrar.php';
require_once __DIR__ . '/../src/Usuario/PortalRepository.php';
require_once __DIR__ . '/../src/Experiencia/ExperienceSchedule.php';
require_once __DIR__ . '/../src/Database/AdminReservationHistoryMigrator.php';
require_once __DIR__ . '/../src/Admin/AdminReservationHistoryRepository.php';
\App\Billing\BillingRegistrar::asegurarEsquema($conexion);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');

function responder_experiencias($status, $mensaje, $datos = []) {
    http_response_code($status);
    echo json_encode(array_merge(['status' => $status < 300 ? 'exito' : 'error', 'mensaje' => $mensaje], $datos), JSON_UNESCAPED_UNICODE);
    exit;
}

function registrar_evento_historial_experiencia(mysqli $conexion, int $idSolicitud, ?int $actorId, string $descripcion): void
{
    try {
        $stmt = $conexion->prepare('SELECT cod_res_agenda FROM agenda_actividad WHERE id_agenda = ?');
        $stmt->bind_param('i', $idSolicitud);
        $stmt->execute();
        $stmt->bind_result($codReserva);
        $stmt->fetch();
        $stmt->close();
        if ((int) $codReserva > 0) {
            \App\Admin\AdminReservationHistoryRepository::registrarEventoOpcional(
                $conexion,
                (int) $codReserva,
                'experiencia',
                $descripcion,
                $actorId,
                $idSolicitud
            );
        }
    } catch (Throwable $error) {
        error_log('No se pudo asociar el movimiento de experiencia al historial de la reserva: ' . $error->getMessage());
    }
}

$metodo = $_SERVER['REQUEST_METHOD'];
$accion = $_GET['accion'] ?? $_POST['accion'] ?? 'listar';

if ($metodo === 'POST' && $accion === 'cancelar_solicitud') {
    $ventanaCancelacion = \App\Cancelacion\PoliticaCancelacion::VENTANA_MINUTOS;
    $idUsuario = (int) ($_SESSION['user_auth']['id_usuario'] ?? 0);
    $rolUsuario = (int) ($_SESSION['user_auth']['rol_usuario'] ?? 0);
    $esAdministrador = usuario_tiene_permiso($conexion, 'experiencias.gestionar');
    if (!$esAdministrador && ($idUsuario < 1 || $rolUsuario !== 6)) {
        responder_experiencias(401, 'Inicia sesión con una cuenta autorizada para cancelar una solicitud');
    }

    exigir_csrf();
    $idSolicitud = filter_var($_POST['id_agenda'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    if (!$idSolicitud) {
        responder_experiencias(422, 'La solicitud que quieres cancelar no es válida');
    }

    $sqlCancelar = "UPDATE agenda_actividad
                    SET estado_agenda = 'Cancelada'
                    WHERE id_agenda = ?
                      AND COALESCE(estado_agenda, 'Pendiente') <> 'Cancelada'
                      AND COALESCE(estado_pago_experiencia, 'Pendiente') <> 'Pagada'
                      AND TIMESTAMP(fecha_agenda, hora_agenda) > NOW()";
    if (!$esAdministrador) {
        $sqlCancelar .= ' AND id_usu_agenda = ? AND creado_en >= DATE_SUB(NOW(), INTERVAL ' . $ventanaCancelacion . ' MINUTE)';
    }
    $stmt = $conexion->prepare($sqlCancelar);
    if ($esAdministrador) {
        $stmt->bind_param('i', $idSolicitud);
    } else {
        $stmt->bind_param('ii', $idSolicitud, $idUsuario);
    }
    $stmt->execute();
    $cancelada = $stmt->affected_rows === 1;
    $stmt->close();

    if (!$cancelada) {
        $mensaje = $esAdministrador
            ? 'No se encontró una solicitud futura que todavía pueda cancelarse o ya fue cobrada'
            : 'Solo puedes cancelar la experiencia durante los primeros ' . $ventanaCancelacion . ' minutos, antes de que comience y si aún no fue cobrada';
        responder_experiencias(404, $mensaje);
    }
    $idActorExperiencia = (int) ($_SESSION['emp_auth']['id_usuario'] ?? $_SESSION['user_auth']['id_usuario'] ?? 0);
    registrar_evento_historial_experiencia(
        $conexion,
        (int) $idSolicitud,
        $idActorExperiencia > 0 ? $idActorExperiencia : null,
        'Experiencia cancelada.'
    );
    responder_experiencias(200, 'La experiencia fue cancelada correctamente');
}

if ($metodo === 'POST' && $accion === 'actualizar_pago_experiencia') {
    if (!usuario_tiene_permiso($conexion, 'finanzas.ver') || !usuario_tiene_permiso($conexion, 'experiencias.gestionar')) {
        responder_experiencias(403, 'No tienes permiso para actualizar pagos de experiencias');
    }

    exigir_csrf();
    $idSolicitud = filter_var($_POST['id_agenda'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $estadoPago = $_POST['estado_pago'] ?? null;
    if (!$idSolicitud || !is_string($estadoPago) || !in_array($estadoPago, ['Pendiente', 'Cancelada'], true)) {
        responder_experiencias(422, 'El estado de pago de la experiencia no es válido');
    }

    $sqlPago = "UPDATE agenda_actividad
                SET estado_pago_experiencia = ?,
                    fecha_pago_experiencia = NULL,
                    metodo_pago_experiencia = NULL
                WHERE id_agenda = ? AND estado_pago_experiencia <> 'Pagada'";
    $stmtPago = $conexion->prepare($sqlPago);
    $stmtPago->bind_param('si', $estadoPago, $idSolicitud);
    $stmtPago->execute();
    $actualizado = $stmtPago->affected_rows === 1;
    $stmtPago->close();
    if ($actualizado) {
        $idActorExperiencia = (int) ($_SESSION['emp_auth']['id_usuario'] ?? $_SESSION['user_auth']['id_usuario'] ?? 0);
        registrar_evento_historial_experiencia(
            $conexion,
            (int) $idSolicitud,
            $idActorExperiencia > 0 ? $idActorExperiencia : null,
            'Estado de pago de la experiencia actualizado a ' . $estadoPago . '.'
        );
    }
    if (!$actualizado) {
        $stmtExiste = $conexion->prepare(
            'SELECT monto_experiencia, estado_agenda, estado_pago_experiencia
             FROM agenda_actividad WHERE id_agenda = ?'
        );
        $stmtExiste->bind_param('i', $idSolicitud);
        $stmtExiste->execute();
        $solicitudExistente = $stmtExiste->get_result()->fetch_assoc();
        $stmtExiste->close();
        if (!$solicitudExistente) {
            responder_experiencias(404, 'No se encontró la experiencia');
        }
        if ($solicitudExistente['estado_pago_experiencia'] === 'Pagada') {
            responder_experiencias(409, 'El pago ya fue cobrado y no se puede cambiar desde este control');
        } elseif ($solicitudExistente['estado_pago_experiencia'] !== $estadoPago) {
            responder_experiencias(409, 'El estado de pago cambió. Actualiza Finanzas e inténtalo nuevamente');
        }
    }
    responder_experiencias(200, 'Estado de pago actualizado', ['estado_pago' => $estadoPago]);
}

if ($metodo === 'POST' && $accion === 'cobrar_experiencia') {
    // Los cobros se registran únicamente desde el modal de la reserva (controladores/cuenta_reserva.php).
    responder_experiencias(409, 'Los cobros se hacen desde el modal de la reserva (Reservas > Editar).');

    if (!usuario_tiene_permiso($conexion, 'finanzas.ver') || !usuario_tiene_permiso($conexion, 'experiencias.gestionar')) {
        responder_experiencias(403, 'No tienes permiso para cobrar experiencias');
    }

    exigir_csrf();
    $idSolicitud = filter_var($_POST['id_agenda'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $metodoPago = $_POST['metodo_pago'] ?? null;
    if (!$idSolicitud || !is_string($metodoPago) || !in_array($metodoPago, ['Efectivo', 'Tarjeta', 'Transferencia'], true)) {
        responder_experiencias(422, 'Selecciona una experiencia y un método de pago válido');
    }

    $transaccionIniciada = false;
    try {
        $conexion->begin_transaction();
        $transaccionIniciada = true;
        $stmtCobro = $conexion->prepare(
            "SELECT id_agenda, cod_res_agenda, actividad, selecciones_personas_json, fecha_agenda, hora_agenda,
                    nombre_contacto, correo_contacto, estado_agenda, estado_pago_experiencia,
                    monto_experiencia, precios_personas_json,
                    COALESCE(NULLIF(u.nom_usu, ''), a.nombre_contacto) AS nombre_cliente,
                    COALESCE(NULLIF(u.corr_usu, ''), a.correo_contacto) AS correo_cliente
             FROM agenda_actividad a
             LEFT JOIN usuario u ON u.id_usu = a.id_usu_agenda
             WHERE a.id_agenda = ?
             FOR UPDATE"
        );
        $stmtCobro->bind_param('i', $idSolicitud);
        $stmtCobro->execute();
        $experienciaCobro = $stmtCobro->get_result()->fetch_assoc();
        $stmtCobro->close();
        if (!$experienciaCobro) {
            throw new RuntimeException('experiencia_no_encontrada');
        }
        if (($experienciaCobro['estado_pago_experiencia'] ?? 'Pendiente') !== 'Pendiente') {
            throw new RuntimeException('pago_no_pendiente');
        }
        if (($experienciaCobro['estado_agenda'] ?? '') === 'Cancelada') {
            throw new RuntimeException('experiencia_cancelada');
        }
        if ($experienciaCobro['monto_experiencia'] === null || (float) $experienciaCobro['monto_experiencia'] <= 0) {
            throw new RuntimeException('precio_no_cobrable');
        }

        $stmtGuardarCobro = $conexion->prepare(
            "UPDATE agenda_actividad
             SET estado_pago_experiencia = 'Pagada',
                 fecha_pago_experiencia = CURRENT_TIMESTAMP,
                 metodo_pago_experiencia = ?
             WHERE id_agenda = ? AND estado_pago_experiencia = 'Pendiente'"
        );
        $stmtGuardarCobro->bind_param('si', $metodoPago, $idSolicitud);
        $stmtGuardarCobro->execute();
        if ($stmtGuardarCobro->affected_rows !== 1) {
            $stmtGuardarCobro->close();
            throw new RuntimeException('pago_no_pendiente');
        }
        $stmtGuardarCobro->close();
        // El cobro también queda en la tabla `pagos` (solo si la experiencia está ligada a una reserva).
        \App\Billing\BillingRegistrar::registrarPago(
            $conexion,
            $experienciaCobro['cod_res_agenda'] === null ? null : (int) $experienciaCobro['cod_res_agenda'],
            (float) $experienciaCobro['monto_experiencia'],
            $metodoPago,
            'EXP-' . $idSolicitud,
            'experiencia'
        );
        $idActorExperiencia = (int) ($_SESSION['emp_auth']['id_usuario'] ?? $_SESSION['user_auth']['id_usuario'] ?? 0);
        if ((int) ($experienciaCobro['cod_res_agenda'] ?? 0) > 0) {
            \App\Admin\AdminReservationHistoryRepository::registrarEventoOpcional(
                $conexion,
                (int) $experienciaCobro['cod_res_agenda'],
                'experiencia',
                'Experiencia cobrada.',
                $idActorExperiencia > 0 ? $idActorExperiencia : null,
                (int) $idSolicitud
            );
        }
        $conexion->commit();
        $transaccionIniciada = false;

        $opcionesSeleccionadas = json_decode((string) ($experienciaCobro['selecciones_personas_json'] ?? ''), true);
        $preciosPorPersona = json_decode((string) ($experienciaCobro['precios_personas_json'] ?? ''), true);
        $detalleOpciones = [];
        if (is_array($opcionesSeleccionadas)) {
            foreach ($opcionesSeleccionadas as $indice => $opcion) {
                $precioPersona = is_array($preciosPorPersona) ? ($preciosPorPersona[$indice] ?? null) : null;
                $detalleOpciones[] = [
                    'opcion' => (string) $opcion,
                    'monto' => $precioPersona === null ? null : (float) $precioPersona,
                ];
            }
        }
        $factura = [
            'tipo' => 'experiencia',
            'folio' => 'FAC-EXP-' . (int) $experienciaCobro['id_agenda'],
            'fecha' => date('Y-m-d H:i:s'),
            'huesped' => (string) $experienciaCobro['nombre_cliente'],
            'correo' => (string) $experienciaCobro['correo_cliente'],
            'cod_reserva' => $experienciaCobro['cod_res_agenda'] === null ? null : (int) $experienciaCobro['cod_res_agenda'],
            'experiencia' => (string) $experienciaCobro['actividad'],
            'opciones' => $detalleOpciones,
            'fecha_experiencia' => (string) $experienciaCobro['fecha_agenda'],
            'hora_experiencia' => (string) $experienciaCobro['hora_agenda'],
            'metodo_pago' => $metodoPago,
            'monto' => (float) $experienciaCobro['monto_experiencia'],
        ];
        \App\Billing\BillingRegistrar::registrarFactura(
            $conexion,
            $factura['folio'],
            'experiencia',
            $factura['cod_reserva'],
            (float) $factura['monto'],
            $metodoPago,
            $factura
        );
        responder_experiencias(200, 'Cobro registrado correctamente', ['factura' => $factura]);
    } catch (Throwable $error) {
        if ($transaccionIniciada) {
            $conexion->rollback();
        }
        if ($error instanceof RuntimeException && in_array($error->getMessage(), [
            'experiencia_no_encontrada',
            'pago_no_pendiente',
            'experiencia_cancelada',
            'precio_no_cobrable',
        ], true)) {
            $mensaje = match ($error->getMessage()) {
                'experiencia_no_encontrada' => 'No se encontró la experiencia',
                'pago_no_pendiente' => 'Esta experiencia ya no tiene un pago pendiente',
                'experiencia_cancelada' => 'No se puede cobrar una experiencia cancelada',
                'precio_no_cobrable' => 'La experiencia no tiene un precio válido para cobrar',
            };
            $codigo = $error->getMessage() === 'experiencia_no_encontrada' ? 404 : 422;
            responder_experiencias($codigo, $mensaje);
        }
        error_log('Error al cobrar experiencia: ' . $error->getMessage());
        responder_experiencias(500, 'No se pudo registrar el cobro de la experiencia');
    }
}

if (!usuario_tiene_permiso($conexion, 'experiencias.ver')) {
    responder_experiencias(403, 'No tienes permiso para consultar las experiencias');
}

// Si la base de datos viene de una exportación antigua le faltan columnas de experiencias: sin ellas el historial
// salía vacío sin avisar. Se corrige una sola vez con el mismo migrador de database/migrate-experiences.php.
try {
    $migradorExperiencias = new \App\Database\ExperienceSchemaMigrator($conexion);
    if ($migradorExperiencias->requiereMigracion()) {
        $migradorExperiencias->migrate();
    }
} catch (Throwable $error) {
    error_log('No se pudo actualizar la estructura de experiencias: ' . $error->getMessage());
}

if ($metodo === 'GET' && $accion === 'listar') {
    $puedeGestionar = usuario_tiene_permiso($conexion, 'experiencias.gestionar');
    $experienceRepository = new \App\Experiencia\ExperienceRepository();
    $historial = [];
    $huespedesRecepcion = [];
    if ($puedeGestionar) {
        $historial = $experienceRepository->obtenerHistorial($conexion);
        $statementHuespedes = $conexion->prepare(
            "SELECT u.id_usu, u.nom_usu, u.corr_usu,
                    r.cod_res, DATE(r.fec_ent_res) AS fecha_inicio, DATE(r.fec_sal_res) AS fecha_fin
             FROM usuario u
             LEFT JOIN reservas r
               ON r.id_usu_res = u.id_usu
              AND LOWER(TRIM(COALESCE(r.est_res, ''))) IN ('pendiente', 'confirmada', 'en casa')
              AND DATE(r.fec_sal_res) > CURDATE()
             WHERE u.cod_rol_usu = 6
               AND u.est_usu = 1
             ORDER BY u.nom_usu ASC, r.fec_ent_res ASC"
        );
        if (!$statementHuespedes) {
            error_log('No se pudo preparar la lista de huéspedes para solicitudes de experiencias en recepción.');
            responder_experiencias(500, 'No se pudieron cargar los huéspedes para recepción');
        }
        if (!$statementHuespedes->execute()) {
            error_log('No se pudo consultar la lista de huéspedes para solicitudes de experiencias en recepción.');
            $statementHuespedes->close();
            responder_experiencias(500, 'No se pudieron cargar los huéspedes para recepción');
        }
        $resultHuespedes = $statementHuespedes->get_result();
        while ($huesped = $resultHuespedes->fetch_assoc()) {
            $userId = (int) $huesped['id_usu'];
            if (!isset($huespedesRecepcion[$userId])) {
                $huespedesRecepcion[$userId] = [
                    'id' => $userId,
                    'nombre' => (string) $huesped['nom_usu'],
                    'correo' => (string) $huesped['corr_usu'],
                    'estancias' => [],
                ];
            }
            if ($huesped['cod_res'] !== null) {
                $huespedesRecepcion[$userId]['estancias'][] = [
                    'reserva_id' => (int) $huesped['cod_res'],
                    'inicio' => (string) $huesped['fecha_inicio'],
                    'fin' => (string) $huesped['fecha_fin'],
                ];
            }
        }
        $statementHuespedes->close();
        $huespedesRecepcion = array_values($huespedesRecepcion);
    }
    responder_experiencias(200, 'Experiencias cargadas', [
        'experiencias' => $experienceRepository->obtenerExperiencias($conexion),
        'historial' => $historial,
        'puede_gestionar' => $puedeGestionar,
        'huespedes_recepcion' => $huespedesRecepcion,
    ]);
}

if ($metodo !== 'POST') {
    responder_experiencias(405, 'Método no permitido');
}

exigir_csrf();

if (!usuario_tiene_permiso($conexion, 'experiencias.gestionar')) {
    responder_experiencias(403, 'No tienes permiso para gestionar las experiencias');
}

if ($accion === 'solicitar_recepcion') {
    $userId = filter_var($_POST['id_usuario'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $reservationRaw = $_POST['cod_res_agenda'] ?? '0';
    $reservationId = filter_var($reservationRaw, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0]]);
    $experienceId = filter_var($_POST['id_experiencia'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $participantsRaw = $_POST['participantes'] ?? null;
    $date = trim((string) ($_POST['fecha'] ?? ''));
    $time = trim((string) ($_POST['hora'] ?? ''));
    $participants = is_string($participantsRaw) ? json_decode($participantsRaw, true) : null;
    $dateValue = DateTimeImmutable::createFromFormat('!Y-m-d', $date, new DateTimeZone('America/Bogota'));
    $today = (new DateTimeImmutable('today', new DateTimeZone('America/Bogota')))->format('Y-m-d');
    if (
        $userId === false || $reservationId === false || $experienceId === false
        || !is_array($participants) || !array_is_list($participants)
        || count($participants) < 1 || count($participants) > 20
        || $dateValue === false || $dateValue->format('Y-m-d') !== $date || $date < $today
        || !preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/', $time)
    ) {
        responder_experiencias(422, 'Completa correctamente huésped, experiencia, personas, fecha y hora.');
    }

    $portalRepository = new \App\Usuario\PortalRepository();
    $transaccionIniciada = false;
    try {
        $conexion->begin_transaction();
        $transaccionIniciada = true;
        $reservationFound = null;
        $statementGuest = $conexion->prepare(
            'SELECT id_usu FROM usuario WHERE id_usu = ? AND cod_rol_usu = 6 AND est_usu = 1 LIMIT 1 FOR UPDATE'
        );
        $statementGuest->bind_param('i', $userId);
        $statementGuest->execute();
        $guestFound = $statementGuest->get_result()->fetch_assoc();
        $statementGuest->close();
        if (!$guestFound) {
            throw new RuntimeException('huesped_no_valido');
        }
        if ($reservationId > 0) {
            $statementEstancia = $conexion->prepare(
                "SELECT r.cod_res
                 FROM reservas r
                 INNER JOIN usuario u ON u.id_usu = r.id_usu_res
                 WHERE r.cod_res = ?
                   AND r.id_usu_res = ?
                   AND u.cod_rol_usu = 6
                   AND u.est_usu = 1
                   AND LOWER(TRIM(COALESCE(r.est_res, ''))) IN ('pendiente', 'confirmada', 'en casa')
                   AND DATE(r.fec_ent_res) <= ?
                   AND DATE(r.fec_sal_res) > ?
                 LIMIT 1
                 FOR UPDATE"
            );
            $statementEstancia->bind_param('iiss', $reservationId, $userId, $date, $date);
            $statementEstancia->execute();
            $reservationFound = $statementEstancia->get_result()->fetch_assoc();
            $statementEstancia->close();
            if (!$reservationFound) {
                throw new RuntimeException('estancia_no_valida');
            }
        }

        $contact = $portalRepository->fetchGuestContact($conexion, $userId);
        $name = trim((string) ($contact['nom_usu'] ?? ''));
        $email = trim((string) ($contact['corr_usu'] ?? ''));
        if ($name === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            throw new RuntimeException('contacto_no_valido');
        }
        $experience = $portalRepository->fetchExperienceForActivity($conexion, $experienceId);
        if (!$experience) {
            throw new RuntimeException('experiencia_no_disponible');
        }

        $options = [
            1 => trim((string) $experience['opcion_1']),
            2 => trim((string) $experience['opcion_2']),
            3 => trim((string) $experience['opcion_3']),
        ];
        $prices = [
            $experience['precio_opcion_1'] === null ? null : (string) $experience['precio_opcion_1'],
            $experience['precio_opcion_2'] === null ? null : (string) $experience['precio_opcion_2'],
            $experience['precio_opcion_3'] === null ? null : (string) $experience['precio_opcion_3'],
        ];
        $selections = [];
        $optionIndexes = [];
        $pricesPerPerson = [];
        $total = 0.0;
        $totalKnown = true;
        foreach ($participants as $selection) {
            if (!is_string($selection) || !in_array($selection, array_filter($options, static fn(string $option): bool => $option !== ''), true)) {
                throw new RuntimeException('opcion_no_valida');
            }
            $index = array_search($selection, $options, true);
            $selections[] = $selection;
            $optionIndexes[] = (int) $index;
            $price = $prices[$index - 1];
            $pricesPerPerson[] = $price;
            if ($price === null) {
                $totalKnown = false;
            } else {
                $total += (float) $price;
            }
        }
        $scheduleSource = json_decode((string) ($experience['horarios_json'] ?? ''), true);
        $schedule = is_array($scheduleSource)
            ? \App\Experiencia\ExperienceSchedule::normalizar($scheduleSource, array_values($options))
            : [];
        $minute = (int) substr($time, 0, 2) * 60 + (int) substr($time, 3, 2);
        foreach (array_unique($optionIndexes) as $optionIndex) {
            $ranges = $schedule[(string) $optionIndex][$date] ?? [];
            $available = false;
            foreach ($ranges as $range) {
                $start = (int) substr($range['inicio'], 0, 2) * 60 + (int) substr($range['inicio'], 3, 2);
                $end = (int) substr($range['fin'], 0, 2) * 60 + (int) substr($range['fin'], 3, 2);
                if ($minute >= $start && $minute < $end && ($minute - $start) % 30 === 0) {
                    $available = true;
                    break;
                }
            }
            if (!$available) {
                throw new RuntimeException('horario_no_disponible');
            }
        }
        if ($date === $today && $time <= (new DateTimeImmutable('now', new DateTimeZone('America/Bogota')))->format('H:i')) {
            throw new RuntimeException('horario_no_disponible');
        }

        $selectionsJson = json_encode($selections, JSON_UNESCAPED_UNICODE);
        $pricesJson = json_encode($pricesPerPerson, JSON_UNESCAPED_UNICODE);
        if ($selectionsJson === false || $pricesJson === false) {
            throw new RuntimeException('datos_no_validos');
        }
        $amount = $totalKnown ? number_format($total, 2, '.', '') : null;
        $inserted = $portalRepository->insertReceptionScheduledActivity(
            $conexion,
            (string) $experience['nombre'],
            count($selections) . ' personas',
            $selectionsJson,
            $date,
            $time,
            $name,
            $email,
            $userId,
            $amount,
            $pricesJson,
            $reservationFound === null ? null : (int) $reservationFound['cod_res']
        );
        if (!$inserted) {
            throw new RuntimeException('estancia_no_valida');
        }
        $conexion->commit();
        $transaccionIniciada = false;
        responder_experiencias(201, 'Solicitud registrada para el huésped desde recepción.');
    } catch (Throwable $error) {
        if ($transaccionIniciada) {
            $conexion->rollback();
        }
        if ($error instanceof RuntimeException) {
            $errors = [
                'estancia_no_valida' => [403, 'La fecha debe estar dentro de la estancia vigente o futura del huésped.'],
                'huesped_no_valido' => [422, 'Selecciona un huésped activo de la lista.'],
                'contacto_no_valido' => [422, 'El huésped debe tener nombre y correo válidos en su cuenta.'],
                'experiencia_no_disponible' => [422, 'La experiencia seleccionada ya no está disponible.'],
                'opcion_no_valida' => [422, 'Elige una opción válida para cada persona.'],
                'horario_no_disponible' => [422, 'La fecha u hora no coincide con los horarios publicados para todas las opciones.'],
                'datos_no_validos' => [422, 'No se pudieron procesar las opciones seleccionadas.'],
            ];
            if (isset($errors[$error->getMessage()])) {
                responder_experiencias($errors[$error->getMessage()][0], $errors[$error->getMessage()][1]);
            }
        }
        error_log('No se pudo registrar una experiencia desde recepción: ' . $error->getMessage());
        responder_experiencias(500, 'No se pudo registrar la solicitud de experiencia.');
    }
}

if ($accion === 'guardar') {
    $zonaHorariaHotel = new DateTimeZone('America/Bogota');
    $fechaHoy = (new DateTimeImmutable('now', $zonaHorariaHotel))->format('Y-m-d');
    $idDato = $_POST['id'] ?? '';
    if (!is_string($idDato)) {
        responder_experiencias(422, 'Experiencia no válida');
    }
    $idOriginal = $idDato;
    $id = $idOriginal === '' ? null : filter_var($idOriginal, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    if ($idOriginal !== '' && !$id) {
        responder_experiencias(422, 'Experiencia no válida');
    }
    foreach (['categoria', 'nombre', 'descripcion'] as $campo) {
        if (!isset($_POST[$campo]) || !is_string($_POST[$campo])) {
            responder_experiencias(422, 'Completa todos los campos de la experiencia');
        }
    }
    $categoria = trim($_POST['categoria']);
    $nombre = trim($_POST['nombre']);
    $descripcion = trim($_POST['descripcion']);
    $opciones = [];
    $precios = [];
    foreach ([1, 2, 3] as $indice) {
        $opcion = $_POST['opcion_' . $indice] ?? '';
        $precio = $_POST['precio_opcion_' . $indice] ?? '';
        if (!is_string($opcion) || !is_string($precio)) {
            responder_experiencias(422, 'Revisa las opciones y sus precios');
        }
        $opciones[] = trim($opcion);
        $precio = trim($precio);
        if ($precio !== '' && (!preg_match('/^\d{1,10}$/', $precio) || (float) $precio > 9999999999)) {
            responder_experiencias(422, 'Cada precio debe ser un monto entero válido en pesos colombianos');
        }
        $precios[] = $precio === '' ? null : $precio . '.00';
    }
    $horariosTexto = $_POST['horarios'] ?? null;
    if (!is_string($horariosTexto)) {
        responder_experiencias(422, 'Configura los horarios de la experiencia');
    }
    $horarios = json_decode($horariosTexto, true);

    $horariosExistentes = [];
    if ($id) {
        $stmtHorarios = $conexion->prepare('SELECT horarios_json FROM experiencias WHERE id = ?');
        $stmtHorarios->bind_param('i', $id);
        $stmtHorarios->execute();
        $stmtHorarios->bind_result($horariosExistentesJson);
        if ($stmtHorarios->fetch()) {
            $horariosExistentes = json_decode((string) $horariosExistentesJson, true) ?: [];
        }
        $stmtHorarios->close();
    }

    if ($opciones[0] === '') {
        responder_experiencias(422, 'La opción es obligatoria');
    }
    if ($categoria !== '' && mb_strlen($categoria) > 50) {
        responder_experiencias(422, 'La categoría debe tener máximo 50 caracteres');
    }
    if ($nombre !== '' && mb_strlen($nombre) > 150) {
        responder_experiencias(422, 'El nombre debe tener máximo 150 caracteres');
    }
    if ($descripcion !== '' && mb_strlen($descripcion) > 500) {
        responder_experiencias(422, 'La descripción admite máximo 500 caracteres');
    }
    $opcionesDefinidas = array_filter($opciones, static fn(string $opcion): bool => $opcion !== '');
    foreach ($opciones as $opcion) {
        if ($opcion === '') {
            continue;
        }
        if (mb_strlen($opcion) > 100) {
            responder_experiencias(422, 'Cada opción admite máximo 100 caracteres');
        }
    }
    if (count(array_unique(array_map(static fn(string $opcion): string => mb_strtolower($opcion, 'UTF-8'), $opcionesDefinidas))) !== count($opcionesDefinidas)) {
        responder_experiencias(422, 'Las opciones deben ser diferentes');
    }
    foreach ($precios as $indice => $precio) {
        if ($opciones[$indice] === '') {
            $precios[$indice] = null;
        }
    }

    if (!is_array($horarios) || !isset($horarios['opciones']) || !is_array($horarios['opciones'])) {
        responder_experiencias(422, 'Configura los horarios de la experiencia');
    }
    $exclusionesRecibidas = $horarios['exclusiones'] ?? [];
    if (!is_array($exclusionesRecibidas)) {
        responder_experiencias(422, 'Revisa las fechas eliminadas de la experiencia');
    }
    $horariosValidados = [];
    foreach ([1, 2, 3] as $numeroOpcion) {
        if ($opciones[$numeroOpcion - 1] === '') {
            $horariosValidados[(string) $numeroOpcion] = [];
            continue;
        }
        $fechasOpcion = $horarios['opciones'][(string) $numeroOpcion] ?? $horarios['opciones'][$numeroOpcion] ?? null;
        if ($fechasOpcion === null) {
            $fechasOpcion = [];
        }
        if (!is_array($fechasOpcion)) {
            responder_experiencias(422, 'Revisa las fechas y horarios de la experiencia');
        }
        if (count($fechasOpcion) > 100) {
            responder_experiencias(422, 'Cada opción admite hasta 100 fechas programadas');
        }
        $horariosValidados[(string) $numeroOpcion] = [];
        foreach ($fechasOpcion as $fecha => $franjas) {
            $fecha = (string) $fecha;
            $fechaValidada = DateTimeImmutable::createFromFormat('!Y-m-d', $fecha, $zonaHorariaHotel);
            $horariosExistentesNormalizados = \App\Experiencia\ExperienceSchedule::normalizar($horariosExistentes);
            $fechaPasadaNueva = $fecha < $fechaHoy
                && !isset($horariosExistentesNormalizados[(string) $numeroOpcion][$fecha]);
            if ($fechaValidada === false || $fechaValidada->format('Y-m-d') !== $fecha || $fechaPasadaNueva) {
                responder_experiencias(422, 'Selecciona fechas válidas, desde hoy en adelante');
            }
            $normalizados = \App\Experiencia\ExperienceSchedule::normalizar([(string) $numeroOpcion => [$fecha => $franjas]]);
            $rangos = $normalizados[(string) $numeroOpcion][$fecha] ?? [];
            $formatoValido = is_array($franjas) && (
                isset($franjas['inicio'], $franjas['fin'])
                || (array_is_list($franjas) && $franjas !== [] && (
                    count(array_filter($franjas, 'is_array')) === count($franjas)
                    || count(array_filter($franjas, 'is_string')) === count($franjas)
                ))
            );
            $cantidadFranjasRecibidas = is_array($franjas) && array_is_list($franjas) && isset($franjas[0]) && is_array($franjas[0])
                ? count($franjas)
                : 1;
            if (!$formatoValido || $rangos === [] || count($rangos) !== $cantidadFranjasRecibidas) {
                responder_experiencias(422, 'Define una hora de inicio y una de fin válidas entre 00:00 y 23:59');
            }
            if (count($rangos) > 20) {
                responder_experiencias(422, 'Cada día admite hasta 20 horarios');
            }
            $finAnterior = null;
            foreach ($rangos as $rango) {
                if ($rango['fin'] <= $rango['inicio'] || ($finAnterior !== null && $rango['inicio'] < $finAnterior)) {
                    responder_experiencias(422, 'Los horarios del mismo día no pueden superponerse y deben tener una duración válida');
                }
                $finAnterior = $rango['fin'];
            }
            $horariosValidados[(string) $numeroOpcion][$fecha] = $rangos;
        }
    }
    $exclusionesValidadas = [];
    foreach ([1, 2, 3] as $numeroOpcion) {
        $fechasExcluidas = $exclusionesRecibidas[(string) $numeroOpcion] ?? $exclusionesRecibidas[$numeroOpcion] ?? [];
        if (!is_array($fechasExcluidas) || count($fechasExcluidas) > 100) {
            responder_experiencias(422, 'Revisa las fechas eliminadas de la experiencia');
        }
        $fechasProgramadas = array_keys($horariosValidados[(string) $numeroOpcion]);
        $fechaMinimaProgramada = $fechasProgramadas === [] ? null : min($fechasProgramadas);
        $fechaMaximaProgramada = $fechasProgramadas === [] ? null : max($fechasProgramadas);
        $exclusionesValidadas[(string) $numeroOpcion] = [];
        foreach ($fechasExcluidas as $fechaExcluida) {
            if (!is_string($fechaExcluida)) {
                responder_experiencias(422, 'Revisa las fechas eliminadas de la experiencia');
            }
            $fechaValidada = DateTimeImmutable::createFromFormat('!Y-m-d', $fechaExcluida, $zonaHorariaHotel);
            if ($fechaValidada === false || $fechaValidada->format('Y-m-d') !== $fechaExcluida) {
                responder_experiencias(422, 'Revisa las fechas eliminadas de la experiencia');
            }
            if (
                isset($horariosValidados[(string) $numeroOpcion][$fechaExcluida])
                || $fechaMinimaProgramada === null
                || $fechaMaximaProgramada === null
                || $fechaExcluida <= $fechaMinimaProgramada
                || $fechaExcluida >= $fechaMaximaProgramada
            ) {
                continue;
            }
            $exclusionesValidadas[(string) $numeroOpcion][] = $fechaExcluida;
        }
        $exclusionesValidadas[(string) $numeroOpcion] = array_values(array_unique($exclusionesValidadas[(string) $numeroOpcion]));
        sort($exclusionesValidadas[(string) $numeroOpcion], SORT_STRING);
    }

    $imagenActual = null;
    $quitarImagen = ($_POST['quitar_imagen'] ?? '0') === '1';
    if ($id) {
        $stmtImagen = $conexion->prepare('SELECT imagen FROM experiencias WHERE id = ?');
        $stmtImagen->bind_param('i', $id);
        $stmtImagen->execute();
        $stmtImagen->bind_result($imagenActual);
        if (!$stmtImagen->fetch()) {
            $stmtImagen->close();
            responder_experiencias(404, 'Experiencia no encontrada');
        }
        $stmtImagen->close();
    }

    $imagenNueva = null;
    if (isset($_FILES['imagen']) && $_FILES['imagen']['error'] !== UPLOAD_ERR_NO_FILE) {
        $archivo = $_FILES['imagen'];
        if ($archivo['error'] !== UPLOAD_ERR_OK || $archivo['size'] > 5 * 1024 * 1024) {
            responder_experiencias(422, 'La imagen no se pudo cargar o supera los 5 MB');
        }
        if (!is_uploaded_file($archivo['tmp_name'])) {
            responder_experiencias(422, 'El archivo de imagen no es válido');
        }
        $finfo = new finfo(FILEINFO_MIME_TYPE);
        $mime = $finfo->file($archivo['tmp_name']);
        $extensionesPermitidas = [
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
        ];
        if (!isset($extensionesPermitidas[$mime])) {
            responder_experiencias(422, 'Usa una imagen JPG, PNG o WebP');
        }
        $dimensiones = getimagesize($archivo['tmp_name']);
        if ($dimensiones === false || $dimensiones[0] * $dimensiones[1] > 20000000) {
            responder_experiencias(422, 'La imagen no es válida o tiene dimensiones demasiado grandes');
        }

        $directorio = __DIR__ . '/../assets/uploads/experiencias';
        if (!is_dir($directorio) && !mkdir($directorio, 0750, true) && !is_dir($directorio)) {
            error_log('No se pudo crear el directorio de imágenes de experiencias');
            responder_experiencias(500, 'No se pudo preparar el almacenamiento de imágenes');
        }
        $nombreArchivo = bin2hex(random_bytes(16)) . '.' . $extensionesPermitidas[$mime];
        if (!move_uploaded_file($archivo['tmp_name'], $directorio . '/' . $nombreArchivo)) {
            error_log('No se pudo mover una imagen cargada para una experiencia');
            responder_experiencias(500, 'No se pudo guardar la imagen');
        }
        $imagenNueva = 'assets/uploads/experiencias/' . $nombreArchivo;
    }

    $imagen = $imagenNueva ?? ($quitarImagen ? null : $imagenActual);
    $horariosJson = json_encode(
        ['opciones' => $horariosValidados, 'exclusiones' => $exclusionesValidadas],
        JSON_UNESCAPED_UNICODE
    );
    if ($horariosJson === false) {
        responder_experiencias(500, 'No se pudieron procesar los horarios');
    }
    [$opcionUno, $opcionDos, $opcionTres] = $opciones;
    [$precioOpcionUno, $precioOpcionDos, $precioOpcionTres] = $precios;

    try {
        if ($id) {
            $stmt = $conexion->prepare(
                'UPDATE experiencias
                 SET categoria = ?, nombre = ?, descripcion = ?, imagen = ?, opcion_1 = ?, opcion_2 = ?, opcion_3 = ?,
                     precio_opcion_1 = ?, precio_opcion_2 = ?, precio_opcion_3 = ?, horarios_json = ?
                 WHERE id = ?'
            );
            $stmt->bind_param(
                'sssssssssssi',
                $categoria,
                $nombre,
                $descripcion,
                $imagen,
                $opcionUno,
                $opcionDos,
                $opcionTres,
                $precioOpcionUno,
                $precioOpcionDos,
                $precioOpcionTres,
                $horariosJson,
                $id
            );
            if (!$stmt->execute()) {
                throw new RuntimeException('MySQL rechazó la actualización de la experiencia: ' . $stmt->error);
            }
        } else {
            $stmt = $conexion->prepare(
                'INSERT INTO experiencias (categoria, nombre, descripcion, imagen, opcion_1, opcion_2, opcion_3,
                                           precio_opcion_1, precio_opcion_2, precio_opcion_3, horarios_json)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $stmt->bind_param(
                'sssssssssss',
                $categoria,
                $nombre,
                $descripcion,
                $imagen,
                $opcionUno,
                $opcionDos,
                $opcionTres,
                $precioOpcionUno,
                $precioOpcionDos,
                $precioOpcionTres,
                $horariosJson
            );
            if (!$stmt->execute()) {
                throw new RuntimeException('MySQL rechazó la inserción de la experiencia: ' . $stmt->error);
            }
            $id = $stmt->insert_id;
        }

        if (($imagenNueva !== null || $quitarImagen) && is_string($imagenActual)) {
            $rutaAnterior = realpath(__DIR__ . '/../' . $imagenActual);
            $directorioCarga = realpath(__DIR__ . '/../assets/uploads/experiencias');
            if ($rutaAnterior !== false && $directorioCarga !== false && str_starts_with($rutaAnterior, $directorioCarga . DIRECTORY_SEPARATOR) && is_file($rutaAnterior)) {
                if (!unlink($rutaAnterior)) {
                    error_log('No se pudo eliminar la imagen anterior de una experiencia');
                }
            }
        }

        responder_experiencias(200, 'Experiencia guardada correctamente', ['id' => (int) $id]);
    } catch (Throwable $error) {
        if ($imagenNueva !== null && is_file(__DIR__ . '/../' . $imagenNueva) && !unlink(__DIR__ . '/../' . $imagenNueva)) {
            error_log('No se pudo limpiar una nueva imagen tras fallar la actualización de experiencia');
        }
        error_log('Error al guardar experiencia: ' . $error->getMessage());
        responder_experiencias(500, 'No se pudo guardar la experiencia');
    }
}

if ($accion === 'eliminar') {
    $id = filter_var($_POST['id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    if (!$id) {
        responder_experiencias(422, 'Experiencia no válida');
    }

    $stmtImagen = $conexion->prepare('SELECT imagen FROM experiencias WHERE id = ?');
    $stmtImagen->bind_param('i', $id);
    $stmtImagen->execute();
    $stmtImagen->bind_result($imagenEliminada);
    $encontrada = $stmtImagen->fetch();
    $stmtImagen->close();
    if (!$encontrada) {
        responder_experiencias(404, 'Experiencia no encontrada');
    }

    $stmt = $conexion->prepare('DELETE FROM experiencias WHERE id = ?');
    $stmt->bind_param('i', $id);
    $stmt->execute();
    if ($stmt->affected_rows === 1 && is_string($imagenEliminada)) {
        $rutaImagen = realpath(__DIR__ . '/../' . $imagenEliminada);
        $directorioCarga = realpath(__DIR__ . '/../assets/uploads/experiencias');
        if ($rutaImagen !== false && $directorioCarga !== false && str_starts_with($rutaImagen, $directorioCarga . DIRECTORY_SEPARATOR) && is_file($rutaImagen)) {
            if (!unlink($rutaImagen)) {
                error_log('No se pudo eliminar la imagen de una experiencia eliminada');
            }
        }
    }

    responder_experiencias(
        $stmt->affected_rows === 1 ? 200 : 404,
        $stmt->affected_rows === 1 ? 'Experiencia eliminada correctamente' : 'Experiencia no encontrada'
    );
}

responder_experiencias(400, 'Acción no válida');