// =======================================================
// PANEL ADMIN - FUNCIONES COMUNES + CRUD TRANSACCIONAL DE TAREAS
// =======================================================

document.addEventListener('DOMContentLoaded', () => {
    inicializarSidebarAdmin();
    inicializarPermisosAdmin();
    inicializarFechaAdmin();
    inicializarTogglesAdmin();
    actualizarContadorTareasAdmin();
    renderTareasAdmin();
    iniciarSincronizacionTareasAdmin();
    renderHousekeeping();
    inicializarHousekeeping();
    iniciarSincronizacionHousekeeping();
    iniciarSincronizacionReservas();
    inicializarCobroExperienciasReserva();
    inicializarCobroRoomServiceReserva();
    inicializarModalExperienciasAdmin();
    inicializarHistorialReservasAdmin();

    // Restaurar la ultima seccion visitada (o la indicada por URL) tras recargar.
    const seccionParam = new URLSearchParams(window.location.search).get('admin_seccion');
    const seccionGuardada = sessionStorage.getItem('hotel_admin_seccion');
    const seccionInicial = seccionParam || seccionGuardada || 'dashboard';
    const botonInicial = document.querySelector(`.nav-item[onclick*="navegar('${seccionInicial}'"]`)
        || document.querySelector(`.nav-item[onclick*='navegar("${seccionInicial}"']`);
    navegar(seccionInicial, botonInicial);
});

function inicializarSidebarAdmin() {
    const sidebar = document.getElementById('adminSidebar');
    if (!sidebar) return;
    const guardado = localStorage.getItem('hotel_admin_sidebar_collapsed');
    const anchoMovil = window.matchMedia('(max-width: 640px)').matches;
    const colapsado = anchoMovil || (guardado === null
        ? window.matchMedia('(max-width: 900px)').matches
        : guardado === '1');
    aplicarEstadoSidebarAdmin(colapsado);
}

function aplicarEstadoSidebarAdmin(colapsado) {
    document.body.classList.toggle('admin-sidebar-collapsed', colapsado);
    const boton = document.getElementById('adminSidebarToggle');
    if (!boton) return;
    boton.setAttribute('aria-expanded', String(!colapsado));
    boton.setAttribute('aria-label', colapsado ? 'Expandir menú' : 'Contraer menú');
    boton.title = colapsado ? 'Expandir menú' : 'Contraer menú';
    boton.querySelector('.material-symbols-outlined').textContent = colapsado
        ? 'left_panel_open'
        : 'left_panel_close';
}

function alternarSidebarAdmin() {
    const colapsado = !document.body.classList.contains('admin-sidebar-collapsed');
    localStorage.setItem('hotel_admin_sidebar_collapsed', colapsado ? '1' : '0');
    aplicarEstadoSidebarAdmin(colapsado);
}

function inicializarPermisosAdmin() {
    const permisos = Array.isArray(window.PERMISOS_USUARIO) ? window.PERMISOS_USUARIO : [];
    if (permisos.length === 0) return;
    document.querySelectorAll('[data-permiso]').forEach(elemento => {
        if (!permisos.includes(elemento.dataset.permiso)) {
            elemento.remove();
        }
    });

    const primerElemento = document.querySelector('.nav-item');
    if (primerElemento && !document.querySelector('.nav-item.active-nav')) {
        primerElemento.classList.add('active-nav');
    }
}

window.addEventListener('storage', event => {
    if (event.key === 'habitaciones_actualizadas' && typeof renderHousekeeping === 'function') {
        renderHousekeeping();
    }

    if (event.key === 'tareas_actualizadas') {
        renderTareasAdmin();
        actualizarContadorTareasAdmin();
        reiniciarSincronizacionTareasAdmin();
    }

    if (event.key === 'reservas_actualizadas') {
        refrescarTablaReservas();
    }
});

const canalReservasAdmin = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('software_hotel_reservas') : null;
if (canalReservasAdmin) {
    canalReservasAdmin.addEventListener('message', event => {
        if (!event.data || event.data.tipo !== 'reserva_actualizada') return;
        refrescarTablaReservas();
    });
}

function inicializarFechaAdmin() {
    const fecha = document.getElementById('fechaHoy');
    if (fecha) {
        fecha.innerText = new Intl.DateTimeFormat('es-ES', {
            weekday: 'long',
            day: 'numeric',
            month: 'long'
        }).format(new Date());
    }
}

function inicializarTogglesAdmin() {
    document.querySelectorAll('.toggle-checkbox').forEach(toggle => {
        toggle.addEventListener('change', function() {
            const dot = this.parentElement.querySelector('.dot');
            if (!dot || !this.nextElementSibling) return;

            if (this.checked) {
                dot.style.transform = 'translateX(100%)';
                this.nextElementSibling.style.backgroundColor = '#2C5E5E';
            } else {
                dot.style.transform = 'translateX(0)';
                this.nextElementSibling.style.backgroundColor = '#e2e8f0';
            }
        });
        toggle.dispatchEvent(new Event('change'));
    });
}

// =======================================================
// NAVEGACION Y UTILIDADES
// =======================================================
function navegar(sec, btn) {
    const permisosPorSeccion = {
        dashboard: 'dashboard.ver',
        reservas: 'reservas.ver',
        historial_reservas: 'reservas.ver',
        experiencias: 'experiencias.ver',
        roomservice: 'roomservice.ver',
        habitaciones: 'habitaciones.ver',
        roles: 'roles.ver',
        operaciones: 'operaciones.ver',
        finanzas: 'finanzas.ver',
        facturas: 'finanzas.ver',
        reembolsos: 'reembolsos.ver',
        logs: 'logs.ver'
    };
    const permisoSeccion = (btn && btn.dataset.permiso) || permisosPorSeccion[sec];
    if (permisoSeccion && typeof PERMISOS_USUARIO !== 'undefined' && !PERMISOS_USUARIO.includes(permisoSeccion)) return;
    document.querySelectorAll('.seccion-contenido').forEach(s => s.classList.add('hidden'));
    const seccion = document.getElementById('sec-' + sec);
    if (seccion) seccion.classList.remove('hidden');
    document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active-nav', 'hover:bg-slate-50'));
    if (btn) btn.classList.add('active-nav');

    try { sessionStorage.setItem('hotel_admin_seccion', sec); } catch (_) {}
}

function filtrarReservas() {
    const buscador = document.getElementById('buscadorReservas');
    const input = buscador ? buscador.value.toLowerCase() : '';
    const filas = document.querySelectorAll('#tablaReservas tr');
    let resultados = false;

    filas.forEach(fila => {
        const nombreHuesped = fila.children[0] ? fila.children[0].innerText.toLowerCase() : '';
        if (nombreHuesped.includes(input)) {
            fila.style.display = '';
            resultados = true;
        } else {
            fila.style.display = 'none';
        }
    });

    const noResultados = document.getElementById('noResultados');
    if (noResultados) noResultados.style.display = resultados ? 'none' : 'block';
}

function inicializarHistorialReservasAdmin() {
    const modal = document.getElementById('modalDetalleHistorialReserva');
    const contenido = document.getElementById('contenidoDetalleHistorialReserva');
    if (!modal || !contenido) return;

    document.addEventListener('click', event => {
        const botonDetalle = event.target.closest('[data-detalle-historial-reserva]');
        if (botonDetalle) {
            abrirDetalleHistorialReserva(botonDetalle.dataset.detalleHistorialReserva);
            return;
        }
        if (event.target.closest('[data-cerrar-historial-reserva]') || event.target === modal) {
            cerrarDetalleHistorialReserva();
        }
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !modal.classList.contains('hidden')) {
            cerrarDetalleHistorialReserva();
        }
    });
}

function cerrarDetalleHistorialReserva() {
    const modal = document.getElementById('modalDetalleHistorialReserva');
    if (modal) modal.classList.add('hidden');
}

async function abrirDetalleHistorialReserva(idReserva) {
    const modal = document.getElementById('modalDetalleHistorialReserva');
    const contenido = document.getElementById('contenidoDetalleHistorialReserva');
    const titulo = document.getElementById('tituloDetalleHistorialReserva');
    if (!modal || !contenido || !titulo) return;

    modal.classList.remove('hidden');
    contenido.innerHTML = '<p class="text-sm text-slate-500">Cargando detalle de la reserva…</p>';
    try {
        const respuesta = await fetch(`../../controladores/admin_historial_reserva_detalle.php?id=${encodeURIComponent(idReserva)}`, {
            credentials: 'same-origin',
            headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' }
        });
        const datos = await respuesta.json();
        if (!respuesta.ok || datos.status !== 'exito' || !datos.reserva) {
            throw new Error(datos.mensaje || 'No se pudo cargar el detalle de la reserva.');
        }
        pintarDetalleHistorialReserva(datos.reserva);
    } catch (error) {
        contenido.innerHTML = `<p role="alert" class="border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-700">${escaparHtmlHistorial(error.message)}</p>`;
    }
}

function escaparHtmlHistorial(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
}

