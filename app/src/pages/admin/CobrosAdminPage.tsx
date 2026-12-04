import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../api/client';
import type { Reserva } from '../../api/types';
import { formatCOP } from '../../utils/formatters';
import { ConfirmModal } from '../../components/ConfirmModal';
import { 
  Wallet, 
  PlusCircle, 
  CheckCircle2, 
  X, 
  RefreshCw 
} from 'lucide-react';

export const CobrosAdminPage: React.FC = () => {
  const [modalAbierto, setModalAbierto] = useState(false);
  const [reservaSeleccionada, setReservaSeleccionada] = useState<Reserva | null>(null);
  const [monto, setMonto] = useState<number>(0);
  const [metodo, setMetodo] = useState('Efectivo');
  const [referencia, setReferencia] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [mostrarConfirmacionCobro, setMostrarConfirmacionCobro] = useState(false);

  const { data: reservas, refetch } = useQuery<Reserva[]>({
    queryKey: ['admin_reservas_cobro'],
    queryFn: () => apiFetch<Reserva[]>('/reservas_listar.php'),
  });

  const abrirCobro = (r: Reserva) => {
    setReservaSeleccionada(r);
    setMonto(r.saldo > 0 ? r.saldo : r.total);
    setReferencia(`REC-${Date.now().toString().slice(-6)}`);
    setModalAbierto(true);
  };

  const solicitarConfirmacionCobro = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reservaSeleccionada || monto <= 0) return;
    setMostrarConfirmacionCobro(true);
  };

  const ejecutarRegistroCobro = async () => {
    if (!reservaSeleccionada) return;
    setMostrarConfirmacionCobro(false);
    setGuardando(true);
    try {
      await apiFetch('/pagos_manual_registrar.php', {
        method: 'POST',
        body: JSON.stringify({
          cod_res: reservaSeleccionada.cod_res,
          monto: Number(monto),
          metodo_pago: metodo,
          referencia,
        }),
      });
      alert('¡Pago registrado con éxito!');
      setModalAbierto(false);
      refetch();
    } catch (err: any) {
      alert(err.message || 'Error al registrar cobro');
    } finally {
      setGuardando(false);
    }
  };

  const reservasConSaldo = (reservas || []).filter((r) => r.saldo > 0);

  return (
    <div className="flex flex-col gap-4 pb-28">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="font-headline text-2xl font-bold text-[#001D33]">Gestión de Cobros</h1>
          <p className="text-xs text-[#404848]">Registro de pagos manuales y control de saldo</p>
        </div>
        <button
          onClick={() => refetch()}
          className="w-8 h-8 rounded-full bg-[#EDF4FF] flex items-center justify-center text-[#2C5E5E] cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      <div className="bg-[#0F4646] text-white p-4 rounded-2xl flex items-center justify-between shadow-sm">
        <div>
          <span className="text-[10px] uppercase font-bold text-[#ACEEEE] tracking-wider">
            Reservas con saldo pendiente
          </span>
          <h2 className="font-headline text-xl font-bold mt-0.5">
            {reservasConSaldo.length} pendientes
          </h2>
        </div>
        <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-white">
          <Wallet className="w-5 h-5" />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {reservasConSaldo.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center flex flex-col items-center gap-2 border border-slate-100">
            <CheckCircle2 className="w-10 h-10 text-emerald-500" />
            <h3 className="font-semibold text-sm text-[#001D33]">Al día con los cobros</h3>
            <p className="text-xs text-[#404848]">No hay reservas con saldos pendientes por liquidar.</p>
          </div>
        ) : (
          reservasConSaldo.map((r) => (
            <div
              key={r.cod_res}
              className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col gap-3"
            >
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[10px] text-[#2C5E5E] font-bold uppercase tracking-wider">
                    Folio #{r.folio} · {r.huesped || 'Cliente'}
                  </span>
                  <h3 className="font-headline text-base font-bold text-[#001D33] mt-0.5">
                    {r.habitaciones_desc}
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-800">
                  Saldo pendiente
                </span>
              </div>

              <div className="bg-[#EDF4FF] rounded-xl p-3 flex justify-between items-center text-xs">
                <div>
                  <span className="text-[10px] text-[#404848] block">Total Reserva</span>
                  <span className="font-semibold text-[#001D33]">{formatCOP(r.total)}</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-[#404848] block">Saldo por Cobrar</span>
                  <span className="font-bold text-sm text-amber-600">{formatCOP(r.saldo)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => abrirCobro(r)}
                className="w-full h-10 rounded-xl bg-[#0F4646] hover:bg-[#1A3B3B] active:scale-[0.98] transition-all text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
              >
                <PlusCircle className="w-4 h-4 text-[#ACEEEE]" />
                <span>Registrar Pago Manual</span>
              </button>
            </div>
          ))
        )}
      </div>

      {/* Modal para Registrar Cobro */}
      {modalAbierto && reservaSeleccionada && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 pb-20 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-[360px] bg-white rounded-3xl p-5 shadow-2xl border border-slate-100 flex flex-col gap-4">
            <div className="flex justify-between items-center">
              <h3 className="font-headline text-lg font-bold text-[#001D33]">
                Registrar Pago Manual
              </h3>
              <button
                type="button"
                onClick={() => setModalAbierto(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#404848]">
              Registrando cobro para Folio <strong>#{reservaSeleccionada.folio}</strong> (Saldo:{' '}
              {formatCOP(reservaSeleccionada.saldo)})
            </p>

            <form onSubmit={solicitarConfirmacionCobro} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold text-[#001D33]">Monto a cobrar</label>
                <input
                  type="number"
                  min="1"
                  max={reservaSeleccionada.saldo}
                  value={monto}
                  onChange={(e) => setMonto(Number(e.target.value))}
                  required
                  className="w-full h-11 px-3 bg-[#EDF4FF] rounded-xl text-xs font-bold text-[#001D33] outline-none focus:ring-2 focus:ring-[#2C5E5E]"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold text-[#001D33]">Método de pago</label>
                <select
                  value={metodo}
                  onChange={(e) => setMetodo(e.target.value)}
                  className="w-full h-11 px-3 bg-[#EDF4FF] rounded-xl text-xs font-semibold text-[#001D33] outline-none"
                >
                  <option value="Efectivo">Efectivo en recepción</option>
                  <option value="Datáfono">Datáfono / Tarjeta</option>
                  <option value="Transferencia Bancolombia">Transferencia Bancolombia</option>
                  <option value="Consignación">Consignación Bancaria</option>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold text-[#001D33]">Referencia / Comprobante</label>
                <input
                  type="text"
                  value={referencia}
                  onChange={(e) => setReferencia(e.target.value)}
                  required
                  className="w-full h-11 px-3 bg-[#EDF4FF] rounded-xl text-xs text-[#001D33] outline-none focus:ring-2 focus:ring-[#2C5E5E]"
                />
              </div>

              <button
                type="submit"
                disabled={guardando}
                className="w-full h-11 rounded-xl bg-[#0F4646] hover:bg-[#1A3B3B] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm cursor-pointer mt-2 disabled:opacity-50"
              >
                <span>Continuar a Confirmación</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Diálogo de Confirmación antes de asentar el pago en BD */}
      <ConfirmModal
        isOpen={mostrarConfirmacionCobro}
        title="¿Confirmas el registro del pago?"
        message={`Se asentará un pago de ${formatCOP(monto)} para la reserva #${reservaSeleccionada?.cod_res} (${reservaSeleccionada?.habitaciones_desc}).`}
        detail={
          <div className="flex flex-col gap-1 text-[11px]">
            <p><strong>Método:</strong> {metodo}</p>
            <p><strong>Referencia:</strong> {referencia}</p>
            <p><strong>Monto aplicado:</strong> {formatCOP(monto)}</p>
            <p className="font-bold text-[#0F4646] pt-1 border-t border-slate-200 mt-1">
              Nuevo saldo estimado: {formatCOP(Math.max(0, (reservaSeleccionada?.saldo || 0) - monto))}
            </p>
          </div>
        }
        confirmText="Sí, registrar pago"
        cancelText="Modificar monto"
        isLoading={guardando}
        onConfirm={ejecutarRegistroCobro}
        onCancel={() => setMostrarConfirmacionCobro(false)}
      />
    </div>
  );
};
