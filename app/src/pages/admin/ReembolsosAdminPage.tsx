import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../api/client';
import { formatCOP } from '../../utils/formatters';
import { ConfirmModal } from '../../components/ConfirmModal';
import { 
  CheckCircle, 
  XCircle, 
  Clock, 
  RefreshCw 
} from 'lucide-react';

interface Reembolso {
  id_reembolso: number;
  cod_res_reemb: number;
  monto_pagado: number;
  porcentaje: number;
  monto_reembolso: number;
  motivo: string;
  estado: string;
  cliente: string;
  creado_en: string;
}

export const ReembolsosAdminPage: React.FC = () => {
  const [resolviendo, setResolviendo] = useState<number | null>(null);
  const [accionConfirmar, setAccionConfirmar] = useState<{
    id: number;
    decision: 'Aprobado' | 'Rechazado';
    reembolso: Reembolso;
  } | null>(null);

  const { data: reembolsos, refetch, isLoading } = useQuery<Reembolso[]>({
    queryKey: ['admin_reembolsos'],
    queryFn: () => apiFetch<Reembolso[]>('/reembolsos.php'),
  });

  const handleEjecutarDecision = async () => {
    if (!accionConfirmar) return;
    const { id, decision } = accionConfirmar;
    setResolviendo(id);
    try {
      await apiFetch('/reembolsos.php', {
        method: 'POST',
        body: JSON.stringify({
          accion: 'resolver',
          id_reembolso: id,
          decision,
          nota_admin: `Resolución ${decision} por Gerencia General`,
          referencia_devolucion: decision === 'Aprobado' ? `DEV-${Date.now().toString().slice(-6)}` : '',
        }),
      });
      alert(`Reembolso ${decision} con éxito.`);
      setAccionConfirmar(null);
      refetch();
    } catch (err: any) {
      alert(err.message || 'Error al resolver reembolso');
    } finally {
      setResolviendo(null);
    }
  };

  return (
    <div className="flex flex-col gap-4 pb-28">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="font-headline text-2xl font-bold text-[#001D33]">Gestión de Reembolsos</h1>
          <p className="text-xs text-[#404848]">Autorización y liquidación según Política de Cancelación</p>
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
          {[1, 2].map((i) => (
            <div key={i} className="h-36 bg-white rounded-2xl animate-pulse" />
          ))}
        </div>
      )}

      {!isLoading && (reembolsos || []).length === 0 && (
        <div className="bg-white rounded-2xl p-8 text-center flex flex-col items-center gap-2 border border-slate-100">
          <Clock className="w-10 h-10 text-slate-300" />
          <h3 className="font-semibold text-sm text-[#001D33]">No hay solicitudes pendientes</h3>
          <p className="text-xs text-[#404848]">Todas las devoluciones están al día.</p>
        </div>
      )}

      {!isLoading &&
        (reembolsos || []).map((r) => (
          <div
            key={r.id_reembolso}
            className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col gap-3"
          >
            <div className="flex justify-between items-start">
              <div>
                <span className="text-[10px] text-[#2C5E5E] font-bold uppercase tracking-wider">
                  Solicitud #{r.id_reembolso} · Reserva #{r.cod_res_reemb}
                </span>
                <h2 className="font-headline text-base font-bold text-[#001D33] mt-0.5">
                  {r.cliente || 'Huésped'}
                </h2>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                  r.estado === 'Aprobado'
                    ? 'bg-emerald-100 text-emerald-800'
                    : r.estado === 'Rechazado'
                    ? 'bg-red-100 text-red-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {r.estado}
              </span>
            </div>

            <p className="text-xs text-[#404848] italic">"{r.motivo}"</p>

            <div className="bg-[#EDF4FF] rounded-xl p-3 grid grid-cols-3 gap-2 text-center text-xs">
              <div>
                <span className="text-[10px] text-[#404848] block">Pagado</span>
                <span className="font-bold text-[#001D33]">{formatCOP(r.monto_pagado)}</span>
              </div>
              <div>
                <span className="text-[10px] text-[#404848] block">% Retorno</span>
                <span className="font-bold text-[#2C5E5E]">{r.porcentaje}%</span>
              </div>
              <div>
                <span className="text-[10px] text-[#404848] block">A Devolver</span>
                <span className="font-bold text-emerald-700">{formatCOP(r.monto_reembolso)}</span>
              </div>
            </div>

            {r.estado === 'Solicitado' && (
              <div className="flex gap-2 pt-1 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAccionConfirmar({ id: r.id_reembolso, decision: 'Aprobado', reembolso: r })}
                  disabled={resolviendo === r.id_reembolso}
                  className="flex-1 h-9 rounded-xl bg-emerald-600 active:scale-[0.98] transition-all text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>Aprobar Devolución</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAccionConfirmar({ id: r.id_reembolso, decision: 'Rechazado', reembolso: r })}
                  disabled={resolviendo === r.id_reembolso}
                  className="flex-1 h-9 rounded-xl bg-red-600 active:scale-[0.98] transition-all text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Rechazar</span>
                </button>
              </div>
            )}
          </div>
        ))}

      {/* Diálogo de Confirmación antes de Aprobar/Rechazar */}
      <ConfirmModal
        isOpen={!!accionConfirmar}
        title={accionConfirmar?.decision === 'Aprobado' ? '¿Aprobar este reembolso?' : '¿Rechazar esta solicitud?'}
        message={`Estás a punto de ${accionConfirmar?.decision.toLowerCase()} la solicitud #${accionConfirmar?.id} de ${accionConfirmar?.reembolso.cliente}.`}
        detail={
          <div className="flex flex-col gap-1 text-[11px]">
            <p><strong>Reserva:</strong> #{accionConfirmar?.reembolso.cod_res_reemb}</p>
            <p><strong>Monto a devolver:</strong> {formatCOP(accionConfirmar?.reembolso.monto_reembolso || 0)} ({accionConfirmar?.reembolso.porcentaje}%)</p>
          </div>
        }
        confirmText={accionConfirmar?.decision === 'Aprobado' ? 'Sí, aprobar reembolso' : 'Sí, rechazar solicitud'}
        variant={accionConfirmar?.decision === 'Aprobado' ? 'primary' : 'danger'}
        isLoading={!!resolviendo}
        onConfirm={handleEjecutarDecision}
        onCancel={() => setAccionConfirmar(null)}
      />
    </div>
  );
};