function pintarDetalleHistorialReserva(reserva) {
    const contenido = document.getElementById('contenidoDetalleHistorialReserva');
    const titulo = document.getElementById('tituloDetalleHistorialReserva');
    if (!contenido || !titulo) return;
    const esc = escaparHtmlHistorial;
    const cop = value => '$' + Number(value || 0).toLocaleString('es-CO', { maximumFractionDigits: 0 });
    const fecha = value => {
        if (!value) return 'No registrado';
        const parsed = new Date(String(value).replace(' ', 'T'));
        return Number.isNaN(parsed.getTime()) ? esc(value) : parsed.toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
    };
    const habitaciones = String(reserva.habitaciones || '').split('||').filter(Boolean).map(esc).join(', ') || 'No asignada';
    const detalleEventos = (reserva.historial || []).map(evento => `
        <li class="border-l-2 border-primary/30 pl-4">
            <p class="text-sm font-bold text-slate-700">${esc(evento.descripcion)}</p>
            <p class="mt-1 text-xs text-slate-500">${fecha(evento.creado_en)} · Actor: ${esc(evento.actor || (evento.tipo_evento === 'sistema' ? 'Sistema' : 'No registrado'))}</p>
        </li>`).join('');
    const pagos = (reserva.pagos || []).map(pago => `
        <tr class="border-t border-slate-100">
            <td class="px-3 py-2">${fecha(pago.fecha_pago)}</td><td class="px-3 py-2">${esc(pago.concepto || 'alojamiento')}</td>
            <td class="px-3 py-2">${esc(pago.metodo_pago)}</td><td class="px-3 py-2">${esc(pago.estado_pago)}</td>
            <td class="px-3 py-2 text-right font-bold">${cop(pago.monto)}</td>
        </tr>`).join('') || '<tr><td colspan="5" class="px-3 py-4 text-slate-500">No hay pagos registrados.</td></tr>';
    const facturas = (reserva.facturas || []).map(factura => `
        <li class="flex flex-wrap justify-between gap-2 border-t border-slate-100 py-2 text-sm">
            <span><b>${esc(factura.folio || `Factura #${factura.cod_fac}`)}</b> · ${esc(factura.tipo_fac)} · ${esc(factura.est_fac)}</span>
            <span>${cop(factura.tot_fac)} · ${fecha(factura.fech_fac)}</span>
        </li>`).join('') || '<li class="py-2 text-sm text-slate-500">No hay facturas asociadas.</li>';
    const reembolsos = (reserva.reembolsos || []).map(reembolso => `
        <li class="border-t border-slate-100 py-2 text-sm">
            <p><b>${esc(reembolso.estado)}</b> · ${cop(reembolso.monto_reembolso)} · ${fecha(reembolso.creado_en)}</p>
            <p class="text-xs text-slate-500">Gestionó: ${esc(reembolso.gestionado_por || 'No registrado')}${reembolso.motivo ? ' · ' + esc(reembolso.motivo) : ''}</p>
        </li>`).join('') || '<li class="py-2 text-sm text-slate-500">No hay reembolsos asociados.</li>';
    const pedidosRoomService = (reserva.room_service || []).map(pedido => `
        <article class="border-t border-slate-100 py-3 text-sm">
            <p class="font-bold text-slate-700">Pedido #${esc(pedido.id_pedido)} · ${esc(pedido.estado)} · ${esc(pedido.estado_pago)}</p>
            <p class="text-slate-600">${esc(pedido.items || 'Sin detalle de artículos')} · ${cop(pedido.total)}</p>
            <p class="text-xs text-slate-500">${fecha(pedido.creado_en)} · Última acción por: ${esc(pedido.gestionado_por || 'No registrado')}</p>
        </article>`).join('') || '<p class="py-2 text-sm text-slate-500">No hay pedidos de Room Service asociados.</p>';
    const experiencias = (reserva.experiencias || []).map(experiencia => `
        <article class="border-t border-slate-100 py-3 text-sm">
            <p class="font-bold text-slate-700">${esc(experiencia.actividad)}${experiencia.opcion_actividad ? ' · ' + esc(experiencia.opcion_actividad) : ''}</p>
            <p class="text-slate-600">${esc(experiencia.estado_agenda)} · Pago: ${esc(experiencia.estado_pago_experiencia)} · ${cop(experiencia.monto_experiencia)}</p>
            <p class="text-xs text-slate-500">${esc(experiencia.fecha_agenda)} ${esc(experiencia.hora_agenda)} · Última acción por: ${esc(experiencia.gestionado_por || 'No registrado')}</p>
        </article>`).join('') || '<p class="py-2 text-sm text-slate-500">No hay experiencias asociadas.</p>';
    const pagosLink = (reserva.facturas || []).length ? '<a href="index_ad.php?admin_seccion=facturas" class="inline-flex border border-primary px-3 py-2 text-xs font-bold text-primary">Abrir Facturas</a>' : '';
    const reembolsosLink = (reserva.reembolsos || []).length ? '<a href="index_ad.php?admin_seccion=reembolsos" class="inline-flex border border-primary px-3 py-2 text-xs font-bold text-primary">Abrir Reembolsos</a>' : '';

    titulo.textContent = `${reserva.codigo} · ${reserva.nom_usu}`;
    contenido.innerHTML = `
        <div class="grid gap-5 lg:grid-cols-2">
            <section class="border border-slate-200 p-4">
                <h4 class="mb-3 text-xs font-black uppercase tracking-wider text-primary">Huésped y estancia</h4>
                <p class="font-bold text-slate-800">${esc(reserva.nom_usu)}</p>
                <p class="text-sm text-slate-600">${esc([reserva.tipo_doc_usu, reserva.doc_usu].filter(Boolean).join(' ') || 'Documento no registrado')}</p>
                <p class="text-sm text-slate-600">${esc(reserva.corr_usu || 'Correo no registrado')} · ${esc(reserva.tel_usu || 'Teléfono no registrado')}</p>
                <p class="mt-3 text-sm"><b>Origen:</b> ${esc(reserva.origen)} · <b>Estado:</b> ${esc(reserva.estado_final)}</p>
                <p class="mt-2 text-sm"><b>Habitaciones:</b> ${habitaciones}</p>
                <p class="mt-2 text-sm"><b>Programado:</b> ${fecha(reserva.fec_ent_res)} → ${fecha(reserva.fec_sal_res)}</p>
                <p class="text-sm"><b>Real:</b> ${fecha(reserva.fec_ent_real)} → ${fecha(reserva.fec_sal_real)}</p>
                <p class="mt-2 text-sm"><b>Creada:</b> ${fecha(reserva.fec_res)}</p>
                ${reserva.not_res ? `<p class="mt-3 whitespace-pre-wrap border-t border-slate-100 pt-3 text-xs text-slate-500">${esc(reserva.not_res)}</p>` : ''}
            </section>
            <section class="border border-slate-200 p-4">
                <h4 class="mb-3 text-xs font-black uppercase tracking-wider text-primary">Cuenta de alojamiento</h4>
                <p class="text-sm"><b>Total:</b> ${cop(reserva.total_reserva)} · <b>Pagado:</b> ${cop(reserva.pagado)}</p>
                <div class="mt-3 flex flex-wrap gap-2">${pagosLink}${reembolsosLink}</div>
                <h5 class="mt-5 text-xs font-black uppercase tracking-wider text-slate-500">Movimientos de pago</h5>
                <div class="mt-2 overflow-x-auto"><table class="w-full min-w-[560px] text-left text-xs">
                    <thead class="bg-slate-50 text-slate-500"><tr><th class="px-3 py-2">Fecha</th><th class="px-3 py-2">Concepto</th><th class="px-3 py-2">Método</th><th class="px-3 py-2">Estado</th><th class="px-3 py-2 text-right">Monto</th></tr></thead>
                    <tbody>${pagos}</tbody>
                </table></div>
            </section>
            <section class="border border-slate-200 p-4">
                <h4 class="mb-2 text-xs font-black uppercase tracking-wider text-primary">Room Service</h4>${pedidosRoomService}
            </section>
            <section class="border border-slate-200 p-4">
                <h4 class="mb-2 text-xs font-black uppercase tracking-wider text-primary">Experiencias</h4>${experiencias}
            </section>
            <section class="border border-slate-200 p-4 lg:col-span-2">
                <h4 class="mb-2 text-xs font-black uppercase tracking-wider text-primary">Facturas asociadas</h4><ul>${facturas}</ul>
            </section>
            <section class="border border-slate-200 p-4 lg:col-span-2">
                <h4 class="mb-2 text-xs font-black uppercase tracking-wider text-primary">Reembolsos asociados</h4><ul>${reembolsos}</ul>
            </section>
            <section class="border border-slate-200 p-4 lg:col-span-2">
                <h4 class="mb-3 text-xs font-black uppercase tracking-wider text-primary">Historial de cambios y responsables</h4>
                <ol class="space-y-3">${detalleEventos || '<li class="text-sm text-slate-500">No hay movimientos anteriores registrados.</li>'}</ol>
            </section>
        </div>`;
}

// =======================================================
// MODAL DE EXPERIENCIAS ADMIN (LÍMITE DINÁMICO SEGÚN RESERVA)
// =======================================================
function inicializarModalExperienciasAdmin() {
    const inputCantidad = document.getElementById('adminCantidadPersonasExperiencia') || document.getElementById('cantidadSolicitudExperienciaRecepcion');
    const contenedorOpciones = document.getElementById('adminContenedorOpcionesPersonas') || document.getElementById('contenedorOpcionesSolicitudRecepcion');
    const selectEstancia = document.getElementById('estanciaSolicitudExperienciaRecepcion');
    
    if (inputCantidad && contenedorOpciones) {
        inputCantidad.addEventListener('input', () => {
            let maxPermitido = parseInt(inputCantidad.max) || 20;
            let cantidad = parseInt(inputCantidad.value) || 1;
            if (cantidad < 1) cantidad = 1;
            if (cantidad > maxPermitido) cantidad = maxPermitido;
            inputCantidad.value = cantidad;
            
            renderizarCamposOpcionesPersonas(cantidad);
        });
    }

    if (selectEstancia && inputCantidad) {
        selectEstancia.addEventListener('change', function() {
            const textoSeleccionado = this.options[this.selectedIndex]?.textContent || '';
            
            // Extraer el número total de personas de la reserva (ej: buscando patrones en las notas o texto de la estancia)
            // Si la opción almacena las personas en un data-attribute, lo leemos directamente:
            let totalPersonas = parseInt(this.options[this.selectedIndex]?.dataset?.personas, 10);
            
            if (!totalPersonas || isNaN(totalPersonas)) {
                // Intento alternativo de extracción desde el texto de la opción o buscando datos de la reserva
                const matchPersonas = textoSeleccionado.match(/(\d+)\s*(?:personas?|huespedes?)/i);
                totalPersonas = matchPersonas ? parseInt(matchPersonas[1], 10) : 5; // Por defecto 5 si no se detecta
            }

            // Aplicamos el límite exacto de la reserva al input numérico
            inputCantidad.max = totalPersonas;
            inputCantidad.value = Math.min(parseInt(inputCantidad.value || 1, 10), totalPersonas);

            renderizarCamposOpcionesPersonas(parseInt(inputCantidad.value));
        });
    }
}

function renderizarCamposOpcionesPersonas(cantidad) {
    const contenedor = document.getElementById('adminContenedorOpcionesPersonas') || document.getElementById('contenedorOpcionesSolicitudRecepcion');
    if (!contenedor) return;

    let html = '';
    for (let i = 1; i <= cantidad; i++) {
        html += `
            <div class="p-3 rounded-lg bg-slate-50 border border-slate-200 mb-2">
                <label class="block text-xs font-bold text-slate-700 mb-1">Opción de la persona ${i}</label>
                <select name="opcion_persona_${i}" class="w-full rounded-lg border border-slate-200 p-2 text-xs font-semibold text-slate-700 focus:outline-none focus:border-primary">
                    <option value="General">Opción General / Estándar</option>
                    <option value="VIP">Opción VIP / Premium</option>
                    <option value="Personalizada">Opción Personalizada</option>
                </select>
            </div>
        `;
    }
    contenedor.innerHTML = html;
}

// =======================================================
// MODALES Y HOUSEKEEPING ADMIN
// =======================================================
let habitacionesHousekeeping = new Map();
let intervaloHousekeeping = null;

function abrirModalReserva() {
    const modal = document.getElementById('modalReserva');
    if (!modal) return;
    const form = document.getElementById('formCrearReserva');
    if (form) {
        form.reset();
        if (typeof limpiarHuespedSeleccionado === 'function') {
            limpiarHuespedSeleccionado();
        }
        if (typeof sincronizarHuespedesAdmin === 'function') {
            sincronizarHuespedesAdmin();
        }
        const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
        form.querySelectorAll('[name="fecha_in"], [name="fecha_out"]').forEach(campo => {
            campo.min = hoy;
        });
        if (typeof actualizarTotalReservaPreview === 'function') actualizarTotalReservaPreview();
    }
    document.getElementById('subModalNuevoHuesped')?.classList.add('hidden');
    modal.classList.remove('hidden');
    requestAnimationFrame(() => modal.classList.add('modal-reserva-visible'));
}

function cerrarModalReserva() {
    const modal = document.getElementById('modalReserva');
    if (!modal) return;
    modal.classList.remove('modal-reserva-visible');
    setTimeout(() => modal.classList.add('hidden'), 300);
}

function imprimirFacturaReserva(factura, ventana) {
    const escapar = valor => String(valor ?? '').replace(/[&<>"']/g, caracter => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[caracter]);
    const moneda = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
    const fecha = valor => {
        const texto = String(valor);
        const fechaSolo = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
        const parsed = fechaSolo
            ? new Date(Number(fechaSolo[1]), Number(fechaSolo[2]) - 1, Number(fechaSolo[3]))
            : new Date(texto.replace(' ', 'T'));
        return Number.isNaN(parsed.getTime()) ? escapar(valor) : escapar(parsed.toLocaleDateString('es-CO'));
    };
    const esExperiencia = factura.tipo === 'experiencia';
    const esRoomService = factura.tipo === 'room_service';
    const esAdicional = factura.tipo === 'adicional';
    const filasRoomService = (factura.items || []).map(item => `
            <tr>
                <td>Pedido #${escapar(item.pedido)} · ${escapar(item.cantidad)} × ${escapar(item.nombre)}</td>
                <td>${escapar(factura.metodo_pago)}</td>
                <td>${moneda.format(Number(item.subtotal) || 0)}</td>
            </tr>`).join('');
    const detalleRoomService = `<h2>Detalle del consumo</h2>
           <p>${factura.cod_reserva ? `Reserva #${escapar(factura.cod_reserva)} · ` : ''}Habitación ${escapar(factura.habitacion)}</p>
           <p>Room service · pedidos ${(factura.pedidos || []).map(id => '#' + escapar(id)).join(', ')}. El alojamiento y las experiencias se facturan por separado.</p>`;
    const filasFactura = esAdicional
        ? `<tr><td>Cobro adicional: ${escapar(factura.descripcion)}</td><td>${escapar(factura.metodo_pago)}</td><td>${moneda.format(Number(factura.monto) || 0)}</td></tr>`
        : esRoomService
        ? filasRoomService
        : esExperiencia
        ? ((factura.opciones || []).length > 0 ? factura.opciones : [{ opcion: factura.experiencia, monto: factura.monto }]).map((item, indice) => `
            <tr>
                <td>Persona ${indice + 1}: ${escapar(item.opcion)}</td>
                <td>${escapar(factura.metodo_pago)}</td>
                <td>${item.monto === null ? 'Incluido' : moneda.format(Number(item.monto) || 0)}</td>
            </tr>`).join('')
        : `<tr><td>Alojamiento (${escapar(factura.noches)} noche(s), IVA incluido)</td><td>${escapar(factura.metodo_pago)}</td><td>${moneda.format(Number(factura.monto) || 0)}</td></tr>`;
    const detalleFactura = esAdicional
        ? `<h2>Detalle del cobro adicional</h2>
           <p>${factura.cod_reserva ? `Reserva #${escapar(factura.cod_reserva)} · ` : ''}${escapar(factura.descripcion)}</p>`
        : esRoomService
        ? detalleRoomService
        : esExperiencia
        ? `<h2>Detalle de la experiencia</h2>
           <p><strong>${escapar(factura.experiencia)}</strong></p>
           ${factura.cod_reserva ? `<p>Vinculada a la reserva #${escapar(factura.cod_reserva)}. El cobro de alojamiento se factura por separado.</p>` : ''}
           <p>${(factura.opciones || []).map(item => escapar(item.opcion)).join(' · ')}</p>
           <p>Programada para el ${fecha(factura.fecha_experiencia)} a las ${escapar(String(factura.hora_experiencia || '').slice(0, 5))}</p>`
        : `<h2>Detalle de la estancia</h2>
           <p>Reserva #${escapar(factura.cod_reserva)} · Habitación ${escapar(factura.habitacion)} (${escapar(factura.tipo_habitacion)})</p>
           <p>${fecha(factura.fecha_entrada)} al ${fecha(factura.fecha_salida)} · ${escapar(factura.noches)} noche(s)</p>`;

    ventana.document.open();
    ventana.document.write(`<!doctype html>
        <html lang="es">
        <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <title>Factura ${escapar(factura.folio)}</title>
            <style>
                body{font-family:Arial,sans-serif;color:#172b3d;margin:0;padding:36px}
                main{max-width:760px;margin:0 auto;border:1px solid #d8e0e8;padding:36px}
                header{display:flex;justify-content:space-between;gap:24px;border-bottom:2px solid #17354f;padding-bottom:20px}
                h1{margin:0 0 8px;font-size:26px}h2{margin:28px 0 12px;font-size:15px}
                p{margin:6px 0;color:#475569}.folio{text-align:right}
                table{width:100%;border-collapse:collapse;margin-top:28px}
                th,td{text-align:left;padding:12px;border-bottom:1px solid #e2e8f0}
                th:last-child,td:last-child{text-align:right}.total{font-size:19px;font-weight:bold}
                footer{margin-top:32px;text-align:center;color:#64748b;font-size:12px}
                @media print{body{padding:0}main{border:0;padding:12mm}}
            </style>
        </head>
        <body>
            <main>
                <header>
                    <div><h1>Hotel Aurora</h1><p>Factura / comprobante de pago</p></div>
                    <div class="folio"><strong>${escapar(factura.folio)}</strong><p>Fecha: ${fecha(factura.fecha)}</p></div>
                </header>
                <h2>Huésped</h2>
                <p><strong>${escapar(factura.huesped)}</strong></p>
                <p>${escapar(factura.correo)}</p>
                ${detalleFactura}
                <table>
                    <thead><tr><th>Concepto</th><th>Pago</th><th>Total</th></tr></thead>
                    <tbody>${filasFactura}</tbody>
                    <tfoot><tr><td colspan="2" class="total">Total pagado</td><td class="total">${moneda.format(Number(factura.monto) || 0)}</td></tr></tfoot>
                </table>
                <footer>Gracias por elegir Hotel Aurora.</footer>
            </main>
            <script>window.addEventListener('load', () => setTimeout(() => window.print(), 250));<\/script>
        </body>
        </html>`);
    ventana.document.close();
}

function inicializarCobroExperienciasReserva() {
    document.addEventListener('click', async event => {
        const boton = event.target.closest('[data-cobrar-experiencia-reserva]');
        if (!boton) return;

        const contenedor = boton.closest('td');
        const selectorMetodo = contenedor?.querySelector('[data-metodo-pago-experiencia]');
        const error = contenedor?.querySelector('[data-error-cobro-experiencia]');
        if (!selectorMetodo || !error) return;

        const ventanaFactura = window.open('', '_blank');
        if (!ventanaFactura) {
            error.textContent = 'Permite las ventanas emergentes para imprimir la factura.';
            error.classList.remove('hidden');
            return;
        }

        boton.disabled = true;
        error.classList.add('hidden');
        try {
            const respuesta = await fetch('../../controladores/gestionar_experiencias.php', {
                method: 'POST',
                headers: { Accept: 'application/json' },
                body: new URLSearchParams({
                    accion: 'cobrar_experiencia',
                    id_agenda: boton.dataset.idAgenda,
                    metodo_pago: selectorMetodo.value,
                    csrf_token: CSRF_TOKEN
                })
            });
            const datos = await respuesta.json();
            if (!respuesta.ok || datos.status !== 'exito' || !datos.factura) {
                throw new Error(datos.mensaje || 'No se pudo cobrar la experiencia');
            }
            imprimirFacturaReserva(datos.factura, ventanaFactura);
            await refrescarTablaReservas();
        } catch (errorPeticion) {
            ventanaFactura.close();
            error.textContent = errorPeticion.message;
            error.classList.remove('hidden');
            boton.disabled = false;
        }
    });
}

// =======================================================
// RESERVAS: modal "Total y cobro"
// =======================================================
let totalReservaActual = null;

function inicializarCobroRoomServiceReserva() {
    document.addEventListener('click', event => {
        const abrir = event.target.closest('[data-detalle-total]');
        if (abrir) {
            try {
                abrirModalTotalReserva(JSON.parse(abrir.dataset.detalleTotal));
            } catch (e) {
                alert('No se pudo abrir el detalle de la reserva.');
            }
            return;
        }
    });

    document.getElementById('totalReservaContenido')?.addEventListener('click', event => {
        const cobrar = event.target.closest('[data-total-cobrar]');
        if (cobrar) {
            cobrarDesdeModalTotal(cobrar);
            return;
        }
        const factura = event.target.closest('[data-total-factura]');
        if (factura) verFacturaRoomService(factura);
    });
}

function abrirModalTotalReserva(detalle) {
    const modal = document.getElementById('modalTotalReserva');
    if (!modal) return;
    document.getElementById('totalReservaError').classList.add('hidden');
    pintarModalTotalReserva(detalle);
    modal.classList.remove('modal-oculto');
    modal.classList.add('modal-visible');
}

function cerrarModalTotalReserva(evento) {
    if (evento && evento.target !== evento.currentTarget) return;
    const modal = document.getElementById('modalTotalReserva');
    if (!modal) return;
    modal.classList.add('modal-oculto');
    modal.classList.remove('modal-visible');
    totalReservaActual = null;
}

function pintarModalTotalReserva(d) {
    totalReservaActual = d;
    const cop = valor => new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(Number(valor) || 0);
    const esc = valor => String(valor ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
    const boton = (texto, atributos) => `<button type="button" ${atributos} class="rounded-md bg-primary px-3 py-1.5 text-xs font-bold text-white hover:bg-heading disabled:opacity-60">${texto}</button>`;
    const bloque = (titulo, monto, cuerpo) => `<section class="rounded-xl border border-slate-100 bg-slate-50 p-4">
        <div class="flex items-center justify-between gap-3"><h5 class="text-xs font-black uppercase tracking-wider text-slate-500">${titulo}</h5>
        <span class="font-black ${monto > 0 ? 'text-primary' : 'text-emerald-600'}">${cop(monto)}</span></div>${cuerpo}</section>`;
    const t = d.totales;

    document.getElementById('totalReservaTitulo').textContent = `${d.huesped} · Reserva #${d.cod_res}`;

    const alojamiento = t.alojamiento > 0
        ? `<div class="mt-3 flex items-center justify-between gap-3"><span class="text-xs text-slate-500">Saldo pendiente de la reserva</span>${d.puede.alojamiento ? boton('Cobrar alojamiento', 'data-total-cobrar="alojamiento"') : ''}</div>`
        : '<p class="mt-2 text-xs text-slate-400">Sin saldo pendiente.</p>';

    const experiencias = d.experiencias.length
        ? d.experiencias.map(e => `<div class="mt-3 flex items-center justify-between gap-3 text-xs">
            <div class="min-w-0"><p class="font-bold text-slate-700">${esc(e.nombre)}${e.opcion ? ` <span class="ml-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-primary">${esc(e.opcion)}</span>` : ''}</p>
            <p class="text-slate-500">${esc(e.fecha)} · ${esc(e.estado)} · ${e.monto === null ? 'Sin precio' : cop(e.monto)} · ${esc(e.pago)}</p></div>
            ${e.cobrable ? boton('Cobrar', `data-total-cobrar="experiencia" data-id-agenda="${e.id}"`) : ''}</div>`).join('')
        : '<p class="mt-2 text-xs text-slate-400">Sin experiencias vinculadas.</p>';

    const pedidos = d.pedidos.length
        ? d.pedidos.map(p => `<div class="mt-3 text-xs"><p class="font-bold text-slate-700">Pedido #${p.id} · ${esc(p.estado)}</p>
            <p class="text-slate-500">${esc(p.resumen)}</p><p class="font-bold ${p.pago === 'Pagado' ? 'text-emerald-600' : 'text-amber-600'}">${cop(p.total)} · ${esc(p.pago)}</p></div>`).join('')
        : '<p class="mt-2 text-xs text-slate-400">Sin pedidos de room service.</p>';
    const accionesRoom = (t.room_service > 0 && d.puede.room_service
        ? `<div class="mt-3">${boton('Cobrar room service', 'data-total-cobrar="room_service"')}</div>` : '')
        + (d.puede.room_service ? d.folios.map(f => `<button type="button" data-total-factura data-folio="${esc(f)}" class="mr-3 mt-2 text-[11px] font-bold text-primary underline">Ver factura ${esc(f)}</button>`).join('') : '');

    document.getElementById('totalReservaContenido').innerHTML =
        bloque('Alojamiento', t.alojamiento, alojamiento) +
        bloque('Experiencias', t.experiencias, experiencias) +
        bloque('Room service', t.room_service, pedidos + accionesRoom) +
        `<div class="flex items-center justify-between rounded-xl bg-primary/10 px-4 py-3"><span class="text-sm font-black text-heading">Total por cobrar</span>
        <span class="text-xl font-black ${t.total > 0 ? 'text-primary' : 'text-emerald-600'}">${cop(t.total)}</span></div>`;
}

async function verFacturaRoomService(boton) {
    const ventana = window.open('', '_blank');
    if (!ventana) { alert('Permite las ventanas emergentes para ver la factura.'); return; }
    try {
        const respuesta = await fetch(`../../controladores/room_service.php?accion=factura&folio=${encodeURIComponent(boton.dataset.folio)}`, { headers: { Accept: 'application/json' } });
        const datos = await respuesta.json();
        if (!respuesta.ok || datos.status !== 'exito' || !datos.factura) throw new Error(datos.mensaje || 'No se pudo cargar la factura');
        imprimirFacturaReserva(datos.factura, ventana);
    } catch (e) {
        ventana.close();
        alert(e.message);
    }
}

async function cobrarDesdeModalTotal(boton) {
    const detalle = totalReservaActual;
    if (!detalle) return;
    const error = document.getElementById('totalReservaError');
    const metodo = document.getElementById('totalReservaMetodo').value;
    const tipo = boton.dataset.totalCobrar;
    error.classList.add('hidden');

    const ventana = window.open('', '_blank');
    if (!ventana) {
        error.textContent = 'Permite las ventanas emergentes para imprimir la factura.';
        error.classList.remove('hidden');
        return;
    }

    boton.disabled = true;
    try {
        let respuesta;
        if (tipo === 'alojamiento') {
            respuesta = await fetch('../../controladores/editar_reserva.php', {
                method: 'POST',
                headers: { Accept: 'application/json' },
                body: new URLSearchParams({
                    accion: 'cobrar', cod_res: String(detalle.cod_res), metodo_pago: metodo,
                    estado: 'Confirmada', notas: detalle.notas || '', csrf_token: CSRF_TOKEN
                })
            });
        } else if (tipo === 'experiencia') {
            respuesta = await fetch('../../controladores/gestionar_experiencias.php', {
                method: 'POST',
                headers: { Accept: 'application/json' },
                body: new URLSearchParams({
                    accion: 'cobrar_experiencia', id_agenda: boton.dataset.idAgenda, metodo_pago: metodo, csrf_token: CSRF_TOKEN
                })
            });
        } else {
            respuesta = await fetch('../../controladores/room_service.php', {
                method: 'POST',
                headers: { Accept: 'application/json' },
                body: new URLSearchParams({
                    accion: 'cobrar', cod_res: String(detalle.cod_res), metodo_pago: metodo, csrf_token: CSRF_TOKEN
                })
            });
        }
        const datos = await respuesta.json();
        const factura = datos.factura || datos.reserva?.factura;
        if (!respuesta.ok || datos.status !== 'exito' || !factura) {
            throw new Error(datos.mensaje || 'No se pudo registrar el cobro');
        }
        imprimirFacturaReserva(factura, ventana);

        await refrescarTablaReservas();
        notificarCambioReservas();
        window.dispatchEvent(new CustomEvent('roomservice:actualizar'));
        const nuevo = document.querySelector(`tr[data-reserva-id="${detalle.cod_res}"] [data-detalle-total]`);
        if (nuevo && totalReservaActual) pintarModalTotalReserva(JSON.parse(nuevo.dataset.detalleTotal));
    } catch (e) {
        ventana.close();
        error.textContent = e.message;
        error.classList.remove('hidden');
        boton.disabled = false;
    }
}

function toggleNuevoHuesped() {
    const selector = document.getElementById('selectorHuesped');
    const camposNuevos = document.getElementById('camposNuevoHuesped');
    if (!selector || !camposNuevos) return;

    camposNuevos.classList.toggle('hidden', selector.value !== 'nuevo');
}

function mostrarVista(idSeccion) {
    const seccion = document.getElementById(idSeccion);
    if (seccion) {
        document.querySelectorAll('.seccion-contenido').forEach(s => s.classList.add('hidden'));
        seccion.classList.remove('hidden');
    }
}

function escaparHTMLHousekeeping(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, caracter => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    }[caracter]));
}

function obtenerMotivoMantenimiento(observacion) {
    return String(observacion || '').replace(/^Prioridad:\s*[^\n\r]*(\r?\n)?/i, '').trim();
}

function obtenerPrioridadMantenimiento(observacion) {
    const coincidencia = String(observacion || '').match(/^Prioridad:\s*([^\n\r]+)/i);
    return coincidencia ? coincidencia[1].trim() : 'No urgente';
}

async function renderHousekeeping() {
    const grid = document.getElementById('gridHousekeeping');
    if (!grid) return;

    try {
        const respuesta = await fetch('../../controladores/gestionar_habitaciones.php?accion=listar', {
            headers: { Accept: 'application/json' },
            cache: 'no-store'
        });
        const datos = await respuesta.json();
        if (!respuesta.ok) throw new Error(datos.mensaje || 'No se pudieron cargar las habitaciones.');

        const habitaciones = Array.isArray(datos.habitaciones) ? datos.habitaciones : [];
        habitacionesHousekeeping = new Map();
        if (habitaciones.length === 0) {
            grid.innerHTML = '<p class="col-span-full py-8 text-center text-sm text-slate-400">No hay habitaciones registradas.</p>';
            return;
        }
        grid.innerHTML = '';

        habitaciones.forEach(habitacion => {
            const tieneReservaFutura = Array.isArray(habitacion.reservas)
                ? habitacion.reservas.some(reserva => !reserva.en_curso)
                : habitacion.ocupacion === 'reservada';
            let estado = habitacion.estado;
            if (estado !== 'Mantenimiento' && estado !== 'Sucia') {
                if (habitacion.ocupacion === 'en_curso') {
                    estado = 'Ocupada';
                } else if (estado === 'Ocupada') {
                    estado = 'Disponible';
                }
            }

            const clasesColor = {
                'Disponible': 'bg-green-500 hover:bg-green-600',
                'Limpio': 'bg-green-500 hover:bg-green-600',
                'Ocupada': 'bg-orange-500 hover:bg-orange-600',
                'Reservada': 'bg-sky-500 hover:bg-sky-600',
                'Sucia': 'bg-stone-600 hover:bg-stone-700',
                'Mantenimiento': 'bg-red-500 hover:bg-red-600'
            }[estado] || 'bg-slate-400 hover:bg-slate-500';

            habitacionesHousekeeping.set(String(habitacion.id), {
                ...habitacion,
                estadoVisible: estado,
                tieneReservaFutura,
                observacion: habitacion.observacion || ''
            });
            grid.insertAdjacentHTML('beforeend', `
                <button type="button" onclick="abrirModalMantenimiento(${Number(habitacion.id)})" class="aspect-square rounded-lg ${clasesColor} text-white font-black text-sm shadow-sm transition-transform hover:scale-105 focus:outline-none focus:ring-4 focus:ring-primary/30 flex flex-col items-center justify-center relative cursor-pointer" title="Habitación ${Number(habitacion.numero)} · ${escaparHTMLHousekeeping(estado)}${tieneReservaFutura ? ' · Tiene reserva futura' : ''}">
                    ${tieneReservaFutura ? '<span class="absolute right-1 top-1 rounded bg-white px-1 text-[8px] font-black uppercase leading-4 text-sky-800">R</span>' : ''}
                    <span>${escaparHTMLHousekeeping(habitacion.numero)}</span>
                </button>
            `);
        });
        const mensaje = document.getElementById('mensajeHousekeeping');
        if (mensaje) mensaje.classList.add('hidden');
    } catch (error) {
        console.error('Error al sincronizar Housekeeping:', error);
        grid.innerHTML = `<p class="col-span-full py-8 text-center text-sm text-red-500">Error al cargar habitaciones: ${escaparHTMLHousekeeping(error.message)}</p>`;
    }
}

function abrirModalMantenimiento(idHabitacion) {
    const datosHabitacion = habitacionesHousekeeping.get(String(idHabitacion));
    if (!datosHabitacion) return;

    const modal = document.getElementById('modalMantenimientoHousekeeping');
    const titulo = document.getElementById('tituloMantenimientoHousekeeping');
    const form = document.getElementById('formHousekeeping');
    const estado = document.getElementById('estadoHousekeeping');
    const reserva = document.getElementById('reservaHabitacionHousekeeping');
    const editar = typeof PERMISOS_USUARIO !== 'undefined'
        && (PERMISOS_USUARIO.includes('operaciones.editar') || Number(ROL_USUARIO) === 1);
    if (!modal || !titulo || !form || !estado || !reserva) return;

    form.reset();
    document.getElementById('idHabitacionHousekeeping').value = String(datosHabitacion.id);
    titulo.innerText = 'Habitación ' + datosHabitacion.numero;
    document.getElementById('estadoActualHousekeeping').innerText =
        `Estado actual: ${datosHabitacion.estadoVisible}${datosHabitacion.tieneReservaFutura ? ' · Tiene una reserva futura' : ''}`;
    estado.value = ['Limpio', 'Disponible', 'Ocupada', 'Sucia', 'Mantenimiento'].includes(datosHabitacion.estadoVisible)
        ? datosHabitacion.estadoVisible
        : '';
    document.getElementById('prioridadHousekeeping').value = obtenerPrioridadMantenimiento(datosHabitacion.observacion);
    document.getElementById('motivoHousekeeping').value = obtenerMotivoMantenimiento(datosHabitacion.observacion);
    document.getElementById('guardarHousekeeping').classList.toggle('hidden', !editar);
    estado.disabled = !editar;
    document.querySelectorAll('#camposMantenimientoHousekeeping select, #camposMantenimientoHousekeeping textarea')
        .forEach(campo => { campo.disabled = !editar; });
    reserva.classList.toggle('hidden', !Array.isArray(datosHabitacion.reservas) || datosHabitacion.reservas.length === 0);
    if (!reserva.classList.contains('hidden')) {
        const reservaActual = datosHabitacion.reservas.find(item => item.en_curso) || datosHabitacion.reservas[0];
        reserva.textContent = `${reservaActual.en_curso ? 'Estancia en curso' : 'Próxima reserva'}${reservaActual.huesped ? ` · ${reservaActual.huesped}` : ''} · ${reservaActual.entrada} a ${reservaActual.salida}`;
    }
    mostrarCamposMantenimientoHousekeeping();
    mostrarErrorHousekeeping('');
    modal.classList.add('modal-visible');
}

function inicializarHousekeeping() {
    const form = document.getElementById('formHousekeeping');
    const estado = document.getElementById('estadoHousekeeping');
    if (!form || !estado) return;
    estado.addEventListener('change', mostrarCamposMantenimientoHousekeeping);
    form.addEventListener('submit', guardarEstadoHousekeeping);
}

function mostrarCamposMantenimientoHousekeeping() {
    const campos = document.getElementById('camposMantenimientoHousekeeping');
    const motivo = document.getElementById('motivoHousekeeping');
    const requiereMantenimiento = document.getElementById('estadoHousekeeping')?.value === 'Mantenimiento';
    if (campos) campos.classList.toggle('hidden', !requiereMantenimiento);
    if (motivo) motivo.required = requiereMantenimiento;
}

function mostrarErrorHousekeeping(mensaje) {
    const elemento = document.getElementById('errorHousekeeping');
    if (!elemento) return;
    elemento.textContent = mensaje;
    elemento.classList.toggle('hidden', !mensaje);
}

async function guardarEstadoHousekeeping(event) {
    event.preventDefault();
    const boton = document.getElementById('guardarHousekeeping');
    const form = event.currentTarget;
    const datos = new FormData(form);
    datos.set('id_hab', document.getElementById('idHabitacionHousekeeping').value);
    datos.set('csrf_token', CSRF_TOKEN);
    boton.disabled = true;
    boton.textContent = 'Guardando...';
    mostrarErrorHousekeeping('');
    try {
        const respuesta = await fetch('../../controladores/actualizar_estado_habitacion.php', {
            method: 'POST',
            headers: { Accept: 'application/json' },
            body: new URLSearchParams(datos),
            cache: 'no-store'
        });
        const resultado = await respuesta.json();
        if (!respuesta.ok || resultado.status !== 'exito') {
            throw new Error(resultado.mensaje || 'No se pudo guardar el estado.');
        }
        cerrarModalMantenimiento();
        localStorage.setItem('habitaciones_actualizadas', String(Date.now()));
        await renderHousekeeping();
    } catch (error) {
        mostrarErrorHousekeeping(error.message || 'No se pudo guardar el estado.');
    } finally {
        boton.disabled = false;
        boton.textContent = 'Guardar estado';
    }
}

function iniciarSincronizacionHousekeeping() {
    if (intervaloHousekeeping) return;
    intervaloHousekeeping = setInterval(renderHousekeeping, 3000);
}

function abrirModalLogout(e) {
    if (e) e.preventDefault();
    const modal = document.getElementById('modalLogout');
    const caja = document.getElementById('cajaLogout');
    if (!modal || !caja) return;
    modal.classList.remove('hidden');
    setTimeout(() => {
        caja.classList.remove('scale-95', 'opacity-0');
        caja.classList.add('scale-100', 'opacity-100');
    }, 10);
}

function cerrarModalLogout() {
    const modal = document.getElementById('modalLogout');
    const caja = document.getElementById('cajaLogout');
    if (!modal || !caja) return;
    caja.classList.remove('scale-100', 'opacity-100');
    caja.classList.add('scale-95', 'opacity-0');
    setTimeout(() => modal.classList.add('hidden'), 200);
}

function cerrarModalMantenimiento(event) {
    if (event && event.target !== event.currentTarget) return;
    const modal = document.getElementById('modalMantenimientoHousekeeping');
    if (modal) modal.classList.remove('modal-visible');
}

// =======================================================
// COLA DE TAREAS ADMIN
// =======================================================
let tareasAdminState = [];
let intervaloColaAdmin = null;
let renderTareasAdminEnCurso = false;

function escaparHTMLAdmin(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, caracter => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    }[caracter]));
}

function obtenerNombreRolAdmin(rol) {
    const roles = { 1: 'Gerente General', 3: 'Empleado', 7: 'Recepcionista' };
    return roles[Number(rol)] || 'Personal';
}

function limpiarNombreCreadorAdmin(nombre, rolNombre) {
    const nombreLimpio = String(nombre || 'Usuario').trim();
    const rolLimpio = String(rolNombre || '').trim();
    if (!rolLimpio) return nombreLimpio || 'Usuario';

    return nombreLimpio.replace(new RegExp('\\s+-?\\s*' + rolLimpio + '$', 'iu'), '').trim() || 'Usuario';
}

function formatearCreadorAdmin(tarea) {
    if (tarea.creador_formateado) return tarea.creador_formateado;

    const rolNombre = tarea.rol_nombre || obtenerNombreRolAdmin(tarea.rol);
    const nombre = limpiarNombreCreadorAdmin(tarea.creador_nombre || tarea.creador || 'Usuario', rolNombre);
    return `${nombre} - ${rolNombre}`;
}

function obtenerHoraTareaAdmin(fecha) {
    const fechaTarea = fecha ? new Date(String(fecha).replace(' ', 'T')) : new Date();
    const fechaValida = Number.isNaN(fechaTarea.getTime()) ? new Date() : fechaTarea;

    return new Intl.DateTimeFormat('es-CO', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
    }).format(fechaValida);
}

