<?php
declare(strict_types=1);

require_once __DIR__ . '/cors_helper.php';
require_once __DIR__ . '/../../configuracion/conexion.php';

$auth = autenticarToken($conexion, 1);

if (isset($_GET['export']) && $_GET['export'] === 'csv') {
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="reporte_ingresos_' . date('Ymd_His') . '.csv"');
    $out = fopen('php://output', 'w');
    fputcsv($out, ['ID Pago', 'Cod Reserva', 'Monto COP', 'Metodo', 'Referencia', 'Fecha', 'Huesped']);

    $res = $conexion->query(
        "SELECT p.id_pago, p.cod_res_pago, p.monto, p.metodo_pago, p.referencia_pago, p.fecha_pago, u.nom_usu
         FROM pagos p
         LEFT JOIN reservas r ON r.cod_res = p.cod_res_pago
         LEFT JOIN usuario u ON u.id_usu = r.id_usu_res
         WHERE p.estado_pago = 'Aprobado'
         ORDER BY p.fecha_pago DESC"
    );
    while ($row = $res->fetch_assoc()) {
        fputcsv($out, $row);
    }
    fclose($out);
    exit();
}

// Resumen JSON
$fecDesde = $_GET['desde'] ?? date('Y-m-01');
$fecHasta = $_GET['hasta'] ?? date('Y-m-d 23:59:59');

$stmt = $conexion->prepare(
    "SELECT p.metodo_pago, COUNT(*) AS transacciones, SUM(p.monto) AS total_metodo
     FROM pagos p
     WHERE p.estado_pago = 'Aprobado'
     AND p.fecha_pago BETWEEN ? AND ?
     GROUP BY p.metodo_pago"
);
$stmt->bind_param('ss', $fecDesde, $fecHasta);
$stmt->execute();
$metodos = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
$stmt->close();

$stmtTotal = $conexion->prepare(
    "SELECT COALESCE(SUM(monto), 0) AS total_recaudado, COUNT(*) AS total_transacciones
     FROM pagos
     WHERE estado_pago = 'Aprobado'
     AND fecha_pago BETWEEN ? AND ?"
);
$stmtTotal->bind_param('ss', $fecDesde, $fecHasta);
$stmtTotal->execute();
$totales = $stmtTotal->get_result()->fetch_assoc();
$stmtTotal->close();

responderJson(true, 'Reporte de ingresos consolidado.', [
    'desde' => $fecDesde,
    'hasta' => $fecHasta,
    'total_recaudado' => (float)$totales['total_recaudado'],
    'total_transacciones' => (int)$totales['total_transacciones'],
    'desglose_metodos' => $metodos
]);
