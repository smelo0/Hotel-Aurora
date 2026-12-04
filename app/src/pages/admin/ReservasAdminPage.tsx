import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../api/client';
import type {
  DisponibilidadResponse,
  Habitacion,
  HistorialReservaDetalle,
  HistorialReservaItem,
  Huesped,
  Reserva
} from '../../api/types';
import { formatCOP, formatDateSpanish, getLocalDateISO, addDaysToISO } from '../../utils/formatters';
import { ConfirmModal } from '../../components/ConfirmModal';
import { useAuth } from '../../hooks/useAuth';
import {
  Search,
  Plus,
  History,
  CalendarRange,
  UserPlus,
  Users,
  X,
  Loader2,
  Eye,
  Bed,
  LogIn,
  LogOut,
  XCircle,
  RefreshCw,
  Clock
} from 'lucide-react';

export const ReservasAdminPage: React.FC = () => {
  const { usuario } = useAuth();
  const queryClient = useQueryClient();

  const [subTab, setSubTab] = useState<'activas' | 'historial'>('activas');
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('Todas');

  // Historial filtros
  const [histBusqueda, setHistBusqueda] = useState('');
  const [histEstado, setHistEstado] = useState('');
  const [histOrigen, setHistOrigen] = useState('');
  const [detalleSeleccionado, setDetalleSeleccionado] = useState<HistorialReservaDetalle | null>(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);

  // Modal Nueva Reserva Admin
  const [modalNueva, setModalNueva] = useState(false);
  const [tipoHuesped, setTipoHuesped] = useState<'existente' | 'nuevo'>('existente');
  const [busquedaHuesped, setBusquedaHuesped] = useState('');
  const [huespedSeleccionado, setHuespedSeleccionado] = useState<Huesped | null>(null);

  // Nuevo huésped (mismas condiciones que la web)
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoTipoDoc, setNuevoTipoDoc] = useState('CC');
  const [nuevoDocumento, setNuevoDocumento] = useState('');
  const [nuevoTelefono, setNuevoTelefono] = useState('');
  const [nuevoCorreo, setNuevoCorreo] = useState('');

  // Fechas locales (nunca toISOString UTC para permitir reservar hoy después de las 7 PM)
  const hoyStr = getLocalDateISO(0);
  const mananaStr = getLocalDateISO(1);
  const [fecEnt, setFecEnt] = useState(hoyStr);
  const [fecSal, setFecSal] = useState(mananaStr);
  const [habSeleccionadaId, setHabSeleccionadaId] = useState<number>(0);
  const [adultos, setAdultos] = useState(1);
  const [ninos, setNinos] = useState(0);
  const [edadesNinos, setEdadesNinos] = useState<number[]>([]);
  const [notas, setNotas] = useState('');
  const [accionAdmin, setAccionAdmin] = useState<'guardar' | 'cobrar'>('cobrar');
  const [metodoCobro, setMetodoCobro] = useState<'Efectivo' | 'Tarjeta' | 'Transferencia'>('Efectivo');
  const [porcentajeCobro, setPorcentajeCobro] = useState<100 | 50>(100);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [confirmarCrear, setConfirmarCrear] = useState(false);
  const [creando, setCreando] = useState(false);

  // Confirmación acciones de estado en reservas existentes
  const [accionEstadoReserva, setAccionEstadoReserva] = useState<{
    reserva: Reserva;
    accion: 'checkin' | 'checkout' | 'cancelar';
    titulo: string;
    mensaje: string;
  } | null>(null);
  const [procesandoEstado, setProcesandoEstado] = useState(false);

  const { data: reservas, isLoading, refetch } = useQuery<Reserva[]>({
    queryKey: ['admin_reservas_lista'],
    queryFn: () => apiFetch<Reserva[]>('/reservas_listar.php'),
  });

  const { data: historialData, isLoading: loadingHist } = useQuery<{
    reservas: HistorialReservaItem[];
  }>({
    queryKey: ['admin_historial_lista', histBusqueda, histEstado, histOrigen],
    queryFn: () => {
      const params = new URLSearchParams();
      if (histBusqueda.trim()) params.set('q', histBusqueda.trim());
      if (histEstado) params.set('estado', histEstado);
      if (histOrigen) params.set('origen', histOrigen);
      return apiFetch<{ reservas: HistorialReservaItem[] }>(`/admin_historial.php?${params.toString()}`);
    },
    enabled: subTab === 'historial',
  });

  const { data: huespedes } = useQuery<Huesped[]>({
    queryKey: ['admin_huespedes_lista'],
    queryFn: () => apiFetch<Huesped[]>('/admin_huespedes.php'),
    enabled: modalNueva,
  });

  const { data: disponibilidad, isFetching: loadingDisp } = useQuery<DisponibilidadResponse>({
    queryKey: ['admin_hab_disp', fecEnt, fecSal],
    queryFn: () => apiFetch<DisponibilidadResponse>(`/habitaciones_disponibles.php?fec_ent=${fecEnt}&fec_sal=${fecSal}`),
    enabled: modalNueva && Boolean(fecEnt) && Boolean(fecSal) && fecSal > fecEnt,
  });

  const reservasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return (reservas || []).filter((r) => {
      if (filtroEstado !== 'Todas' && r.est_res.toLowerCase() !== filtroEstado.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      const campos = [
        r.huesped,
        r.correo || '',
        r.documento || '',
        r.folio,
        r.codigo || '',
        r.referencias_pago || '',
        String(r.cod_res),
        r.habitaciones_desc,
      ];
      return campos.some((c) => c.toLowerCase().includes(q));
    });
  }, [reservas, busqueda, filtroEstado]);

  const huespedesFiltrados = useMemo(() => {
    const q = busquedaHuesped.trim().toLowerCase();
    const list = huespedes || [];
    if (!q) return list.slice(0, 25);
    return list
      .filter(
        (h) =>
          h.nom_usu.toLowerCase().includes(q) ||
          (h.corr_usu || '').toLowerCase().includes(q) ||
          (h.doc_usu || '').toLowerCase().includes(q)
      )
      .slice(0, 25);
  }, [huespedes, busquedaHuesped]);

  const habitacionElegida: Habitacion | undefined = useMemo(() => {
    return (disponibilidad?.habitaciones || []).find((h) => h.cod_hab === habSeleccionadaId);
  }, [disponibilidad, habSeleccionadaId]);

  const nochesCalc = disponibilidad?.noches || 1;
  const totalEstimado = habitacionElegida
    ? Math.round(habitacionElegida.precio_vigente * nochesCalc * 1.19)
    : 0;
  const montoCobroEstimado =
    accionAdmin === 'guardar'
      ? 0
      : porcentajeCobro === 50
      ? Math.round(totalEstimado * 0.5)
      : totalEstimado;

  const abrirDetalleHistorial = async (codRes: number) => {
    setCargandoDetalle(true);
    try {
      const det = await apiFetch<HistorialReservaDetalle>(`/admin_historial.php?cod_res=${codRes}`);
      setDetalleSeleccionado(det);
    } catch (err: any) {
      alert(err.message || 'No se pudo cargar el detalle');
    } finally {
      setCargandoDetalle(false);
    }
  };

  const handleValidarNuevaReserva = () => {
    setErrorForm(null);
    if (tipoHuesped === 'existente' && !huespedSeleccionado) {
      setErrorForm('Selecciona un huésped de la lista o registra uno nuevo.');
      return;
    }
    if (tipoHuesped === 'nuevo') {
      if (!nuevoNombre.trim()) {
        setErrorForm('El nombre del huésped es obligatorio.');
        return;
      }
      if (!/^[0-9]{3,12}$/.test(nuevoDocumento.trim())) {
        setErrorForm('El documento debe tener solo números, entre 3 y 12 dígitos.');
        return;
      }
      if (nuevoTelefono.trim() && !/^\+?[0-9 ]{7,20}$/.test(nuevoTelefono.trim())) {
        setErrorForm('El teléfono debe tener entre 7 y 20 caracteres numéricos.');
        return;
      }
      if (nuevoCorreo.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nuevoCorreo.trim())) {
        setErrorForm('El correo ingresado no tiene un formato válido.');
        return;
      }
    }
    if (!fecEnt || !fecSal || fecSal <= fecEnt) {
      setErrorForm('La fecha de salida debe ser posterior a la entrada.');
      return;
    }
    if (!habitacionElegida) {
      setErrorForm('Selecciona una habitación disponible.');
      return;
    }
    const totalPers = adultos + ninos;
    const cap = habitacionElegida.capacidad_maxima || 5;
    if (totalPers > cap || totalPers > 5) {
      setErrorForm(`La habitación ${habitacionElegida.num_hab} admite máximo ${cap} personas en total.`);
      return;
    }
    setConfirmarCrear(true);
  };

  const ejecutarCrearReservaAdmin = async () => {
    if (!habitacionElegida) return;
    setConfirmarCrear(false);
    setCreando(true);
    setErrorForm(null);
    try {
      const payload: Record<string, unknown> = {
        fec_ent_res: fecEnt,
        fec_sal_res: fecSal,
        adultos,
        ninos,
        edades_ninos: ninos > 0 ? edadesNinos : [],
        habitaciones: [{ cod_hab: habitacionElegida.cod_hab }],
        peticion_especial: notas.trim(),
        accion: accionAdmin,
        metodo_pago: accionAdmin === 'guardar' ? 'Recepción' : metodoCobro,
        porcentaje_pago: accionAdmin === 'guardar' ? 100 : porcentajeCobro,
        tipo_huesped: tipoHuesped,
      };

      if (tipoHuesped === 'existente' && huespedSeleccionado) {
        payload.id_usu_res = huespedSeleccionado.id_usu;
      } else {
        payload.nuevo_nombre = nuevoNombre.trim();
        payload.nuevo_tipo_documento = nuevoTipoDoc;
        payload.nuevo_documento = nuevoDocumento.trim();
        payload.nuevo_telefono = nuevoTelefono.trim();
        payload.nuevo_correo = nuevoCorreo.trim();
      }

      const res = await apiFetch<any>('/reservas_crear.php', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      alert(
        accionAdmin === 'guardar'
          ? `Reserva #${res.cod_res} guardada como Pendiente.`
          : `Reserva #${res.cod_res} creada y cobrada (${formatCOP(res.monto_cobrado || montoCobroEstimado)}).`
      );
      setModalNueva(false);
      setNuevoNombre('');
      setNuevoDocumento('');
      setNuevoTelefono('');
      setNuevoCorreo('');
      setNotas('');
      setHabSeleccionadaId(0);
      setAdultos(1);
      setNinos(0);
      setEdadesNinos([]);
      queryClient.invalidateQueries({ queryKey: ['admin_reservas_lista'] });
      queryClient.invalidateQueries({ queryKey: ['admin_historial_lista'] });
      refetch();
    } catch (err: any) {
      setErrorForm(err.message || 'Error al crear la reserva.');
    } finally {
      setCreando(false);
    }
  };

  const ejecutarAccionEstado = async () => {
    if (!accionEstadoReserva) return;
    setProcesandoEstado(true);
    try {
      const res = await fetch('http://192.168.1.3/Hotel-Aurora/api/mobile/reservas_actualizar.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cod_res: accionEstadoReserva.reserva.cod_res,
          cod_rol_usu: usuario?.cod_rol_usu || 1,
          id_usu: usuario?.id_usu || 1,
          accion: accionEstadoReserva.accion,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'No se pudo actualizar la reserva.');
      }
      setAccionEstadoReserva(null);
      refetch();
      queryClient.invalidateQueries({ queryKey: ['admin_historial_lista'] });
    } catch (err: any) {
      alert(err.message || 'Error al actualizar reserva.');
    } finally {
      setProcesandoEstado(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 pb-28">
      {/* Encabezado + Botón Nueva Reserva */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-headline text-2xl font-bold text-[#001D33]">Reservas</h1>
          <p className="text-xs text-[#404848]">Gestión operativa e historial completo</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setErrorForm(null);
            setModalNueva(true);
          }}
          className="h-10 px-3.5 rounded-xl bg-[#0F4646] hover:bg-[#1A3B3B] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4 text-[#ACEEEE]" />
          <span>Nueva</span>
        </button>
      </div>

      {/* Sub-tabs: Reservas Activas vs Historial */}
      <div className="grid grid-cols-2 bg-[#EDF4FF] p-1 rounded-xl">
        <button
          type="button"
          onClick={() => setSubTab('activas')}
          className={`py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            subTab === 'activas' ? 'bg-white text-[#0F4646] shadow-sm' : 'text-[#404848]'
          }`}
        >
          <CalendarRange className="w-3.5 h-3.5" />
          <span>Reservas ({(reservas || []).length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('historial')}
          className={`py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            subTab === 'historial' ? 'bg-white text-[#0F4646] shadow-sm' : 'text-[#404848]'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Historial</span>
        </button>
      </div>

      {subTab === 'activas' ? (
        <>
          {/* Buscador por referencia o nombre */}
          <div className="flex gap-2">
            <div className="relative flex-1 flex items-center">
              <Search className="w-4 h-4 text-[#707978] absolute left-3" />
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por nombre, referencia (MOB/FAC/AUR) o hab..."
                className="w-full h-10 pl-9 pr-3 bg-white border border-slate-200 rounded-xl text-xs text-[#001D33] outline-none focus:ring-2 focus:ring-[#2C5E5E]"
              />
            </div>
            <button
              type="button"
              onClick={() => refetch()}
              className="w-10 h-10 rounded-xl bg-[#EDF4FF] flex items-center justify-center text-[#2C5E5E] cursor-pointer shrink-0"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          {/* Chips de estado */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {['Todas', 'Confirmada', 'Pendiente', 'En Casa', 'Cancelada', 'Finalizada'].map((est) => (
              <button
                key={est}
                type="button"
                onClick={() => setFiltroEstado(est)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                  filtroEstado === est
                    ? 'bg-[#0F4646] text-white'
                    : 'bg-white border border-slate-200 text-[#404848]'
                }`}
              >
                {est}
              </button>
            ))}
          </div>

          {isLoading ? (
            <div className="flex flex-col gap-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-32 bg-white rounded-2xl animate-pulse" />
              ))}
            </div>
          ) : reservasFiltradas.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center text-xs text-[#404848] border border-slate-100">
              No se encontraron reservas con ese criterio.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {reservasFiltradas.map((r) => {
                const st = r.est_res.toLowerCase();
                return (
                  <div
                    key={r.cod_res}
                    className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col gap-2.5"
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold text-[#2C5E5E] uppercase">
                          {r.codigo || `#${r.cod_res}`} · {r.origen_res || 'Web'} · Folio #{r.folio}
                        </span>
                        <h3 className="font-headline text-base font-bold text-[#001D33] truncate">
                          {r.huesped}
                        </h3>
                        <p className="text-xs text-[#404848]">{r.habitaciones_desc}</p>
                        {r.referencias_pago && (
                          <p className="text-[10px] text-[#707978] truncate">
                            Ref. pago: {r.referencias_pago}
                          </p>
                        )}
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                          st === 'confirmada'
                            ? 'bg-emerald-100 text-emerald-800'
                            : st === 'en casa'
                            ? 'bg-sky-100 text-sky-800'
                            : st === 'cancelada'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {r.est_res}
                      </span>
                    </div>

                    <div className="bg-[#EDF4FF] rounded-xl px-3 py-2 flex justify-between text-[11px] font-semibold text-[#001D33]">
                      <span>{formatDateSpanish(r.fec_ent_res)}</span>
                      <span>→</span>
                      <span>{formatDateSpanish(r.fec_sal_res)}</span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs pt-1 border-t border-slate-100">
                      <div>
                        <span className="text-[10px] text-[#404848] block">Total</span>
                        <span className="font-bold">{formatCOP(r.total)}</span>
                      </div>
                      <div className="text-center">
                        <span className="text-[10px] text-[#404848] block">Pagado</span>
                        <span className="font-bold text-emerald-700">{formatCOP(r.pagado)}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-[#404848] block">Saldo</span>
                        <span className={`font-bold ${r.saldo > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                          {r.saldo > 0 ? formatCOP(r.saldo) : 'Al día'}
                        </span>
                      </div>
                    </div>

                    {/* Botones operativos */}
                    <div className="flex gap-2 pt-2 border-t border-slate-100">
                      {(st === 'confirmada' || st === 'pendiente') && (
                        <button
                          type="button"
                          onClick={() =>
                            setAccionEstadoReserva({
                              reserva: r,
                              accion: 'checkin',
                              titulo: '¿Registrar Check-in?',
                              mensaje: `La reserva #${r.cod_res} (${r.huesped}) pasará a "En Casa".`,
                            })
                          }
                          className="flex-1 h-8 rounded-lg bg-sky-50 text-sky-800 border border-sky-200 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <LogIn className="w-3.5 h-3.5" /> Check-in
                        </button>
                      )}
                      {st === 'en casa' && (
                        <button
                          type="button"
                          onClick={() =>
                            setAccionEstadoReserva({
                              reserva: r,
                              accion: 'checkout',
                              titulo: '¿Registrar Check-out?',
                              mensaje: `Se liberará la habitación de la reserva #${r.cod_res}.`,
                            })
                          }
                          className="flex-1 h-8 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" /> Check-out
                        </button>
                      )}
                      {(st === 'pendiente' || st === 'confirmada') && (
                        <button
                          type="button"
                          onClick={() =>
                            setAccionEstadoReserva({
                              reserva: r,
                              accion: 'cancelar',
                              titulo: '¿Cancelar reserva?',
                              mensaje: `Se cancelará la reserva #${r.cod_res} de ${r.huesped}.`,
                            })
                          }
                          className="h-8 px-3 rounded-lg bg-red-50 text-red-700 border border-red-200 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Cancelar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* =================== TAB HISTORIAL DE RESERVAS =================== */
        <div className="flex flex-col gap-3">
          <div className="bg-white rounded-2xl p-3.5 border border-slate-100 shadow-xs flex flex-col gap-2.5">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-[#707978] absolute left-3" />
              <input
                type="search"
                value={histBusqueda}
                onChange={(e) => setHistBusqueda(e.target.value)}
                placeholder="Buscar huésped, correo, doc, AUR-00088 o hab..."
                className="w-full h-10 pl-9 pr-3 bg-[#EDF4FF] rounded-xl text-xs text-[#001D33] outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={histEstado}
                onChange={(e) => setHistEstado(e.target.value)}
                className="h-9 px-2.5 bg-[#EDF4FF] rounded-xl text-xs font-semibold text-[#001D33] outline-none"
              >
                <option value="">Todos los estados</option>
                {['Completada', 'Confirmada', 'Pendiente', 'En curso', 'Cancelada', 'No-show', 'Reembolsada', 'Con reembolso'].map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
              <select
                value={histOrigen}
                onChange={(e) => setHistOrigen(e.target.value)}
                className="h-9 px-2.5 bg-[#EDF4FF] rounded-xl text-xs font-semibold text-[#001D33] outline-none"
              >
                <option value="">Todos los orígenes</option>
                {['Web', 'Recepción', 'Admin', 'Otro'].map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>
          </div>

          {loadingHist ? (
            <div className="flex justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-[#0F4646]" />
            </div>
          ) : (historialData?.reservas || []).length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center text-xs text-[#404848] border border-slate-100">
              No hay registros en el historial con esos filtros.
            </div>
          ) : (
            (historialData?.reservas || []).map((item) => {
              const total = Number(item.total_reserva || 0);
              const pagado = Number(item.pagado || 0);
              return (
                <div
                  key={item.cod_res}
                  className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col gap-2"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-[10px] font-bold text-[#2C5E5E] uppercase">
                        {item.codigo} · {item.origen}
                      </span>
                      <h3 className="font-headline text-sm font-bold text-[#001D33]">
                        {item.nom_usu}
                      </h3>
                      <p className="text-[11px] text-[#404848]">
                        {item.tipo_doc_usu || ''} {item.doc_usu || ''} · {item.corr_usu || 'Sin correo'}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EDF4FF] text-[#0F4646]">
                      {item.estado_final}
                    </span>
                  </div>

                  <div className="text-[11px] text-[#404848] flex items-center justify-between bg-[#F7F9FF] rounded-lg px-2.5 py-1.5">
                    <span>{formatDateSpanish(item.fec_ent_res)} → {formatDateSpanish(item.fec_sal_res)}</span>
                    <span className="font-bold text-[#0F4646]">{formatCOP(pagado)} / {formatCOP(total)}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => abrirDetalleHistorial(item.cod_res)}
                    disabled={cargandoDetalle}
                    className="h-9 rounded-xl border border-[#2C5E5E]/30 bg-[#EDF4FF] text-[#0F4646] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Ver detalle y movimientos</span>
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* =================== MODAL DETALLE HISTORIAL =================== */}
      {detalleSeleccionado && (
        <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 pb-20">
          <div className="w-full max-w-[390px] bg-white rounded-3xl p-5 shadow-2xl max-h-[82vh] overflow-y-auto flex flex-col gap-3">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <div>
                <span className="text-[10px] font-bold text-[#2C5E5E] uppercase">
                  {detalleSeleccionado.codigo} · {detalleSeleccionado.origen}
                </span>
                <h3 className="font-headline text-lg font-bold text-[#001D33]">
                  {detalleSeleccionado.nom_usu}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetalleSeleccionado(null)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-[#EDF4FF] rounded-xl p-3 text-xs flex flex-col gap-1">
              <p><strong>Estado:</strong> {detalleSeleccionado.estado_final}</p>
              <p><strong>Entrada:</strong> {detalleSeleccionado.fec_ent_res}</p>
              <p><strong>Salida:</strong> {detalleSeleccionado.fec_sal_res}</p>
              <p><strong>Total:</strong> {formatCOP(Number(detalleSeleccionado.total_reserva))} · <strong>Pagado:</strong> {formatCOP(Number(detalleSeleccionado.pagado))}</p>
            </div>

            {/* Pagos */}
            <div>
              <h4 className="text-xs font-bold text-[#001D33] mb-1">Pagos registrados</h4>
              {detalleSeleccionado.pagos.length === 0 ? (
                <p className="text-[11px] text-[#707978]">Sin pagos registrados.</p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {detalleSeleccionado.pagos.map((p, i) => (
                    <div key={i} className="p-2 rounded-lg bg-[#F7F9FF] border border-slate-100 text-[11px] flex justify-between">
                      <div>
                        <span className="font-bold text-[#001D33]">{p.metodo_pago} ({p.estado_pago})</span>
                        <p className="text-[10px] text-[#707978]">Ref: {p.referencia_pago}</p>
                      </div>
                      <span className="font-bold text-emerald-700">{formatCOP(Number(p.monto))}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Cronología de actividad */}
            <div>
              <h4 className="text-xs font-bold text-[#001D33] mb-1 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#2C5E5E]" /> Movimientos del historial
              </h4>
              <div className="flex flex-col gap-1.5">
                {detalleSeleccionado.historial.map((ev, idx) => (
                  <div key={idx} className="p-2 rounded-lg border border-slate-100 text-[11px]">
                    <p className="text-[#001D33] font-medium">{ev.descripcion}</p>
                    <p className="text-[10px] text-[#707978] mt-0.5">
                      {ev.creado_en} {ev.actor ? `· Por ${ev.actor}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================== MODAL NUEVA RESERVA ADMIN + REGISTRO HUÉSPED =================== */}
      {modalNueva && (
        <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 pb-20">
          <div className="w-full max-w-[400px] bg-white rounded-3xl p-5 shadow-2xl max-h-[84vh] overflow-y-auto flex flex-col gap-3.5">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <div>
                <span className="text-[10px] font-bold uppercase text-emerald-700">Panel Admin</span>
                <h3 className="font-headline text-lg font-bold text-[#001D33]">Nueva Reserva</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalNueva(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Selector Huésped existente vs Nuevo huésped */}
            <div className="grid grid-cols-2 bg-[#EDF4FF] p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setTipoHuesped('existente')}
                className={`py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1 cursor-pointer ${
                  tipoHuesped === 'existente' ? 'bg-white text-[#0F4646] shadow-xs' : 'text-[#404848]'
                }`}
              >
                <Users className="w-3.5 h-3.5" /> Existente
              </button>
              <button
                type="button"
                onClick={() => setTipoHuesped('nuevo')}
                className={`py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1 cursor-pointer ${
                  tipoHuesped === 'nuevo' ? 'bg-white text-[#0F4646] shadow-xs' : 'text-[#404848]'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" /> Registrar nuevo
              </button>
            </div>

            {tipoHuesped === 'existente' ? (
              <div className="flex flex-col gap-2">
                {huespedSeleccionado ? (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex justify-between items-center text-xs">
                    <div>
                      <p className="font-bold text-[#001D33]">{huespedSeleccionado.nom_usu}</p>
                      <p className="text-[11px] text-[#404848]">
                        {huespedSeleccionado.tipo_doc_usu || ''} {huespedSeleccionado.doc_usu || ''} · {huespedSeleccionado.corr_usu || 'Sin correo'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setHuespedSeleccionado(null)}
                      className="text-xs font-bold text-[#0F4646] underline cursor-pointer"
                    >
                      Cambiar
                    </button>
                  </div>
                ) : (
                  <>
                    <input
                      type="search"
                      value={busquedaHuesped}
                      onChange={(e) => setBusquedaHuesped(e.target.value)}
                      placeholder="Buscar huésped por nombre, correo o doc..."
                      className="w-full h-10 px-3 bg-[#EDF4FF] rounded-xl text-xs outline-none"
                    />
                    <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                      {huespedesFiltrados.map((h) => (
                        <button
                          key={h.id_usu}
                          type="button"
                          onClick={() => setHuespedSeleccionado(h)}
                          className="w-full text-left p-2.5 hover:bg-[#EDF4FF] text-xs cursor-pointer"
                        >
                          <p className="font-bold text-[#001D33]">{h.nom_usu}</p>
                          <p className="text-[10px] text-[#707978]">
                            {h.doc_usu ? `${h.tipo_doc_usu || 'Doc'} ${h.doc_usu} · ` : ''}
                            {h.corr_usu || 'Sin correo'}
                          </p>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ) : (
              /* Formulario Nuevo Huésped (mismas condiciones que la web) */
              <div className="flex flex-col gap-2 bg-[#F7F9FF] p-3 rounded-xl border border-slate-200">
                <p className="text-[10px] text-[#404848]">
                  Nombre, tipo y número de documento son obligatorios (3–12 dígitos). Teléfono y correo son opcionales.
                </p>
                <input
                  type="text"
                  placeholder="Nombre completo *"
                  value={nuevoNombre}
                  onChange={(e) => setNuevoNombre(e.target.value)}
                  className="w-full h-10 px-3 bg-white rounded-lg border border-slate-200 text-xs outline-none"
                />
                <div className="grid grid-cols-5 gap-2">
                  <select
                    value={nuevoTipoDoc}
                    onChange={(e) => setNuevoTipoDoc(e.target.value)}
                    className="col-span-2 h-10 px-2 bg-white rounded-lg border border-slate-200 text-xs font-semibold outline-none"
                  >
                    <option value="CC">CC</option>
                    <option value="CE">CE</option>
                    <option value="PAS">PAS</option>
                    <option value="PPT">PPT</option>
                    <option value="PEP">PEP</option>
                  </select>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={12}
                    placeholder="Documento (3-12) *"
                    value={nuevoDocumento}
                    onChange={(e) => setNuevoDocumento(e.target.value.replace(/\D/g, ''))}
                    className="col-span-3 h-10 px-3 bg-white rounded-lg border border-slate-200 text-xs outline-none"
                  />
                </div>
                <input
                  type="tel"
                  placeholder="Teléfono (Opcional)"
                  value={nuevoTelefono}
                  onChange={(e) => setNuevoTelefono(e.target.value)}
                  className="w-full h-10 px-3 bg-white rounded-lg border border-slate-200 text-xs outline-none"
                />
                <input
                  type="email"
                  placeholder="Correo electrónico (Opcional)"
                  value={nuevoCorreo}
                  onChange={(e) => setNuevoCorreo(e.target.value)}
                  className="w-full h-10 px-3 bg-white rounded-lg border border-slate-200 text-xs outline-none"
                />
              </div>
            )}

            {/* Fechas */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-bold text-[#404848] uppercase block mb-1">Entrada</label>
                <input
                  type="date"
                  min={hoyStr}
                  value={fecEnt}
                  onChange={(e) => {
                    const nueva = e.target.value;
                    setFecEnt(nueva);
                    if (nueva && fecSal <= nueva) {
                      setFecSal(addDaysToISO(nueva, 1));
                    }
                  }}
                  className="w-full h-10 px-2.5 bg-[#EDF4FF] rounded-xl text-xs font-semibold outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-[#404848] uppercase block mb-1">Salida</label>
                <input
                  type="date"
                  min={addDaysToISO(fecEnt, 1)}
                  value={fecSal}
                  onChange={(e) => setFecSal(e.target.value)}
                  className="w-full h-10 px-2.5 bg-[#EDF4FF] rounded-xl text-xs font-semibold outline-none"
                />
              </div>
            </div>

            {/* Habitación disponible */}
            <div>
              <label className="text-[10px] font-bold text-[#404848] uppercase block mb-1">
                Habitación disponible {loadingDisp && '(cargando...)'}
              </label>
              <select
                value={habSeleccionadaId}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  setHabSeleccionadaId(id);
                  const hab = (disponibilidad?.habitaciones || []).find((x) => x.cod_hab === id);
                  const cap = hab?.capacidad_maxima || 5;
                  if (adultos + ninos > cap) {
                    const nuevosAdultos = Math.min(adultos, cap);
                    const nuevosNinos = Math.max(0, Math.min(ninos, cap - nuevosAdultos));
                    setAdultos(nuevosAdultos);
                    setNinos(nuevosNinos);
                    setEdadesNinos((prev) => prev.slice(0, nuevosNinos));
                  }
                }}
                className="w-full h-10 px-3 bg-[#EDF4FF] rounded-xl text-xs font-semibold text-[#001D33] outline-none"
              >
                <option value={0}>Selecciona una habitación...</option>
                {(disponibilidad?.habitaciones || []).map((h) => (
                  <option key={h.cod_hab} value={h.cod_hab}>
                    Hab. {h.num_hab} · {h.tipo_hab} (Máx {h.capacidad_maxima || 5}p) — {formatCOP(h.precio_vigente)}/noche
                  </option>
                ))}
              </select>
            </div>

            {/* Adultos y Niños con botones - / + */}
            <div className="bg-[#EDF4FF] p-3 rounded-xl flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-[#404848] uppercase">
                  Ocupación (Máx. {habitacionElegida?.capacidad_maxima || 5} personas)
                </span>
                <span className="text-[10px] font-bold text-[#0F4646] bg-white px-2 py-0.5 rounded-full">
                  Total: {adultos + ninos}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {/* Stepper Adultos */}
                <div className="bg-white rounded-xl p-2.5 border border-slate-200 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-[#404848] uppercase block">Adultos</span>
                    <span className="text-sm font-black text-[#001D33]">{adultos}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAdultos((a) => Math.max(1, a - 1))}
                      disabled={adultos <= 1}
                      className="w-7 h-7 rounded-lg bg-[#EDF4FF] text-[#0F4646] font-black text-sm flex items-center justify-center disabled:opacity-40 cursor-pointer"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const maxCap = habitacionElegida?.capacidad_maxima || 5;
                        setAdultos((a) => Math.min(Math.max(1, maxCap - ninos), a + 1));
                      }}
                      disabled={adultos + ninos >= (habitacionElegida?.capacidad_maxima || 5)}
                      className="w-7 h-7 rounded-lg bg-[#0F4646] text-white font-black text-sm flex items-center justify-center disabled:opacity-40 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Stepper Niños */}
                <div className="bg-white rounded-xl p-2.5 border border-slate-200 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-[#404848] uppercase block">Niños</span>
                    <span className="text-sm font-black text-[#001D33]">{ninos}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const nuevo = Math.max(0, ninos - 1);
                        setNinos(nuevo);
                        setEdadesNinos((prev) => prev.slice(0, nuevo));
                      }}
                      disabled={ninos <= 0}
                      className="w-7 h-7 rounded-lg bg-[#EDF4FF] text-[#0F4646] font-black text-sm flex items-center justify-center disabled:opacity-40 cursor-pointer"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const maxCap = habitacionElegida?.capacidad_maxima || 5;
                        if (adultos + ninos >= maxCap) return;
                        const nuevo = ninos + 1;
                        setNinos(nuevo);
                        setEdadesNinos((prev) => {
                          const next = prev.slice(0, nuevo);
                          while (next.length < nuevo) next.push(5);
                          return next;
                        });
                      }}
                      disabled={adultos + ninos >= (habitacionElegida?.capacidad_maxima || 5)}
                      className="w-7 h-7 rounded-lg bg-[#0F4646] text-white font-black text-sm flex items-center justify-center disabled:opacity-40 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {/* Edades de los niños (0-17 años) */}
              {ninos > 0 && (
                <div className="bg-white rounded-xl p-2.5 border border-slate-200 flex flex-col gap-2">
                  <span className="text-[10px] font-bold uppercase text-[#0F4646]">
                    Edad de cada niño (0–17 años)
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {edadesNinos.map((edad, idx) => (
                      <div key={idx} className="flex items-center justify-between bg-[#EDF4FF] rounded-lg px-2 py-1.5">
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

            <textarea
              rows={2}
              placeholder="Peticiones especiales (opcional)"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              className="w-full p-2.5 bg-[#EDF4FF] rounded-xl text-xs outline-none resize-none"
            />

            {/* Acción: Guardar vs Crear y Cobrar */}
            <div className="bg-[#F7F9FF] p-3 rounded-xl border border-slate-200 flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAccionAdmin('cobrar')}
                  className={`py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                    accionAdmin === 'cobrar'
                      ? 'bg-[#0F4646] text-white border-[#0F4646]'
                      : 'bg-white text-[#404848] border-slate-200'
                  }`}
                >
                  Crear y cobrar
                </button>
                <button
                  type="button"
                  onClick={() => setAccionAdmin('guardar')}
                  className={`py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                    accionAdmin === 'guardar'
                      ? 'bg-[#0F4646] text-white border-[#0F4646]'
                      : 'bg-white text-[#404848] border-slate-200'
                  }`}
                >
                  Guardar (Pendiente)
                </button>
              </div>

              {accionAdmin === 'cobrar' && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <select
                    value={metodoCobro}
                    onChange={(e) => setMetodoCobro(e.target.value as any)}
                    className="h-9 px-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold outline-none"
                  >
                    <option value="Efectivo">Efectivo</option>
                    <option value="Tarjeta">Tarjeta</option>
                    <option value="Transferencia">Transferencia</option>
                  </select>
                  <select
                    value={porcentajeCobro}
                    onChange={(e) => setPorcentajeCobro(Number(e.target.value) as 100 | 50)}
                    className="h-9 px-2 bg-white border border-slate-200 rounded-lg text-xs font-semibold outline-none"
                  >
                    <option value={100}>Pago 100%</option>
                    <option value={50}>Abono 50%</option>
                  </select>
                </div>
              )}

              {habitacionElegida && (
                <div className="flex justify-between items-center text-xs pt-1 border-t border-slate-200">
                  <span className="text-[#404848]">
                    Total ({nochesCalc} noche/s + IVA): <strong>{formatCOP(totalEstimado)}</strong>
                  </span>
                  {accionAdmin === 'cobrar' && (
                    <span className="font-bold text-[#0F4646]">
                      Cobro: {formatCOP(montoCobroEstimado)}
                    </span>
                  )}
                </div>
              )}
            </div>

            {errorForm && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
                {errorForm}
              </div>
            )}

            <button
              type="button"
              onClick={handleValidarNuevaReserva}
              disabled={creando}
              className="w-full h-11 rounded-xl bg-[#0F4646] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
            >
              {creando ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <Bed className="w-4 h-4 text-[#ACEEEE]" />
                  <span>{accionAdmin === 'guardar' ? 'Guardar Reserva' : `Crear y Cobrar ${formatCOP(montoCobroEstimado)}`}</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* ConfirmModal Creación Admin */}
      <ConfirmModal
        isOpen={confirmarCrear}
        title="¿Confirmar creación de reserva?"
        message="Verifica los datos del huésped, fechas y monto antes de registrar."
        detail={
          <div className="flex flex-col gap-1 text-[11px]">
            <p><strong>Huésped:</strong> {tipoHuesped === 'nuevo' ? `${nuevoNombre} (${nuevoTipoDoc} ${nuevoDocumento})` : huespedSeleccionado?.nom_usu}</p>
            <p><strong>Habitación:</strong> {habitacionElegida?.num_hab} ({habitacionElegida?.tipo_hab})</p>
            <p>
              <strong>Estancia:</strong> {fecEnt} al {fecSal} ({adultos} ad{ninos > 0 ? `, ${ninos} ni (${edadesNinos.map((e) => `${e}a`).join(', ')})` : ''})
            </p>
            <p><strong>Acción:</strong> {accionAdmin === 'guardar' ? 'Guardar pendiente' : `Cobrar ${porcentajeCobro}% (${formatCOP(montoCobroEstimado)}) vía ${metodoCobro}`}</p>
          </div>
        }
        confirmText="Sí, registrar"
        cancelText="Revisar"
        isLoading={creando}
        onConfirm={ejecutarCrearReservaAdmin}
        onCancel={() => setConfirmarCrear(false)}
      />

      {/* ConfirmModal Acciones Check-in / Check-out / Cancelar */}
      <ConfirmModal
        isOpen={!!accionEstadoReserva}
        title={accionEstadoReserva?.titulo || ''}
        message={accionEstadoReserva?.mensaje || ''}
        variant={accionEstadoReserva?.accion === 'cancelar' ? 'danger' : 'primary'}
        confirmText="Confirmar"
        cancelText="Volver"
        isLoading={procesandoEstado}
        onConfirm={ejecutarAccionEstado}
        onCancel={() => setAccionEstadoReserva(null)}
      />
    </div>
  );
};
