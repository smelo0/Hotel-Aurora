<?php
declare(strict_types=1);

namespace App\Reserva;

use App\Admin\AdminReservationHistoryRepository;
use mysqli;

require_once __DIR__ . '/../Database/AdminReservationHistoryMigrator.php';
require_once __DIR__ . '/../Admin/AdminReservationHistoryRepository.php';

/**
 * Pasa a "Finalizada" las reservas cuyo huésped ya se fue (la salida ya pasó) y que están pagadas:
 * tienen un pago de alojamiento aprobado y ningún pago pendiente. Las canceladas no se tocan.
 *
 * Se ejecuta al abrir los paneles y el portal del huésped (una vez por petición), no necesita cron.
 */
final class FinalizadorReservas
{
    private static bool $ejecutado = false;

    public static function ejecutar(mysqli $db): void
    {
        if (self::$ejecutado) {
            return;
        }
        self::$ejecutado = true;

        $finalizadas = [];
        try {
            $db->begin_transaction();
            $stmt = $db->prepare(
                "SELECT r.cod_res
                 FROM reservas r
                 WHERE LOWER(TRIM(COALESCE(r.est_res, ''))) IN ('pendiente', 'confirmada', 'en casa')
                   AND r.fec_sal_res < NOW()
                   AND EXISTS (
                       SELECT 1 FROM pagos pg
                       WHERE pg.cod_res_pago = r.cod_res AND pg.estado_pago = 'Aprobado' AND pg.concepto = 'alojamiento'
                   )
                   AND NOT EXISTS (
                       SELECT 1 FROM pagos pp
                       WHERE pp.cod_res_pago = r.cod_res AND pp.estado_pago = 'Pendiente'
                   )
                 FOR UPDATE"
            );
            $stmt->execute();
            $reservations = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
            $stmt->close();

            $update = $db->prepare(
                "UPDATE reservas r
                 SET r.est_res = 'Finalizada'
                 WHERE r.cod_res = ?
                   AND LOWER(TRIM(COALESCE(r.est_res, ''))) IN ('pendiente', 'confirmada', 'en casa')
                   AND r.fec_sal_res < NOW()
                   AND EXISTS (
                       SELECT 1 FROM pagos pg
                       WHERE pg.cod_res_pago = r.cod_res AND pg.estado_pago = 'Aprobado' AND pg.concepto = 'alojamiento'
                   )
                   AND NOT EXISTS (
                       SELECT 1 FROM pagos pp
                       WHERE pp.cod_res_pago = r.cod_res AND pp.estado_pago = 'Pendiente'
                   )"
            );
            foreach ($reservations as $reservation) {
                $reservationId = (int) $reservation['cod_res'];
                $update->bind_param('i', $reservationId);
                $update->execute();
                if ($update->affected_rows === 1) {
                    $finalizadas[] = $reservationId;
                }
            }
            $update->close();
            $db->commit();
        } catch (\Throwable $error) {
            try {
                $db->rollback();
            } catch (\Throwable $rollbackError) {
                error_log('No se pudo revertir la finalización automática de reservas: ' . $rollbackError->getMessage());
            }
            error_log('No se pudieron finalizar las reservas vencidas: ' . $error->getMessage());
        }

        foreach ($finalizadas as $reservationId) {
            AdminReservationHistoryRepository::registrarEventoOpcional(
                $db,
                $reservationId,
                'sistema',
                'Reserva marcada como completada automáticamente al vencerse la fecha de salida.'
            );
        }
    }
}