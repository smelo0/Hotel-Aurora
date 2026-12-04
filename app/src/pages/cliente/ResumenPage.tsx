import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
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
  CreditCard,
  Building2
} from 'lucide-react';

type MetodoPagoApp = 'Wompi' | 'Tarjeta' | 'Transferencia';

const BANCOS_SIMULADOS = [
  'Bancolombia',
  'Davivienda',
  'Banco de Bogotá',
  'BBVA Colombia',
  'Nequi',
  'Banco de prueba (rechaza)',
];

export const ResumenPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const state = location.state as {
    habitacion: Habitacion;
    fec_ent: string;
    fec_sal: string;
    adultos: number;
    ninos?: number;
    edades_ninos?: number[];
    noches: number;
  } | null;

  const [peticionEspecial, setPeticionEspecial] = useState('');
  const [porcentajePago, setPorcentajePago] = useState<100 | 50>(100);
  const [metodoPago, setMetodoPago] = useState<MetodoPagoApp>('Wompi');

  // Campos pasarela simulada (idénticos a la página principal)
  const [tarjetaTitular, setTarjetaTitular] = useState('');
  const [tarjetaNumero, setTarjetaNumero] = useState('');
  const [tarjetaVencimiento, setTarjetaVencimiento] = useState('');
  const [tarjetaCvc, setTarjetaCvc] = useState('');
  const [bancoSeleccionado, setBancoSeleccionado] = useState('Bancolombia');

  const [errorPago, setErrorPago] = useState<string | null>(null);
  const [procesando, setProcesando] = useState(false);
  const [mostrarModalConfirmacion, setMostrarModalConfirmacion] = useState(false);
  const [resultadoExitoso, setResultadoExitoso] = useState<{
    cod_res: number;
    folio: string;
    total: number;
    monto_cobrado: number;
    saldo_pendiente: number;
    modalidad_pago: string;
    metodo_pago: string;
    estado: string;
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
  const edadesNinos = state.edades_ninos || [];
  const totalHuespedes = adultos + ninos;
  const subtotal = habitacion.precio_vigente * noches;
  const iva = Math.round(subtotal * 0.19);
  const totalConIva = subtotal + iva;

  const montoACobrar = porcentajePago === 50 ? Math.round(totalConIva * 0.5) : totalConIva;
  const saldoCheckIn = Math.max(0, totalConIva - montoACobrar);

  const handleAbrirConfirmacion = () => {
    setErrorPago(null);
    if (metodoPago === 'Tarjeta') {
      if (!tarjetaTitular.trim() || !tarjetaNumero.trim() || !tarjetaVencimiento.trim() || !tarjetaCvc.trim()) {
        setErrorPago('Completa todos los datos de la tarjeta antes de continuar.');
        return;
      }
    }
    setMostrarModalConfirmacion(true);
  };

  const ejecutarCreacionReserva = async () => {
    setMostrarModalConfirmacion(false);
    setErrorPago(null);
    setProcesando(true);
    try {
      const res = await apiFetch<any>('/reservas_crear.php', {
        method: 'POST',
        body: JSON.stringify({
          fec_ent_res: fec_ent,
          fec_sal_res: fec_sal,
          adultos,
          ninos,
          edades_ninos: ninos > 0 ? edadesNinos : [],
          habitaciones: [{ cod_hab: habitacion.cod_hab }],
          metodo_pago: metodoPago,
          porcentaje_pago: porcentajePago,
          peticion_especial: peticionEspecial,
          tarjeta_titular: tarjetaTitular,
          tarjeta_numero: tarjetaNumero,
          tarjeta_vencimiento: tarjetaVencimiento,
          tarjeta_cvc: tarjetaCvc,
          banco: bancoSeleccionado,
        }),
      });

      queryClient.invalidateQueries({ queryKey: ['mis_reservas'] });
      queryClient.invalidateQueries({ queryKey: ['mis_facturas'] });

      setResultadoExitoso({
        cod_res: res.cod_res,
        folio: res.folio,
        total: res.total,
        monto_cobrado: res.monto_cobrado ?? montoACobrar,
        saldo_pendiente: res.saldo_pendiente ?? saldoCheckIn,
        modalidad_pago: res.modalidad_pago ?? (porcentajePago === 50 ? 'Abono inicial (50%)' : 'Pago Total (100%)'),
        metodo_pago: res.metodo_pago ?? metodoPago,
        estado: res.estado ?? 'Confirmada',
      });
    } catch (err: any) {
      setErrorPago(err.message || 'Error al procesar la reserva.');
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
          Reserva y Pago Confirmados
        </span>
        <h2 className="font-headline text-2xl font-bold text-[#001D33]">
          ¡Folio #{resultadoExitoso.folio}!
        </h2>
        <p className="text-xs text-[#404848] mt-2 max-w-xs">
          Tu reserva para la <strong>Habitación {habitacion.num_hab}</strong> ha sido confirmada
          y sincronizada con Hotel Aurora.
        </p>

        <div className="w-full bg-white rounded-2xl p-4 shadow-sm border border-slate-100 my-6 text-left text-xs flex flex-col gap-2.5">
          <div className="flex justify-between">
            <span className="text-[#404848]">Estado:</span>
            <span className="font-bold text-emerald-700">{resultadoExitoso.estado}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#404848]">Modalidad seleccionada:</span>
            <span className="font-semibold text-[#001D33]">{resultadoExitoso.modalidad_pago}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#404848]">Método de pago:</span>
            <span className="font-semibold text-[#001D33]">{resultadoExitoso.metodo_pago}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#404848]">Total estadía:</span>
            <span className="font-bold text-[#001D33]">{formatCOP(resultadoExitoso.total)}</span>
          </div>
          <div className="flex justify-between bg-emerald-50 p-2 rounded-lg text-emerald-900 font-semibold">
            <span>Pagado hoy:</span>
            <span>{formatCOP(resultadoExitoso.monto_cobrado)}</span>
          </div>
          {resultadoExitoso.saldo_pendiente > 0 && (
            <div className="flex justify-between bg-amber-50 p-2 rounded-lg text-amber-900 font-semibold">
              <span>Saldo pendiente:</span>
              <span>{formatCOP(resultadoExitoso.saldo_pendiente)}</span>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2 w-full max-w-xs">
          <button
            onClick={() => navigate('/cliente/mis-reservas')}
            className="w-full h-11 bg-[#0F4646] text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 shadow-sm cursor-pointer"
          >
            <span>Ir a Mis Reservas</span>
          </button>
          <button
            onClick={() => navigate('/cliente/reservar')}
            className="w-full h-11 bg-[#EDF4FF] text-[#0F4646] font-semibold text-xs rounded-xl flex items-center justify-center cursor-pointer"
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
          <div className="w-20 h-20 rounded-xl bg-[#EDF4FF] flex flex-col items-center justify-center text-[#404848] shrink-0 overflow-hidden relative">
            {habitacion.imagen ? (
              <img
                src={habitacion.imagen}
                alt={`Habitación ${habitacion.num_hab}`}
                className="w-full h-full object-cover"
              />
            ) : (
              <>
                <Bed className="w-8 h-8 text-[#2C5E5E]" />
                <span className="text-[9px] uppercase font-bold mt-1">Habitación</span>
              </>
            )}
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
              <span
                className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                  porcentajePago === 100 ? 'border-[#2C5E5E]' : 'border-slate-300'
                }`}
              >
                {porcentajePago === 100 && <span className="w-2 h-2 rounded-full bg-[#2C5E5E]" />}
              </span>
              <div className="flex flex-col">
                <span className="text-xs font-bold text-[#001D33]">
                  Pago Total (100%)
                </span>
                <span className="text-[11px] text-[#404848] mt-0.5">
                  Liquida el valor completo ahora
                </span>
                <span className="text-[10px] text-emerald-700 font-semibold mt-1">
                  Saldo restante: $0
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
              <span
                className={`mt-0.5 w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                  porcentajePago === 50 ? 'border-[#2C5E5E]' : 'border-slate-300'
                }`}
              >
                {porcentajePago === 50 && <span className="w-2 h-2 rounded-full bg-[#2C5E5E]" />}
              </span>
              <div className="flex flex-col">
                <span className="text-xs font-bold text-[#001D33]">
                  Abono Inicial (50%)
                </span>
                <span className="text-[11px] text-[#404848] mt-0.5">
                  Paga el 50% hoy para asegurar tu habitación
                </span>
                <span className="text-[10px] text-amber-700 font-semibold mt-1">
                  Saldo restante ({formatCOP(Math.round(totalConIva * 0.5))}) al check-in o desde Mis Reservas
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
              A pagar ahora ({porcentajePago}%):
            </span>
            <span className="font-headline text-lg font-black text-[#0F4646]">
              {formatCOP(montoACobrar)}
            </span>
          </div>
          {porcentajePago === 50 && (
            <div className="flex justify-between items-center text-[11px] text-amber-800 border-t border-amber-200/50 pt-1 mt-0.5">
              <span>Saldo pendiente después del abono:</span>
              <span className="font-bold">{formatCOP(saldoCheckIn)}</span>
            </div>
          )}
        </div>
      </div>

      {/* Método de Pago (Wompi, Tarjeta o Transferencia) */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#2C5E5E]" />
            <h3 className="font-headline text-sm font-bold text-[#001D33]">
              Método de Pago
            </h3>
          </div>
          <span className="px-2 py-0.5 rounded bg-[#2C5E5E] text-white text-[9px] font-bold">
            SEGURO
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => { setMetodoPago('Wompi'); setErrorPago(null); }}
            className={`p-2.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
              metodoPago === 'Wompi'
                ? 'bg-[#0F4646] text-white border-[#0F4646]'
                : 'bg-[#F7F9FF] text-[#001D33] border-slate-200'
            }`}
          >
            Wompi / PSE
          </button>
          <button
            type="button"
            onClick={() => { setMetodoPago('Tarjeta'); setErrorPago(null); }}
            className={`p-2.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
              metodoPago === 'Tarjeta'
                ? 'bg-[#0F4646] text-white border-[#0F4646]'
                : 'bg-[#F7F9FF] text-[#001D33] border-slate-200'
            }`}
          >
            Tarjeta
          </button>
          <button
            type="button"
            onClick={() => { setMetodoPago('Transferencia'); setErrorPago(null); }}
            className={`p-2.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
              metodoPago === 'Transferencia'
                ? 'bg-[#0F4646] text-white border-[#0F4646]'
                : 'bg-[#F7F9FF] text-[#001D33] border-slate-200'
            }`}
          >
            Transferencia
          </button>
        </div>

        {metodoPago === 'Wompi' && (
          <div className="p-3 bg-[#F7F9FF] rounded-xl border border-slate-200 text-xs flex flex-col gap-1">
            <p className="font-semibold text-[#001D33]">Pago directo Wompi Bancolombia</p>
            <p className="text-[11px] text-[#404848]">
              Procesa tu pago ({porcentajePago}%) con confirmación automática inmediata en el servidor.
            </p>
          </div>
        )}

        {metodoPago === 'Tarjeta' && (
          <div className="p-3 bg-[#F7F9FF] rounded-xl border border-slate-200 flex flex-col gap-2.5">
            <p className="rounded-lg bg-amber-50 p-2 text-[10px] font-semibold text-amber-800">
              Prueba simulada: usa <b>4242 4242 4242 4242</b> (fecha futura y CVC 3 dígitos).
            </p>
            <input
              type="text"
              placeholder="Titular de la tarjeta"
              value={tarjetaTitular}
              onChange={(e) => setTarjetaTitular(e.target.value)}
              className="w-full h-10 px-3 bg-white rounded-xl border border-slate-200 text-xs text-[#001D33] outline-none focus:ring-2 focus:ring-[#2C5E5E]"
            />
            <input
              type="text"
              inputMode="numeric"
              placeholder="Número de tarjeta (ej. 4242 4242 4242 4242)"
              value={tarjetaNumero}
              onChange={(e) => setTarjetaNumero(e.target.value)}
              className="w-full h-10 px-3 bg-white rounded-xl border border-slate-200 text-xs text-[#001D33] outline-none focus:ring-2 focus:ring-[#2C5E5E]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="MM/AA"
                maxLength={5}
                value={tarjetaVencimiento}
                onChange={(e) => setTarjetaVencimiento(e.target.value)}
                className="w-full h-10 px-3 bg-white rounded-xl border border-slate-200 text-xs text-[#001D33] outline-none focus:ring-2 focus:ring-[#2C5E5E]"
              />
              <input
                type="password"
                inputMode="numeric"
                placeholder="CVC"
                maxLength={4}
                value={tarjetaCvc}
                onChange={(e) => setTarjetaCvc(e.target.value)}
                className="w-full h-10 px-3 bg-white rounded-xl border border-slate-200 text-xs text-[#001D33] outline-none focus:ring-2 focus:ring-[#2C5E5E]"
              />
            </div>
          </div>
        )}

        {metodoPago === 'Transferencia' && (
          <div className="p-3 bg-[#F7F9FF] rounded-xl border border-slate-200 flex flex-col gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#001D33]">
              <Building2 className="w-4 h-4 text-[#2C5E5E]" />
              <span>Selecciona tu banco</span>
            </div>
            <select
              value={bancoSeleccionado}
              onChange={(e) => setBancoSeleccionado(e.target.value)}
              className="w-full h-10 px-3 bg-white rounded-xl border border-slate-200 text-xs font-semibold text-[#001D33] outline-none"
            >
              {BANCOS_SIMULADOS.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>
        )}

        {errorPago && (
          <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
            {errorPago}
          </div>
        )}

        <div className="flex items-center gap-1.5 text-[10px] text-[#404848] pt-1">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>Transacción con encriptación SSL de 256 bits y registro inmediato en el hotel</span>
        </div>
      </div>

      {/* Botón Principal Integrado en el Flujo */}
      <div className="mt-3 mb-10 flex flex-col gap-2">
        <button
          type="button"
          onClick={handleAbrirConfirmacion}
          disabled={procesando}
          className="w-full h-14 rounded-2xl bg-[#0F4646] hover:bg-[#1A3B3B] active:scale-[0.98] transition-all text-white font-bold text-sm flex items-center justify-center gap-2 shadow-xl disabled:opacity-50 cursor-pointer"
        >
          {procesando ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <>
              <Lock className="w-5 h-5 text-[#ACEEEE]" />
              <span>Confirmar y Pagar {formatCOP(montoACobrar)} ({porcentajePago}%)</span>
            </>
          )}
        </button>
        <p className="text-[11px] text-center text-[#707978]">
          Se te solicitará confirmación antes de procesar el cobro
        </p>
      </div>

      {/* Diálogo de Confirmación antes de crear la reserva */}
      <ConfirmModal
        isOpen={mostrarModalConfirmacion}
        title="¿Deseas confirmar y pagar tu reserva?"
        message="Verifica los detalles antes de registrar la reserva y el pago en Hotel Aurora."
        detail={
          <div className="flex flex-col gap-1 text-[11px]">
            <p><strong>Alojamiento:</strong> Habitación {habitacion.num_hab} ({habitacion.categoria})</p>
            <p><strong>Estancia:</strong> {fec_ent} al {fec_sal} ({noches} {noches === 1 ? 'noche' : 'noches'})</p>
            <p><strong>Huéspedes:</strong> {adultos} Adultos{ninos > 0 ? `, ${ninos} Niños (${edadesNinos.map((e) => `${e}a`).join(', ')})` : ''} (Total: {totalHuespedes} personas)</p>
            <p><strong>Modalidad:</strong> {porcentajePago === 100 ? 'Pago Total (100%)' : 'Abono Inicial (50%)'}</p>
            <p><strong>Método:</strong> {metodoPago}</p>
            <p className="font-bold text-[#0F4646] pt-1 border-t border-slate-200 mt-1">
              Monto a cobrar hoy: {formatCOP(montoACobrar)}
            </p>
            {porcentajePago === 50 && (
              <p className="text-amber-800 text-[10px]">
                Saldo restante: {formatCOP(saldoCheckIn)}
              </p>
            )}
          </div>
        }
        confirmText="Sí, confirmar y pagar"
        cancelText="Revisar datos"
        isLoading={procesando}
        onConfirm={ejecutarCreacionReserva}
        onCancel={() => setMostrarModalConfirmacion(false)}
      />
    </div>
  );
};
