<?php
declare(strict_types=1);

namespace App\Database;

use mysqli;
use RuntimeException;

final class AdminReservationHistoryMigrator
{
    private static bool $verified = false;

    public static function ensure(mysqli $db): void
    {
        if (self::$verified) {
            return;
        }

        self::addColumn($db, 'reservas', 'origen_res', "ALTER TABLE `reservas` ADD COLUMN `origen_res` varchar(30) NOT NULL DEFAULT 'No registrado' AFTER `not_res`");
        self::addColumn($db, 'reservas', 'fec_ent_real', 'ALTER TABLE `reservas` ADD COLUMN `fec_ent_real` datetime DEFAULT NULL AFTER `fec_ent_res`');
        self::addColumn($db, 'reservas', 'fec_sal_real', 'ALTER TABLE `reservas` ADD COLUMN `fec_sal_real` datetime DEFAULT NULL AFTER `fec_sal_res`');

        if (!$db->query(
            "UPDATE `reservas`
             SET `origen_res` = 'Web'
             WHERE `origen_res` = 'No registrado'
               AND `not_res` LIKE '%Reserva web usuario%'"
        )) {
            throw new RuntimeException('No se pudo identificar el origen de las reservas web anteriores.');
        }

        if (!$db->query(
            "CREATE TABLE IF NOT EXISTS `reserva_historial` (
                `id_historial` bigint(20) NOT NULL AUTO_INCREMENT,
                `cod_res_hist` bigint(20) NOT NULL,
                `tipo_evento` varchar(30) NOT NULL DEFAULT 'reserva',
                `id_entidad` bigint(20) DEFAULT NULL,
                `descripcion` varchar(500) NOT NULL,
                `id_usuario` bigint(20) DEFAULT NULL,
                `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
                PRIMARY KEY (`id_historial`),
                KEY `idx_reserva_historial_reserva` (`cod_res_hist`, `creado_en`),
                KEY `idx_reserva_historial_entidad` (`tipo_evento`, `id_entidad`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci"
        )) {
            throw new RuntimeException('No se pudo preparar la tabla de movimientos del historial.');
        }

        self::$verified = true;
    }

    private static function addColumn(mysqli $db, string $table, string $column, string $sql): void
    {
        $stmt = $db->prepare(
            'SELECT 1 FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1'
        );
        if (!$stmt) {
            throw new RuntimeException('No se pudo comprobar el esquema del historial de reservas.');
        }
        $stmt->bind_param('ss', $table, $column);
        if (!$stmt->execute()) {
            $stmt->close();
            throw new RuntimeException('No se pudo comprobar el esquema del historial de reservas.');
        }
        $stmt->store_result();
        $exists = $stmt->num_rows > 0;
        $stmt->close();

        if (!$exists && !$db->query($sql)) {
            throw new RuntimeException('No se pudo preparar el esquema del historial de reservas.');
        }
    }
}
