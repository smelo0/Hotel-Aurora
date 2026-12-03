<?php
declare(strict_types=1);

require_once __DIR__ . '/../includes/sesion_seguridad.php';
require_once __DIR__ . '/../configuracion/conexion.php';
require_once __DIR__ . '/../configuracion/permiso.php';
require_once __DIR__ . '/../vendor/autoload.php';

use App\Empleado\EmpleadoRepository;

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
exigir_permiso($conexion, 'operaciones.ver');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    http_response_code(405);
    echo json_encode(['status' => 'error', 'mensaje' => 'Método no permitido.'], JSON_UNESCAPED_UNICODE);
    $conexion->close();
    exit;
}

try {
    $huespedes = (new EmpleadoRepository())->fetchHuespedes($conexion);
    echo json_encode(
        ['status' => 'exito', 'huespedes' => $huespedes],
        JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE
    );
} catch (Throwable $error) {
    error_log('Error al obtener huéspedes para el panel de empleados: ' . $error->getMessage());
    http_response_code(500);
    echo json_encode(
        ['status' => 'error', 'mensaje' => 'No se pudieron obtener los huéspedes.'],
        JSON_UNESCAPED_UNICODE
    );
}

$conexion->close();
