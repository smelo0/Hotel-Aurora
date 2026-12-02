import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { formatCOP, formatDateSpanish } from '../../utils/formatters';
import { apiFetch } from '../../api/client';
import type { Habitacion } from '../../api/types';
import { ConfirmModal } from '../../components/ConfirmModal';
import { 
  ArrowLeft, 
  Lock, 
  Bed, 
  Users, 
  Baby,
  CheckCircle2, 
  Loader2, 
  ShieldCheck,
  CreditCard
} from 'lucide-react';

export const ResumenPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as {
    habitacion: Habitacion;
    fec_ent: string;
    fec_sal: string;
    adultos: number;
    ninos?: number;
    noches: number;
  } | null;

  const [peticionEspecial, setPeticionEspecial] = useState('');
  const [porcentajePago, setPorcentajePago] = useState<100 | 50>(100);
  const [procesando, setProcesando] = useState(false);
  const [mostrarModalConfirmacion, setMostrarModalConfirmacion] = useState(false);
  const [resultadoExitoso, setResultadoExitoso] = useState<{
    cod_res: number;
    folio: string;
    total: number;
    monto_cobrado: number;
    saldo_pendiente: number;
    modalidad_pago: string;
  } | null>(null);

  if (!state || !state.habitacion) {
    return (
      <div className="p-8 text-center flex flex-col items-center gap-3">
        <p className="text-sm text-[#404848]">No hay ninguna habitación seleccionada.</p>
        <button
          onClick={() => navigate('/cliente/reservar')}
          className="text-xs font-semibold text-[#2C5E5E] underline"
        >
          Volver a búsqueda
        </button>
      </div>
    );
  }

  const { habitacion, fec_ent, fec_sal, adultos, noches } = state;
  const ninos = state.ninos || 0;
  const totalHuespedes = adultos + ninos;
  const subtotal = habitacion.precio_vigente * noches;
  const iva = Math.round(subtotal * 0.19);
  const totalConIva = subtotal + iva;

  // Cálculo según modalidad seleccionada
  const montoACobrar = porcentajePago === 50 ? Math.round(totalConIva * 0.5) : totalConIva;
  const saldoCheckIn = totalConIva - montoACobrar;

  const ejecutarCreacionReserva = async () => {
    setMostrarModalConfirmacion(false);
    setProcesando(true);
    try {
      const res = await apiFetch<any>('/reservas_crear.php', {
        method: 'POST',
        body: JSON.stringify({
          fec_ent_res: fec_ent,
          fec_sal_res: fec_sal,
          adultos,
          ninos,
          habitaciones: [{ cod_hab: habitacion.cod_hab }],
          metodo_pago: 'Wompi',
          porcentaje_pago: porcentajePago,
          peticion_especial: peticionEspecial,
        }),
      });

      setResultadoExitoso({
        cod_res: res.cod_res,
        folio: res.folio,
        total: res.total,
        monto_cobrado: res.monto_cobrado ?? montoACobrar,
        saldo_pendiente: res.saldo_pendiente ?? saldoCheckIn,
        modalidad_pago: res.modalidad_pago ?? (porcentajePago === 50 ? 'Abono inicial (50%)' : 'Pago Total (100%)'),
      });
    } catch (err: any) {
      alert(err.message || 'Error al procesar la reserva.');
    } finally {
      setProcesando(false);
    }
  };

  if (resultadoExitoso) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mb-4 shadow-sm">
          <CheckCircle2 className="w-10 h-10" />
        </div>
        <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold uppercase tracking-wider mb-2">
          Reserva Guardada Exitosamente
        </span>
        <h2 className="font-headline text-2xl font-bold text-[#001D33]">
          ¡Folio #{resultadoExitoso.folio}!
        </h2>
        <p className="text-xs text-[#404848] mt-2 max-w-xs">
          Tu reserva para la <strong>Habitación {habitacion.num_hab}</strong> ha sido registrada
          con el servidor de Hotel Aurora.
        </p>

        <div className="w-full bg-white rounded-2xl p-4 shadow-sm border border-slate-100 my-6 text-left text-xs flex flex-col gap-2.5">
          <div className="flex justify-between">
            <span className="text-[#404848]">Estado:</span>
            <span className="font-bold text-[#0F4646]">Pendiente de Confirmación</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#404848]">Modalidad seleccionada:</span>
            <span className="font-semibold text-[#001D33]">{resultadoExitoso.modalidad_pago}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#404848]">Total estadía:</span>
            <span className="font-bold text-[#001D33]">{formatCOP(resultadoExitoso.total)}</span>
          </div>
          <div className="flex justify-between bg-emerald-50 p-2 rounded-lg text-emerald-900 font-semibold">
            <span>Cobro procesado (Wompi):</span>
            <span>{formatCOP(resultadoExitoso.monto_cobrado)}</span>
          </div>
          {resultadoExitoso.saldo_pendiente > 0 && (
            <div className="flex justify-between bg-amber-50 p-2 rounded-lg text-amber-900 font-semibold">
              <span>Saldo a pagar al Check-in:</span>
              <span>{formatCOP(resultadoExitoso.saldo_pendiente)}</span>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2 w-full max-w-xs">
          <button
            onClick={() => navigate('/cliente/mis-reservas')}
            className="w-full h-11 bg-[#0F4646] text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 shadow-sm"
          >
            <span>Ir a Mis Reservas</span>
          </button>
          <button
            onClick={() => navigate('/cliente/reservar')}
            className="w-full h-11 bg-[#EDF4FF] text-[#0F4646] font-semibold text-xs rounded-xl flex items-center justify-center"
          >
            <span>Hacer otra reserva</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 pb-32">
      {/* Encabezado */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate(-1)}
          className="w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-[#2C5E5E] cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ACEEEE]/50 text-[#004F50] text-xs font-semibold uppercase tracking-wider">
          <Lock className="w-3.5 h-3.5" />
          <span>Reserva Protegida</span>
        </div>
      </div>

      <div>
        <p className="text-[10px] uppercase font-bold text-[#404848] tracking-widest">
          Paso 2 de 2 · Confirmación y Pago
        </p>
        <h1 className="font-headline text-2xl font-bold text-[#001D33] mt-0.5">
          Resumen de Estadía
        </h1>
      </div>

      {/* Tarjeta de Habitación */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col gap-3">
        <div className="flex gap-3">
          <div className="w-20 h-20 rounded-xl bg-[#EDF4FF] flex flex-col items-center justify-center text-[#404848] shrink-0">
            <Bed className="w-8 h-8 text-[#2C5E5E]" />
            <span className="text-[9px] uppercase font-bold mt-1">Habitación</span>
          </div>
          <div className="flex flex-col justify-between">
            <div>
              <span className="text-[10px] bg-[#EDF4FF] text-[#236868] font-bold px-2 py-0.5 rounded-full uppercase">
                {habitacion.categoria}
              </span>
              <h2 className="font-headline text-base font-bold text-[#001D33] mt-1">
                Habitación {habitacion.num_hab}
              </h2>
            </div>
            <div className="flex items-center gap-2 text-xs text-[#404848]">
              <Users className="w-3.5 h-3.5 text-[#0F4646]" />
              <span>{adultos} Adultos</span>
              {ninos > 0 && (
                <>
                  <span>•</span>
                  <span className="flex items-center gap-0.5">
                    <Baby className="w-3 h-3 text-[#0F4646]" /> {ninos} {ninos === 1 ? 'Niño' : 'Niños'}
                  </span>
                </>
              )}
              <span>•</span>
              <span>{noches} {noches === 1 ? 'Noche' : 'Noches'}</span>
            </div>
          </div>
        </div>

        {/* Fechas */}
        <div className="grid grid-cols-2 gap-2 bg-[#EDF4FF] rounded-xl p-3 mt-1">
          <div className="flex flex-col">
            <span className="text-[10px] text-[#404848] font-bold uppercase tracking-wider">
              Entrada
            </span>
            <span className="text-xs font-bold text-[#001D33] mt-0.5">
              {formatDateSpanish(fec_ent)}
            </span>
            <span className="text-[10px] text-[#404848]">Check-in: 15:00</span>
          </div>
          <div className="flex flex-col">
            <span className="text-[10px] text-[#404848] font-bold uppercase tracking-wider">
              Salida
            </span>
            <span className="text-xs font-bold text-[#001D33] mt-0.5">
              {formatDateSpanish(fec_sal)}
            </span>
            <span className="text-[10px] text-[#404848]">Check-out: 12:00</span>
          </div>
        </div>
      </div>

      {/* Modalidad de Cobro (100% o 50% igual a la página principal) */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col gap-3">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#404848]">
            Modalidad de Cobro
          </span>
          <p className="text-xs text-[#707978] mt-0.5">
            Selecciona el porcentaje a cancelar para garantizar tu reserva
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2.5">
          {/* Opción 100% */}
          <button
            type="button"
            onClick={() => setPorcentajePago(100)}
            className={`p-3.5 rounded-xl border text-left transition-all flex items-start justify-between cursor-pointer ${
              porcentajePago === 100
                ? 'bg-[#EDF4FF] border-[#2C5E5E] ring-1 ring-[#2C5E5E]'
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-start gap-3">
              <input
                type="radio"
                name="porcentaje"
                checked={porcentajePago === 100}
                onChange={() => setPorcentajePago(100)}
                className="accent-[#2C5E5E] mt-0.5"
              />
              <div className="flex flex-col">
                <span className="text-xs font-bold text-[#001D33]">
                  Pago Total (100%)
                </span>
                <span className="text-[11px] text-[#404848] mt-0.5">
                  Liquida el valor completo ahora con Wompi
                </span>
                <span className="text-[10px] text-emerald-700 font-semibold mt-1">
                  Saldo en recepción al check-in: $0
                </span>
              </div>
            </div>
            <span className="text-xs font-bold text-[#0F4646] shrink-0">
              {formatCOP(totalConIva)}
            </span>
          </button>

          {/* Opción 50% */}
          <button
            type="button"
            onClick={() => setPorcentajePago(50)}
            className={`p-3.5 rounded-xl border text-left transition-all flex items-start justify-between cursor-pointer ${
              porcentajePago === 50
                ? 'bg-[#EDF4FF] border-[#2C5E5E] ring-1 ring-[#2C5E5E]'
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-start gap-3">
              <input
                type="radio"
                name="porcentaje"
                checked={porcentajePago === 50}
                onChange={() => setPorcentajePago(50)}
                className="accent-[#2C5E5E] mt-0.5"
              />
              <div className="flex flex-col">
                <span className="text-xs font-bold text-[#001D33]">
                  Abono Inicial (50%)
                </span>
                <span className="text-[11px] text-[#404848] mt-0.5">
                  Paga el 50% hoy para asegurar tu habitación
                </span>
                <span className="text-[10px] text-amber-700 font-semibold mt-1">
                  Paga el 50% restante ({formatCOP(Math.round(totalConIva * 0.5))}) en recepción al check-in
                </span>
              </div>
            </div>
            <span className="text-xs font-bold text-[#0F4646] shrink-0">
              {formatCOP(Math.round(totalConIva * 0.5))}
            </span>
          </button>
        </div>
      </div>

      {/* Peticiones Especiales */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col gap-2">
        <label className="text-xs font-semibold text-[#001D33]">
          Notas o peticiones especiales <span className="text-slate-400 font-normal">(Opcional)</span>
        </label>
        <textarea
          rows={3}
          value={peticionEspecial}
          onChange={(e) => setPeticionEspecial(e.target.value)}
          placeholder="Ej. Cama adicional, hora estimada de llegada..."
          className="w-full p-3 bg-[#EDF4FF] rounded-xl text-xs text-[#001D33] placeholder-slate-400 focus:bg-white focus:ring-2 focus:ring-[#2C5E5E] outline-none transition-all resize-none"
        />
      </div>

      {/* Desglose de Pago */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col gap-2.5 text-xs text-[#001D33]">
        <h3 className="font-headline text-base font-bold text-[#001D33] mb-1">
          Desglose de Pago
        </h3>
        <div className="flex justify-between">
          <span className="text-[#404848]">Tarifa por noche</span>
          <span>{formatCOP(habitacion.precio_vigente)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#404848]">Estancia</span>
          <span>{noches} {noches === 1 ? 'noche' : 'noches'}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#404848]">Subtotal</span>
          <span>{formatCOP(subtotal)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#404848]">IVA (19%)</span>
          <span>{formatCOP(iva)}</span>
        </div>
        <div className="h-px bg-slate-100 my-1" />
        <div className="flex justify-between items-baseline pt-1">
          <span className="font-bold text-sm">Total de la estadía</span>
          <span className="font-headline text-lg font-bold text-[#001D33]">
            {formatCOP(totalConIva)}
          </span>
        </div>

        {/* Resumen de cobro inmediato */}
        <div className="mt-2 p-3 bg-[#EDF4FF] rounded-xl flex flex-col gap-1.5 border border-[#2C5E5E]/20">
          <div className="flex justify-between items-center">
            <span className="font-bold text-xs text-[#0F4646]">
              A cobrar ahora ({porcentajePago}%):
            </span>
            <span className="font-headline text-lg font-black text-[#0F4646]">
              {formatCOP(montoACobrar)}
            </span>
          </div>
          {porcentajePago === 50 && (
            <div className="flex justify-between items-center text-[11px] text-amber-800 border-t border-amber-200/50 pt-1 mt-0.5">
              <span>Saldo a cancelar al Check-in:</span>
              <span className="font-bold">{formatCOP(saldoCheckIn)}</span>
            </div>
          )}
        </div>
      </div>

      {/* Pasarela Wompi */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#2C5E5E]" />
            <h3 className="font-headline text-sm font-bold text-[#001D33]">
              Pasarela de Pago Segura
            </h3>
          </div>
          <span className="px-2 py-0.5 rounded bg-[#2C5E5E] text-white text-[9px] font-bold">
            WOMPI BANCOLOMBIA
          </span>
        </div>

        <div className="p-3 bg-[#F7F9FF] rounded-xl border border-slate-200 text-xs flex flex-col gap-1">
          <p className="font-semibold text-[#001D33]">Medios de pago habilitados:</p>
          <p className="text-[11px] text-[#404848]">
            Tarjetas de crédito, débito, cuentas Bancolombia, PSE y Nequi con confirmación inmediata.
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-[10px] text-[#404848] pt-1">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>Transacción con encriptación SSL de 256 bits y antifraude</span>
        </div>
      </div>

      {/* Botón Principal Integrado en el Flujo - Con margen inferior generoso para que NUNCA se corte */}
      <div className="mt-3 mb-10 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setMostrarModalConfirmacion(true)}
          disabled={procesando}
          className="w-full h-14 rounded-2xl bg-[#0F4646] hover:bg-[#1A3B3B] active:scale-[0.98] transition-all text-white font-bold text-sm flex items-center justify-center gap-2 shadow-xl disabled:opacity-50 cursor-pointer"
        >
          {procesando ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <>
              <Lock className="w-5 h-5 text-[#ACEEEE]" />
              <span>Confirmar y Pagar {formatCOP(montoACobrar)}</span>
            </>
          )}
        </button>
        <p className="text-[11px] text-center text-[#707978]">
          Se te solicitará confirmación antes de asentar la reserva en el hotel
        </p>
      </div>

      {/* Diálogo de Confirmación antes de crear la reserva */}
      <ConfirmModal
        isOpen={mostrarModalConfirmacion}
        title="¿Deseas formalizar tu reserva?"
        message="Por favor verifica los detalles antes de registrar la reserva definitiva en el hotel."
        detail={
          <div className="flex flex-col gap-1 text-[11px]">
            <p><strong>Alojamiento:</strong> Habitación {habitacion.num_hab} ({habitacion.categoria})</p>
            <p><strong>Estancia:</strong> {fec_ent} al {fec_sal} ({noches} {noches === 1 ? 'noche' : 'noches'})</p>
            <p><strong>Huéspedes:</strong> {adultos} Adultos{ninos > 0 ? `, ${ninos} Niños` : ''} (Total: {totalHuespedes} personas)</p>
            <p><strong>Modalidad:</strong> {porcentajePago === 100 ? 'Pago Total (100%)' : 'Abono Inicial (50%)'}</p>
            <p className="font-bold text-[#0F4646] pt-1 border-t border-slate-200 mt-1">
              Monto a liquidar hoy: {formatCOP(montoACobrar)}
            </p>
            {porcentajePago === 50 && (
              <p className="text-amber-800 text-[10px]">
                Saldo restante en recepción al check-in: {formatCOP(saldoCheckIn)}
              </p>
            )}
          </div>
        }
        confirmText="Sí, formalizar reserva"
        cancelText="Revisar datos"
        isLoading={procesando}
        onConfirm={ejecutarCreacionReserva}
        onCancel={() => setMostrarModalConfirmacion(false)}
      />
    </div>
  );
};
