<?php
declare(strict_types=1);

namespace Tests\CLI;

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/../../CLI/audio_helper.php';

final class AudioHelperTest extends TestCase
{
    private string|false $previousEnv;

    protected function setUp(): void
    {
        $this->previousEnv = getenv('CLI_NO_AUDIO');
        putenv('CLI_NO_AUDIO=1');
        $_ENV['CLI_NO_AUDIO'] = '1';
    }

    protected function tearDown(): void
    {
        if ($this->previousEnv === false) {
            putenv('CLI_NO_AUDIO');
            unset($_ENV['CLI_NO_AUDIO']);
        } else {
            putenv('CLI_NO_AUDIO=' . $this->previousEnv);
            $_ENV['CLI_NO_AUDIO'] = $this->previousEnv;
        }
    }

    public function testAudioEstaDeshabilitadoCuandoCliNoAudioEsUno(): void
    {
        $this->assertTrue(isAudioDisabled());
        $this->assertFalse(isAudioPlaying());
        $this->assertFalse(startBackgroundAudio());
    }

    public function testAudioNoEstaDeshabilitadoCuandoCliNoAudioEsCero(): void
    {
        putenv('CLI_NO_AUDIO=0');
        $_ENV['CLI_NO_AUDIO'] = '0';

        $this->assertFalse(isAudioDisabled());
    }

    public function testArchivoDeAudioPorDefectoExiste(): void
    {
        $ruta = getDefaultAudioFile();
        $this->assertFileExists($ruta);
    }
}
