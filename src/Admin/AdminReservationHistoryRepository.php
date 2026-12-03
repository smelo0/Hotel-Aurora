<?php
declare(strict_types=1);

namespace App\Admin;

use App\Database\AdminReservationHistoryMigrator;
use mysqli;
use RuntimeException;

final class AdminReservationHistoryRepository
{
    private const PAGE_SIZE = 25;

    public function __construct(private mysqli $connection)
    {
        AdminReservationHistoryMigrator::ensure($this->connection);
        \App\Database\ReceptionGuestSchemaMigrator::ensure($this->connection);
        \App\Reserva\RoomRateSchemaMigrator::ensure($this->connection);
        \App\RoomService\RoomServiceSchemaMigrator::asegurar($this->connection);
        \App\Billing\BillingRegistrar::asegurarEsquema($this->connection);
        \App\Reembolso\ReembolsoRepository::asegurarEsquema($this->connection);
    }

    public function obtenerHistorial(array $filters, int $requestedPage = 1): array
    {
        $search = trim(mb_substr((string) ($filters['q'] ?? ''), 0, 100, 'UTF-8'));
        $origin = trim((string) ($filters['origen'] ?? ''));
        $status = trim((string) ($filters['estado'] ?? ''));
        $dateField = (string) ($filters['fecha_tipo'] ?? 'creacion');
        $dateColumns = [
            'creacion' => 'r.fec_res',
            'checkin' => 'r.fec_ent_res',
            'checkout' => 'r.fec_sal_res',
        ];
        if (!isset($dateColumns[$dateField])) {
            $dateField = 'creacion';
        }
        $from = $this->validDate((string) ($filters['desde'] ?? ''));
        $to = $this->validDate((string) ($filters['hasta'] ?? ''));

        $where = ['1 = 1'];
        $types = '';
        $params = [];
        if ($search !== '') {
            $where[] = "(
                u.nom_usu LIKE ?
                OR u.corr_usu LIKE ?
                OR u.doc_usu LIKE ?
                OR CONCAT('AUR-', LPAD(r.cod_res, 5, '0')) LIKE ?
                OR CAST(r.cod_res AS CHAR) LIKE ?
                OR EXISTS (
                    SELECT 1 FROM detalle ds
                    INNER JOIN habitacion hs ON hs.cod_hab = ds.cod_hab_det
                    WHERE ds.cod_res_det = r.cod_res AND CAST(hs.num_hab AS CHAR) LIKE ?
                )
            )";
            $pattern = '%' . $search . '%';
            array_push($params, $pattern, $pattern, $pattern, $pattern, $pattern, $pattern);
            $types .= 'ssssss';
        }
        if ($origin !== '' && in_array($origin, ['Web', 'Recepción', 'Admin', 'Otro', 'No registrado'], true)) {
            $where[] = $this->originExpression() . ' = ?';
            $params[] = $origin;
            $types .= 's';
        }
        if ($from !== null) {
            $where[] = 'DATE(' . $dateColumns[$dateField] . ') >= ?';
            $params[] = $from;
            $types .= 's';
        }
        if ($to !== null) {
            $where[] = 'DATE(' . $dateColumns[$dateField] . ') <= ?';
            $params[] = $to;
            $types .= 's';
        }
        if ($status === 'Con reembolso') {
            $where[] = "EXISTS (SELECT 1 FROM reembolsos rb WHERE rb.cod_res_reemb = r.cod_res AND rb.estado <> 'Rechazado')";
        } elseif (in_array($status, ['Completada', 'Cancelada', 'No-show', 'Reembolsada', 'En curso', 'Pendiente', 'Confirmada'], true)) {
            $where[] = $this->statusExpression() . ' = ?';
            $params[] = $status;
            $types .= 's';
        }

        $whereSql = implode(' AND ', $where);
        $count = $this->fetchOne(
            "SELECT COUNT(*) AS total
             FROM reservas r
            LEFT JOIN usuario u ON u.id_usu = r.id_usu_res
             WHERE {$whereSql}",
            $types,
            $params
        );
        $total = (int) ($count['total'] ?? 0);
        $pages = max(1, (int) ceil($total / self::PAGE_SIZE));
        $page = min(max(1, $requestedPage), $pages);
        $offset = ($page - 1) * self::PAGE_SIZE;
        $listParams = $params;
        $listTypes = $types . 'ii';
        $listParams[] = self::PAGE_SIZE;
        $listParams[] = $offset;

