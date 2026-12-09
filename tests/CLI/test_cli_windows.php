<?php
declare(strict_types=1);

/**
 * Validación específica para Windows de los helpers de CLI.
 * Se ejecuta en el job `windows-latest` de GitHub Actions (y en desarrollo local Windows).
 */

if (PHP_OS_FAMILY !== 'Windows') {
    fwrite(STDERR, "Este script está pensado para ejecutarse en Windows.\n");
    exit(1);
}

require_once __DIR__ . '/../../CLI/audio_helper.php';

// 1. Verificar APIs de señalización de consola Windows usadas en CLI/security/auth_guard.php
if (!function_exists('sapi_windows_set_ctrl_handler')) {
    fwrite(STDERR, "Falta sapi_windows_set_ctrl_handler en PHP Windows.\n");
    exit(1);
}

// 2. Verificar que el helper de PowerShell usado en audio_helper.php responde
$psOutput = trim(runPowerShell('Write-Output "AURORA_WIN_OK"'));
if ($psOutput !== 'AURORA_WIN_OK') {
    fwrite(STDERR, "Falló runPowerShell en Windows. Salida: {$psOutput}\n");
    exit(1);
}

// 3. Verificar modo silencioso también bajo Windows
putenv('CLI_NO_AUDIO=1');
$_ENV['CLI_NO_AUDIO'] = '1';

if (!isAudioDisabled() || startBackgroundAudio() !== false || isAudioPlaying() !== false) {
    fwrite(STDERR, "CLI_NO_AUDIO=1 no deshabilitó el audio correctamente en Windows.\n");
    exit(1);
}

// 4. Verificar que existe el archivo .wav por defecto
if (!file_exists(getDefaultAudioFile())) {
    fwrite(STDERR, "No existe el archivo de audio por defecto: " . getDefaultAudioFile() . "\n");
    exit(1);
}

echo "[CLI Windows] Validación específica de Windows completada con éxito.\n";
