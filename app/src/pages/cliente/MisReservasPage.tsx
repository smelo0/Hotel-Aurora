import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../api/client';
import type { Reserva } from '../../api/types';
import { formatCOP, formatDateSpanish } from '../../utils/formatters';
import { ConfirmModal } from '../../components/ConfirmModal';
import {
  BookmarkCheck,
  Calendar,
  Bed,
  AlertCircle,
  RefreshCw,
  XCircle,
  CreditCard,
  X,
  Loader2,
  CheckCircle2,
  Search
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

export const MisReservasPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [busqueda, setBusqueda] = useState('');
  const [reservaParaCancelar, setReservaParaCancelar] = useState<Reserva | null>(null);
  const [cancelando, setCancelando] = useState(false);

  // Estado para pagar saldo pendiente (50% o saldo restante completo)
  const [reservaParaPagar, setReservaParaPagar] = useState<Reserva | null>(null);
  const [porcentajeAPagar, setPorcentajeAPagar] = useState<50 | 100>(100);
  const [metodoPago, setMetodoPago] = useState<MetodoPagoApp>('Wompi');
  const [tarjetaTitular, setTarjetaTitular] = useState('');
  const [tarjetaNumero, setTarjetaNumero] = useState('');
  const [tarjetaVencimiento, setTarjetaVencimiento] = useState('');
  const [tarjetaCvc, setTarjetaCvc] = useState('');
  const [bancoSeleccionado, setBancoSeleccionado] = useState('Bancolombia');
  const [errorPago, setErrorPago] = useState<string | null>(null);
  const [mostrarConfirmPago, setMostrarConfirmPago] = useState(false);
  const [pagando, setPagando] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['mis_reservas'],
    queryFn: () => apiFetch<Reserva[]>('/reservas_listar.php'),
  });

  const reservasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const list = data || [];
    if (!q) return list;
    return list.filter((r) => {
      const campos = [
        r.huesped,
        r.folio,
        r.codigo || '',
        r.referencias_pago || '',
        String(r.cod_res),
        r.habitaciones_desc,
        r.est_res,
      ];
      return campos.some((c) => c.toLowerCase().includes(q));
    });
  }, [data, busqueda]);

  const abrirModalPago = (res: Reserva) => {
    setReservaParaPagar(res);
    setErrorPago(null);
    setPorcentajeAPagar(res.pagado <= 0 ? 50 : 100);
  };

  const calcularMontoPago = (res: Reserva | null): number => {
    if (!res) return 0;
    if (porcentajeAPagar === 50 && res.pagado <= 0.01) {
      return Math.round(res.total * 0.5);
    }
    if (porcentajeAPagar === 50 && res.saldo > Math.round(res.total * 0.5) + 1) {
      return Math.round(res.saldo * 0.5);
    }
    return res.saldo;
  };

  const handlePrepararConfirmacionPago = () => {
    setErrorPago(null);
    if (metodoPago === 'Tarjeta') {
      if (!tarjetaTitular.trim() || !tarjetaNumero.trim() || !tarjetaVencimiento.trim() || !tarjetaCvc.trim()) {
        setErrorPago('Completa todos los datos de la tarjeta.');
        return;
      }
    }
    setMostrarConfirmPago(true);
  };

  const handleConfirmarPago = async () => {
    if (!reservaParaPagar) return;
    const montoAPagar = calcularMontoPago(reservaParaPagar);
    setMostrarConfirmPago(false);
    setPagando(true);
    setErrorPago(null);
    try {
      await apiFetch('/pagos_cliente_pagar.php', {
        method: 'POST',
        body: JSON.stringify({
          cod_res: reservaParaPagar.cod_res,
          porcentaje: porcentajeAPagar,
          monto: montoAPagar,
          metodo_pago: metodoPago,
          tarjeta_titular: tarjetaTitular,
          tarjeta_numero: tarjetaNumero,
          tarjeta_vencimiento: tarjetaVencimiento,
          tarjeta_cvc: tarjetaCvc,
          banco: bancoSeleccionado,
        }),
      });
      setReservaParaPagar(null);
      setTarjetaTitular('');
      setTarjetaNumero('');
      setTarjetaVencimiento('');
      setTarjetaCvc('');
      queryClient.invalidateQueries({ queryKey: ['mis_reservas'] });
      queryClient.invalidateQueries({ queryKey: ['mis_facturas'] });
      refetch();
      alert('¡Pago registrado exitosamente! Tu saldo ya fue actualizado.');
    } catch (err: any) {
      setErrorPago(err.message || 'No se pudo procesar el pago.');
    } finally {
      setPagando(false);
    }
  };

  const handleConfirmarCancelacion = async () => {
    if (!reservaParaCancelar) return;
    setCancelando(true);
    try {
      await apiFetch('/reembolsos.php', {
        method: 'POST',
        body: JSON.stringify({
          accion: 'solicitar',
          cod_res: reservaParaCancelar.cod_res,
          motivo: 'Cancelación solicitada desde la aplicación móvil',
        }),
      });
      alert('Tu solicitud de cancelación y reembolso ha sido registrada exitosamente.');
      setReservaParaCancelar(null);
      refetch();
    } catch (err: any) {
      alert(err.message || 'Error al cancelar la reserva');
    } finally {
      setCancelando(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 pb-28">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="font-headline text-2xl font-bold text-[#001D33]">Mis Reservas</h1>
          <p className="text-xs text-[#404848]">Historial y reservas activas en Hotel Aurora</p>
        </div>
        <button
          onClick={() => refetch()}
          className="w-8 h-8 rounded-full bg-[#EDF4FF] flex items-center justify-center text-[#2C5E5E] cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Buscador por referencia o nombre/habitación */}
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-[#707978] absolute left-3.5" />
        <input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por referencia (MOB/FAC/AUR), habitación o nombre..."
          className="w-full h-11 pl-10 pr-4 bg-white border border-slate-200 rounded-xl text-xs text-[#001D33] placeholder-[#707978] focus:ring-2 focus:ring-[#2C5E5E] outline-none"
        />
      </div>

      {isLoading && (
        <div className="flex flex-col gap-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-36 bg-white rounded-2xl animate-pulse" />
          ))}
        </div>
      )}

      {error && (
        <div className="bg-[#FFDAD6] text-[#93000A] p-4 rounded-2xl flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <div className="flex-1 text-xs">
            <p className="font-semibold">Error al cargar reservas</p>
            <p className="mt-0.5">{(error as any).message || 'Intente nuevamente'}</p>
          </div>
          <button
            onClick={() => refetch()}
            className="text-xs bg-white text-[#93000A] px-3 py-1 rounded-lg font-semibold"
          >
            Reintentar
          </button>
        </div>
      )}

      {!isLoading && !error && reservasFiltradas.length === 0 && (
        <div className="bg-white rounded-2xl p-8 text-center flex flex-col items-center gap-2 shadow-sm border border-slate-100">
          <BookmarkCheck className="w-10 h-10 text-slate-300" />
          <h3 className="font-semibold text-sm text-[#001D33]">
            {busqueda ? 'Sin coincidencias' : 'No tienes reservas activas'}
          </h3>
          <p className="text-xs text-[#404848] max-w-xs">
            {busqueda
              ? 'No encontramos reservas con esa referencia o nombre.'
              : 'Explora nuestras habitaciones y reserva tu próxima estadía en Aurora.'}
          </p>
        </div>
      )}

      {!isLoading &&
        !error &&
        reservasFiltradas.map((res) => {
          const estadoLower = res.est_res.toLowerCase();
          const puedePagar = res.saldo > 0 && estadoLower !== 'cancelada' && estadoLower !== 'finalizada' && estadoLower !== 'completada';
          const puedeCancelar = estadoLower === 'pendiente' || estadoLower === 'confirmada';

          return (
            <div
              key={res.cod_res}
              className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col gap-3"
            >
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[10px] text-[#2C5E5E] font-bold uppercase tracking-wider">
                    {res.codigo || `#${res.cod_res}`} · Folio #{res.folio}
                  </span>
                  <h2 className="font-headline text-base font-bold text-[#001D33] mt-0.5">
                    {res.habitaciones_desc}
                  </h2>
                  {res.referencias_pago && (
                    <p className="text-[10px] text-[#707978] mt-0.5 truncate max-w-[230px]">
                      Ref: {res.referencias_pago}
                    </p>
                  )}
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                    res.est_res === 'Confirmada'
                      ? 'bg-emerald-100 text-emerald-800'
                      : res.est_res === 'Cancelada'
                      ? 'bg-red-100 text-red-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {res.est_res}
                </span>
              </div>

              <div className="bg-[#EDF4FF] rounded-xl p-2.5 flex items-center justify-between text-xs text-[#001D33]">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#2C5E5E]" />
                  <span>
                    {formatDateSpanish(res.fec_ent_res)} → {formatDateSpanish(res.fec_sal_res)}
                  </span>
                </div>
                <div className="flex items-center gap-1 font-semibold">
                  <Bed className="w-3.5 h-3.5 text-[#2C5E5E]" />
                  <span>{res.cantidad_habitaciones} hab.</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs pt-2 border-t border-slate-100">
                <div className="flex flex-col">
                  <span className="text-[10px] text-[#404848]">Total</span>
                  <span className="font-bold text-[#001D33]">{formatCOP(res.total)}</span>
                </div>
                <div className="flex flex-col text-center">
                  <span className="text-[10px] text-[#404848]">Pagado</span>
                  <span className="font-bold text-emerald-700">{formatCOP(res.pagado)}</span>
                </div>
                <div className="flex flex-col text-right">
                  <span className="text-[10px] text-[#404848]">Saldo pendiente</span>
                  <span
                    className={`font-bold ${
                      res.saldo > 0 ? 'text-amber-600' : 'text-emerald-600'
                    }`}
                  >
                    {res.saldo > 0 ? formatCOP(res.saldo) : 'Al día'}
                  </span>
                </div>
              </div>

              {/* Acciones */}
              {estadoLower !== 'cancelada' && (
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  {puedePagar ? (
                    <button
                      type="button"
                      onClick={() => abrirModalPago(res)}
                      className="flex-1 h-9 px-3 rounded-xl bg-[#0F4646] hover:bg-[#1A3B3B] active:scale-[0.98] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5 text-[#ACEEEE]" />
                      <span>{res.pagado <= 0 ? 'Pagar 50% o Total' : `Pagar ${formatCOP(res.saldo)}`}</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Estadía liquidada
                    </span>
                  )}

                  {puedeCancelar && (
                    <button
                      type="button"
                      onClick={() => setReservaParaCancelar(res)}
                      className="h-9 px-3 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 active:scale-[0.98] text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Cancelar</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}

      {/* Modal para Pagar 50% o Saldo Pendiente */}
      {reservaParaPagar && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 pb-20 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-[380px] bg-white rounded-3xl p-5 shadow-2xl border border-slate-100 flex flex-col gap-3.5 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="font-headline text-lg font-bold text-[#001D33]">
                  Pagar Reserva #{reservaParaPagar.cod_res}
                </h3>
                <p className="text-[11px] text-[#404848]">{reservaParaPagar.habitaciones_desc}</p>
              </div>
              <button
                type="button"
                onClick={() => setReservaParaPagar(null)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-[#EDF4FF] rounded-xl p-3 flex justify-between text-xs">
              <div>
                <span className="text-[10px] text-[#404848] block">Pagado hasta hoy</span>
                <span className="font-bold text-emerald-700">{formatCOP(reservaParaPagar.pagado)}</span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-[#404848] block">Saldo pendiente</span>
                <span className="font-bold text-amber-700">{formatCOP(reservaParaPagar.saldo)}</span>
              </div>
            </div>

            {/* Opción 50% vs 100% */}
            <div className="grid grid-cols-2 gap-2">
              {reservaParaPagar.pagado <= 0.01 && (
                <button
                  type="button"
                  onClick={() => setPorcentajeAPagar(50)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    porcentajeAPagar === 50
                      ? 'bg-[#EDF4FF] border-[#2C5E5E] ring-1 ring-[#2C5E5E]'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <span className="text-xs font-bold text-[#001D33] block">Abono 50%</span>
                  <span className="text-[11px] font-bold text-[#0F4646]">
                    {formatCOP(Math.round(reservaParaPagar.total * 0.5))}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setPorcentajeAPagar(100)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  reservaParaPagar.pagado > 0.01 ? 'col-span-2' : ''
                } ${
                  porcentajeAPagar === 100
                    ? 'bg-[#EDF4FF] border-[#2C5E5E] ring-1 ring-[#2C5E5E]'
                    : 'bg-white border-slate-200'
                }`}
              >
                <span className="text-xs font-bold text-[#001D33] block">
                  {reservaParaPagar.pagado <= 0.01 ? 'Pago Total (100%)' : 'Liquidar Saldo Restante'}
                </span>
                <span className="text-[11px] font-bold text-[#0F4646]">
                  {formatCOP(reservaParaPagar.saldo)}
                </span>
              </button>
            </div>

            {/* Método de pago */}
            <div className="grid grid-cols-3 gap-2">
              {(['Wompi', 'Tarjeta', 'Transferencia'] as MetodoPagoApp[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => { setMetodoPago(m); setErrorPago(null); }}
                  className={`p-2 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
                    metodoPago === m
                      ? 'bg-[#0F4646] text-white border-[#0F4646]'
                      : 'bg-[#F7F9FF] text-[#001D33] border-slate-200'
                  }`}
                >
                  {m === 'Wompi' ? 'Wompi / PSE' : m}
                </button>
              ))}
            </div>

            {metodoPago === 'Tarjeta' && (
              <div className="flex flex-col gap-2 bg-[#F7F9FF] p-3 rounded-xl border border-slate-200">
                <input
                  type="text"
                  placeholder="Titular de la tarjeta"
                  value={tarjetaTitular}
                  onChange={(e) => setTarjetaTitular(e.target.value)}
                  className="w-full h-9 px-3 bg-white rounded-lg border border-slate-200 text-xs outline-none"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Número (4242 4242 4242 4242)"
                  value={tarjetaNumero}
                  onChange={(e) => setTarjetaNumero(e.target.value)}
                  className="w-full h-9 px-3 bg-white rounded-lg border border-slate-200 text-xs outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="MM/AA"
                    maxLength={5}
                    value={tarjetaVencimiento}
                    onChange={(e) => setTarjetaVencimiento(e.target.value)}
                    className="w-full h-9 px-3 bg-white rounded-lg border border-slate-200 text-xs outline-none"
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    placeholder="CVC"
                    maxLength={4}
                    value={tarjetaCvc}
                    onChange={(e) => setTarjetaCvc(e.target.value)}
                    className="w-full h-9 px-3 bg-white rounded-lg border border-slate-200 text-xs outline-none"
                  />
                </div>
              </div>
            )}

            {metodoPago === 'Transferencia' && (
              <select
                value={bancoSeleccionado}
                onChange={(e) => setBancoSeleccionado(e.target.value)}
                className="w-full h-10 px-3 bg-[#EDF4FF] rounded-xl text-xs font-semibold text-[#001D33] outline-none"
              >
                {BANCOS_SIMULADOS.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            )}

            {errorPago && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
                {errorPago}
              </div>
            )}

            <button
              type="button"
              onClick={handlePrepararConfirmacionPago}
              disabled={pagando}
              className="w-full h-11 rounded-xl bg-[#0F4646] hover:bg-[#1A3B3B] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
            >
              {pagando ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <span>Pagar {formatCOP(calcularMontoPago(reservaParaPagar))} ahora</span>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Modal de Confirmación de Pago */}
      <ConfirmModal
        isOpen={mostrarConfirmPago}
        title="¿Confirmar pago?"
        message={`Se procesará un pago de ${formatCOP(calcularMontoPago(reservaParaPagar))} para la Reserva #${reservaParaPagar?.cod_res}.`}
        detail={
          <div className="flex flex-col gap-1 text-[11px]">
            <p><strong>Método:</strong> {metodoPago}</p>
            <p><strong>Monto a pagar:</strong> {formatCOP(calcularMontoPago(reservaParaPagar))}</p>
            <p className="font-bold text-[#0F4646] pt-1 border-t border-slate-200 mt-1">
              Nuevo saldo restante: {formatCOP(Math.max(0, (reservaParaPagar?.saldo || 0) - calcularMontoPago(reservaParaPagar)))}
            </p>
          </div>
        }
        confirmText="Sí, realizar pago"
        cancelText="Volver"
        isLoading={pagando}
        onConfirm={handleConfirmarPago}
        onCancel={() => setMostrarConfirmPago(false)}
      />

      {/* Modal de Pregunta antes de Cancelar Reserva */}
      <ConfirmModal
        isOpen={!!reservaParaCancelar}
        title="¿Deseas cancelar esta reserva?"
        message={`¿Estás seguro de solicitar la cancelación del Folio #${reservaParaCancelar?.folio}?`}
        detail={
          <div className="flex flex-col gap-1 text-[11px]">
            <p><strong>Alojamiento:</strong> {reservaParaCancelar?.habitaciones_desc}</p>
            <p><strong>Pagado hasta hoy:</strong> {formatCOP(reservaParaCancelar?.pagado || 0)}</p>
            <p className="text-[#93000A] pt-1 font-medium">
              Política: Cancelaciones con más de 48h de anticipación reciben el 80% de reembolso; con menos de 48h reciben el 50%.
            </p>
          </div>
        }
        confirmText="Sí, cancelar reserva"
        cancelText="No, conservar estancia"
        variant="danger"
        isLoading={cancelando}
        onConfirm={handleConfirmarCancelacion}
        onCancel={() => setReservaParaCancelar(null)}
      />
    </div>
  );
};
