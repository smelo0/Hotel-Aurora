<?php
declare(strict_types=1);

namespace Tests\Unit;

use App\Empleado\EmpleadoService;
use InvalidArgumentException;
use PHPUnit\Framework\TestCase;

final class EmpleadoServiceTest extends TestCase
{
    public function testMapeaPrioridadesEntreInterfazYBaseDeDatos(): void
    {
        $this->assertSame('Alta', EmpleadoService::prioridadTareaParaBaseDatos('URGENTE'));
        $this->assertSame('Media', EmpleadoService::prioridadTareaParaBaseDatos('MODERADO'));
        $this->assertSame('Baja', EmpleadoService::prioridadTareaParaBaseDatos('BAJO'));

        $this->assertSame('URGENTE', EmpleadoService::prioridadTareaParaInterfaz('Alta'));
        $this->assertSame('MODERADO', EmpleadoService::prioridadTareaParaInterfaz('Media'));
        $this->assertSame('BAJO', EmpleadoService::prioridadTareaParaInterfaz('Baja'));
    }

    public function testPrioridadInvalidaLanzaExcepcion(): void
    {
        $this->expectException(InvalidArgumentException::class);
        EmpleadoService::prioridadTareaParaBaseDatos('CRITICA');
    }

    public function testCrearObservacionHabitacionSoloGuardaTextoEnMantenimiento(): void
    {
        $this->assertSame('', EmpleadoService::crearObservacionHabitacion('Disponible', 'Urgente', 'Ignorado'));

        $obs = EmpleadoService::crearObservacionHabitacion('Mantenimiento', 'Urgente', '  Fuga en lavamanos  ');
        $this->assertSame("Prioridad: Urgente\nFuga en lavamanos", $obs);
    }

    public function testValidarDatosTareaRechazaTituloVacio(): void
    {
        $this->expectException(InvalidArgumentException::class);
        EmpleadoService::validarDatosTarea('', 'LIMPIEZA', 'Revisar habitación 201', 'MODERADO');
    }
}