function obtenerEstilosTareaAdmin(categoria) {
    const cat = String(categoria || 'GENERAL').toUpperCase();

    if (cat === 'URGENTE') {
        return {
            tarjeta: 'border-red-400 bg-red-50/70',
            etiqueta: 'text-red-500 bg-red-100',
            icono: 'priority_high'
        };
    }

    if (cat === 'LIMPIEZA') {
        return {
            tarjeta: 'border-amber-400 bg-amber-50/70',
            etiqueta: 'text-amber-700 bg-amber-100',
            icono: 'cleaning_services'
        };
    }

    return {
        tarjeta: 'border-primary bg-[#fbfdfd]',
        etiqueta: 'text-primary bg-accent',
        icono: 'radio_button_checked'
    };
}

function crearTareaAdminHTML(tarea) {
    const categoria = String(tarea.categoria || tarea.cat || 'GENERAL').toUpperCase();
    const estilos = obtenerEstilosTareaAdmin(categoria);
    const prioridad = String(tarea.prioridad || 'MODERADO').toUpperCase();
    const estilosPrioridad = prioridad === 'URGENTE'
        ? 'text-red-600 bg-red-100'
        : prioridad === 'BAJO'
            ? 'text-slate-600 bg-slate-100'
            : 'text-amber-700 bg-amber-100';
    const creador = formatearCreadorAdmin(tarea);
    const fecha = tarea.fecha ? obtenerHoraTareaAdmin(tarea.fecha) : '';

    return `
        <div id="tarea-admin-${escaparHTMLAdmin(tarea.id)}" draggable="true" class="task-item p-6 rounded-lg border border-primary/10 border-l-4 ${estilos.tarjeta} shadow-md group relative transition-all duration-300 ease-out">
            <div class="mb-3 flex flex-wrap gap-1">
                <p class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[7px] font-black uppercase tracking-wide ${estilos.etiqueta}">
                    <span class="material-symbols-outlined text-[12px]">${estilos.icono}</span>${escaparHTMLAdmin(categoria)}
                </p>
                <p class="inline-flex items-center px-2 py-0.5 rounded-full text-[7px] font-black uppercase tracking-wide ${estilosPrioridad}">${escaparHTMLAdmin(prioridad)}</p>
            </div>
            <h4 class="text-xs font-bold text-heading leading-tight">${escaparHTMLAdmin(tarea.titulo)}</h4>
            <p class="text-[10px] text-slate-400 mt-2">${escaparHTMLAdmin(tarea.descripcion || tarea.desc || '')}</p>
            <div class="flex items-center gap-3 mt-3">
                <span class="text-[10px] font-black uppercase tracking-tighter text-primary bg-primary/5 px-2 py-1 rounded">${escaparHTMLAdmin(creador)}</span>
                <span class="text-[10px] text-slate-400 font-bold">${escaparHTMLAdmin(fecha)}</span>
            </div>
            <div class="mt-4">
                <button type="button" onclick="marcarTareaComoHechaAdmin(${Number(tarea.id)}, this)" class="accion-tarea text-[9px] font-bold text-primary underline uppercase opacity-0 group-hover:opacity-100 transition-all">Hecho</button>
            </div>
        </div>`;
}

