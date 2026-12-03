<?php
declare(strict_types=1);

require_once __DIR__ . '/../includes/sesion_seguridad.php';
require_once __DIR__ . '/../configuracion/conexion.php';
require_once __DIR__ . '/../src/Usuario/PortalRepository.php';
require_once __DIR__ . '/../src/Database/AdminReservationHistoryMigrator.php';
require_once __DIR__ . '/../src/Admin/AdminReservationHistoryRepository.php';

mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
header('Content-Type: application/json; charset=utf-8');
$portalRepository = new \App\Usuario\PortalRepository();

if (!function_exists('jsonResponse')) {
    function jsonResponse(int $statusCode, array $payload): never
    {
        http_response_code($statusCode);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($payload, JSON_UNESCAPED_UNICODE);
        exit();
    }
}
$httpMethod = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($httpMethod === 'POST' && ($_POST['accion'] ?? '') === 'cancelar_reserva') {
    $ventanaCancelacion = \App\Cancelacion\PoliticaCancelacion::VENTANA_MINUTOS;
    $idUsuario = (int) ($_SESSION['user_auth']['id_usuario'] ?? 0);
    $rolUsuario = (int) ($_SESSION['user_auth']['rol_usuario'] ?? 0);
    if ($idUsuario < 1 || $rolUsuario !== 6) {
        jsonResponse(401, ['status' => 'error', 'mensaje' => 'Inicia sesión con tu cuenta de huésped para cancelar una reserva.']);
    }
    exigir_csrf();
    \App\Database\AdminReservationHistoryMigrator::ensure($conexion);

    $idReserva = filter_var($_POST['id_reserva'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    if (!$idReserva) {
        jsonResponse(422, ['status' => 'error', 'mensaje' => 'La reserva que quieres cancelar no es válida.']);
    }

    $transaccionIniciada = false;
    try {
        $conexion->begin_transaction();
        $transaccionIniciada = true;
        $statement = $conexion->prepare(
            "UPDATE reservas AS r
             SET est_res = 'Cancelada'
             WHERE r.cod_res = ?
               AND r.id_usu_res = ?
               AND LOWER(TRIM(COALESCE(r.est_res, ''))) IN ('pendiente', 'confirmada')
<<<<<<< HEAD
               AND r.fec_ent_res >= DATE_ADD(NOW(), INTERVAL 24 HOUR) 
=======
               AND r.fec_res >= DATE_SUB(NOW(), INTERVAL " . $ventanaCancelacion . " MINUTE)
               AND r.fec_ent_res > NOW()
>>>>>>> ec30c7dde2a3da272942bf58462db6e250debabf
               AND NOT EXISTS (
                   SELECT 1 FROM pagos pg
                   WHERE pg.cod_res_pago = r.cod_res AND pg.estado_pago = 'Aprobado'
               )
               AND NOT EXISTS (
                   SELECT 1 FROM agenda_actividad a
                   WHERE a.estado_pago_experiencia = 'Pagada'
                     AND (
                         a.cod_res_agenda = r.cod_res
                     )
               )"
        );
        $statement->bind_param('ii', $idReserva, $idUsuario);
        $statement->execute();
        $cancelada = $statement->affected_rows === 1;
        $statement->close();
        if ($cancelada) {
            \App\Admin\AdminReservationHistoryRepository::registrarEvento(
                $conexion,
                (int) $idReserva,
                'reserva',
                'Reserva cancelada desde el portal del huésped.',
                $idUsuario
            );
            $conexion->commit();
            $transaccionIniciada = false;
        } else {
            $conexion->rollback();
            $transaccionIniciada = false;
        }
    } catch (Throwable $error) {
        if ($transaccionIniciada) {
            try {
                $conexion->rollback();
            } catch (Throwable $rollbackError) {
            }
        }
        error_log('Error al cancelar una reserva desde el portal del huésped: ' . $error->getMessage());
        jsonResponse(500, ['status' => 'error', 'mensaje' => 'No fue posible cancelar la reserva. Intenta de nuevo.']);
    }

    if (!$cancelada) {
<<<<<<< HEAD
        jsonResponse(409, ['status' => 'error', 'mensaje' => 'La reserva solo se puede cancelar hasta 24 horas antes del check-in y si aún no registra cobros.']);
=======
        jsonResponse(409, ['status' => 'error', 'mensaje' => 'La reserva solo se puede cancelar durante los primeros ' . $ventanaCancelacion . ' minutos, antes del check-in y si aún no registra cobros.']);
>>>>>>> ec30c7dde2a3da272942bf58462db6e250debabf
    }
    jsonResponse(200, ['status' => 'exito', 'mensaje' => 'La reserva fue cancelada correctamente.']);
}

if ($httpMethod === 'POST' && ($_POST['accion'] ?? '') === 'agendar_actividad') {
    header('Content-Type: application/json; charset=utf-8');

    $idUsuario = (int) ($_SESSION['user_auth']['id_usuario'] ?? 0);
    $rolUsuario = (int) ($_SESSION['user_auth']['rol_usuario'] ?? 0);
    if ($idUsuario < 1 || $rolUsuario !== 6) {
        jsonResponse(401, ['status' => 'error', 'mensaje' => 'Inicia sesión con una cuenta de huésped para programar una experiencia.']);
    }
    exigir_csrf();
    $experienciaIdRaw = $_POST['experiencia_id'] ?? null;
    $participantesRaw = $_POST['participantes'] ?? null;
    $cantidadPersonasRaw = $_POST['cantidad_personas'] ?? null;
    $fechaRaw = $_POST['fecha'] ?? null;
    $horaRaw = $_POST['hora'] ?? null;
    $reservationRaw = $_POST['id_reserva'] ?? null;

    if (($experienciaIdRaw !== null && !is_string($experienciaIdRaw))
        || !is_string($participantesRaw)
        || !is_string($cantidadPersonasRaw)
        || !is_string($reservationRaw)
        || ($fechaRaw !== null && !is_string($fechaRaw))
        || ($horaRaw !== null && !is_string($horaRaw))) {
        jsonResponse(422, ['status' => 'error', 'mensaje' => 'Completa correctamente todos los campos de la experiencia.']);
    }

    $experienciaId = filter_var((string) $experienciaIdRaw, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $cantidadPersonas = filter_var($cantidadPersonasRaw, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 20]]);
    $reservationId = filter_var($reservationRaw, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $participantes = json_decode($participantesRaw, true);
    $fecha = trim((string) ($fechaRaw ?? ''));
    $hora = trim((string) ($horaRaw ?? ''));

    if (!$experienciaId || !$reservationId || !$cantidadPersonas || !is_array($participantes) || !array_is_list($participantes)
        || count($participantes) !== $cantidadPersonas) {
        jsonResponse(422, ['status' => 'error', 'mensaje' => 'Completa correctamente todos los campos de la experiencia.']);
    }

    $zonaHorariaHotel = new DateTimeZone('America/Bogota');
    $ahoraHotel = new DateTimeImmutable('now', $zonaHorariaHotel);
    $hoyHotel = $ahoraHotel->format('Y-m-d');
    $fechaValidada = DateTimeImmutable::createFromFormat('!Y-m-d', $fecha, $zonaHorariaHotel);
    if ($fechaValidada === false || $fechaValidada->format('Y-m-d') !== $fecha || $fecha < $hoyHotel) {
        jsonResponse(422, ['status' => 'error', 'mensaje' => 'Completa correctamente todos los campos de la experiencia.']);
    }
    if (!preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d$/', $hora)) {
        jsonResponse(422, ['status' => 'error', 'mensaje' => 'Completa correctamente todos los campos de la experiencia.']);
    }

    try {
        $contacto = $portalRepository->fetchGuestContact($conexion, $idUsuario);
    } catch (Throwable $error) {
        error_log('Error al consultar los datos de la cuenta para programar una experiencia: ' . $error->getMessage());
        jsonResponse(500, ['status' => 'error', 'mensaje' => 'No fue posible validar los datos de tu cuenta.']);
    }
    $nombre = trim((string) ($contacto['nom_usu'] ?? ''));
    $correo = trim((string) ($contacto['corr_usu'] ?? ''));
    if ($nombre === '' || mb_strlen($nombre) > 140 || mb_strlen($correo) > 140 || !filter_var($correo, FILTER_VALIDATE_EMAIL)) {
        jsonResponse(422, ['status' => 'error', 'mensaje' => 'Actualiza el nombre y correo de tu cuenta antes de programar una experiencia.']);
    }

    try {
        $reservasExperiencia = $portalRepository->fetchReservationStays($conexion, $idUsuario);
    } catch (Throwable $error) {
        error_log('Error al validar la estancia para programar una experiencia: ' . $error->getMessage());
        jsonResponse(500, ['status' => 'error', 'mensaje' => 'No fue posible validar la reserva para la experiencia.']);
    }
    $reservaSeleccionada = null;
    foreach ($reservasExperiencia as $reserva) {
        if ((int) $reserva['id'] === (int) $reservationId) {
            $reservaSeleccionada = $reserva;
            break;
        }
    }
    if (
        $reservaSeleccionada === null
        || $fecha < $reservaSeleccionada['inicio']
        || $fecha >= $reservaSeleccionada['fin']
    ) {
        jsonResponse(403, ['status' => 'error', 'mensaje' => 'La fecha de la experiencia debe estar dentro de una estancia reservada a tu nombre.']);
    }
    if ($cantidadPersonas > (int) $reservaSeleccionada['limite_personas']) {
        jsonResponse(422, [
            'status' => 'error',
            'mensaje' => 'La cantidad de personas no puede superar las '
                . (int) $reservaSeleccionada['limite_personas']
                . ' personas asociadas a la reserva seleccionada.',
        ]);
    }

    try {
        $experiencia = $portalRepository->fetchExperienceForActivity($conexion, (int) $experienciaId);
        if (!$experiencia) {
            jsonResponse(422, ['status' => 'error', 'mensaje' => 'La experiencia seleccionada ya no está disponible.']);
        }

        $opcionesExperiencia = [
            1 => trim((string) $experiencia['opcion_1']),
            2 => trim((string) $experiencia['opcion_2']),
            3 => trim((string) $experiencia['opcion_3']),
        ];
        $preciosExperiencia = [
            $experiencia['precio_opcion_1'] === null ? null : (string) $experiencia['precio_opcion_1'],
            $experiencia['precio_opcion_2'] === null ? null : (string) $experiencia['precio_opcion_2'],
            $experiencia['precio_opcion_3'] === null ? null : (string) $experiencia['precio_opcion_3'],
        ];
        $seleccionesValidadas = [];
        $indicesOpcionesSeleccionadas = [];
        $preciosPorPersona = [];
        $totalExperiencia = 0;
        $totalConocido = true;
        foreach ($participantes as $seleccionPersona) {
            if (!is_string($seleccionPersona) || !in_array($seleccionPersona, array_filter($opcionesExperiencia, static fn(string $opcion): bool => $opcion !== ''), true)) {
                jsonResponse(422, ['status' => 'error', 'mensaje' => 'Elige una opción válida para cada persona.']);
            }
            $seleccionesValidadas[] = $seleccionPersona;
            $indiceOpcion = array_search($seleccionPersona, $opcionesExperiencia, true);
            $indicesOpcionesSeleccionadas[] = (string) $indiceOpcion;
            $precioPersona = $preciosExperiencia[$indiceOpcion - 1];
            $preciosPorPersona[] = $precioPersona;
            if ($precioPersona === null) {
                $totalConocido = false;
            } else {
                $totalExperiencia += (int) $precioPersona;
            }
        }
        $seleccionesJson = json_encode($seleccionesValidadas, JSON_UNESCAPED_UNICODE);
        if ($seleccionesJson === false) {
            jsonResponse(422, ['status' => 'error', 'mensaje' => 'No se pudieron procesar las opciones de cada persona.']);
        }
        $preciosJson = json_encode($preciosPorPersona, JSON_UNESCAPED_UNICODE);
        if ($preciosJson === false) {
            jsonResponse(422, ['status' => 'error', 'mensaje' => 'No se pudieron procesar los precios de las opciones.']);
        }
        $montoExperiencia = $totalConocido ? number_format($totalExperiencia, 2, '.', '') : null;
        $opcionResumen = count($seleccionesValidadas) . ' personas';

        $horariosDecodificados = json_decode((string) ($experiencia['horarios_json'] ?? ''), true);
        $horariosExperiencia = is_array($horariosDecodificados)
            ? \App\Experiencia\ExperienceSchedule::normalizar($horariosDecodificados, array_values($opcionesExperiencia))
            : [];
        $minutosSeleccionados = ((int) substr($hora, 0, 2) * 60 + (int) substr($hora, 3, 2));
        $horarioDisponible = true;
        foreach (array_unique($indicesOpcionesSeleccionadas) as $indiceOpcion) {
            $rangosHorario = $horariosExperiencia[(string) $indiceOpcion][$fecha] ?? [];
            $disponibleEnOpcion = false;
            foreach ($rangosHorario as $rangoHorario) {
                $minutosInicio = ((int) substr($rangoHorario['inicio'], 0, 2) * 60 + (int) substr($rangoHorario['inicio'], 3, 2));
                $minutosFin = ((int) substr($rangoHorario['fin'], 0, 2) * 60 + (int) substr($rangoHorario['fin'], 3, 2));
                if ($minutosSeleccionados >= $minutosInicio && $minutosSeleccionados < $minutosFin
                    && ($minutosSeleccionados - $minutosInicio) % 30 === 0) {
                    $disponibleEnOpcion = true;
                    break;
                }
            }
            if (!$disponibleEnOpcion) {
                $horarioDisponible = false;
                break;
            }
        }
        if (!$horarioDisponible || ($fecha === $hoyHotel && $hora <= $ahoraHotel->format('H:i'))) {
            jsonResponse(422, ['status' => 'error', 'mensaje' => 'El horario no está disponible para ese día. Elige uno de los horarios publicados.']);
        }

        $actividad = (string) $experiencia['nombre'];
        $transaccionIniciada = false;
        \App\Database\AdminReservationHistoryMigrator::ensure($conexion);
        $conexion->begin_transaction();
        $transaccionIniciada = true;
        $reservaBloqueada = $portalRepository->findReservationForExperience(
            $conexion,
            $idUsuario,
            (int) $reservationId,
            $fecha,
            true
        );
        if ($reservaBloqueada === null) {
            $conexion->rollback();
            $transaccionIniciada = false;
            jsonResponse(403, ['status' => 'error', 'mensaje' => 'La fecha de la experiencia debe estar dentro de una estancia reservada a tu nombre.']);
        }
        $personasYaAgendadas = $portalRepository->countScheduledExperienceParticipants(
            $conexion,
            $reservaBloqueada,
            $fecha,
            $hora
        );
        $personasDisponibles = max(0, (int) $reservaSeleccionada['limite_personas'] - $personasYaAgendadas);
        if ($cantidadPersonas > $personasDisponibles) {
            $conexion->rollback();
            $transaccionIniciada = false;
            jsonResponse(409, [
                'status' => 'error',
                'mensaje' => $personasDisponibles === 0
                    ? 'Ya se asignaron todas las personas de esta reserva a experiencias para esa fecha y hora. Elige otra fecha.'
                    : 'Solo quedan ' . $personasDisponibles . ' '
                        . ($personasDisponibles === 1 ? 'cupo disponible' : 'cupos disponibles')
                        . ' en esta reserva para esa fecha y hora.',
            ]);
        }
        $experienciaInsertada = $portalRepository->insertScheduledActivity(
            $conexion,
            $actividad,
            $opcionResumen,
            $seleccionesJson,
            $fecha,
            $hora,
            $nombre,
            $correo,
            $idUsuario,
            $montoExperiencia,
            $preciosJson,
            $reservaBloqueada
        );
        if (!$experienciaInsertada) {
            $conexion->rollback();
            $transaccionIniciada = false;
            jsonResponse(403, ['status' => 'error', 'mensaje' => 'No se pudo programar: la fecha debe estar dentro de una reserva vigente a tu nombre.']);
        }
        \App\Admin\AdminReservationHistoryRepository::registrarEventoOpcional(
            $conexion,
            (int) $reservationId,
            'experiencia',
            'Experiencia programada por el huésped: ' . $actividad . '.',
            $idUsuario,
            (int) $conexion->insert_id
        );
        $conexion->commit();
        $transaccionIniciada = false;

        jsonResponse(200, ['status' => 'exito', 'mensaje' => 'Experiencia programada correctamente.']);
    } catch (Throwable $error) {
        if (!empty($transaccionIniciada)) {
            $conexion->rollback();
        }
        error_log('Error al registrar solicitud de experiencia: ' . $error->getMessage());
        jsonResponse(500, ['status' => 'error', 'mensaje' => 'No fue posible guardar la experiencia.']);
    }
}

if ($httpMethod === 'POST' && ($_POST['accion'] ?? '') === 'buscar_disponibilidad') {
    header('Content-Type: application/json; charset=utf-8');

    $checkinRaw = $_POST['checkin'] ?? '';
    $checkoutRaw = $_POST['checkout'] ?? '';
    $personasRaw = $_POST['personas'] ?? '2';
    if (!is_string($checkinRaw) || !is_string($checkoutRaw) || !is_string($personasRaw)) {
        jsonResponse(422, ['status' => 'error', 'mensaje' => 'Selecciona fechas y personas válidas.']);
    }

    $checkin = trim($checkinRaw);
    $checkout = trim($checkoutRaw);
    $personas = filter_var($personasRaw, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 20]]);
    if ($personas === false) {
        jsonResponse(422, ['status' => 'error', 'mensaje' => 'La cantidad de personas no es válida.']);
    }

    $checkinDate = DateTimeImmutable::createFromFormat('!Y-m-d', $checkin);
    $checkinErrors = DateTimeImmutable::getLastErrors();
    $checkoutDate = DateTimeImmutable::createFromFormat('!Y-m-d', $checkout);
    $checkoutErrors = DateTimeImmutable::getLastErrors();

    if ($checkinDate === false || $checkoutDate === false
        || ($checkinErrors !== false && ($checkinErrors['warning_count'] > 0 || $checkinErrors['error_count'] > 0))
        || ($checkoutErrors !== false && ($checkoutErrors['warning_count'] > 0 || $checkoutErrors['error_count'] > 0))
        || $checkinDate->format('Y-m-d') !== $checkin
        || $checkoutDate->format('Y-m-d') !== $checkout) {
        jsonResponse(422, ['status' => 'error', 'mensaje' => 'Selecciona fechas válidas.']);
    }

    if ($checkoutDate <= $checkinDate) {
        jsonResponse(422, ['status' => 'error', 'mensaje' => 'El check-out debe ser posterior al check-in.']);
    }

    $checkinSql = $checkinDate->setTime(15, 0, 0)->format('Y-m-d H:i:s');
    $checkoutSql = $checkoutDate->setTime(12, 0, 0)->format('Y-m-d H:i:s');
    $availableRooms = ['disponibles' => [], 'compatibles' => []];

    try {
        $availableRooms = $portalRepository->fetchAvailableRooms(
            $conexion,
            $checkinSql,
            $checkoutSql,
            $personas
        );
    } catch (Throwable $error) {
        error_log('Error al consultar disponibilidad de habitaciones: ' . $error->getMessage());
        jsonResponse(500, ['status' => 'error', 'mensaje' => 'No fue posible consultar la disponibilidad.']);
    }

    $matchingIds = $availableRooms['compatibles'];
    jsonResponse(200, [
        'status' => 'exito',
        'mensaje' => count($matchingIds) > 0
            ? 'Disponibilidad actualizada para las fechas y personas seleccionadas.'
            : 'No hay habitaciones disponibles para esas fechas con capacidad para las personas seleccionadas.',
        'total_disponibles' => count($matchingIds),
        'habitaciones_ids' => $matchingIds,
        'habitaciones_disponibles_ids' => $availableRooms['disponibles'],
        'filtros' => [
            'checkin' => $checkin,
            'checkout' => $checkout,
            'personas' => $personas,
        ],
    ]);
}


jsonResponse(405, ['status' => 'error', 'mensaje' => 'Acción no permitida.']);