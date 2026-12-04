<?php
declare(strict_types=1);

require_once __DIR__ . '/cors_helper.php';
require_once __DIR__ . '/../../configuracion/conexion.php';
require_once __DIR__ . '/../../vendor/autoload.php';

use App\Admin\AdminReservationHistoryRepository;

$auth = autenticarToken($conexion, 1); // Exclusivo Admin

try {
    $repo = new AdminReservationHistoryRepository($conexion);

    if (isset($_GET['cod_res']) && (int) $_GET['cod_res'] > 0) {
        $detalle = $repo->obtenerDetalle((int) $_GET['cod_res']);
        if ($detalle === null) {
            responderJson(false, 'Reserva no encontrada en historial.', null, 404);
        }
        responderJson(true, 'Detalle de historial obtenido.', $detalle);
    }

    $filtros = [
        'q' => trim((string) ($_GET['q'] ?? '')),
        'origen' => trim((string) ($_GET['origen'] ?? '')),
        'estado' => trim((string) ($_GET['estado'] ?? '')),
        'fecha_tipo' => trim((string) ($_GET['fecha_tipo'] ?? 'creacion')),
        'desde' => trim((string) ($_GET['desde'] ?? '')),
        'hasta' => trim((string) ($_GET['hasta'] ?? '')),
    ];
    $pagina = max(1, (int) ($_GET['pagina'] ?? 1));

    $datos = $repo->obtenerHistorial($filtros, $pagina);
    responderJson(true, 'Historial de reservas obtenido.', $datos);
} catch (\Throwable $e) {
    responderJson(false, 'Error al consultar el historial de reservas: ' . $e->getMessage(), null, 500);
}
