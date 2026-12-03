import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../api/client';
import { formatCOP } from '../../utils/formatters';
import { 
  Building2, 
  DoorOpen, 
  TrendingUp, 
  RefreshCw 
} from 'lucide-react';

interface DashboardStats {
  habitaciones_ocupadas: number;
  total_habitaciones: number;
  ocupacion: number;
  check_ins_hoy: number;
  ingresos_hoy: number;
}

export const DashboardPage: React.FC = () => {
  const { data, isLoading, refetch } = useQuery<DashboardStats>({
    queryKey: ['admin_dashboard'],
    queryFn: () => apiFetch<DashboardStats>('/admin_dashboard.php'),
  });

  return (
    <div className="flex flex-col gap-5 pb-20">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="font-headline text-2xl font-bold text-[#001D33]">Dashboard General</h1>
          <p className="text-xs text-[#404848]">Métricas operativas en tiempo real</p>
        </div>
        <button
          onClick={() => refetch()}
          className="w-8 h-8 rounded-full bg-[#EDF4FF] flex items-center justify-center text-[#2C5E5E]"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {/* Tarjeta Ocupación */}
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <span className="text-[10px] text-[#404848] font-bold uppercase tracking-wider">
                Ocupación
              </span>
              <div className="w-7 h-7 rounded-full bg-[#EDF4FF] flex items-center justify-center text-[#2C5E5E]">
                <Building2 className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2">
              <span className="font-headline text-2xl font-bold text-[#001D33]">
                {data?.ocupacion || 0}%
              </span>
              <p className="text-[10px] text-[#404848] mt-0.5">
                {data?.habitaciones_ocupadas || 0} de {data?.total_habitaciones || 0} hab.
              </p>
            </div>
          </div>

          {/* Check-ins hoy */}
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <span className="text-[10px] text-[#404848] font-bold uppercase tracking-wider">
                Check-ins Hoy
              </span>
              <div className="w-7 h-7 rounded-full bg-[#EDF4FF] flex items-center justify-center text-[#2C5E5E]">
                <DoorOpen className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2">
              <span className="font-headline text-2xl font-bold text-[#001D33]">
                {data?.check_ins_hoy || 0}
              </span>
              <p className="text-[10px] text-[#404848] mt-0.5">Llegadas programadas</p>
            </div>
          </div>

          {/* Ingresos Hoy */}
          <div className="col-span-2 bg-[#2C5E5E] text-white rounded-2xl p-4 shadow-md flex justify-between items-center">
            <div className="flex flex-col">
              <span className="text-[10px] uppercase font-bold text-[#ACEEEE] tracking-wider">
                Ingresos Registrados Hoy
              </span>
              <span className="font-headline text-2xl font-bold mt-1">
                {formatCOP(data?.ingresos_hoy || 0)}
              </span>
              <span className="text-[10px] text-white/80 mt-0.5">
                Pagos confirmados en servidor
              </span>
            </div>
            <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-[#ACEEEE]" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
