import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../api/client';
import type { Habitacion } from '../../api/types';
import { formatCOP } from '../../utils/formatters';
import { ConfirmModal } from '../../components/ConfirmModal';
import {
  Download,
  Tag,
  RefreshCw,
  Pencil,
  Plus,
  Search,
  X,
  Loader2,
  Trash2,
  Upload
} from 'lucide-react';

export const MasAdminPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [descargando, setDescargando] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('Todas');

  // Modal Crear / Editar Habitación
  const [modalAbierto, setModalAbierto] = useState(false);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [numHab, setNumHab] = useState('');
  const [tipoHab, setTipoHab] = useState('Sencilla');
  const [precioBase, setPrecioBase] = useState('');
  const [estHab, setEstHab] = useState('Disponible');
  const [ofertaPrecio, setOfertaPrecio] = useState('');
  const [ofertaInicio, setOfertaInicio] = useState('');
  const [ofertaFin, setOfertaFin] = useState('');
  const [comodidadesText, setComodidadesText] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [confirmarGuardar, setConfirmarGuardar] = useState(false);
  const [confirmarEliminar, setConfirmarEliminar] = useState<Habitacion | null>(null);
  const [confirmarCSV, setConfirmarCSV] = useState(false);
  const [imagenPreview, setImagenPreview] = useState('');
  const [imagenBase64, setImagenBase64] = useState('');
  const [quitarImagen, setQuitarImagen] = useState(false);
  const [tieneImagenPropia, setTieneImagenPropia] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const { data: habitacionesData, isLoading, refetch } = useQuery<{ habitaciones: Habitacion[] }>({
    queryKey: ['admin_habitaciones_gestion'],
    queryFn: () => apiFetch<{ habitaciones: Habitacion[] }>('/admin_habitaciones.php'),
  });

  const habitacionesFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return (habitacionesData?.habitaciones || []).filter((h) => {
      if (filtroEstado === 'Disponibles' && h.est_hab !== 'Disponible') return false;
      if (filtroEstado === 'Ocupadas' && h.est_hab !== 'Ocupada' && h.ocupacion !== 'en_curso' && h.ocupacion !== 'reservada') {
        return false;
      }
      if (filtroEstado === 'Mantenimiento' && h.est_hab !== 'Mantenimiento' && h.est_hab !== 'Sucia') {
        return false;
      }
      if (!q) return true;
      return (
        h.num_hab.toLowerCase().includes(q) ||
        h.tipo_hab.toLowerCase().includes(q) ||
        h.est_hab.toLowerCase().includes(q)
      );
    });
  }, [habitacionesData, busqueda, filtroEstado]);

  const handleDescargarCSV = () => {
    setDescargando(true);
    const token = localStorage.getItem('aurora_token') || '';
    const url = `http://192.168.1.3/Hotel-Aurora/api/mobile/reporte_ingresos.php?export=csv&token=${token}`;
    window.open(url, '_blank');
    setDescargando(false);
  };

  const abrirNuevaHabitacion = () => {
    setEditandoId(null);
    setNumHab('');
    setTipoHab('Sencilla');
    setPrecioBase('80000');
    setEstHab('Disponible');
    setOfertaPrecio('');
    setOfertaInicio('');
    setOfertaFin('');
    setComodidadesText('');
    setDescripcion('');
    setImagenPreview('');
    setImagenBase64('');
    setQuitarImagen(false);
    setTieneImagenPropia(false);
    setErrorForm(null);
    setModalAbierto(true);
  };

  const abrirEditarHabitacion = (h: Habitacion) => {
    setEditandoId(h.cod_hab);
    setNumHab(String(h.num_hab));
    setTipoHab(h.tipo_hab);
    setPrecioBase(String(Math.round(h.precio_base)));
    setEstHab(h.est_hab);
    setOfertaPrecio(h.oferta_precio ? String(Math.round(h.oferta_precio)) : '');
    setOfertaInicio(h.oferta_inicio || '');
    setOfertaFin(h.oferta_fin || '');
    setComodidadesText((h.car_hab || []).join('\n'));
    setDescripcion(h.des_hab || '');
    setImagenPreview(h.imagen || '');
    setImagenBase64('');
    setQuitarImagen(false);
    setTieneImagenPropia(Boolean(h.img_propia));
    setErrorForm(null);
    setModalAbierto(true);
  };

  const handleImagenChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setErrorForm('Formato no válido. Usa una imagen JPG, PNG o WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorForm('La imagen supera el límite de 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (dataUrl) {
        setImagenBase64(dataUrl);
        setImagenPreview(dataUrl);
        setQuitarImagen(false);
        setErrorForm(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleValidarHabitacion = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorForm(null);
    const num = Number(numHab);
    const precio = Number(precioBase);
    if (!Number.isInteger(num) || num < 1 || num > 99999) {
      setErrorForm('Ingresa un número de habitación válido (1 a 99999).');
      return;
    }
    if (!tipoHab.trim()) {
      setErrorForm('El tipo de habitación es obligatorio.');
      return;
    }
    if (!Number.isInteger(precio) || precio < 1) {
      setErrorForm('El precio por noche debe ser mayor a 0.');
      return;
    }
    if (ofertaPrecio.trim() !== '') {
      const of = Number(ofertaPrecio);
      if (!Number.isInteger(of) || of < 1 || of >= precio) {
        setErrorForm('El precio de oferta debe ser menor al precio normal.');
        return;
      }
      if (ofertaInicio && ofertaFin && ofertaFin < ofertaInicio) {
        setErrorForm('La fecha final de oferta no puede ser anterior a la inicial.');
        return;
      }
    }
    setConfirmarGuardar(true);
  };

  const ejecutarGuardarHabitacion = async () => {
    setConfirmarGuardar(false);
    setGuardando(true);
    setErrorForm(null);
    try {
      await apiFetch('/admin_habitaciones.php', {
        method: 'POST',
        body: JSON.stringify({
          accion: 'guardar',
          cod_hab: editandoId,
          num_hab: Number(numHab),
          tipo_hab: tipoHab.trim(),
          precio_base: Number(precioBase),
          est_hab: estHab,
          oferta_precio: ofertaPrecio.trim(),
          oferta_inicio: ofertaInicio.trim(),
          oferta_fin: ofertaFin.trim(),
          comodidades: comodidadesText,
          des_hab: descripcion.trim(),
          imagen_base64: imagenBase64 || undefined,
          quitar_imagen: quitarImagen,
        }),
      });
      setModalAbierto(false);
      queryClient.invalidateQueries({ queryKey: ['admin_habitaciones_gestion'] });
      refetch();
      alert(editandoId ? 'Habitación actualizada correctamente.' : 'Habitación creada correctamente.');
    } catch (err: any) {
      setErrorForm(err.message || 'No se pudo guardar la habitación.');
    } finally {
      setGuardando(false);
    }
  };

  const ejecutarEliminarHabitacion = async () => {
    if (!confirmarEliminar) return;
    setGuardando(true);
    try {
      await apiFetch('/admin_habitaciones.php', {
        method: 'POST',
        body: JSON.stringify({
          accion: 'eliminar',
          cod_hab: confirmarEliminar.cod_hab,
        }),
      });
      setConfirmarEliminar(null);
      setModalAbierto(false);
      refetch();
      alert('Habitación eliminada.');
    } catch (err: any) {
      alert(err.message || 'No se pudo eliminar la habitación.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 pb-24">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-headline text-2xl font-bold text-[#001D33]">Habitaciones y Reportes</h1>
          <p className="text-xs text-[#404848]">Ver y editar catálogo, tarifas y ofertas</p>
        </div>
        <button
          type="button"
          onClick={abrirNuevaHabitacion}
          className="h-10 px-3 rounded-xl bg-[#0F4646] text-white text-xs font-bold flex items-center gap-1 shadow-xs cursor-pointer"
        >
          <Plus className="w-4 h-4 text-[#ACEEEE]" />
          <span>Nueva</span>
        </button>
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
          type="button"
          onClick={() => setConfirmarCSV(true)}
          disabled={descargando}
          className="h-9 px-3.5 bg-[#2C5E5E] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm cursor-pointer"
        >
          <span>Descargar</span>
        </button>
      </div>

      {/* Buscador y filtros de habitaciones */}
      <div className="flex gap-2">
        <div className="relative flex-1 flex items-center">
          <Search className="w-4 h-4 text-[#707978] absolute left-3" />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por número o tipo de habitación..."
            className="w-full h-10 pl-9 pr-3 bg-white border border-slate-200 rounded-xl text-xs outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          className="w-10 h-10 rounded-xl bg-[#EDF4FF] flex items-center justify-center text-[#2C5E5E] cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {['Todas', 'Disponibles', 'Ocupadas', 'Mantenimiento'].map((f) => (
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

      {/* Listado de Habitaciones */}
      <div className="flex flex-col gap-3">
        {isLoading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="w-6 h-6 animate-spin text-[#0F4646]" />
          </div>
        ) : (
          habitacionesFiltradas.map((h) => (
            <div
              key={h.cod_hab}
              className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex flex-col gap-2.5"
            >
              <div className="flex justify-between items-start gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-16 h-16 rounded-xl bg-[#EDF4FF] overflow-hidden relative shrink-0 flex items-center justify-center">
                    {h.imagen ? (
                      <img
                        src={h.imagen}
                        alt={`Habitación ${h.num_hab}`}
                        className="w-full h-full object-cover"
                      />
                    ) : null}
                    <span className="absolute bottom-1 left-1 bg-[#001D33]/80 text-white text-[10px] font-black px-1.5 py-0.5 rounded">
                      #{h.num_hab}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#236868] font-bold uppercase">
                      {h.tipo_hab} · Máx. {h.capacidad_maxima || 5} pers.
                    </span>
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-sm text-[#001D33]">
                        {formatCOP(h.precio_vigente)} / noche
                      </p>
                      {h.tiene_oferta && (
                        <span className="text-[10px] line-through text-[#707978]">
                          {formatCOP(h.precio_base)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span
                        className={`inline-block text-[9px] font-bold px-2 py-0.5 rounded-full ${
                          h.est_hab === 'Disponible'
                            ? 'bg-emerald-100 text-emerald-800'
                            : h.est_hab === 'Mantenimiento'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {h.est_hab}
                      </span>
                      {h.tiene_oferta && (
                        <span className="inline-flex items-center gap-0.5 text-[9px] font-bold bg-[#ACEEEE] text-[#004F50] px-2 py-0.5 rounded-full">
                          <Tag className="w-2.5 h-2.5" /> Oferta
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => abrirEditarHabitacion(h)}
                  className="h-9 px-3 rounded-xl bg-[#EDF4FF] hover:bg-[#DCEAFE] text-[#0F4646] text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Editar</span>
                </button>
              </div>

              {h.des_hab && (
                <p className="text-[11px] text-[#404848] line-clamp-2">{h.des_hab}</p>
              )}
            </div>
          ))
        )}
      </div>

      {/* Modal Crear / Editar Habitación */}
      {modalAbierto && (
        <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 pb-20">
          <div className="w-full max-w-[390px] bg-white rounded-3xl p-5 shadow-2xl max-h-[90vh] overflow-y-auto flex flex-col gap-3">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="font-headline text-lg font-bold text-[#001D33]">
                {editandoId ? `Editar Habitación #${numHab}` : 'Nueva Habitación'}
              </h3>
              <button
                type="button"
                onClick={() => setModalAbierto(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleValidarHabitacion} className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-[#404848] uppercase block mb-1">Número *</label>
                  <input
                    type="number"
                    min={1}
                    max={99999}
                    required
                    value={numHab}
                    onChange={(e) => setNumHab(e.target.value)}
                    className="w-full h-10 px-3 bg-[#EDF4FF] rounded-xl text-xs font-bold outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-[#404848] uppercase block mb-1">Tipo *</label>
                  <select
                    value={tipoHab}
                    onChange={(e) => setTipoHab(e.target.value)}
                    className="w-full h-10 px-2.5 bg-[#EDF4FF] rounded-xl text-xs font-semibold outline-none"
                  >
                    <option value="Sencilla">Sencilla</option>
                    <option value="Doble">Doble</option>
                    <option value="Suite">Suite</option>
                    <option value="Suite Premium">Suite Premium</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-[#404848] uppercase block mb-1">Precio / noche (COP) *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={precioBase}
                    onChange={(e) => setPrecioBase(e.target.value)}
                    className="w-full h-10 px-3 bg-[#EDF4FF] rounded-xl text-xs font-bold outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-[#404848] uppercase block mb-1">Estado</label>
                  <select
                    value={estHab}
                    onChange={(e) => setEstHab(e.target.value)}
                    className="w-full h-10 px-2.5 bg-[#EDF4FF] rounded-xl text-xs font-semibold outline-none"
                  >
                    <option value="Disponible">Disponible</option>
                    <option value="Ocupada">Ocupada</option>
                    <option value="Sucia">Sucia</option>
                    <option value="Mantenimiento">Mantenimiento</option>
                  </select>
                </div>
              </div>

              <div className="bg-[#F7F9FF] p-3 rounded-xl border border-slate-200 flex flex-col gap-2">
                <span className="text-[10px] font-bold uppercase text-[#404848]">Oferta (Opcional)</span>
                <input
                  type="number"
                  placeholder="Precio oferta/noche (dejar vacío para quitar)"
                  value={ofertaPrecio}
                  onChange={(e) => setOfertaPrecio(e.target.value)}
                  className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={ofertaInicio}
                    onChange={(e) => setOfertaInicio(e.target.value)}
                    className="w-full h-9 px-2 bg-white border border-slate-200 rounded-lg text-xs outline-none"
                  />
                  <input
                    type="date"
                    value={ofertaFin}
                    onChange={(e) => setOfertaFin(e.target.value)}
                    className="w-full h-9 px-2 bg-white border border-slate-200 rounded-lg text-xs outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold text-[#404848] uppercase block mb-1">
                  Comodidades (una por línea, máx. 8)
                </label>
                <textarea
                  rows={3}
                  value={comodidadesText}
                  onChange={(e) => setComodidadesText(e.target.value)}
                  placeholder={'Cama queen\nSmart TV\nWi-Fi'}
                  className="w-full p-2.5 bg-[#EDF4FF] rounded-xl text-xs outline-none resize-none"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-[#404848] uppercase block mb-1">Descripción</label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  placeholder="Describe la habitación..."
                  className="w-full p-2.5 bg-[#EDF4FF] rounded-xl text-xs outline-none resize-none"
                />
              </div>

              {/* Fotografía de la habitación */}
              <div className="bg-[#F7F9FF] p-3 rounded-xl border border-slate-200 flex flex-col gap-2">
                <span className="text-[10px] font-bold uppercase text-[#404848]">
                  Fotografía de la habitación (JPG, PNG o WebP · máx. 5 MB)
                </span>
                {imagenPreview && !quitarImagen && (
                  <div className="w-full h-32 rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
                    <img
                      src={imagenPreview}
                      alt={`Vista previa Habitación ${numHab}`}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <label className="flex-1 h-9 px-3 rounded-lg bg-[#0F4646] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-[#ACEEEE]" />
                    <span>{imagenPreview && !quitarImagen ? 'Cambiar foto' : 'Subir foto'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImagenChange}
                      className="hidden"
                    />
                  </label>
                  {!quitarImagen && (imagenBase64 !== '' || tieneImagenPropia) && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuitarImagen(true);
                        setImagenBase64('');
                        setImagenPreview('');
                      }}
                      className="h-9 px-3 rounded-lg border border-red-200 bg-white text-red-600 text-xs font-semibold cursor-pointer"
                    >
                      Quitar foto
                    </button>
                  )}
                </div>
              </div>

              {errorForm && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
                  {errorForm}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                {editandoId && (
                  <button
                    type="button"
                    onClick={() => {
                      const found = habitacionesData?.habitaciones.find((x) => x.cod_hab === editandoId);
                      if (found) setConfirmarEliminar(found);
                    }}
                    className="h-11 px-3 rounded-xl bg-red-50 text-red-600 border border-red-200 text-xs font-bold flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="submit"
                  disabled={guardando}
                  className="flex-1 h-11 rounded-xl bg-[#0F4646] text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>Guardar Habitación</span>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ConfirmModal Guardar Habitación */}
      <ConfirmModal
        isOpen={confirmarGuardar}
        title={editandoId ? '¿Guardar cambios en la habitación?' : '¿Crear nueva habitación?'}
        message={`Habitación #${numHab} (${tipoHab}) · Tarifa ${formatCOP(Number(precioBase || 0))}/noche · Estado: ${estHab}.`}
        confirmText="Sí, guardar"
        cancelText="Revisar"
        isLoading={guardando}
        onConfirm={ejecutarGuardarHabitacion}
        onCancel={() => setConfirmarGuardar(false)}
      />

      {/* ConfirmModal Descargar CSV */}
      <ConfirmModal
        isOpen={confirmarCSV}
        title="¿Exportar reporte de ingresos?"
        message="Se descargará un archivo CSV con todos los pagos confirmados registrados en Hotel Aurora."
        confirmText="Sí, descargar"
        cancelText="Cancelar"
        onConfirm={() => {
          setConfirmarCSV(false);
          handleDescargarCSV();
        }}
        onCancel={() => setConfirmarCSV(false)}
      />

      {/* ConfirmModal Eliminar Habitación */}
      <ConfirmModal
        isOpen={!!confirmarEliminar}
        title="¿Eliminar habitación?"
        message={`Se eliminará la Habitación #${confirmarEliminar?.num_hab} (${confirmarEliminar?.tipo_hab}) si no tiene reservas asociadas.`}
        variant="danger"
        confirmText="Sí, eliminar"
        cancelText="Cancelar"
        isLoading={guardando}
        onConfirm={ejecutarEliminarHabitacion}
        onCancel={() => setConfirmarEliminar(null)}
      />
    </div>
  );
};