async function renderTareasAdmin() {
    const contenedor = document.getElementById('contenedorTareasAdmin');
    if (!contenedor || renderTareasAdminEnCurso) return;

    renderTareasAdminEnCurso = true;

    try {
        const respuesta = await fetch('../../controladores/obtener_tareas.php', {
            cache: 'no-store',
            headers: { 'Accept': 'application/json' }
        });
        const tareas = await respuesta.json();

        if (!respuesta.ok || !Array.isArray(tareas)) {
            throw new Error('No se pudo cargar la cola de tareas');
        }

        tareasAdminState = tareas;
        contenedor.innerHTML = tareas.map(crearTareaAdminHTML).join('');
        initDragAndDropAdmin();
        actualizarContadorTareasAdmin();
    } catch (error) {
        console.error('Error cargando tareas admin:', error);
    } finally {
        renderTareasAdminEnCurso = false;
    }
}

async function marcarTareaComoHechaAdmin(id, botonHTML) {
    const tarea = botonHTML.closest('.task-item');
    const textoOriginal = botonHTML.innerHTML;

    botonHTML.disabled = true;
    botonHTML.classList.add('opacity-60', 'cursor-not-allowed');
    botonHTML.innerHTML = 'Cargando...';

    const formData = new FormData();
    formData.append('id_tarea', id);
    formData.append('csrf_token', CSRF_TOKEN);

    try {
        const respuesta = await fetch('../../controladores/completar_tarea.php', {
            method: 'POST',
            body: formData,
            headers: { 'Accept': 'application/json' }
        });
        const resultado = await respuesta.json();

        if (!respuesta.ok || resultado.status !== 'exito') {
            throw new Error(resultado.mensaje || 'No se pudo completar la tarea');
        }

        if (tarea) {
            tarea.classList.add('opacity-0', 'translate-x-6', 'scale-95');
            setTimeout(() => {
                tarea.remove();
                actualizarContadorTareasAdmin();
            }, 260);
        }

        notificarCambioTareasAdmin();
    } catch (error) {
        console.error('Error completando tarea:', error);
        botonHTML.disabled = false;
        botonHTML.classList.remove('opacity-60', 'cursor-not-allowed');
        botonHTML.innerHTML = textoOriginal;
        alert(error.message || 'No se pudo completar la tarea.');
    }
}

