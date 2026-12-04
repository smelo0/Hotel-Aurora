<?php
declare(strict_types=1);

require_once __DIR__ . '/cors_helper.php';
require_once __DIR__ . '/../../configuracion/conexion.php';
require_once __DIR__ . '/../../configuracion/capacidad_habitaciones.php';
require_once __DIR__ . '/../../src/Reserva/RoomRateSchemaMigrator.php';
require_once __DIR__ . '/../../src/Reserva/RoomRateCalculator.php';

use App\Reserva\RoomRateSchemaMigrator;
use App\Reserva\RoomRateCalculator;

RoomRateSchemaMigrator::ensureOffers($conexion);

$todas = isset($_GET['todas']) && $_GET['todas'] == '1';
$fec_ent = isset($_GET['fec_ent']) && $_GET['fec_ent'] !== '' ? trim((string) $_GET['fec_ent']) : date('Y-m-d');
$fec_sal = isset($_GET['fec_sal']) && $_GET['fec_sal'] !== '' ? trim((string) $_GET['fec_sal']) : date('Y-m-d', strtotime('+1 day'));

// Validaciones
$dEnt = DateTimeImmutable::createFromFormat('Y-m-d', $fec_ent);
$dSal = DateTimeImmutable::createFromFormat('Y-m-d', $fec_sal);

if (!$dEnt || !$dSal || $dSal <= $dEnt) {
    responderJson(false, 'Rango de fechas inválido. La fecha de salida debe ser posterior a la de entrada.', null, 422);
}

$hoy = new DateTimeImmutable(date('Y-m-d'));
if (!$todas && $dEnt < $hoy) {
    responderJson(false, 'No se permiten fechas pasadas.', null, 422);
}

$noches = (int) $dEnt->diff($dSal)->days;
$effectivePriceSql = RoomRateCalculator::effectivePriceSql('h');

if ($todas) {
    $sql = "SELECT 
                h.cod_hab,
                h.num_hab,
                h.tipo_hab,
                COALESCE(NULLIF(h.pre_hab, 0), h.precio_hab, 90000) AS pre_hab,
                h.oferta_precio,
                h.oferta_inicio,
                h.oferta_fin,
                {$effectivePriceSql} AS precio_vigente,
                h.est_hab,
                h.des_hab,
                h.car_hab,
                h.img_hab
            FROM habitacion h
            ORDER BY CAST(h.num_hab AS UNSIGNED) ASC";

    $stmt = $conexion->prepare($sql);
    if (!$stmt) {
        responderJson(false, 'Error al consultar inventario: ' . $conexion->error, null, 500);
    }
    $stmt->execute();
    $resultado = $stmt->get_result();
} else {
    $sql = "SELECT 
                h.cod_hab,
                h.num_hab,
                h.tipo_hab,
                COALESCE(NULLIF(h.pre_hab, 0), h.precio_hab, 90000) AS pre_hab,
                h.oferta_precio,
                h.oferta_inicio,
                h.oferta_fin,
                {$effectivePriceSql} AS precio_vigente,
                h.est_hab,
                h.des_hab,
                h.car_hab,
                h.img_hab
            FROM habitacion h
            WHERE h.est_hab != 'Mantenimiento'
            AND h.cod_hab NOT IN (
                SELECT d.cod_hab_det
                FROM detalle d
                INNER JOIN reservas r ON r.cod_res = d.cod_res_det
                WHERE (r.eliminada = 0 OR r.eliminada IS NULL)
                AND r.est_res NOT IN ('Cancelada', 'Cancelado')
                AND ? < r.fec_sal_res
                AND ? > r.fec_ent_res
            )
            ORDER BY CAST(h.num_hab AS UNSIGNED) ASC";

    $stmt = $conexion->prepare($sql);
    if (!$stmt) {
        responderJson(false, 'Error al consultar disponibilidad: ' . $conexion->error, null, 500);
    }

    $checkInDateTime = $fec_ent . ' 15:00:00';
    $checkOutDateTime = $fec_sal . ' 12:00:00';
    $stmt->bind_param('ss', $checkInDateTime, $checkOutDateTime);
    $stmt->execute();
    $resultado = $stmt->get_result();
}

$hostBase = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off' ? 'https://' : 'http://')
    . ($_SERVER['HTTP_HOST'] ?? '192.168.1.3')
    . '/Hotel-Aurora/';

$habitaciones = [];
while ($row = $resultado->fetch_assoc()) {
    $tipo = (string) $row['tipo_hab'];
    $tipoLower = mb_strtolower($tipo, 'UTF-8');

    $categoria = 'CONFORT';
    $imgDefault = 'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&q=85&w=1200';

    if (str_contains($tipoLower, 'suite premium')) {
        $categoria = 'SUITE PREMIUM';
        $imgDefault = 'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&q=85&w=1200';
    } elseif (str_contains($tipoLower, 'suite')) {
        $categoria = 'SUITE';
        $imgDefault = 'https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&q=85&w=1200';
    } elseif (str_contains($tipoLower, 'doble')) {
        $categoria = 'DOBLE';
        $imgDefault = 'https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&q=85&w=1200';
    } else {
        $categoria = 'SENCILLA';
        $imgDefault = 'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&q=85&w=1200';
    }

    $carHab = $row['car_hab'];
    $amenities = [];
    if ($carHab) {
        $decoded = json_decode($carHab, true);
        if (json_last_error() === JSON_ERROR_NONE && is_array($decoded)) {
            $amenities = $decoded;
        } else {
            $amenities = array_filter(array_map('trim', explode(',', $carHab)));
        }
    }
    if (empty($amenities)) {
        $amenities = ['Cama confort', 'Smart TV', 'Wi-Fi 6', 'Baño Privado'];
    }

    $precioBase = (float) $row['pre_hab'];
    $precioVigente = (float) $row['precio_vigente'];
    if ($precioVigente <= 0) {
        $precioVigente = $precioBase > 0 ? $precioBase : 90000;
    }

    $imagen = trim((string) ($row['img_hab'] ?? ''));
    if ($imagen !== '' && !str_starts_with($imagen, 'http')) {
        $imagen = $hostBase . ltrim($imagen, '/');
    } elseif ($imagen === '') {
        $imagen = $imgDefault;
    }

    $habitaciones[] = [
        'cod_hab' => (int) $row['cod_hab'],
        'num_hab' => (string) $row['num_hab'],
        'tipo_hab' => $tipo,
        'categoria' => $categoria,
        'capacidad_maxima' => (int) capacidad_habitacion($tipo)['personas'],
        'precio_base' => $precioBase,
        'precio_vigente' => $precioVigente,
        'tiene_oferta' => ($row['oferta_precio'] !== null && (float)$row['oferta_precio'] > 0 && (float)$row['oferta_precio'] < $precioBase),
        'est_hab' => (string) $row['est_hab'],
        'des_hab' => (string) ($row['des_hab'] ?: 'Habitación equipada con acabados de confort y vista serena.'),
        'car_hab' => array_values($amenities),
        'imagen' => $imagen,
        'noches' => $noches,
        'total_estancia' => round($precioVigente * $noches, 2)
    ];
}
$stmt->close();

responderJson(true, 'Consulta de habitaciones exitosa.', [
    'fec_ent' => $fec_ent,
    'fec_sal' => $fec_sal,
    'noches' => $noches,
    'total_disponibles' => count($habitaciones),
    'habitaciones' => $habitaciones
]);
