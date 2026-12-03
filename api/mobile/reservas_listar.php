<?php
declare(strict_types=1);

require_once __DIR__ . '/cors_helper.php';
require_once __DIR__ . '/../../configuracion/conexion.php';
require_once __DIR__ . '/../../src/Database/ReservationAdditiveMigrator.php';

$auth = autenticarToken($conexion);
$id_usu = $auth['id_usu'];
$cod_rol = $auth['cod_rol_usu'];

$estado = isset($_GET['estado']) ? trim((string) $_GET['estado']) : '';

$where = ["(r.eliminada = 0 OR r.eliminada IS NULL)"];
$params = [];
$types = '';

// Si es cliente (Rol 6), SOLO ve sus propias reservas
if ($cod_rol === 6) {
    $where[] = 'r.id_usu_res = ?';
    $params[] = $id_usu;
    $types .= 'i';
} elseif (isset($_GET['id_usu']) && (int)$_GET['id_usu'] > 0) {
    // Si es admin y filtra por huésped
    $where[] = 'r.id_usu_res = ?';
    $params[] = (int) $_GET['id_usu'];
    $types .= 'i';
}

if ($estado !== '' && strtolower($estado) !== 'todas') {
    $where[] = 'r.est_res = ?';
    $params[] = $estado;
    $types .= 's';
}

$whereSql = implode(' AND ', $where);

$sql = "SELECT 
            r.cod_res,
            DATE_FORMAT(r.fec_res, '%Y-%m-%d %H:%i:%s') AS fec_res,
            DATE_FORMAT(r.fec_ent_res, '%Y-%m-%d') AS fec_ent_res,
            DATE_FORMAT(r.fec_sal_res, '%Y-%m-%d') AS fec_sal_res,
            r.est_res,
            r.not_res,
            r.id_usu_res,
            u.nom_usu AS huesped,
            u.corr_usu AS correo,
            u.doc_usu AS documento,
            COALESCE((SELECT f.folio FROM factura f WHERE f.cod_res_fac = r.cod_res AND f.tipo_fac = 'alojamiento' LIMIT 1), CONCAT('FAC-', r.cod_res)) AS folio,
            COALESCE((SELECT f.tot_fac FROM factura f WHERE f.cod_res_fac = r.cod_res AND f.tipo_fac = 'alojamiento' LIMIT 1), 0) AS total_factura,
            COALESCE((SELECT SUM(p.monto) FROM pagos p WHERE p.cod_res_pago = r.cod_res AND p.estado_pago = 'Aprobado' AND p.concepto = 'alojamiento'), 0) AS total_pagado,
            (
                SELECT GROUP_CONCAT(DISTINCT CONCAT('Hab. ', h.num_hab, ' (', h.tipo_hab, ')') SEPARATOR ', ')
                FROM detalle d
                INNER JOIN habitacion h ON h.cod_hab = d.cod_hab_det
                WHERE d.cod_res_det = r.cod_res
            ) AS habitaciones_desc,
            (
                SELECT COUNT(DISTINCT d.cod_hab_det)
                FROM detalle d
                WHERE d.cod_res_det = r.cod_res
            ) AS cantidad_habitaciones
        FROM reservas r
        LEFT JOIN usuario u ON u.id_usu = r.id_usu_res
        WHERE {$whereSql}
        ORDER BY r.cod_res DESC";

$stmt = $conexion->prepare($sql);
if (!$stmt) {
    responderJson(false, 'Error en consulta de reservas: ' . $conexion->error, null, 500);
}

if ($types !== '') {
    $stmt->bind_param($types, ...$params);
}

$stmt->execute();
$resultado = $stmt->get_result();

$reservas = [];
while ($row = $resultado->fetch_assoc()) {
    $notRes = $row['not_res'] ? json_decode((string)$row['not_res'], true) : null;
    $total = (float) $row['total_factura'];
    if ($total <= 0 && is_array($notRes) && isset($notRes['total'])) {
        $total = (float) $notRes['total'];
    }
    $pagado = (float) $row['total_pagado'];
    $saldo = max(0.0, round($total - $pagado, 2));

    $reservas[] = [
        'cod_res' => (int) $row['cod_res'],
        'folio' => (string) $row['folio'],
        'fec_res' => (string) $row['fec_res'],
        'fec_ent_res' => (string) $row['fec_ent_res'],
        'fec_sal_res' => (string) $row['fec_sal_res'],
        'est_res' => (string) $row['est_res'],
        'id_usu_res' => (int) $row['id_usu_res'],
        'huesped' => (string) ($row['huesped'] ?: 'Huésped'),
        'correo' => (string) ($row['correo'] ?: ''),
        'documento' => $row['documento'] ? 'CC ' . $row['documento'] : null,
        'cantidad_habitaciones' => (int) $row['cantidad_habitaciones'],
        'habitaciones_desc' => (string) ($row['habitaciones_desc'] ?: 'Sin habitación asignada'),
        'total' => $total,
        'pagado' => $pagado,
        'saldo' => $saldo,
        'not_res' => $notRes,
        'peticion_especial' => $notRes['peticion_especial'] ?? null,
    ];
}
$stmt->close();

responderJson(true, 'Listado de reservas obtenido.', $reservas);
