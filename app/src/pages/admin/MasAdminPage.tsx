import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../api/client';
import type { Habitacion } from '../../api/types';
import { formatCOP } from '../../utils/formatters';
import { Download, Tag, RefreshCw } from 'lucide-react';

export const MasAdminPage: React.FC = () => {
  const [descargando, setDescargando] = useState(false);

  const { data: habitaciones, refetch } = useQuery<{ habitaciones: Habitacion[] }>({
    queryKey: ['admin_habitaciones_inventario'],
    queryFn: () => apiFetch<{ habitaciones: Habitacion[] }>('/habitaciones_disponibles.php?todas=1'),
  });

  const handleDescargarCSV = () => {
    setDescargando(true);
    const token = localStorage.getItem('aurora_token') || '';
    const url = `http://192.168.1.3/Hotel-Aurora/api/mobile/reporte_ingresos.php?export=csv&token=${token}`;
    window.open(url, '_blank');
    setDescargando(false);
  };

  return (
    <div className="flex flex-col gap-4 pb-20">
      <div>
        <h1 className="font-headline text-2xl font-bold text-[#001D33]">Habitaciones y Reportes</h1>
        <p className="text-xs text-[#404848]">Control de catálogo, ofertas y exportación financiera</p>
      </div>

      {/* Exportar CSV */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#EDF4FF] flex items-center justify-center text-[#2C5E5E]">
            <Download className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-headline text-sm font-bold text-[#001D33]">Reporte de Ingresos</h2>
            <p className="text-[11px] text-[#404848]">Exporta todos los pagos confirmados a CSV</p>
          </div>
        </div>
        <button
          onClick={handleDescargarCSV}
          disabled={descargando}
          className="h-9 px-3.5 bg-[#2C5E5E] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm active:scale-[0.98] transition-all"
        >
          <span>Descargar</span>
        </button>
      </div>

      {/* Inventario de Habitaciones */}
      <div className="flex justify-between items-center pt-2">
        <h3 className="font-headline text-lg font-bold text-[#001D33]">Catálogo de Habitaciones</h3>
        <button
          onClick={() => refetch()}
          className="w-7 h-7 rounded-full bg-[#EDF4FF] flex items-center justify-center text-[#2C5E5E]"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex flex-col gap-3">
        {(habitaciones?.habitaciones || []).map((h) => (
          <div
            key={h.cod_hab}
            className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex justify-between items-center"
          >
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-[#EDF4FF] flex flex-col items-center justify-center text-[#2C5E5E] shrink-0 font-bold text-xs">
                {h.num_hab}
              </div>
              <div>
                <span className="text-[10px] text-[#236868] font-bold uppercase">{h.tipo_hab}</span>
                <p className="font-bold text-sm text-[#001D33]">{formatCOP(h.precio_vigente)} / noche</p>
                <span
                  className={`inline-block text-[9px] font-bold px-2 py-0.5 rounded-full ${
                    h.est_hab === 'Disponible'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {h.est_hab}
                </span>
              </div>
            </div>
            {h.tiene_oferta && (
              <span className="flex items-center gap-1 text-[10px] font-bold bg-[#ACEEEE] text-[#004F50] px-2 py-0.5 rounded-full">
                <Tag className="w-3 h-3" />
                Oferta
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
