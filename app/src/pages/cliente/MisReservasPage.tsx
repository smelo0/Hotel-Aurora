import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../api/client';
import type { Reserva } from '../../api/types';
import { formatCOP, formatDateSpanish } from '../../utils/formatters';
import { ConfirmModal } from '../../components/ConfirmModal';
import { BookmarkCheck, Calendar, Bed, AlertCircle, RefreshCw, XCircle } from 'lucide-react';

export const MisReservasPage: React.FC = () => {
  const [reservaParaCancelar, setReservaParaCancelar] = useState<Reserva | null>(null);
  const [cancelando, setCancelando] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['mis_reservas'],
    queryFn: () => apiFetch<Reserva[]>('/reservas_listar.php'),
  });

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

      {!isLoading && !error && (data || []).length === 0 && (
        <div className="bg-white rounded-2xl p-8 text-center flex flex-col items-center gap-2 shadow-sm border border-slate-100">
          <BookmarkCheck className="w-10 h-10 text-slate-300" />
          <h3 className="font-semibold text-sm text-[#001D33]">No tienes reservas activas</h3>
          <p className="text-xs text-[#404848] max-w-xs">
            Explora nuestras habitaciones y reserva tu próxima estadía en Aurora.
          </p>
        </div>
      )}

      {!isLoading &&
        !error &&
        (data || []).map((res) => (
          <div
            key={res.cod_res}
            className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col gap-3"
          >
            <div className="flex justify-between items-start">
              <div>
                <span className="text-[10px] text-[#2C5E5E] font-bold uppercase tracking-wider">
                  Folio #{res.folio}
                </span>
                <h2 className="font-headline text-base font-bold text-[#001D33] mt-0.5">
                  {res.habitaciones_desc}
                </h2>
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

            <div className="flex justify-between items-center text-xs pt-1 border-t border-slate-100">
              <div className="flex flex-col">
                <span className="text-[10px] text-[#404848]">Total Reserva</span>
                <span className="font-bold text-sm text-[#0F4646]">{formatCOP(res.total)}</span>
              </div>
              <div className="flex flex-col text-right">
                <span className="text-[10px] text-[#404848]">Saldo pendiente</span>
                <span
                  className={`font-bold text-sm ${
                    res.saldo > 0 ? 'text-amber-600' : 'text-emerald-600'
                  }`}
                >
                  {formatCOP(res.saldo)}
                </span>
              </div>
            </div>

            {/* Botón de Cancelar Reserva si aún está activa */}
            {res.est_res !== 'Cancelada' && (
              <div className="pt-2 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => setReservaParaCancelar(res)}
                  className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 active:scale-[0.98] text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Cancelar reserva</span>
                </button>
              </div>
            )}
          </div>
        ))}

      {/* Modal de Pregunta antes de Cancelar Reserva */}
      <ConfirmModal
        isOpen={!!reservaParaCancelar}
        title="¿Deseas cancelar esta reserva?"
        message={`¿Estás seguro de solicitar la cancelación del Folio #${reservaParaCancelar?.folio}?`}
        detail={
          <div className="flex flex-col gap-1 text-[11px]">
            <p><strong>Alojamiento:</strong> {reservaParaCancelar?.habitaciones_desc}</p>
            <p><strong>Total pagado/liquidado:</strong> {formatCOP(reservaParaCancelar?.total || 0)}</p>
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
