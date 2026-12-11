<?php
declare(strict_types=1);

namespace Tests\Unit;

use App\Reserva\RoomRateCalculator;
use InvalidArgumentException;
use PHPUnit\Framework\TestCase;

final class RoomRateCalculatorTest extends TestCase
{
    public function testStandardNightlyRateNuncaEsNegativa(): void
    {
        $this->assertSame(135000.0, RoomRateCalculator::standardNightlyRate('Doble', 135000.0));
        $this->assertSame(0.0, RoomRateCalculator::standardNightlyRate('Sencilla', -5000.0));
    }

    public function testActiveOfferPriceDevuelvePrecioSiHoyEstaEnRango(): void
    {
        $precio = RoomRateCalculator::activeOfferPrice(
            99000.0,
            '2026-10-01',
            '2026-10-31',
            '2026-10-15'
        );

        $this->assertSame(99000.0, $precio);
    }

    public function testActiveOfferPriceDevuelveNullSiOfertaExpiroOEsInvalida(): void
    {
        $this->assertNull(RoomRateCalculator::activeOfferPrice(99000.0, '2026-10-01', '2026-10-10', '2026-10-15'));
        $this->assertNull(RoomRateCalculator::activeOfferPrice(99000.0, '2026-10-20', '2026-10-31', '2026-10-15'));
        $this->assertNull(RoomRateCalculator::activeOfferPrice(0.0, null, null, '2026-10-15'));
        $this->assertNull(RoomRateCalculator::activeOfferPrice(null, null, null, '2026-10-15'));
    }

    public function testNightlyRateLanzaExcepcionSiNoHayPersonas(): void
    {
        $this->expectException(InvalidArgumentException::class);
        RoomRateCalculator::nightlyRate('Suite', 200000.0, 0);
    }

    public function testNightlyRateNoAplicaRecargoPorPersonas(): void
    {
        $this->assertSame(200000.0, RoomRateCalculator::nightlyRate('Suite', 200000.0, 4));
    }
}
