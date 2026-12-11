import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../../api/client';
import type { DisponibilidadResponse, Habitacion } from '../../api/types';
import { formatCOP, getLocalDateISO, addDaysToISO } from '../../utils/formatters';
import { ConfirmModal } from '../../components/ConfirmModal';
import { 
  Calendar, 
  Users, 
  Search, 
  Bed, 
  ArrowRight, 
  Sparkles, 
  CheckCircle2, 
  AlertCircle,
  Baby,
  ShieldAlert
} from 'lucide-react';

export const ReservarPage: React.FC = () => {
  const navigate = useNavigate();
  const hoyLocalStr = getLocalDateISO(0);
  const [fecEnt, setFecEnt] = useState(() => getLocalDateISO(0));
  const [fecSal, setFecSal] = useState(() => getLocalDateISO(2));
  const [adultos, setAdultos] = useState(2);
  const [ninos, setNinos] = useState(0);
  const [edadesNinos, setEdadesNinos] = useState<number[]>([]);
  const [categoriaFiltro, setCategoriaFiltro] = useState('Todos');
  const [habParaConfirmar, setHabParaConfirmar] = useState<Habitacion | null>(null);

  const sincronizarEdadesNinos = (cantidad: number) => {
    setEdadesNinos((prev) => {
      if (cantidad <= 0) return [];
      const next = prev.slice(0, cantidad);
      while (next.length < cantidad) next.push(5);
      return next;
    });
  };

  // Manejadores con límite máximo de 5 personas (Suite/Suite Premium)
  const handleCambioAdultos = (nuevoAdultos: number) => {
    if (nuevoAdultos + ninos > 5) {
      const ajustadoNinos = Math.max(0, 5 - nuevoAdultos);
      setNinos(ajustadoNinos);
      sincronizarEdadesNinos(ajustadoNinos);
    }
    setAdultos(nuevoAdultos);
  };

  const handleCambioNinos = (nuevoNinos: number) => {
    if (adultos + nuevoNinos > 5) {
      setAdultos(Math.max(1, 5 - nuevoNinos));
    }
    setNinos(nuevoNinos);
    sincronizarEdadesNinos(nuevoNinos);
  };

  const totalHuespedes = adultos + ninos;

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['disponibilidad', fecEnt, fecSal],
    queryFn: () =>
      apiFetch<DisponibilidadResponse>(
        `/habitaciones_disponibles.php?fec_ent=${fecEnt}&fec_sal=${fecSal}`
      ),
  });

  const categorias = ['Todos', 'Sencilla', 'Doble', 'Suite', 'Suite Premium'];

  const habitacionesFiltradas = (data?.habitaciones || []).filter((h) => {
    if (categoriaFiltro === 'Todos') return true;
    return h.categoria.toLowerCase().includes(categoriaFiltro.toLowerCase());
  });

  const handleAbrirConfirmacion = (hab: Habitacion) => {
    setHabParaConfirmar(hab);
  };

  const handleConfirmarSeleccion = () => {
    if (!habParaConfirmar) return;
    const hab = habParaConfirmar;
    setHabParaConfirmar(null);
    navigate('/cliente/resumen', {
      state: {
        habitacion: hab,
        fec_ent: fecEnt,
        fec_sal: fecSal,
        adultos,
        ninos,
        edades_ninos: edadesNinos,
        noches: data?.noches || 1,
      },
    });
  };

  return (
    <div className="flex flex-col gap-5 pb-36">
      {/* Banner Superior */}
      <div className="flex flex-col gap-1">
        <div className="inline-flex items-center gap-1.5 self-start px-3 py-1 rounded-full bg-[#ACEEEE]/50 text-[#004F50] text-xs font-semibold uppercase tracking-wider">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Santuario & Confort</span>
        </div>
        <h1 className="font-headline text-2xl font-bold text-[#001D33] mt-1">
          Encuentra tu estancia
        </h1>
        <p className="text-xs text-[#404848]">
          Tarifas exclusivas y disponibilidad en tiempo real en Hotel Aurora.
        </p>
      </div>

      {/* Buscador de Parámetros */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col gap-3.5">
        {/* Fechas de Estancia (Diseño alineado sin desbordes) */}
        <div className="bg-[#EDF4FF] rounded-xl p-3 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-[#0F4646]/10 flex items-center justify-center text-[#0F4646]">
                <Calendar className="w-4 h-4" />
              </div>
              <span className="text-[10px] uppercase font-bold text-[#404848] tracking-wider">
                Fechas de Estancia
              </span>
            </div>
            {data?.noches ? (
              <span className="px-2.5 py-0.5 rounded-full bg-[#ACEEEE] text-[#004F50] text-[10px] font-bold shrink-0 shadow-xs">
                {data.noches} {data.noches === 1 ? 'noche' : 'noches'}
              </span>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="bg-white rounded-xl p-2.5 border border-slate-200/80 shadow-2xs flex flex-col">
              <label htmlFor="reserva-fec-ent" className="text-[9px] text-[#707978] font-bold uppercase tracking-wider">
                Entrada (Check-in)
              </label>
              <input
                id="reserva-fec-ent"
                type="date"
                min={hoyLocalStr}
                value={fecEnt}
                onChange={(e) => {
                  const nueva = e.target.value;
                  setFecEnt(nueva);
                  if (nueva && fecSal <= nueva) {
                    setFecSal(addDaysToISO(nueva, 1));
                  }
                }}
                className="bg-transparent text-xs font-semibold text-[#001D33] outline-none mt-1 w-full"
              />
            </div>
            <div className="bg-white rounded-xl p-2.5 border border-slate-200/80 shadow-2xs flex flex-col">
              <label htmlFor="reserva-fec-sal" className="text-[9px] text-[#707978] font-bold uppercase tracking-wider">
                Salida (Check-out)
              </label>
              <input
                id="reserva-fec-sal"
                type="date"
                min={addDaysToISO(fecEnt, 1)}
                value={fecSal}
                onChange={(e) => setFecSal(e.target.value)}
                className="bg-transparent text-xs font-semibold text-[#001D33] outline-none mt-1 w-full"
              />
            </div>
          </div>
        </div>

        {/* Ocupación: Adultos y Niños con Restricción Máxima de 5 personas */}
        <div className="bg-[#EDF4FF] rounded-xl p-3 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-[#0F4646]/10 flex items-center justify-center text-[#0F4646]">
                <Users className="w-4 h-4" />
              </div>
              <span className="text-[10px] uppercase font-bold text-[#404848] tracking-wider">
                Ocupación de Huéspedes
              </span>
            </div>
            <span className="text-[10px] font-bold text-[#0F4646] bg-white px-2 py-0.5 rounded-full border border-slate-200/60">
              {totalHuespedes} de 5 máx.
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {/* Adultos */}
            <div className="bg-white rounded-xl p-2.5 border border-slate-200/80 shadow-2xs flex flex-col">
              <label htmlFor="reserva-adultos" className="text-[9px] text-[#707978] font-bold uppercase tracking-wider flex items-center gap-1">
                <Users className="w-3 h-3 text-[#2C5E5E]" /> Adultos
              </label>
              <select
                id="reserva-adultos"
                value={adultos}
                onChange={(e) => handleCambioAdultos(Number(e.target.value))}
                className="bg-transparent text-xs font-semibold text-[#001D33] outline-none mt-1 cursor-pointer"
              >
                {[1, 2, 3, 4, 5].map((num) => (
                  <option key={num} value={num}>
                    {num} {num === 1 ? 'Adulto' : 'Adultos'}
                  </option>
                ))}
              </select>
            </div>

            {/* Niños */}
            <div className="bg-white rounded-xl p-2.5 border border-slate-200/80 shadow-2xs flex flex-col">
              <label htmlFor="reserva-ninos" className="text-[9px] text-[#707978] font-bold uppercase tracking-wider flex items-center gap-1">
                <Baby className="w-3 h-3 text-[#2C5E5E]" /> Niños (0-17)
              </label>
              <select
                id="reserva-ninos"
                value={ninos}
                onChange={(e) => handleCambioNinos(Number(e.target.value))}
                className="bg-transparent text-xs font-semibold text-[#001D33] outline-none mt-1 cursor-pointer"
              >
                {[0, 1, 2, 3, 4].map((num) => (
                  <option key={num} value={num}>
                    {num === 0 ? 'Sin niños' : `${num} ${num === 1 ? 'Niño' : 'Niños'}`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {ninos > 0 && (
            <div className="bg-white rounded-xl p-2.5 border border-slate-200/80 flex flex-col gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#0F4646]">
                Edad de cada niño (0–17 años)
              </span>
              <div className="grid grid-cols-2 gap-2">
                {edadesNinos.map((edad, idx) => (
                  <div key={idx} className="flex items-center justify-between bg-[#EDF4FF] rounded-lg px-2.5 py-1.5">
                    <span className="text-[11px] font-semibold text-[#404848]">Niño {idx + 1}</span>
                    <select
                      value={edad}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setEdadesNinos((prev) => prev.map((x, i) => (i === idx ? val : x)));
                      }}
                      className="bg-transparent text-xs font-bold text-[#0F4646] outline-none cursor-pointer"
                    >
                      {Array.from({ length: 18 }, (_, a) => (
                        <option key={a} value={a}>
                          {a === 0 ? '0 años (<1)' : `${a} ${a === 1 ? 'año' : 'años'}`}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <button
          onClick={() => refetch()}
          className="w-full h-12 bg-[#0F4646] hover:bg-[#1A3B3B] active:scale-[0.98] transition-all text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 shadow-md cursor-pointer mt-1"
        >
          <Search className="w-4 h-4 text-[#ACEEEE]" />
          <span>Buscar disponibilidad</span>
        </button>
      </div>

      {/* Categorías */}
      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-[#001D33]">Categorías</span>
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {categorias.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategoriaFiltro(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                categoriaFiltro === cat
                  ? 'bg-[#2C5E5E] text-white shadow-sm'
                  : 'bg-white text-[#404848] border border-slate-100 hover:bg-slate-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Lista de Habitaciones */}
      <div className="flex flex-col gap-4">
        <div className="flex justify-between items-center text-xs text-[#404848] px-1">
          <span>
            Mostrando <strong className="text-[#001D33]">{habitacionesFiltradas.length}</strong>{' '}
            habitaciones
          </span>
        </div>

        {isLoading && (
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white rounded-2xl p-4 h-64 animate-pulse" />
            ))}
          </div>
        )}

        {error && (
          <div className="bg-[#FFDAD6] text-[#93000A] p-4 rounded-2xl flex items-center gap-3">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <div className="flex-1 text-xs">
              <p className="font-semibold">Error al cargar disponibilidad</p>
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

        {!isLoading && !error && habitacionesFiltradas.length === 0 && (
          <div className="bg-white rounded-2xl p-8 text-center flex flex-col items-center gap-2 shadow-sm">
            <Bed className="w-10 h-10 text-slate-300" />
            <h3 className="font-semibold text-sm text-[#001D33]">
              No hay habitaciones disponibles
            </h3>
            <p className="text-xs text-[#404848] max-w-xs">
              Intenta seleccionar otras fechas o cambiar el tipo de categoría.
            </p>
          </div>
        )}

        {!isLoading &&
          !error &&
          habitacionesFiltradas.map((hab) => {
            const capMax = hab.capacidad_maxima || (hab.categoria.toLowerCase().includes('sencilla') ? 3 : 5);
            const excedeCapacidad = totalHuespedes > capMax;

            return (
              <article
                key={hab.cod_hab}
                className="bg-white rounded-2xl overflow-hidden shadow-sm border border-slate-200/80 flex flex-col"
              >
                {/* Imagen o Placeholder */}
                <div className="w-full h-44 bg-[#E3EFFF] flex flex-col items-center justify-center relative overflow-hidden text-[#404848]">
                  {hab.imagen && hab.imagen.startsWith('http') ? (
                    <img
                      src={hab.imagen}
                      alt={hab.tipo_hab}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                  ) : (
                    <>
                      <Bed className="w-12 h-12 text-[#2C5E5E]/40" />
                      <span className="text-[10px] tracking-widest uppercase font-semibold text-[#404848]/70 mt-1">
                        {hab.tipo_hab}
                      </span>
                    </>
                  )}
                  <div className="absolute top-3 left-3 bg-white/95 backdrop-blur-md px-3 py-1 rounded-full text-[#0F4646] text-xs font-bold uppercase tracking-wider shadow-sm">
                    Hab. {hab.num_hab}
                  </div>
                </div>

                {/* Contenido */}
                <div className="p-4 flex flex-col gap-3.5">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[10px] text-[#236868] font-bold uppercase tracking-wider">
                        {hab.categoria}
                      </span>
                      <h2 className="font-headline text-lg font-bold text-[#001D33]">
                        Habitación {hab.num_hab}
                      </h2>
                    </div>
                    {excedeCapacidad ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold text-amber-800 bg-amber-100">
                        <ShieldAlert className="w-3 h-3" />
                        Capacidad excedida
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold text-emerald-800 bg-emerald-100">
                        <CheckCircle2 className="w-3 h-3" />
                        Disponible
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[#404848] line-clamp-2 leading-relaxed">{hab.des_hab}</p>

                  {/* Precios */}
                  <div className="bg-[#EDF4FF] rounded-xl p-3 flex items-center justify-between">
                    <div className="flex flex-col">
                      <span className="text-[10px] text-[#404848]">Precio por noche</span>
                      <span className="text-xs font-bold text-[#001D33]">
                        {formatCOP(hab.precio_vigente)}
                      </span>
                    </div>
                    <div className="flex flex-col text-right">
                      <span className="text-[10px] text-[#404848]">
                        Total estancia ({data?.noches || 1} {data?.noches === 1 ? 'noche' : 'noches'})
                      </span>
                      <span className="text-sm font-bold text-[#0F4646]">
                        {formatCOP(hab.total_estancia)}
                      </span>
                    </div>
                  </div>

                  {/* Botón Reservar con Validación de Capacidad */}
                  {excedeCapacidad ? (
                    <div className="w-full p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] text-center font-medium">
                      Esta habitación admite hasta {capMax} personas. Seleccionaste {totalHuespedes} personas.
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleAbrirConfirmacion(hab)}
                      className="w-full h-12 bg-[#0F4646] hover:bg-[#1A3B3B] active:scale-[0.98] transition-all text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-md cursor-pointer mt-1"
                    >
                      <span>Reservar Habitación {hab.num_hab}</span>
                      <ArrowRight className="w-4 h-4 text-[#ACEEEE]" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
      </div>

      {/* Diálogo de Confirmación antes de continuar a Resumen */}
      <ConfirmModal
        isOpen={!!habParaConfirmar}
        title="¿Deseas seleccionar esta habitación?"
        message={`Has elegido la Habitación ${habParaConfirmar?.num_hab} (${habParaConfirmar?.categoria}) para continuar con el proceso de reserva.`}
        detail={
          <div className="flex flex-col gap-1 text-[11px]">
            <p><strong>Fechas:</strong> {fecEnt} al {fecSal} ({data?.noches || 1} noches)</p>
            <p>
              <strong>Huéspedes:</strong> {adultos} {adultos === 1 ? 'adulto' : 'adultos'}
              {ninos > 0 ? `, ${ninos} ${ninos === 1 ? 'niño' : 'niños'} (edades: ${edadesNinos.map((e) => `${e}a`).join(', ')})` : ''} (Total: {totalHuespedes})
            </p>
            <p><strong>Total estimado:</strong> {formatCOP(habParaConfirmar?.total_estancia || 0)}</p>
          </div>
        }
        confirmText="Sí, continuar"
        cancelText="Ver otras"
        onConfirm={handleConfirmarSeleccion}
        onCancel={() => setHabParaConfirmar(null)}
      />
    </div>
  );
};
