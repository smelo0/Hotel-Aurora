<?php
declare(strict_types=1);

namespace App\Empleado;

use App\Admin\AdminDashboardRepository;
use DateTimeImmutable;
use DateTimeZone;
use mysqli;
use RuntimeException;

require_once __DIR__ . '/../Reserva/RoomRateCalculator.php';
require_once __DIR__ . '/../Reserva/RoomRateSchemaMigrator.php';

final class EmpleadoRepository
{
    public function fetchHabitaciones(mysqli $conexion): array
    {
        // "Ocupada" se calcula con las reservas que cubren hoy (misma regla del dashboard del admin), no con el campo manual est_hab.
        // Cada habitación muestra su reserva en curso y, si no hay, la próxima. Las reservas que ya terminaron no se muestran.
        \App\Reserva\RoomRateSchemaMigrator::ensureOffers($conexion);
        $ahora = (new DateTimeImmutable('now', new DateTimeZone('America/Bogota')))->format('Y-m-d H:i:s');
        $sql = "SELECT h.cod_hab, h.num_hab, h.tipo_hab,
                       " . \App\Reserva\RoomRateCalculator::effectivePriceSql('h') . " AS precio_configurado,
                       h.est_hab, h.obs_hab,
                       r.cod_res, r.est_res, r.fec_ent_res, r.fec_sal_res,
                       u.nom_usu AS huesped_nombre,
                       EXISTS (
                           SELECT 1 FROM detalle d2
                           INNER JOIN reservas r2 ON r2.cod_res = d2.cod_res_det
                           WHERE d2.cod_hab_det = h.cod_hab
                             AND " . AdminDashboardRepository::condicionEstanciaEnCurso('r2') . "
                       ) AS ocupada_ahora
                FROM habitacion h
                LEFT JOIN detalle d ON d.cod_hab_det = h.cod_hab
                LEFT JOIN reservas r ON r.cod_res = d.cod_res_det
                    AND r.est_res IN ('Pendiente', 'Confirmada', 'En Casa')
                    AND r.fec_sal_res > ?
                LEFT JOIN usuario u ON u.id_usu = r.id_usu_res
                ORDER BY h.num_hab ASC,
                         (" . AdminDashboardRepository::condicionEstanciaEnCurso('r') . ") DESC,
                         r.fec_ent_res ASC,
                         r.cod_res DESC";
        $stmt = $conexion->prepare($sql);
        if (!$stmt || !$stmt->bind_param('sssss', $ahora, $ahora, $ahora, $ahora, $ahora) || !$stmt->execute()) {
            throw new RuntimeException('No se pudieron consultar las habitaciones.');
        }
        $resultado = $stmt->get_result();
        if (!$resultado) {
            throw new RuntimeException('No se pudieron consultar las habitaciones.');
        }

        $habitaciones = [];
        $vistos = [];
        while ($fila = $resultado->fetch_assoc()) {
            $id = (int) $fila['cod_hab'];
            if (isset($vistos[$id])) {
                continue;
            }

            $ocupadaAhora = (int) $fila['ocupada_ahora'] === 1;
            $estadoRegistrado = (string) $fila['est_hab'];
            $estadoVisible = $estadoRegistrado;
            if ($ocupadaAhora && in_array($estadoRegistrado, ['Disponible', 'Limpio', 'Ocupada'], true)) {
                $estadoVisible = 'Ocupada';
            } elseif (!$ocupadaAhora && $estadoRegistrado === 'Ocupada') {
                $estadoVisible = 'Disponible'; // bandera vieja: ya no hay una estancia en curso
            }

            $habitaciones[] = [
                'id' => $id,
                'numero' => $fila['num_hab'],
                'tipo' => $fila['tipo_hab'],
                'precio' => \App\Reserva\RoomRateCalculator::standardNightlyRate(
                    (string) $fila['tipo_hab'],
                    (float) $fila['precio_configurado']
                ),
                'estado' => $estadoVisible,
                'estado_registrado' => $estadoRegistrado,
                'ocupada_ahora' => $ocupadaAhora,
                'observacion' => $fila['obs_hab'],
                'huesped_nombre' => $fila['huesped_nombre'] ?? null,
                'fec_ent_res' => $fila['fec_ent_res'] ?? null,
                'fec_sal_res' => $fila['fec_sal_res'] ?? null,
                'est_res' => $fila['est_res'] ?? null,
                'cod_res' => $fila['cod_res'] ?? null,
            ];
            $vistos[$id] = true;
        }

        $resultado->free();
        $stmt->close();
        return $habitaciones;
    }

