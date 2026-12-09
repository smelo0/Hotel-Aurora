<?php
declare(strict_types=1);

namespace Tests\Unit;

use App\Cancelacion\PoliticaCancelacion;
use App\Reembolso\PoliticaReembolso;
use DateTimeImmutable;
use PHPUnit\Framework\TestCase;

final class PoliticaReembolsoTest extends TestCase
{
    public function testEtiquetaVentanaCancelacionEsUnaHora(): void
    {
        $this->assertSame('1 hora', PoliticaCancelacion::etiquetaVentana());
    }

    public function testReembolsoTotalDentroDeVentanaDeArrepentimiento(): void
    {
        $fechaReserva = new DateTimeImmutable('2026-10-01 10:00:00');
        $ahora        = new DateTimeImmutable('2026-10-01 10:45:00'); // 45 min después (<= 60)
        $checkIn      = new DateTimeImmutable('2026-10-02 15:00:00'); // menos de 3 días

        $this->assertSame(100, PoliticaReembolso::porcentaje($ahora, $fechaReserva, $checkIn));
    }

    public function testReembolsoTotalConSieteOMasDiasDeAntelacion(): void
    {
        $fechaReserva = new DateTimeImmutable('2026-10-01 10:00:00');
        $ahora        = new DateTimeImmutable('2026-10-02 10:00:00');
        $checkIn      = new DateTimeImmutable('2026-10-09 10:00:00'); // exactamente 7 días

        $this->assertSame(100, PoliticaReembolso::porcentaje($ahora, $fechaReserva, $checkIn));
    }

    public function testReembolsoDelCincuentaPorCientoEntreTresYSeisDias(): void
    {
        $fechaReserva = new DateTimeImmutable('2026-10-01 10:00:00');
        $ahora        = new DateTimeImmutable('2026-10-02 10:00:00');
        $checkIn      = new DateTimeImmutable('2026-10-06 10:00:00'); // 4 días

        $this->assertSame(50, PoliticaReembolso::porcentaje($ahora, $fechaReserva, $checkIn));
    }

    public function testSinReembolsoConMenosDeTresDiasFueraDeVentana(): void
    {
        $fechaReserva = new DateTimeImmutable('2026-10-01 10:00:00');
        $ahora        = new DateTimeImmutable('2026-10-05 12:00:00');
        $checkIn      = new DateTimeImmutable('2026-10-07 15:00:00'); // ~2.1 días

        $this->assertSame(0, PoliticaReembolso::porcentaje($ahora, $fechaReserva, $checkIn));
    }

    public function testSinReembolsoCuandoCheckInYaPaso(): void
    {
        $fechaReserva = new DateTimeImmutable('2026-10-01 10:00:00');
        $ahora        = new DateTimeImmutable('2026-10-10 16:00:00');
        $checkIn      = new DateTimeImmutable('2026-10-10 15:00:00');

        $this->assertSame(0, PoliticaReembolso::porcentaje($ahora, $fechaReserva, $checkIn));
    }
}
