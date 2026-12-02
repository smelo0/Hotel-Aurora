<?php
declare(strict_types=1);

header('Content-Type: application/json');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');

$archivo = __DIR__ . '/app_activity.json';
$timeoutSegundos = 45; // Activo en los últimos 45 segundos
$estaActivo = false;

if (is_file($archivo)) {
    $contenido = @file_get_contents($archivo);
    $data = is_string($contenido) ? json_decode($contenido, true) : null;
    $ultimo = (int) ($data['last_activity'] ?? 0);
    if ($ultimo > 0 && (time() - $ultimo) <= $timeoutSegundos) {
        $estaActivo = true;
    }
}

echo json_encode($estaActivo);
