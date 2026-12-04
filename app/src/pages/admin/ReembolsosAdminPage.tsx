import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../api/client';
import { formatCOP } from '../../utils/formatters';
import { ConfirmModal } from '../../components/ConfirmModal';
import {
  CheckCircle,
  XCircle,
  Clock,
  RefreshCw,
  Plus,
  DollarSign,
  X,
  Loader2,
  AlertCircle,
} from 'lucide-react';

interface ReembolsoItem {
  id_reembolso: number;
  cod_res_reemb: number;
  monto_pagado: number;
  porcentaje: number;
  monto_reembolso: number;
  motivo: string;
  estado: 'Solicitado' | 'Aprobado' | 'Pagado' | 'Rechazado' | string;
  nota_admin?: string | null;
  referencia_devolucion?: string | null;
  nom_usu?: string | null;
  corr_usu?: string | null;
  fec_ent_res?: string | null;
  fec_sal_res?: string | null;
  est_res_actual?: string | null;
  creado_en: string;
}

interface ReservaReembolsable {
  cod_res: number;
  nom_usu: string;
  est_res: string;
  fec_ent_res: string;
  pagado: number;
}

interface ResumenEstado {
  total: number;
  monto: number;
}

interface ReembolsosResponse {
  reembolsos: ReembolsoItem[];
  reservas_reembolsables: ReservaReembolsable[];
  referencias_por_reserva: Record<string, string[]>;
  resumen: Record<string, ResumenEstado>;
}

type FiltroEstado = 'Todos' | 'Solicitado' | 'Aprobado' | 'Pagado' | 'Rechazado';