        $reservations = $this->fetchAll(
            "SELECT r.cod_res,
                    CONCAT('AUR-', LPAD(r.cod_res, 5, '0')) AS codigo,
                    u.id_usu, u.nom_usu, u.doc_usu, u.tipo_doc_usu, u.corr_usu,
                    r.fec_res, r.fec_ent_res, r.fec_sal_res, r.fec_ent_real, r.fec_sal_real,
                    r.est_res, " . $this->statusExpression() . " AS estado_final,
                    " . $this->originExpression() . " AS origen,
                    (SELECT COUNT(*) FROM reservas rr WHERE rr.id_usu_res = r.id_usu_res) AS reservas_huesped,
                    GROUP_CONCAT(DISTINCT CONCAT(
                        h.num_hab, ' · ', h.tipo_hab, ' · tarifa ',
                        COALESCE(d.precio_noche_det, NULLIF(h.pre_hab, 0), h.precio_hab, 0), ' COP/noche'
                    ) ORDER BY h.num_hab SEPARATOR '||') AS habitaciones,
                    COALESCE((
                        SELECT SUM(COALESCE(d.precio_noche_det, NULLIF(h2.pre_hab, 0), h2.precio_hab, 0))
                               * GREATEST(1, DATEDIFF(r.fec_sal_res, r.fec_ent_res)) * 1.19
                        FROM detalle d
                        INNER JOIN habitacion h2 ON h2.cod_hab = d.cod_hab_det
                        WHERE d.cod_res_det = r.cod_res
                    ), 0) AS total_reserva,
                    COALESCE((
                        SELECT SUM(pg.monto) FROM pagos pg
                        WHERE pg.cod_res_pago = r.cod_res
                          AND pg.estado_pago = 'Aprobado' AND pg.concepto = 'alojamiento'
                    ), 0) AS pagado,
                    (SELECT GROUP_CONCAT(DISTINCT pg.metodo_pago ORDER BY pg.fecha_pago SEPARATOR ', ')
                     FROM pagos pg
                     WHERE pg.cod_res_pago = r.cod_res
                       AND pg.concepto = 'alojamiento') AS metodo_pago,
                    EXISTS (SELECT 1 FROM factura f WHERE f.cod_res_fac = r.cod_res) AS tiene_facturas,
                    EXISTS (SELECT 1 FROM reembolsos rb WHERE rb.cod_res_reemb = r.cod_res AND rb.estado <> 'Rechazado') AS tiene_reembolso
             FROM reservas r
             LEFT JOIN usuario u ON u.id_usu = r.id_usu_res
             LEFT JOIN detalle d ON d.cod_res_det = r.cod_res
             LEFT JOIN habitacion h ON h.cod_hab = d.cod_hab_det
             WHERE {$whereSql}
             GROUP BY r.cod_res, u.id_usu, u.nom_usu, u.doc_usu, u.tipo_doc_usu, u.corr_usu,
                      r.fec_res, r.fec_ent_res, r.fec_sal_res, r.fec_ent_real, r.fec_sal_real, r.est_res, r.origen_res
             ORDER BY r.fec_res DESC, r.cod_res DESC
             LIMIT ? OFFSET ?",
            $listTypes,
            $listParams
        );