    public function fetchHuespedes(mysqli $conexion): array
    {
        $zonaHorariaHotel = new DateTimeZone('America/Bogota');
        $ahora = new DateTimeImmutable('now', $zonaHorariaHotel);
        $ahoraSql = $ahora->format('Y-m-d H:i:s');
        $sql = "SELECT u.id_usu, u.nom_usu, u.corr_usu, u.tel_usu,
                       r.cod_res, r.est_res, r.fec_ent_res, r.fec_sal_res,
                       GROUP_CONCAT(DISTINCT h.num_hab ORDER BY h.num_hab ASC SEPARATOR ', ') AS habitaciones
                FROM usuario u
                LEFT JOIN reservas r ON r.id_usu_res = u.id_usu
                    AND LOWER(TRIM(COALESCE(r.est_res, ''))) IN ('pendiente', 'confirmada', 'en casa')
                    AND r.fec_sal_res > ?
                LEFT JOIN detalle d ON d.cod_res_det = r.cod_res
                LEFT JOIN habitacion h ON h.cod_hab = d.cod_hab_det
                WHERE u.cod_rol_usu = 6 AND u.est_usu = 1
                GROUP BY u.id_usu, u.nom_usu, u.corr_usu, u.tel_usu,
                         r.cod_res, r.est_res, r.fec_ent_res, r.fec_sal_res
                ORDER BY u.nom_usu ASC, r.fec_ent_res ASC, r.cod_res DESC";
        $stmt = $conexion->prepare($sql);
        if (!$stmt || !$stmt->bind_param('s', $ahoraSql) || !$stmt->execute()) {
            if ($stmt) {
                $stmt->close();
            }
            throw new RuntimeException('No se pudieron consultar los huéspedes.');
        }

        $resultado = $stmt->get_result();
        if (!$resultado) {
            $stmt->close();
            throw new RuntimeException('No se pudieron consultar los huéspedes.');
        }

        $huespedes = [];
        while ($fila = $resultado->fetch_assoc()) {
            $id = (int) $fila['id_usu'];
            if (!isset($huespedes[$id])) {
                $huespedes[$id] = [
                    'id' => $id,
                    'nombre' => (string) $fila['nom_usu'],
                    'correo' => (string) ($fila['corr_usu'] ?? ''),
                    'telefono' => (string) ($fila['tel_usu'] ?? ''),
                    'reservas' => [],
                ];
            }

            if ($fila['cod_res'] === null) {
                continue;
            }

            $entrada = (string) $fila['fec_ent_res'];
            $salida = (string) $fila['fec_sal_res'];
            $huespedes[$id]['reservas'][] = [
                'id' => (int) $fila['cod_res'],
                'estado' => (string) $fila['est_res'],
                'entrada' => $entrada,
                'salida' => $salida,
                'habitaciones' => (string) ($fila['habitaciones'] ?? ''),
                'en_estancia' => $entrada <= $ahoraSql && $ahoraSql < $salida,
            ];
        }

        $resultado->free();
        $stmt->close();
        return array_values($huespedes);
    }

    public function updateHabitacion(mysqli $conexion, int $id, string $estado, string $observacion): bool
    {
        $statement = $conexion->prepare(
            'UPDATE habitacion SET est_hab = ?, obs_hab = ? WHERE cod_hab = ?'
        );
        if (!$statement) {
            throw new RuntimeException('No se pudo preparar la actualización de habitación.');
        }

        $statement->bind_param('ssi', $estado, $observacion, $id);
        if (!$statement->execute()) {
            $statement->close();
            throw new RuntimeException('No se pudo actualizar la habitación.');
        }
        $ok = $statement->affected_rows > 0;
        $statement->close();
        return $ok;
    }

    public function fetchCreadorTarea(mysqli $conexion, int $idUsuario): ?array
    {
        $statement = $conexion->prepare(
            'SELECT u.nom_usu, u.cod_rol_usu, r.des_rol
             FROM usuario u
             LEFT JOIN rol r ON u.cod_rol_usu = r.cod_rol
             WHERE u.id_usu = ?'
        );
        if (!$statement) {
            throw new RuntimeException('No se pudo preparar la consulta del creador.');
        }

        $statement->bind_param('i', $idUsuario);
        $statement->execute();
        $creador = $statement->get_result()->fetch_assoc() ?: null;
        $statement->close();
        return $creador;
    }

