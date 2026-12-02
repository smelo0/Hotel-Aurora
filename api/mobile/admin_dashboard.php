<?php
declare(strict_types=1);

require_once __DIR__ . '/cors_helper.php';
require_once __DIR__ . '/../../configuracion/conexion.php';
require_once __DIR__ . '/../../src/Admin/AdminDashboardRepository.php';

use App\Admin\AdminDashboardRepository;

$auth = autenticarToken($conexion, 1);

$repo = new AdminDashboardRepository($conexion);
try {
    $resumen = $repo->obtenerResumen();
    responderJson(true, 'Resumen operativo cargado.', $resumen);
} catch (\Throwable $e) {
    responderJson(false, 'Error al consultar métricas: ' . $e->getMessage(), null, 500);
}
