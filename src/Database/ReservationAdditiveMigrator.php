<?php
declare(strict_types=1);

namespace App\Database;

use mysqli;
use RuntimeException;

final class ReservationAdditiveMigrator
{
    public static function migrate(mysqli $db): array
    {
        $log = [];

        // 1. Tabla reservas: columna eliminada TINYINT(1) DEFAULT 0
        if (!self::hasColumn($db, 'reservas', 'eliminada')) {
            $db->query("ALTER TABLE `reservas` ADD COLUMN `eliminada` TINYINT(1) NOT NULL DEFAULT 0 AFTER `not_res`");
            $log[] = "Añadida columna reservas.eliminada";
        }

        // 2. Tabla pagos: columna registrado_por BIGINT NULL
        if (!self::hasColumn($db, 'pagos', 'registrado_por')) {
            $db->query("ALTER TABLE `pagos` ADD COLUMN `registrado_por` BIGINT NULL AFTER `concepto`");
            $log[] = "Añadida columna pagos.registrado_por";
        }

        // 3. Tabla usuario: columna token_movil y token_expira para sesiones seguras móviles
        if (!self::hasColumn($db, 'usuario', 'token_movil')) {
            $db->query("ALTER TABLE `usuario` ADD COLUMN `token_movil` VARCHAR(128) NULL AFTER `psw_usu`");
            $log[] = "Añadida columna usuario.token_movil";
        }
        if (!self::hasColumn($db, 'usuario', 'token_expira')) {
            $db->query("ALTER TABLE `usuario` ADD COLUMN `token_expira` DATETIME NULL AFTER `token_movil`");
            $log[] = "Añadida columna usuario.token_expira";
        }

        // 4. Índices para rendimiento e idempotencia
        if (!self::hasIndex($db, 'pagos', 'uq_pagos_referencia')) {
            // Revisar si referencia_pago ya tiene índice o duplicados antes de Unique
            $db->query("ALTER TABLE `pagos` ADD UNIQUE KEY `uq_pagos_referencia` (`referencia_pago`)");
            $log[] = "Añadido índice único uq_pagos_referencia";
        }

        if (!self::hasIndex($db, 'reservas', 'idx_reservas_fechas_est')) {
            $db->query("ALTER TABLE `reservas` ADD KEY `idx_reservas_fechas_est` (`est_res`, `fec_ent_res`, `fec_sal_res`, `eliminada`)");
            $log[] = "Añadido índice idx_reservas_fechas_est";
        }

        if (!self::hasIndex($db, 'usuario', 'idx_usuario_token')) {
            $db->query("ALTER TABLE `usuario` ADD KEY `idx_usuario_token` (`token_movil`)");
            $log[] = "Añadido índice idx_usuario_token";
        }

        return $log;
    }

    private static function hasColumn(mysqli $db, string $table, string $column): bool
    {
        $stmt = $db->prepare(
            'SELECT 1 FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1'
        );
        $stmt->bind_param('ss', $table, $column);
        $stmt->execute();
        $stmt->store_result();
        $exists = $stmt->num_rows > 0;
        $stmt->close();
        return $exists;
    }

    private static function hasIndex(mysqli $db, string $table, string $index): bool
    {
        $stmt = $db->prepare(
            'SELECT 1 FROM information_schema.STATISTICS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1'
        );
        $stmt->bind_param('ss', $table, $index);
        $stmt->execute();
        $stmt->store_result();
        $exists = $stmt->num_rows > 0;
        $stmt->close();
        return $exists;
    }
}
