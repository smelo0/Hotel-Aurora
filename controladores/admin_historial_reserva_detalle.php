<?php
declare(strict_types=1);

require_once __DIR__ . '/../includes/sesion_seguridad.php';
require_once __DIR__ . '/../configuracion/conexion.php';
require_once __DIR__ . '/../configuracion/permiso.php';
require_once __DIR__ . '/../vendor/autoload.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

function responder_historial_reserva(int $statusCode, array $payload): never
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit();
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    responder_historial_reserva(405, ['status' => 'error', 'mensaje' => 'Método no permitido.']);
}

if (!isset($_SESSION['emp_auth']['id_usuario'])) {
    responder_historial_reserva(401, ['status' => 'error', 'mensaje' => 'Debes iniciar sesión como personal.']);
}
if (!usuario_tiene_permiso($conexion, 'reservas.ver')) {
    responder_historial_reserva(403, ['status' => 'error', 'mensaje' => 'No tienes permiso para ver el historial de reservas.']);
}

$reservationId = filter_input(INPUT_GET, 'id', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
if (!$reservationId) {
    responder_historial_reserva(422, ['status' => 'error', 'mensaje' => 'La reserva solicitada no es válida.']);
}

try {
    $repository = new \App\Admin\AdminReservationHistoryRepository($conexion);
    $reservation = $repository->obtenerDetalle((int) $reservationId);
    if ($reservation === null) {
        responder_historial_reserva(404, ['status' => 'error', 'mensaje' => 'No se encontró la reserva.']);
    }
    responder_historial_reserva(200, ['status' => 'exito', 'reserva' => $reservation]);
} catch (Throwable $error) {
    \App\Logger::registrarLog('ERROR', 'No se pudo cargar el detalle del historial de reservas', [
        'id_usuario' => (int) $_SESSION['emp_auth']['id_usuario'],
        'cod_res' => (int) $reservationId,
        'error' => $error->getMessage(),
    ]);
    responder_historial_reserva(500, ['status' => 'error', 'mensaje' => 'No se pudo cargar el detalle de la reserva. Inténtalo de nuevo.']);
}