export const ReembolsosAdminPage: React.FC = () => {
  const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>('Todos');
  const [resolviendo, setResolviendo] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ tipo: 'ok' | 'err'; texto: string } | null>(null);

  // Modal Registrar Reembolso Admin
  const [modalCrearAbierto, setModalCrearAbierto] = useState(false);
  const [codResCrear, setCodResCrear] = useState('');
  const [porcentajeCrear, setPorcentajeCrear] = useState('100');
  const [referenciaCrear, setReferenciaCrear] = useState('');
  const [motivoCrear, setMotivoCrear] = useState('');
  const [errorCrear, setErrorCrear] = useState<string | null>(null);
  const [confirmarCrear, setConfirmarCrear] = useState(false);
  const [creando, setCreando] = useState(false);

  // Modal Rechazar / Marcar Pagado (para capturar nota o referencia)
  const [modalAccion, setModalAccion] = useState<{
    tipo: 'aprobar' | 'rechazar' | 'pagar';
    reembolso: ReembolsoItem;
  } | null>(null);
  const [notaAdminInput, setNotaAdminInput] = useState('');
  const [refDevolucionInput, setRefDevolucionInput] = useState('');
  const [confirmarAccion, setConfirmarAccion] = useState(false);

  const { data, refetch, isLoading, error } = useQuery<ReembolsosResponse>({
    queryKey: ['admin_reembolsos'],
    queryFn: () => apiFetch<ReembolsosResponse>('/reembolsos.php'),
  });

  const reembolsos = data?.reembolsos || [];
  const reservasReembolsables = data?.reservas_reembolsables || [];
  const referenciasPorReserva = data?.referencias_por_reserva || {};
  const resumen = data?.resumen || {};

  const reembolsosFiltrados = useMemo(() => {
    if (filtroEstado === 'Todos') return reembolsos;
    return reembolsos.filter((r) => r.estado === filtroEstado);
  }, [reembolsos, filtroEstado]);

  const reservaSeleccionadaCrear = useMemo(
    () => reservasReembolsables.find((r) => String(r.cod_res) === codResCrear) || null,
    [reservasReembolsables, codResCrear]
  );

  const refsReservaCrear = useMemo(() => {
    if (!codResCrear) return [];
    return referenciasPorReserva[codResCrear] || [];
  }, [referenciasPorReserva, codResCrear]);

  const refsModalPagar = useMemo(() => {
    if (!modalAccion) return [];
    return referenciasPorReserva[String(modalAccion.reembolso.cod_res_reemb)] || [];
  }, [referenciasPorReserva, modalAccion]);

  const abrirModalCrear = () => {
    const primera = reservasReembolsables[0];
    setCodResCrear(primera ? String(primera.cod_res) : '');
    setPorcentajeCrear('100');
    setReferenciaCrear('');
    setMotivoCrear('');
    setErrorCrear(null);
    setModalCrearAbierto(true);
  };

  const handleValidarCrear = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorCrear(null);
    if (!codResCrear) {
      setErrorCrear('Selecciona una reserva pagada para reembolsar.');
      return;
    }
    const pct = Number(porcentajeCrear);
    if (!Number.isInteger(pct) || pct < 1 || pct > 100) {
      setErrorCrear('El porcentaje debe estar entre 1% y 100%.');
      return;
    }
    if (referenciaCrear.trim() && refsReservaCrear.length > 0 && !refsReservaCrear.includes(referenciaCrear.trim())) {
      setErrorCrear(`La referencia debe coincidir con un pago válido de la reserva (${refsReservaCrear.join(', ')}).`);
      return;
    }
    setConfirmarCrear(true);
  };

  const ejecutarCrearAdmin = async () => {
    setConfirmarCrear(false);
    setCreando(true);
    setErrorCrear(null);
    setFeedback(null);
    try {
      await apiFetch('/reembolsos.php', {
        method: 'POST',
        body: JSON.stringify({
          accion: 'crear_admin',
          cod_res: Number(codResCrear),
          porcentaje: Number(porcentajeCrear),
          motivo: motivoCrear.trim() || 'Reembolso emitido desde administración móvil',
          referencia: referenciaCrear.trim(),
        }),
      });
      setModalCrearAbierto(false);
      setFeedback({ tipo: 'ok', texto: 'Reembolso registrado correctamente y reserva cancelada.' });
      refetch();
    } catch (err: any) {
      setErrorCrear(err.message || 'No se pudo registrar el reembolso.');
    } finally {
      setCreando(false);
    }
  };

  const iniciarAccionReembolso = (tipo: 'aprobar' | 'rechazar' | 'pagar', r: ReembolsoItem) => {
    setFeedback(null);
    const refs = referenciasPorReserva[String(r.cod_res_reemb)] || [];
    setNotaAdminInput('');
    setRefDevolucionInput(refs[0] || '');
    setModalAccion({ tipo, reembolso: r });
    if (tipo === 'aprobar') {
      // Para aprobar abre ConfirmModal directo; para rechazar/pagar muestra modal de entrada + ConfirmModal
      setConfirmarAccion(true);
    } else {
      setConfirmarAccion(false);
    }
  };

  const ejecutarAccionReembolso = async () => {
    if (!modalAccion) return;
    const { tipo, reembolso } = modalAccion;
    setConfirmarAccion(false);
    setResolviendo(reembolso.id_reembolso);
    setFeedback(null);
    try {
      await apiFetch('/reembolsos.php', {
        method: 'POST',
        body: JSON.stringify({
          accion: tipo,
          id_reembolso: reembolso.id_reembolso,
          nota_admin:
            notaAdminInput.trim() ||
            (tipo === 'aprobar'
              ? 'Aprobado por Administración.'
              : tipo === 'rechazar'
              ? 'Solicitud rechazada por Administración.'
              : 'Devolución realizada.'),
          referencia_devolucion: tipo === 'pagar' ? refDevolucionInput.trim() : '',
        }),
      });
      setModalAccion(null);
      setFeedback({
        tipo: 'ok',
        texto:
          tipo === 'aprobar'
            ? `Reembolso #${reembolso.id_reembolso} aprobado.`
            : tipo === 'rechazar'
            ? `Reembolso #${reembolso.id_reembolso} rechazado.`
            : `Reembolso #${reembolso.id_reembolso} marcado como pagado.`,
      });
      refetch();
    } catch (err: any) {
      setFeedback({ tipo: 'err', texto: err.message || 'No se pudo actualizar el reembolso.' });
    } finally {
      setResolviendo(null);
    }
  };

  return (
    <div className="flex flex-col gap-4 pb-24">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-headline text-2xl font-bold text-[#001D33]">Reembolsos</h1>
          <p className="text-xs text-[#404848]">Solicitudes de huéspedes y emisión directa</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => refetch()}
            className="w-9 h-9 rounded-full bg-[#EDF4FF] flex items-center justify-center text-[#2C5E5E] cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={abrirModalCrear}
            className="h-9 px-3 rounded-xl bg-[#0F4646] text-white text-xs font-bold flex items-center gap-1 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#ACEEEE]" />
            <span>Registrar</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
            feedback.tipo === 'ok'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-700 border border-red-200'
          }`}
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{feedback.texto}</span>
        </div>
      )}

      {/* Tarjetas de Resumen */}
      <div className="grid grid-cols-2 gap-2.5">
        {(['Solicitado', 'Aprobado', 'Pagado', 'Rechazado'] as const).map((est) => {
          const item = resumen[est] || { total: 0, monto: 0 };
          return (
            <button
              key={est}
              type="button"
              onClick={() => setFiltroEstado((prev) => (prev === est ? 'Todos' : est))}
              className={`bg-white rounded-2xl p-3 border text-left transition-all cursor-pointer ${
                filtroEstado === est ? 'border-[#0F4646] ring-1 ring-[#0F4646]' : 'border-slate-100 shadow-xs'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#404848]">{est}</span>
                <span className="text-sm font-black text-[#0F4646]">{item.total}</span>
              </div>
              <p className="text-xs font-bold text-[#001D33] mt-1">{formatCOP(item.monto)}</p>
            </button>
          );
        })}
      </div>

      {/* Filtros rápidos */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {(['Todos', 'Solicitado', 'Aprobado', 'Pagado', 'Rechazado'] as FiltroEstado[]).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFiltroEstado(f)}
            className={`px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
              filtroEstado === f
                ? 'bg-[#0F4646] text-white'
                : 'bg-white border border-slate-200 text-[#404848]'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-[#0F4646]" />
        </div>
      ) : error ? (
        <div className="bg-red-50 text-red-700 p-4 rounded-2xl text-xs">
          Error al cargar reembolsos. Intenta actualizar.
        </div>
      ) : reembolsosFiltrados.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center text-xs text-[#404848] border border-slate-100">
          No hay reembolsos en esta categoría.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {reembolsosFiltrados.map((r) => {
            const refs = referenciasPorReserva[String(r.cod_res_reemb)] || [];
            return (
              <div
                key={r.id_reembolso}
                className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col gap-3"
              >
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <span className="text-[10px] text-[#2C5E5E] font-bold uppercase tracking-wider">
                      Reembolso #{r.id_reembolso} · Reserva #{r.cod_res_reemb}
                    </span>
                    <h2 className="font-headline text-sm font-bold text-[#001D33] mt-0.5">
                      {r.nom_usu || 'Huésped'}
                    </h2>
                    <p className="text-[11px] text-[#404848]">
                      {(r.creado_en || '').slice(0, 10)}
                      {r.est_res_actual ? ` · Reserva: ${r.est_res_actual}` : ''}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase flex items-center gap-1 shrink-0 ${
                      r.estado === 'Aprobado'
                        ? 'bg-sky-100 text-sky-800'
                        : r.estado === 'Pagado'
                        ? 'bg-emerald-100 text-emerald-800'
                        : r.estado === 'Rechazado'
                        ? 'bg-red-100 text-red-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    <Clock className="w-3 h-3" /> {r.estado}
                  </span>
                </div>

                {r.motivo && (
                  <p className="text-xs text-[#404848] bg-[#EDF4FF] p-2.5 rounded-xl">
                    <strong>Motivo:</strong> {r.motivo}
                  </p>
                )}

                {(r.nota_admin || r.referencia_devolucion) && (
                  <div className="text-[11px] text-[#404848] bg-slate-50 p-2.5 rounded-xl flex flex-col gap-0.5">
                    {r.nota_admin && (
                      <p>
                        <strong>Nota admin:</strong> {r.nota_admin}
                      </p>
                    )}
                    {r.referencia_devolucion && (
                      <p>
                        <strong>Ref. devolución:</strong> {r.referencia_devolucion}
                      </p>
                    )}
                  </div>
                )}

                <div className="flex justify-between items-center text-xs pt-2 border-t border-slate-100">
                  <div>
                    <span className="text-[10px] text-[#707978] block">
                      Pagado: {formatCOP(r.monto_pagado)} ({r.porcentaje}%)
                    </span>
                    <span className="font-bold text-sm text-[#0F4646]">
                      A devolver: {formatCOP(r.monto_reembolso)}
                    </span>
                  </div>

                  <div className="flex gap-2">
                    {r.estado === 'Solicitado' && (
                      <>
                        <button
                          type="button"
                          onClick={() => iniciarAccionReembolso('aprobar', r)}
                          disabled={resolviendo === r.id_reembolso}
                          className="h-8 px-3 bg-[#0F4646] text-white text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle className="w-3.5 h-3.5 text-[#ACEEEE]" /> Aprobar
                        </button>
                        <button
                          type="button"
                          onClick={() => iniciarAccionReembolso('rechazar', r)}
                          disabled={resolviendo === r.id_reembolso}
                          className="h-8 px-3 border border-red-200 text-red-600 text-xs font-bold rounded-lg flex items-center gap-1 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Rechazar
                        </button>
                      </>
                    )}
                    {r.estado === 'Aprobado' && (
                      <button
                        type="button"
                        onClick={() => iniciarAccionReembolso('pagar', r)}
                        disabled={resolviendo === r.id_reembolso}
                        className="h-8 px-3 bg-emerald-600 text-white text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        title={refs.length > 0 ? `Refs válidas: ${refs.join(', ')}` : undefined}
                      >
                        <DollarSign className="w-3.5 h-3.5" /> Marcar Pagado
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Registrar Reembolso Admin */}
      {modalCrearAbierto && (
        <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 pb-20">
          <div className="w-full max-w-[390px] bg-white rounded-3xl p-5 shadow-2xl max-h-[90vh] overflow-y-auto flex flex-col gap-3">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="font-headline text-lg font-bold text-[#001D33]">
                Registrar Reembolso
              </h3>
              <button
                type="button"
                onClick={() => setModalCrearAbierto(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {reservasReembolsables.length === 0 ? (
              <p className="text-xs text-[#404848] py-4 text-center">
                No hay reservas pagadas elegibles para reembolso en este momento.
              </p>
            ) : (
              <form onSubmit={handleValidarCrear} className="flex flex-col gap-3">
                <div>
                  <label className="text-[10px] font-bold text-[#404848] uppercase block mb-1">
                    Reserva pagada *
                  </label>
                  <select
                    value={codResCrear}
                    onChange={(e) => {
                      setCodResCrear(e.target.value);
                      setReferenciaCrear('');
                    }}
                    className="w-full h-10 px-2.5 bg-[#EDF4FF] rounded-xl text-xs font-semibold outline-none"
                  >
                    {reservasReembolsables.map((rr) => (
                      <option key={rr.cod_res} value={rr.cod_res}>
                        #{rr.cod_res} · {rr.nom_usu} · {rr.est_res} · {formatCOP(rr.pagado)}
                      </option>
                    ))}
                  </select>
                </div>

                {reservaSeleccionadaCrear && (
                  <div className="bg-[#EDF4FF] rounded-xl p-2.5 text-[11px] text-[#001D33] flex justify-between">
                    <span>Pagado alojamiento:</span>
                    <span className="font-bold">
                      {formatCOP(reservaSeleccionadaCrear.pagado)} → Devolver{' '}
                      {formatCOP(
                        Math.round(
                          (Number(reservaSeleccionadaCrear.pagado) *
                            Math.min(100, Math.max(1, Number(porcentajeCrear || 0)))) /
                            100
                        )
                      )}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-[#404848] uppercase block mb-1">
                      Porcentaje (1-100%) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      required
                      value={porcentajeCrear}
                      onChange={(e) => setPorcentajeCrear(e.target.value)}
                      className="w-full h-10 px-3 bg-[#EDF4FF] rounded-xl text-xs font-bold outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-[#404848] uppercase block mb-1">
                      Referencia (si ya pagó)
                    </label>
                    {refsReservaCrear.length > 0 ? (
                      <select
                        value={referenciaCrear}
                        onChange={(e) => setReferenciaCrear(e.target.value)}
                        className="w-full h-10 px-2 bg-[#EDF4FF] rounded-xl text-xs font-semibold outline-none"
                      >
                        <option value="">Aprobar (pendiente pago)</option>
                        {refsReservaCrear.map((rf) => (
                          <option key={rf} value={rf}>
                            {rf} (Pagado)
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        maxLength={100}
                        placeholder="Opcional"
                        value={referenciaCrear}
                        onChange={(e) => setReferenciaCrear(e.target.value)}
                        className="w-full h-10 px-3 bg-[#EDF4FF] rounded-xl text-xs outline-none"
                      />
                    )}
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-[#404848] uppercase block mb-1">
                    Motivo del reembolso
                  </label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    placeholder="Ej. Cancelación autorizada por administración..."
                    value={motivoCrear}
                    onChange={(e) => setMotivoCrear(e.target.value)}
                    className="w-full p-2.5 bg-[#EDF4FF] rounded-xl text-xs outline-none resize-none"
                  />
                </div>

                {errorCrear && (
                  <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
                    {errorCrear}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={creando}
                  className="h-11 rounded-xl bg-[#0F4646] text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {creando ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Registrar Reembolso</span>}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal Rechazar o Marcar Pagado (pide nota o referencia) */}
      {modalAccion && modalAccion.tipo !== 'aprobar' && !confirmarAccion && (
        <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 pb-20">
          <div className="w-full max-w-[380px] bg-white rounded-3xl p-5 shadow-2xl flex flex-col gap-3">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="font-headline text-base font-bold text-[#001D33]">
                {modalAccion.tipo === 'rechazar'
                  ? `Rechazar Reembolso #${modalAccion.reembolso.id_reembolso}`
                  : `Marcar Pagado #${modalAccion.reembolso.id_reembolso}`}
              </h3>
              <button
                type="button"
                onClick={() => setModalAccion(null)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalAccion.tipo === 'pagar' && (
              <div>
                <label className="text-[10px] font-bold text-[#404848] uppercase block mb-1">
                  Referencia de pago original *
                </label>
                {refsModalPagar.length > 0 ? (
                  <select
                    value={refDevolucionInput}
                    onChange={(e) => setRefDevolucionInput(e.target.value)}
                    className="w-full h-10 px-2.5 bg-[#EDF4FF] rounded-xl text-xs font-semibold outline-none"
                  >
                    {refsModalPagar.map((rf) => (
                      <option key={rf} value={rf}>
                        {rf}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    placeholder="Referencia de devolución"
                    value={refDevolucionInput}
                    onChange={(e) => setRefDevolucionInput(e.target.value)}
                    className="w-full h-10 px-3 bg-[#EDF4FF] rounded-xl text-xs outline-none"
                  />
                )}
              </div>
            )}

            <div>
              <label className="text-[10px] font-bold text-[#404848] uppercase block mb-1">
                {modalAccion.tipo === 'rechazar' ? 'Motivo del rechazo *' : 'Nota adicional (opcional)'}
              </label>
              <textarea
                rows={2}
                value={notaAdminInput}
                onChange={(e) => setNotaAdminInput(e.target.value)}
                placeholder={
                  modalAccion.tipo === 'rechazar'
                    ? 'Explica al huésped el motivo del rechazo...'
                    : 'Ej. Transferencia realizada...'
                }
                className="w-full p-2.5 bg-[#EDF4FF] rounded-xl text-xs outline-none resize-none"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setModalAccion(null)}
                className="flex-1 h-10 rounded-xl border border-slate-200 text-xs font-semibold text-[#404848] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (modalAccion.tipo === 'rechazar' && !notaAdminInput.trim()) {
                    alert('Debes indicar el motivo del rechazo.');
                    return;
                  }
                  if (modalAccion.tipo === 'pagar' && !refDevolucionInput.trim()) {
                    alert('Debes seleccionar o ingresar la referencia del pago.');
                    return;
                  }
                  setConfirmarAccion(true);
                }}
                className={`flex-1 h-10 rounded-xl text-xs font-bold text-white cursor-pointer ${
                  modalAccion.tipo === 'rechazar' ? 'bg-red-600' : 'bg-emerald-600'
                }`}
              >
                Continuar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ConfirmModal Registrar Reembolso Admin */}
      <ConfirmModal
        isOpen={confirmarCrear}
        title="¿Confirmar creación de reembolso?"
        message={`Se cancelará la reserva #${codResCrear} (${reservaSeleccionadaCrear?.nom_usu || 'Huésped'}) y se registrará un reembolso del ${porcentajeCrear}%${
          referenciaCrear.trim() ? ` marcado como Pagado (Ref: ${referenciaCrear.trim()})` : ' en estado Aprobado'
        }.`}
        variant="danger"
        confirmText="Sí, registrar"
        cancelText="Revisar"
        isLoading={creando}
        onConfirm={ejecutarCrearAdmin}
        onCancel={() => setConfirmarCrear(false)}
      />

      {/* ConfirmModal Aprobar / Rechazar / Marcar Pagado */}
      <ConfirmModal
        isOpen={confirmarAccion && !!modalAccion}
        title={
          modalAccion?.tipo === 'aprobar'
            ? `¿Aprobar reembolso #${modalAccion?.reembolso.id_reembolso}?`
            : modalAccion?.tipo === 'rechazar'
            ? `¿Rechazar reembolso #${modalAccion?.reembolso.id_reembolso}?`
            : `¿Confirmar pago del reembolso #${modalAccion?.reembolso.id_reembolso}?`
        }
        message={
          modalAccion?.tipo === 'aprobar'
            ? `Se aprobará el reembolso de ${formatCOP(modalAccion.reembolso.monto_reembolso)} para ${modalAccion.reembolso.nom_usu || 'Huésped'}.`
            : modalAccion?.tipo === 'rechazar'
            ? `Se rechazará la solicitud por ${formatCOP(modalAccion?.reembolso.monto_reembolso || 0)} con motivo: "${notaAdminInput.trim()}".`
            : `Se marcará como Pagado (${formatCOP(modalAccion?.reembolso.monto_reembolso || 0)}) con referencia ${refDevolucionInput.trim()}.`
        }
        variant={modalAccion?.tipo === 'rechazar' ? 'danger' : 'primary'}
        confirmText={
          modalAccion?.tipo === 'aprobar'
            ? 'Sí, aprobar'
            : modalAccion?.tipo === 'rechazar'
            ? 'Sí, rechazar'
            : 'Sí, marcar pagado'
        }
        cancelText="Volver"
        isLoading={resolviendo !== null}
        onConfirm={ejecutarAccionReembolso}
        onCancel={() => {
          setConfirmarAccion(false);
          if (modalAccion?.tipo === 'aprobar') {
            setModalAccion(null);
          }
        }}
      />
    </div>
  );
};