function marcarTareaComoHecha(id, botonHTML) {
    return marcarTareaComoHechaAdmin(id, botonHTML);
}

async function actualizarContadorTareasAdmin() {
    const contenedor = document.getElementById('contenedorTareasAdmin');
    const badge = document.getElementById('badgeNotificacionesAdmin');
    const contadorDashboard = document.getElementById('contador-tareas');

    if (contenedor && contenedor.children.length > 0) {
        const cantidad = contenedor.querySelectorAll('.task-item').length;
        if (badge) {
            badge.innerText = cantidad;
            badge.classList.toggle('hidden', cantidad === 0);
        }
        if (contadorDashboard) contadorDashboard.innerText = cantidad;
    } else if (contadorDashboard) {
        try {
            const respuesta = await fetch('../../controladores/obtener_tareas.php', {
                cache: 'no-store',
                headers: { 'Accept': 'application/json' }
            });
            const datos = await respuesta.json();
            
            let total = 0;
            if (Array.isArray(datos)) {
                total = datos.length;
            } else if (datos && typeof datos === 'object' && datos.total !== undefined) {
                total = datos.total;
            }
            
            contadorDashboard.innerText = total;
            if (badge) {
                badge.innerText = total;
                badge.classList.toggle('hidden', total === 0);
            }
        } catch (error) {
            console.error('Error al actualizar el contador del dashboard:', error);
        }
    }
}

