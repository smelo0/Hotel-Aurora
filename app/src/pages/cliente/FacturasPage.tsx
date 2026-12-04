import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../api/client';
import type { Reserva } from '../../api/types';
import { formatCOP, formatDateSpanish } from '../../utils/formatters';
import { ConfirmModal } from '../../components/ConfirmModal';
import { Receipt, Share2, Printer, AlertCircle } from 'lucide-react';

export const FacturasPage: React.FC = () => {
  const { data, isLoading, error } = useQuery({
    queryKey: ['mis_facturas'],
    queryFn: () => apiFetch<Reserva[]>('/reservas_listar.php'),
  });
  const [confirmAction, setConfirmAction] = useState<{
    tipo: 'imprimir' | 'compartir';
    res: Reserva;
  } | null>(null);

  const handleShare = (folio: string, total: number) => {
    if (navigator.share) {
      navigator.share({
        title: `Factura ${folio} - Hotel Aurora`,
        text: `Detalle de factura ${folio} por valor de ${formatCOP(total)}.`,
        url: window.location.href,
      }).catch(() => {});
    } else {
      alert(`Factura ${folio} lista para compartir.`);
    }
  };

  return (
    <div className="flex flex-col gap-4 pb-20">
      <div>
        <h1 className="font-headline text-2xl font-bold text-[#001D33]">Facturas</h1>
        <p className="text-xs text-[#404848]">Comprobantes de pago y facturación electrónica</p>
      </div>

      {isLoading && (
        <div className="flex flex-col gap-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-32 bg-white rounded-2xl animate-pulse" />
          ))}
        </div>
      )}

      {error && (
        <div className="bg-[#FFDAD6] text-[#93000A] p-4 rounded-2xl flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <p className="text-xs">Error al cargar facturas</p>
        </div>
      )}

      {!isLoading && !error && (data || []).length === 0 && (
        <div className="bg-white rounded-2xl p-8 text-center flex flex-col items-center gap-2 shadow-sm border border-slate-100">
          <Receipt className="w-10 h-10 text-slate-300" />
          <h3 className="font-semibold text-sm text-[#001D33]">No hay facturas emitidas</h3>
          <p className="text-xs text-[#404848]">Tus facturas aparecerán aquí al realizar reservas.</p>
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
                  Factura de Venta
                </span>
                <h2 className="font-headline text-base font-bold text-[#001D33]">
                  Folio {res.folio}
                </h2>
                <p className="text-xs text-[#404848] mt-0.5">{formatDateSpanish(res.fec_res)}</p>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800">
                Emitida
              </span>
            </div>

            <div className="flex justify-between items-center text-xs p-2.5 bg-[#EDF4FF] rounded-xl">
              <span className="text-[#404848]">Concepto: Alojamiento</span>
              <span className="font-bold text-sm text-[#0F4646]">{formatCOP(res.total)}</span>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction({ tipo: 'imprimir', res })}
                className="flex-1 h-9 rounded-xl border border-slate-200 text-xs font-semibold text-[#001D33] flex items-center justify-center gap-1.5 hover:bg-slate-50 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Imprimir / PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction({ tipo: 'compartir', res })}
                className="h-9 px-3 rounded-xl bg-[#EDF4FF] text-[#2C5E5E] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Compartir</span>
              </button>
            </div>
          </div>
        ))}

      <ConfirmModal
        isOpen={!!confirmAction}
        title={confirmAction?.tipo === 'imprimir' ? '¿Imprimir o guardar PDF?' : '¿Compartir factura?'}
        message={
          confirmAction?.tipo === 'imprimir'
            ? `Se abrirá la vista de impresión/PDF para la factura Folio ${confirmAction.res.folio} (${formatCOP(confirmAction.res.total)}).`
            : `¿Deseas compartir el comprobante Folio ${confirmAction?.res.folio} (${formatCOP(confirmAction?.res.total || 0)})?`
        }
        confirmText={confirmAction?.tipo === 'imprimir' ? 'Continuar' : 'Compartir'}
        cancelText="Cancelar"
        onConfirm={() => {
          if (!confirmAction) return;
          const { tipo, res } = confirmAction;
          setConfirmAction(null);
          if (tipo === 'imprimir') {
            window.print();
          } else {
            handleShare(res.folio, res.total);
          }
        }}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
};