    public function insertTarea(
        mysqli $conexion,
        string $titulo,
        string $categoria,
        string $prioridad,
        string $descripcion,
        string $fecha,
        int $idCreador
    ): int {
        $estado = 'Pendiente';
        $prioridadBaseDatos = EmpleadoService::prioridadTareaParaBaseDatos($prioridad);
        $statement = $conexion->prepare(
            'INSERT INTO tarea (tit_tar, cat_tar, prioridad_tar, des_tar, est_tar, fec_tar, cod_usu_tar)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        if (!$statement) {
            throw new RuntimeException('No se pudo preparar la creación de la tarea.');
        }

        $statement->bind_param('ssssssi', $titulo, $categoria, $prioridadBaseDatos, $descripcion, $estado, $fecha, $idCreador);
        if (!$statement->execute()) {
            $statement->close();
            throw new RuntimeException('No se pudo guardar la tarea.');
        }

        $idTarea = (int) $statement->insert_id;
        $statement->close();
        return $idTarea;
    }

    public function fetchTareasPendientes(mysqli $conexion): array
    {
        $sql = "SELECT t.cod_tar, t.tit_tar, t.cat_tar, t.des_tar, t.prioridad_tar, t.fec_tar,
                       u.nom_usu, u.cod_rol_usu, r.des_rol
                FROM tarea t
                INNER JOIN usuario u ON t.cod_usu_tar = u.id_usu
                LEFT JOIN rol r ON u.cod_rol_usu = r.cod_rol
                WHERE t.est_tar = 'Pendiente'
                ORDER BY CASE WHEN t.cat_tar = 'URGENTE' THEN 1
                              WHEN t.cat_tar = 'LIMPIEZA' THEN 2 ELSE 3 END,
                         t.fec_tar ASC";
        $resultado = $conexion->query($sql);
        if (!$resultado) {
            throw new RuntimeException('No se pudieron consultar las tareas pendientes.');
        }

        $tareas = [];
        while ($fila = $resultado->fetch_assoc()) {
            $rolNombre = (string) ($fila['des_rol'] ?: 'Personal');
            $creador = self::limpiarNombreCreador((string) $fila['nom_usu'], $rolNombre);
            $tareas[] = [
                'id' => $fila['cod_tar'],
                'titulo' => $fila['tit_tar'],
                'categoria' => $fila['cat_tar'],
                'descripcion' => $fila['des_tar'],
                'prioridad' => EmpleadoService::prioridadTareaParaInterfaz((string) $fila['prioridad_tar']),
                'fecha' => $fila['fec_tar'],
                'creador' => $creador,
                'creador_formateado' => $creador . ' - ' . $rolNombre,
                'rol' => $fila['cod_rol_usu'],
                'rol_nombre' => $rolNombre,
            ];
        }

        $resultado->free();
        return $tareas;
    }

    public function completePendingTask(mysqli $conexion, int $idTarea): bool
    {
        $statement = $conexion->prepare(
            "UPDATE tarea SET est_tar = 'Completada'
             WHERE cod_tar = ? AND est_tar = 'Pendiente'"
        );
        if (!$statement) {
            throw new RuntimeException('No se pudo preparar la finalización de la tarea.');
        }

        $statement->bind_param('i', $idTarea);
        if (!$statement->execute()) {
            $statement->close();
            throw new RuntimeException('No se pudo completar la tarea.');
        }
        $ok = $statement->affected_rows > 0;
        $statement->close();
        return $ok;
    }

    public function updateTaskStatus(mysqli $conexion, int $idTarea, string $estado): bool
    {
        $statement = $conexion->prepare('UPDATE tarea SET est_tar = ? WHERE cod_tar = ?');
        if (!$statement) {
            throw new RuntimeException('No se pudo preparar la actualización de la tarea.');
        }

        $statement->bind_param('si', $estado, $idTarea);
        if (!$statement->execute()) {
            $statement->close();
            throw new RuntimeException('No se pudo actualizar la tarea.');
        }
        $ok = $statement->affected_rows > 0;
        $statement->close();
        return $ok;
    }

    private static function limpiarNombreCreador(string $nombre, string $rol): string
    {
        $nombre = trim($nombre);
        $rol = trim($rol);
        if ($rol !== '') {
            $nombre = (string) preg_replace('/\s+-?\s*' . preg_quote($rol, '/') . '$/iu', '', $nombre);
        }

        return trim($nombre) !== '' ? trim($nombre) : 'Usuario';
    }
}