function iniciarSincronizacionTareasAdmin() {
    if (intervaloColaAdmin) return;
    intervaloColaAdmin = setInterval(() => {
        if (document.getElementById('contenedorTareasAdmin')) {
            renderTareasAdmin();
        } else {
            actualizarContadorTareasAdmin();
        }
    }, 3000);
}

function reiniciarSincronizacionTareasAdmin() {
    if (intervaloColaAdmin) {
        clearInterval(intervaloColaAdmin);
        intervaloColaAdmin = null;
    }
    iniciarSincronizacionTareasAdmin();
}

function notificarCambioTareasAdmin(tarea = null) {
    if (tarea) {
        const payload = JSON.stringify({ ...tarea, emitida_en: Date.now() });
        localStorage.setItem('tarea_nueva_payload', payload);

        if (typeof BroadcastChannel !== 'undefined') {
            const canal = new BroadcastChannel('software_hotel_tareas');
            canal.postMessage({ tipo: 'tarea_creada', tarea });
            canal.close();
        }
    }

    localStorage.setItem('tareas_actualizadas', Date.now().toString());
}

function initDragAndDropAdmin() {
    const contenedor = document.getElementById('contenedorTareasAdmin');
    if (!contenedor) return;

    inicializarItemsDragAdmin();
    if (contenedor.dataset.dragInicializado === '1') return;

    contenedor.dataset.dragInicializado = '1';
    contenedor.addEventListener('dragover', event => {
        event.preventDefault();
        const afterElement = getDragAfterElementAdmin(contenedor, event.clientY);
        const draggable = contenedor.querySelector('.dragging');
        if (!draggable) return;

        if (afterElement == null) contenedor.appendChild(draggable);
        else contenedor.insertBefore(draggable, afterElement);
    });
}