        return [
            'reservas' => $reservations,
            'paginacion' => [
                'pagina' => $page,
                'paginas' => $pages,
                'por_pagina' => self::PAGE_SIZE,
                'total' => $total,
                'desde' => $total === 0 ? 0 : $offset + 1,
                'hasta' => min($offset + self::PAGE_SIZE, $total),
            ],
        ];
    }

    public function obtenerDetalle(int $reservationId): ?array
    {
        $reservation = $this->fetchOne(
            "SELECT r.cod_res,
                    CONCAT('AUR-', LPAD(r.cod_res, 5, '0')) AS codigo,
                    u.id_usu, u.nom_usu, u.doc_usu, u.tipo_doc_usu, u.corr_usu, u.tel_usu,
                    r.fec_res, r.fec_ent_res, r.fec_sal_res, r.fec_ent_real, r.fec_sal_real,
                    r.est_res, " . $this->statusExpression() . " AS estado_final,
                    " . $this->originExpression() . " AS origen,
                    MAX(r.not_res) AS not_res,
                    GROUP_CONCAT(DISTINCT CONCAT(
                        h.num_hab, ' · ', h.tipo_hab, ' · tarifa ',
                        COALESCE(d.precio_noche_det, NULLIF(h.pre_hab, 0), h.precio_hab, 0), ' COP/noche'
                    ) ORDER BY h.num_hab SEPARATOR '||') AS habitaciones,
                    COALESCE((
                        SELECT SUM(COALESCE(d.precio_noche_det, NULLIF(h2.pre_hab, 0), h2.precio_hab, 0))
                               * GREATEST(1, DATEDIFF(r.fec_sal_res, r.fec_ent_res)) * 1.19
                        FROM detalle d
                        INNER JOIN habitacion h2 ON h2.cod_hab = d.cod_hab_det
                        WHERE d.cod_res_det = r.cod_res
                    ), 0) AS total_reserva,
                    COALESCE((
                        SELECT SUM(pg.monto) FROM pagos pg
                        WHERE pg.cod_res_pago = r.cod_res
                          AND pg.estado_pago = 'Aprobado' AND pg.concepto = 'alojamiento'
                    ), 0) AS pagado
             FROM reservas r
             LEFT JOIN usuario u ON u.id_usu = r.id_usu_res
             LEFT JOIN detalle d ON d.cod_res_det = r.cod_res
             LEFT JOIN habitacion h ON h.cod_hab = d.cod_hab_det
             WHERE r.cod_res = ?
             GROUP BY r.cod_res, u.id_usu, u.nom_usu, u.doc_usu, u.tipo_doc_usu, u.corr_usu, u.tel_usu,
                      r.fec_res, r.fec_ent_res, r.fec_sal_res, r.fec_ent_real, r.fec_sal_real, r.est_res, r.origen_res",
            'i',
            [$reservationId]
        );
        if ($reservation === null) {
            return null;
        }

        $reservation['pagos'] = $this->fetchAll(
            'SELECT monto, metodo_pago, referencia_pago, estado_pago, fecha_pago, concepto
             FROM pagos WHERE cod_res_pago = ? ORDER BY fecha_pago ASC, id_pago ASC',
            'i',
            [$reservationId]
        );
        $reservation['facturas'] = $this->fetchAll(
            'SELECT cod_fac, folio, tipo_fac, est_fac, tot_fac, fech_fac, metodo_pago_fac
             FROM factura WHERE cod_res_fac = ? ORDER BY fech_fac ASC, cod_fac ASC',
            'i',
            [$reservationId]
        );
        $reservation['reembolsos'] = $this->fetchAll(
            'SELECT rb.id_reembolso, rb.estado, rb.monto_reembolso, rb.motivo, rb.nota_admin,
                    rb.creado_en, rb.resuelto_en, u.nom_usu AS gestionado_por
             FROM reembolsos rb
             LEFT JOIN usuario u ON u.id_usu = rb.id_admin_reemb
             WHERE rb.cod_res_reemb = ?
             ORDER BY rb.creado_en ASC, rb.id_reembolso ASC',
            'i',
            [$reservationId]
        );
        $reservation['room_service'] = $this->fetchAll(
            "SELECT p.id_pedido, p.estado, p.estado_pago, p.total, p.creado_en, p.actualizado_en,
                    GROUP_CONCAT(CONCAT(i.cantidad, '× ', i.nombre) ORDER BY i.id_linea SEPARATOR ', ') AS items,
                    (SELECT u2.nom_usu
                     FROM reserva_historial ev
                     LEFT JOIN usuario u2 ON u2.id_usu = ev.id_usuario
                     WHERE ev.cod_res_hist = p.cod_res_pedido
                       AND ev.tipo_evento = 'room_service' AND ev.id_entidad = p.id_pedido
                     ORDER BY ev.id_historial DESC LIMIT 1) AS gestionado_por
             FROM room_service_pedidos p
             LEFT JOIN room_service_pedido_items i ON i.id_pedido = p.id_pedido
             WHERE p.cod_res_pedido = ?
             GROUP BY p.id_pedido, p.estado, p.estado_pago, p.total, p.creado_en, p.actualizado_en
             ORDER BY p.creado_en ASC, p.id_pedido ASC",
            'i',
            [$reservationId]
        );
        $reservation['experiencias'] = $this->fetchAll(
            "SELECT a.id_agenda, a.actividad, a.opcion_actividad, a.fecha_agenda, a.hora_agenda,
                    a.estado_agenda, a.estado_pago_experiencia, a.monto_experiencia, a.creado_en,
                    (SELECT u2.nom_usu
                     FROM reserva_historial ev
                     LEFT JOIN usuario u2 ON u2.id_usu = ev.id_usuario
                     WHERE ev.cod_res_hist = a.cod_res_agenda
                       AND ev.tipo_evento = 'experiencia' AND ev.id_entidad = a.id_agenda
                     ORDER BY ev.id_historial DESC LIMIT 1) AS gestionado_por
             FROM agenda_actividad a
             WHERE a.cod_res_agenda = ?
             ORDER BY a.fecha_agenda ASC, a.hora_agenda ASC, a.id_agenda ASC",
            'i',
            [$reservationId]
        );
        $reservation['historial'] = $this->fetchAll(
            'SELECT h.tipo_evento, h.descripcion, h.creado_en, u.nom_usu AS actor
             FROM reserva_historial h
             LEFT JOIN usuario u ON u.id_usu = h.id_usuario
             WHERE h.cod_res_hist = ?
             ORDER BY h.creado_en ASC, h.id_historial ASC',
            'i',
            [$reservationId]
        );
        if ($reservation['historial'] === []) {
            $reservation['historial'][] = [
                'tipo_evento' => 'reserva',
                'descripcion' => 'La reserva fue creada antes de que el sistema guardara el historial de cambios.',
                'creado_en' => $reservation['fec_res'],
                'actor' => null,
            ];
        }

        return $reservation;
    }

    public static function registrarEvento(
        mysqli $connection,
        int $reservationId,
        string $type,
        string $description,
        ?int $actorId = null,
        ?int $entityId = null
    ): void {
        AdminReservationHistoryMigrator::ensure($connection);
        $stmt = $connection->prepare(
            'INSERT INTO reserva_historial (cod_res_hist, tipo_evento, id_entidad, descripcion, id_usuario)
             VALUES (?, ?, ?, ?, ?)'
        );
        if (!$stmt) {
            throw new RuntimeException('No se pudo preparar el registro de actividad de la reserva.');
        }
        $stmt->bind_param('isisi', $reservationId, $type, $entityId, $description, $actorId);
        if (!$stmt->execute()) {
            $error = $stmt->error;
            $stmt->close();
            throw new RuntimeException('No se pudo guardar la actividad de la reserva: ' . $error);
        }
        $stmt->close();
    }

    public static function registrarEventoOpcional(
        mysqli $connection,
        int $reservationId,
        string $type,
        string $description,
        ?int $actorId = null,
        ?int $entityId = null
    ): bool {
        try {
            self::registrarEvento($connection, $reservationId, $type, $description, $actorId, $entityId);
            return true;
        } catch (\Throwable $error) {
            error_log('No se pudo registrar un movimiento opcional del historial de reservas: ' . $error->getMessage());
            return false;
        }
    }

    private function originExpression(): string
    {
        return "COALESCE(NULLIF(r.origen_res, ''), 'No registrado')";
    }

    private function statusExpression(): string
    {
        return "CASE
            WHEN EXISTS (SELECT 1 FROM reembolsos rb WHERE rb.cod_res_reemb = r.cod_res AND rb.estado = 'Pagado') THEN 'Reembolsada'
            WHEN LOWER(TRIM(COALESCE(r.est_res, ''))) IN ('no-show', 'no show', 'noshow') THEN 'No-show'
            WHEN LOWER(TRIM(COALESCE(r.est_res, ''))) = 'finalizada' THEN 'Completada'
            WHEN LOWER(TRIM(COALESCE(r.est_res, ''))) = 'cancelada' THEN 'Cancelada'
            WHEN LOWER(TRIM(COALESCE(r.est_res, ''))) = 'en casa' THEN 'En curso'
            ELSE COALESCE(r.est_res, 'Pendiente')
        END";
    }

    private function validDate(string $value): ?string
    {
        if ($value === '') {
            return null;
        }
        $date = \DateTimeImmutable::createFromFormat('!Y-m-d', $value);
        $errors = \DateTimeImmutable::getLastErrors();
        if (
            !$date
            || ($errors !== false && (($errors['warning_count'] ?? 0) > 0 || ($errors['error_count'] ?? 0) > 0))
            || $date->format('Y-m-d') !== $value
        ) {
            return null;
        }
        return $value;
    }

    private function fetchOne(string $sql, string $types = '', array $params = []): ?array
    {
        $rows = $this->fetchAll($sql, $types, $params);
        return $rows[0] ?? null;
    }

    private function fetchAll(string $sql, string $types = '', array $params = []): array
    {
        $stmt = $this->connection->prepare($sql);
        if (!$stmt) {
            throw new RuntimeException('No se pudo preparar la consulta del historial de reservas.');
        }
        if ($types !== '') {
            $arguments = [$types];
            foreach ($params as &$param) {
                $arguments[] = &$param;
            }
            unset($param);
            if (!call_user_func_array([$stmt, 'bind_param'], $arguments)) {
                $stmt->close();
                throw new RuntimeException('No se pudieron asociar los filtros del historial de reservas.');
            }
        }
        if (!$stmt->execute()) {
            $error = $stmt->error;
            $stmt->close();
            throw new RuntimeException('No se pudo consultar el historial de reservas: ' . $error);
        }
        $result = $stmt->get_result();
        if (!$result instanceof \mysqli_result) {
            $stmt->close();
            throw new RuntimeException('La consulta del historial no devolvió resultados válidos.');
        }
        $rows = $result->fetch_all(MYSQLI_ASSOC);
        $stmt->close();
        return $rows;
    }
}
