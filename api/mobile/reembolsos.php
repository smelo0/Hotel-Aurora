<?php
declare(strict_types=1);

require_once __DIR__ . '/cors_helper.php';
require_once __DIR__ . '/../../configuracion/conexion.php';
require_once __DIR__ . '/../../vendor/autoload.php';
require_once __DIR__ . '/../../src/Reembolso/ReembolsoRepository.php';
require_once __DIR__ . '/../../src/Reembolso/PoliticaReembolso.php';
require_once __DIR__ . '/../../src/Database/AdminReservationHistoryMigrator.php';
require_once __DIR__ . '/../../src/Admin/AdminReservationHistoryRepository.php';
require_once __DIR__ . '/../../src/Logger.php';

use App\Reembolso\ReembolsoRepository;
use App\Admin\AdminReservationHistoryRepository;
use App\Logger;

$auth = autenticarToken($conexion);
$idUsu = $auth['id_usu'];
$codRol = $auth['cod_rol_usu'];

$repo = new ReembolsoRepository($conexion);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    if ($codRol === 1) {
        $reembolsos = $repo->listar();
        $reembolsables = $repo->reservasReembolsables();
        $resumen = $repo->resumen();
        $codigos = array_merge(
            array_column($reembolsos, 'cod_res_reemb'),
            array_column($reembolsables, 'cod_res')
        );
        $referencias = $repo->referenciasPorReservas($codigos);

        responderJson(true, 'Listado de reembolsos obtenido.', [
            'reembolsos' => $reembolsos,
            'reservas_reembolsables' => $reembolsables,
            'referencias_por_reserva' => $referencias,
            'resumen' => $resumen,
        ]);
    }

    // Cliente (Rol 6): solo sus reembolsos
    $stmt = $conexion->prepare(
        "SELECT rb.*, u.nom_usu, u.corr_usu
         FROM reembolsos rb
         LEFT JOIN usuario u ON u.id_usu = rb.id_usu_reemb
         WHERE rb.id_usu_reemb = ?
         ORDER BY rb.id_reembolso DESC"
    );
    $stmt->bind_param('i', $idUsu);
    $stmt->execute();
    $filas = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
    $stmt->close();

    responderJson(true, 'Tus reembolsos obtenidos.', ['reembolsos' => $filas]);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $body = leerJsonBody();
    $accion = trim((string) ($body['accion'] ?? 'solicitar'));

    // ================= CLIENTE: CANCELAR Y SOLICITAR REEMBOLSO =================
    if ($accion === 'solicitar') {
        $codRes = (int) ($body['cod_res'] ?? 0);
        $motivo = trim((string) ($body['motivo'] ?? 'Cancelación solicitada por huésped'));
        if ($codRes <= 0) {
            responderJson(false, 'Código de reserva inválido.', null, 422);
        }

        $stmtChk = $conexion->prepare("SELECT cod_res, id_usu_res, est_res FROM reservas WHERE cod_res = ? LIMIT 1");
        $stmtChk->bind_param('i', $codRes);
        $stmtChk->execute();
        $reserva = $stmtChk->get_result()->fetch_assoc();
        $stmtChk->close();

        if (!$reserva) {
            responderJson(false, 'Reserva no encontrada.', null, 404);
        }
        if ($codRol === 6 && (int) $reserva['id_usu_res'] !== $idUsu) {
            responderJson(false, 'No tienes autorización sobre esta reserva.', null, 403);
        }

        $estadoLower = mb_strtolower(trim((string) $reserva['est_res']));
        if (in_array($estadoLower, ['finalizada', 'completada', 'cancelada', 'cancelado', 'no-show', 'en casa'], true)) {
            responderJson(
                false,
                'Esta reserva está en estado "' . $reserva['est_res'] . '" y no puede cancelarse.',
                null,
                409
            );
        }

        // Verificar si tiene pagos aprobados de alojamiento
        $stmtP = $conexion->prepare("SELECT COALESCE(SUM(monto), 0) AS pagado FROM pagos WHERE cod_res_pago = ? AND estado_pago = 'Aprobado' AND concepto = 'alojamiento'");
        $stmtP->bind_param('i', $codRes);
        $stmtP->execute();
        $pagado = (float) ($stmtP->get_result()->fetch_assoc()['pagado'] ?? 0);
        $stmtP->close();

        if ($pagado > 0) {
            try {
                $idReemb = $repo->solicitar($codRes, (int) $reserva['id_usu_res'], $motivo);
                AdminReservationHistoryRepository::registrarEventoOpcional(
                    $conexion,
                    $codRes,
                    'reembolso',
                    "Reserva cancelada y reembolso #{$idReemb} solicitado desde app móvil.",
                    $idUsu,
                    $idReemb
                );
                responderJson(true, 'Cancelación procesada y solicitud de reembolso registrada.', [
                    'id_reembolso' => $idReemb,
                    'cod_res' => $codRes,
                    'con_reembolso' => true,
                ]);
            } catch (\RuntimeException $re) {
                responderJson(false, $re->getMessage(), null, 422);
            }
        } else {
            // Sin pagos aprobados: cancelar directamente sin crear reembolso $0
            $conexion->begin_transaction();
            try {
                $stmtUp = $conexion->prepare("UPDATE reservas SET est_res = 'Cancelada' WHERE cod_res = ?");
                $stmtUp->bind_param('i', $codRes);
                $stmtUp->execute();
                $stmtUp->close();

                $conexion->query("UPDATE habitacion SET est_hab = 'Disponible' WHERE cod_hab IN (SELECT cod_hab_det FROM detalle WHERE cod_res_det = {$codRes})");
                AdminReservationHistoryRepository::registrarEventoOpcional(
                    $conexion,
                    $codRes,
                    'reserva',
                    'Reserva pendiente cancelada desde app móvil.',
                    $idUsu
                );
                $conexion->commit();
                responderJson(true, 'Reserva cancelada correctamente.', [
                    'cod_res' => $codRes,
                    'con_reembolso' => false,
                ]);
            } catch (\Throwable $ex) {
                $conexion->rollback();
                responderJson(false, 'Error al cancelar la reserva: ' . $ex->getMessage(), null, 500);
            }
        }
    }

    // ================= ADMIN: CREAR REEMBOLSO DIRECTAMENTE =================
    if ($accion === 'crear_admin') {
        if ($codRol !== 1) {
            responderJson(false, 'Solo administradores pueden registrar reembolsos directos.', null, 403);
        }
        $codRes = (int) ($body['cod_res'] ?? 0);
        $porcentaje = (int) ($body['porcentaje'] ?? 100);
        $motivo = trim((string) ($body['motivo'] ?? 'Reembolso emitido desde administración móvil'));
        $referencia = trim((string) ($body['referencia'] ?? ''));

        if ($codRes <= 0) {
            responderJson(false, 'Selecciona una reserva válida.', null, 422);
        }
        try {
            $mensaje = $repo->crearComoAdmin($codRes, $idUsu, $porcentaje, $motivo, $referencia);
            AdminReservationHistoryRepository::registrarEventoOpcional(
                $conexion,
                $codRes,
                'reembolso',
                "Reembolso registrado por Administrador ({$porcentaje}%): {$mensaje}",
                $idUsu
            );
            Logger::registrarLog('INFO', 'Reembolso creado por Admin móvil', [
                'admin_id' => $idUsu,
                'cod_res' => $codRes,
                'porcentaje' => $porcentaje
            ]);
            responderJson(true, $mensaje, ['cod_res' => $codRes]);
        } catch (\RuntimeException $re) {
            responderJson(false, $re->getMessage(), null, 422);
        }
    }

    // ================= ADMIN: APROBAR / RECHAZAR / PAGAR REEMBOLSO =================
    if (in_array($accion, ['aprobar', 'rechazar', 'pagar', 'resolver'], true)) {
        if ($codRol !== 1) {
            responderJson(false, 'Solo administradores pueden gestionar reembolsos.', null, 403);
        }
        $idReemb = (int) ($body['id_reembolso'] ?? 0);
        if ($idReemb <= 0) {
            responderJson(false, 'ID de reembolso inválido.', null, 422);
        }

        $accionRepo = $accion;
        if ($accion === 'resolver') {
            $decision = trim((string) ($body['decision'] ?? ''));
            $accionRepo = ($decision === 'Aprobado') ? 'aprobar' : (($decision === 'Rechazado') ? 'rechazar' : '');
        }
        if (!in_array($accionRepo, ['aprobar', 'rechazar', 'pagar'], true)) {
            responderJson(false, 'Acción inválida.', null, 422);
        }

        $nota = trim((string) ($body['nota_admin'] ?? $body['nota'] ?? ''));
        if ($accionRepo === 'rechazar' && $nota === '') {
            $nota = 'Solicitud rechazada por Administración.';
        }
        $referencia = trim((string) ($body['referencia_devolucion'] ?? $body['referencia'] ?? ''));

        try {
            $mensaje = $repo->resolver($idReemb, $accionRepo, $idUsu, $nota, $referencia);
            Logger::registrarLog('INFO', 'Reembolso actualizado por Admin móvil', [
                'admin_id' => $idUsu,
                'id_reembolso' => $idReemb,
                'accion' => $accionRepo
            ]);
            responderJson(true, $mensaje, [
                'id_reembolso' => $idReemb,
                'accion' => $accionRepo
            ]);
        } catch (\RuntimeException $re) {
            responderJson(false, $re->getMessage(), null, 422);
        }
    }
}

responderJson(false, 'Acción o método no soportado.', null, 400);