function inicializarItemsDragAdmin() {
    const contenedor = document.getElementById('contenedorTareasAdmin');
    if (!contenedor) return;

    contenedor.querySelectorAll('.task-item').forEach(task => {
        task.addEventListener('dragstart', () => task.classList.add('dragging'));
        task.addEventListener('dragend', () => task.classList.remove('dragging'));
    });
}

function getDragAfterElementAdmin(container, y) {
    const elements = [...container.querySelectorAll('.task-item:not(.dragging)')];
    return elements.reduce((closest, child) => {
        const box = child.getBoundingClientRect();
        const offset = y - box.top - box.height / 2;
        return offset < 0 && offset > closest.offset ? { offset, element: child } : closest;
    }, { offset: Number.NEGATIVE_INFINITY }).element;
}

function abrirColaTareasAdmin() {
    const panel = document.getElementById('panelTareasDerechoAdmin');
    const cabecera = document.getElementById('cabeceraColaTareasAdmin');
    const titulo = document.getElementById('tituloColaTareasAdmin');
    const flecha = document.getElementById('flechaCerrarColaTareasAdmin');
    const contenedor = document.getElementById('contenedorTareasAdmin');
    if (!panel || !cabecera || !titulo || !flecha || !contenedor) return;

    panel.classList.remove('w-16', 'px-3');
    panel.classList.add('w-80', 'p-6');
    cabecera.classList.remove('flex-col', 'gap-0');
    cabecera.classList.add('justify-between');
    titulo.classList.remove('opacity-0', 'w-0', 'overflow-hidden');
    flecha.classList.remove('opacity-0', 'w-0', 'overflow-hidden', 'pointer-events-none');
    contenedor.classList.remove('opacity-0', 'pointer-events-none');
    contenedor.classList.add('opacity-100');
}

function cerrarColaTareasAdmin(event) {
    if (event) event.stopPropagation();

    const panel = document.getElementById('panelTareasDerechoAdmin');
    const cabecera = document.getElementById('cabeceraColaTareasAdmin');
    const titulo = document.getElementById('tituloColaTareasAdmin');
    const flecha = document.getElementById('flechaCerrarColaTareasAdmin');
    const contenedor = document.getElementById('contenedorTareasAdmin');
    if (!panel || !cabecera || !titulo || !flecha || !contenedor) return;

    panel.classList.remove('w-80', 'p-6');
    panel.classList.add('w-16', 'px-3');
    cabecera.classList.add('flex-col', 'gap-0');
    cabecera.classList.remove('justify-between');
    titulo.classList.add('opacity-0', 'w-0', 'overflow-hidden');
    flecha.classList.add('opacity-0', 'w-0', 'overflow-hidden', 'pointer-events-none');
    contenedor.classList.add('opacity-0', 'pointer-events-none');
    contenedor.classList.remove('opacity-100');
}

function toggleColaTareasAdmin(event) {
    const panel = document.getElementById('panelTareasDerechoAdmin');
    if (!panel) return;

    if (panel.classList.contains('w-16')) abrirColaTareasAdmin();
    else cerrarColaTareasAdmin(event);
}

// =======================================================
// MODAL DE TAREAS ADMIN
// =======================================================
function abrirModal() {
    const modal = document.getElementById('modalTarea');
    if (modal) {
        modal.className = 'fixed inset-0 bg-black/50 backdrop-blur-[5px] z-[100] flex items-center justify-center modal-visible transition-all duration-500';
    }
}

function cerrarModal() {
    const modal = document.getElementById('modalTarea');
    if (modal) {
        modal.className = 'fixed inset-0 bg-black/50 backdrop-blur-[5px] z-[100] flex items-center justify-center modal-oculto transition-all duration-500';
    }
}

const formTarea = document.getElementById('formTarea');
if (formTarea) {
    formTarea.addEventListener('submit', async function(event) {
        event.preventDefault();

        const botonSubmit = this.querySelector('button[type="submit"]');
        const textoOriginal = botonSubmit ? botonSubmit.innerHTML : '';
        const titulo = document.getElementById('tituloTarea').value.trim();
        const prioridad = document.getElementById('prioridadTarea').value;
        const categoria = document.getElementById('categoriaTarea').value;
        const descripcion = document.getElementById('descTarea').value.trim();

        const formData = new FormData();
        formData.append('titulo', titulo);
        formData.append('prioridad', prioridad);
        formData.append('categoria', categoria);
        formData.append('descripcion', descripcion);
        formData.append('csrf_token', CSRF_TOKEN);
        formData.append('id_creador_panel', typeof ID_USUARIO_ACTIVO !== 'undefined' ? ID_USUARIO_ACTIVO : '');
        formData.append('rol_creador_panel', typeof ROL_USUARIO !== 'undefined' ? ROL_USUARIO : '');
        formData.append('firma_creador_panel', typeof FIRMA_USUARIO_ACTIVO !== 'undefined' ? FIRMA_USUARIO_ACTIVO : '');
        formData.append('panel_origen', 'admin');

        try {
            if (botonSubmit) {
                botonSubmit.disabled = true;
                botonSubmit.innerHTML = '<span class="material-symbols-outlined animate-spin text-sm">sync</span> Guardando...';
            }

            const respuesta = await fetch('../../controladores/guardar_tarea.php', {
                method: 'POST',
                body: formData,
                headers: { 'Accept': 'application/json' }
            });
            const resultado = await respuesta.json();

            if (!respuesta.ok || resultado.status !== 'exito') {
                alert(resultado.mensaje || 'No se pudo guardar la tarea.');
                return;
            }

            this.reset();
            cerrarModal();
            await renderTareasAdmin();
            notificarCambioTareasAdmin(resultado.tarea);
        } catch (error) {
            console.error('Error critico de base de datos:', error);
            alert('Error critico de base de datos. No se pudo guardar la tarea.');
        } finally {
            if (botonSubmit) {
                botonSubmit.disabled = false;
                botonSubmit.innerHTML = textoOriginal;
            }
        }
    });
}

// =======================================================
// RESERVAS: RENDER REACTIVO Y ACCIONES AJAX
// =======================================================
function obtenerClaseEstadoReserva(estado) {
    if (estado === 'Confirmada') return 'bg-green-100 text-green-700';
    if (estado === 'Pendiente') return 'bg-amber-100 text-amber-700';
    if (estado === 'En Casa') return 'bg-blue-100 text-blue-700';
    if (estado === 'Cancelada') return 'bg-red-100 text-red-700';
    return 'bg-slate-100 text-slate-700';
}

function formatearFechaReserva(fecha) {
    const date = new Date(String(fecha).replace(' ', 'T'));
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('es-CO', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
    }).format(date).replace('.', '');
}

function separarNotasReserva(notas) {
    const texto = String(notas || '').trim();
    const nuevo = texto.match(/^Personas:\s*(\d+)\s*([\s\S]*)$/i);
    const detalle = nuevo ? null : texto.match(/^Adultos:\s*(\d+)\s*\|\s*Ni(?:ñ|n)os:\s*(\d+)\s*([\s\S]*)$/i);
    if (!nuevo && !detalle) {
        return { huespedes: '', peticion: texto };
    }

    if (nuevo) {
        const personas = Number(nuevo[1]);
        return { huespedes: `${personas} Persona${personas === 1 ? '' : 's'}`, peticion: String(nuevo[2] || '').trim() };
    }
    const adultos = Number(detalle[1]);
    const ninos = Number(detalle[2]);
    return {
        huespedes: `${adultos} Adulto${adultos === 1 ? '' : 's'}, ${ninos} Niño${ninos === 1 ? '' : 's'}`,
        peticion: String(detalle[3] || '').trim()
    };
}

function crearFilaReservaHTML(reserva) {
    const habitacionesLista = Array.isArray(reserva.habitaciones) && reserva.habitaciones.length
        ? reserva.habitaciones
        : (reserva.habitacion && reserva.habitacion.num_hab ? [reserva.habitacion] : []);
    const habitacion = habitacionesLista.length
        ? habitacionesLista.map(h => `Habitación ${h.num_hab}${h.tipo_hab ? ' · ' + h.tipo_hab : ''}`).join(', ')
        : 'Sin asignar';
    const habitacionesHtml = habitacionesLista.length
        ? habitacionesLista.map(h => `<div class="leading-tight"><span class="block">Habitación ${escaparHTMLAdmin(h.num_hab)}</span>${h.tipo_hab ? `<span class="block text-[10px] font-bold uppercase tracking-widest text-slate-400">${escaparHTMLAdmin(h.tipo_hab)}</span>` : ''}</div>`).join('')
        : '<span>Sin asignar</span>';
    const notas = reserva.not_res || '';
    const notasSeparadas = separarNotasReserva(notas);
    const huespedesTabla = notasSeparadas.huespedes ? `<p class="text-xs font-black text-slate-700">${escaparHTMLAdmin(notasSeparadas.huespedes)}</p>` : '';
    const peticionTabla = notasSeparadas.peticion ? `<p class="text-xs italic text-slate-400 mt-1">${escaparHTMLAdmin(notasSeparadas.peticion)}</p>` : '';
    const notasTabla = huespedesTabla || peticionTabla ? `${huespedesTabla}${peticionTabla}` : '<span class="text-slate-300 italic">Ninguna</span>';
    const fechaIn = formatearFechaReserva(reserva.fec_ent_res);
    const fechaOut = formatearFechaReserva(reserva.fec_sal_res);
    const estado = reserva.est_res || 'Pendiente';

    return `
        <tr class="hover:bg-slate-50 transition-colors" data-reserva-id="${Number(reserva.cod_res)}">
            <td class="py-5 px-4 align-middle font-semibold text-slate-800">${escaparHTMLAdmin(reserva.nom_usu || '')}</td>
            <td class="py-5 px-4 align-middle text-slate-600 font-bold"><div class="flex items-start gap-2"><span class="material-symbols-outlined text-[17px] text-primary">hotel</span><div class="flex flex-col gap-2">${habitacionesHtml}</div></div></td>
            <td class="py-5 px-4 align-middle text-slate-500"><div class="flex items-center gap-2 text-xs font-bold"><span>${escaparHTMLAdmin(fechaIn)}</span><span class="material-symbols-outlined text-[15px] text-slate-300">arrow_forward</span><span>${escaparHTMLAdmin(fechaOut)}</span></div></td>
            <td class="py-5 px-4 align-middle"><span class="${obtenerClaseEstadoReserva(estado)} px-3 py-1 rounded-full text-[9px] uppercase tracking-widest">${escaparHTMLAdmin(estado)}</span></td>
            <td class="py-5 px-4 align-middle max-w-xs">${notasTabla}</td>
            <td class="py-5 px-4 align-middle"><div class="flex justify-center gap-2">
                <button type="button" onclick="abrirEdicion(this)" class="ui-action bg-amber-400 text-white px-5 py-2 rounded-lg hover:bg-amber-500 hover:shadow-lg hover:opacity-95 shadow-sm btn-editar-reserva" title="Editar Reserva" data-id="${Number(reserva.cod_res)}" data-estado="${escaparHTMLAdmin(estado)}" data-habitacion="${escaparHTMLAdmin(habitacion)}" data-notas="${escaparHTMLAdmin(notas)}">
                    <span class="material-symbols-outlined text-sm">edit</span>
                </button>
                <button type="button" onclick="confirmarEliminacion(${Number(reserva.cod_res)})" class="ui-action bg-red-500 text-white px-5 py-2 rounded-lg hover:bg-red-600 hover:shadow-lg hover:opacity-95 shadow-sm" title="Eliminar Reserva">
                    <span class="material-symbols-outlined text-sm">delete</span>
                </button>
            </div></td>
        </tr>`;
}

function notificarCambioReservas() {
    localStorage.setItem('reservas_actualizadas', Date.now().toString());
    localStorage.setItem('habitaciones_actualizadas', Date.now().toString());
    if (canalReservasAdmin) {
        canalReservasAdmin.postMessage({ tipo: 'reserva_actualizada', emitida_en: Date.now() });
    }
}

let intervaloReservasAdmin = null;
function iniciarSincronizacionReservas() {
    if (intervaloReservasAdmin) return;
    intervaloReservasAdmin = setInterval(() => {
        if (!document.hidden) refrescarTablaReservas();
    }, 4000);
}

async function refrescarTablaReservas() {
    try {
        const parametros = new URLSearchParams(window.location.search);
        parametros.set('reservas_fragmento', '1');
        const respuesta = await fetch(`${window.PANEL_URL || 'index_ad.php'}?${parametros.toString()}`, {
            cache: 'no-store',
            headers: { 'Accept': 'text/html' }
        });
        if (!respuesta.ok) throw new Error('No se pudo sincronizar reservas');
        const html = await respuesta.text();
        const parser = new DOMParser();
        const doc = parser.parseFromString(html, 'text/html');
        const nuevoBody = doc.querySelector('#tablaReservas');
        const bodyActual = document.querySelector('#tablaReservas');
        const nuevaPaginacion = doc.querySelector('#reservasPaginacion');
        const paginacionActual = document.querySelector('#reservasPaginacion');
        if (!nuevoBody || !bodyActual) throw new Error('Respuesta de reservas incompleta');
        bodyActual.innerHTML = nuevoBody.innerHTML;
        if (nuevaPaginacion && paginacionActual) {
            paginacionActual.innerHTML = nuevaPaginacion.innerHTML;
        }
    } catch (error) {
        console.error('Error refrescando reservas:', error);
    }
}

window.eliminarReservaEnVivo = async function(idReserva) {
    try {
        const fd = new FormData();
        fd.append('id', idReserva);
        fd.append('csrf_token', CSRF_TOKEN);
        const response = await fetch('../../controladores/eliminar_reserva.php', {
            method: 'POST',
            body: fd
        });
        const res = await response.json();
        if (res.status === 'exito') {
            await refrescarTablaReservas();
            notificarCambioReservas();
        } else {
            alert('Error: ' + (res.mensaje || 'No se pudo eliminar'));
        }
    } catch (err) {
        alert(err instanceof Error ? err.message : 'No se pudo completar la solicitud. Inténtalo de nuevo.');
    }
};

document.addEventListener('submit', async function(e) {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;

    const action = form.getAttribute('action') || '';
    const esFormEditar = form.id === 'formEditarReserva' || action.includes('editar_reserva.php');
    const esFormCrear = action.includes('guardar_reserva.php');
    if (!esFormEditar && !esFormCrear) return;

    e.preventDefault();
    e.stopPropagation();

    const btn = e.submitter instanceof HTMLButtonElement
        ? e.submitter
        : form.querySelector('button[type="submit"]');
    if (!btn) return;

    if (btn.dataset.enviando === '1') return;
    btn.dataset.enviando = '1';

    const originalText = btn.innerHTML;
    btn.innerHTML = 'Guardando...';
    btn.disabled = true;
    const accionReserva = e.submitter?.value === 'cobrar' ? 'cobrar' : 'guardar';
    let ventanaFactura = null;

    try {
        if (esFormCrear && !form.querySelector('[name="tipo_huesped"]')?.value) {
            alert('Selecciona un huésped del buscador antes de guardar.');
            return;
        }

        if (accionReserva === 'cobrar') {
            ventanaFactura = window.open('', '_blank');
            if (!ventanaFactura) {
                alert('Permite las ventanas emergentes para poder imprimir la factura.');
                return;
            }
        }

        const datosFormulario = new FormData(form);
        datosFormulario.set('accion', accionReserva);
        if (esFormCrear) {
            datosFormulario.set(
                'metodo_pago',
                accionReserva === 'cobrar' ? form.elements.namedItem('metodo_pago').value : 'Recepción'
            );
        }

        const response = await fetch(form.action, {
            method: 'POST',
            body: datosFormulario
        });
        const res = await response.json();

        if (res.status === 'exito') {
            if (accionReserva === 'cobrar') {
                if (res.reserva?.factura) {
                    imprimirFacturaReserva(res.reserva.factura, ventanaFactura);
                } else {
                    ventanaFactura?.close();
                    alert('El cobro se registró, pero el servidor no devolvió los datos de la factura.');
                }
            }
            if (esFormEditar && typeof cerrarModalEditar === 'function') cerrarModalEditar();
            if (esFormCrear && typeof cerrarModalReserva === 'function') cerrarModalReserva();
            if (esFormCrear) {
                form.reset();
                if (typeof limpiarHuespedSeleccionado === 'function') {
                    limpiarHuespedSeleccionado();
                } else {
                    document.getElementById('huespedSeleccionadoReserva')?.classList.add('hidden');
                    document.getElementById('listaHuespedesReserva')?.querySelectorAll('button').forEach(btn => btn.classList.remove('bg-primary/10'));
                }
                if (typeof sincronizarHuespedesAdmin === 'function') sincronizarHuespedesAdmin();
            }

            await refrescarTablaReservas();
            notificarCambioReservas();
        } else {
            ventanaFactura?.close();
            alert('Error: ' + (res.mensaje || 'No se pudo procesar la reserva'));
        }
    } catch (err) {
        ventanaFactura?.close();
        alert(err instanceof Error ? err.message : 'No se pudo completar la solicitud. Inténtalo de nuevo.');
    } finally {
        btn.innerHTML = originalText;
        btn.disabled = false;
        btn.dataset.enviando = '0';
    }
}, true);