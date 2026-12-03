async function actualizarInterfaz(habitacionesLocales = null) {
    try {
        let DATA_HOTEL = habitacionesLocales;

        if (!DATA_HOTEL) {
            // Se calcula la ruta base independientemente del nivel de carpetas
            const urlControlador = window.location.pathname.substring(0, window.location.pathname.indexOf('/interfaz/')) + '/controladores/obtener_habitaciones.php';
            
            const res = await fetch(urlControlador, { cache: 'no-store' });
            if (!res.ok) {
                console.error("Error al obtener habitaciones. Status HTTP:", res.status);
                throw new Error('Respuesta HTTP no válida');
            }
            DATA_HOTEL = await res.json();
        }

        if (!Array.isArray(DATA_HOTEL)) throw new Error('El servicio de habitaciones devolvió datos inválidos');

        habitacionesEmpleadoState = DATA_HOTEL;

        // Ocupada = hay una estancia en curso hoy (reserva en casa o confirmada dentro de sus fechas), no la bandera manual de la habitación.
        const estaOcupadaAhora = h => (typeof h.ocupada_ahora === 'undefined')
            ? h.estado === 'Ocupada'
            : (h.ocupada_ahora === true || h.ocupada_ahora === 1 || h.ocupada_ahora === '1');
        const ocupadas = DATA_HOTEL.filter(estaOcupadaAhora).length;
        const disponibles = DATA_HOTEL.filter(h => !estaOcupadaAhora(h) && (h.estado === 'Disponible' || h.estado === 'Limpio')).length;
        const totalHabitaciones = DATA_HOTEL.length;
        const porcentajeOcupacion = totalHabitaciones > 0
            ? Math.round((ocupadas / totalHabitaciones) * 100)
            : 0;

        if (document.getElementById('dash-ocupadas')) document.getElementById('dash-ocupadas').innerText = ocupadas;
        if (document.getElementById('dash-disponibles')) document.getElementById('dash-disponibles').innerText = disponibles;
        if (document.getElementById('dash-ocupacion')) {
            document.getElementById('dash-ocupacion').innerText = `${porcentajeOcupacion}%`;
        }
        if (document.getElementById('dash-ocupacion-porcentaje')) {
            document.getElementById('dash-ocupacion-porcentaje').innerText = `${porcentajeOcupacion}%`;
        }
        if (document.getElementById('dash-ocupacion-barra')) {
            document.getElementById('dash-ocupacion-barra').style.width = `${porcentajeOcupacion}%`;
        }
        if (document.getElementById('dash-resumen-ocupadas')) {
            document.getElementById('dash-resumen-ocupadas').innerText = ocupadas;
        }
        if (document.getElementById('dash-total-habitaciones')) {
            document.getElementById('dash-total-habitaciones').innerText = totalHabitaciones;
        }

        // 1. Grid Habitaciones
        const gridHab = document.getElementById('gridHabitaciones');
        if (gridHab) {
            gridHab.innerHTML = '';
            DATA_HOTEL.forEach(h => {
                const estadoUIHabitacion = obtenerUIEstadoHabitacion(h.estado);
                const color = estadoUIHabitacion.etiqueta;
                const bloqueReserva = crearBloqueReservaHabitacion(h);
                const colorTarjeta = estadoUIHabitacion.tarjeta;
                const prioridadHab = h.observacion && h.observacion.includes('Prioridad: Urgente') ? 'Urgente' : h.observacion && h.observacion.includes('Prioridad: Importante') ? 'Importante' : 'No urgente';
                const prioridadIcono = prioridadHab === 'Urgente' ? '▲' : prioridadHab === 'Importante' ? '◆' : '●';
                const prioridadColor = prioridadHab === 'Urgente' ? 'text-red-500 bg-red-50' : prioridadHab === 'Importante' ? 'text-orange-500 bg-orange-50' : 'text-green-600 bg-green-50';
                const prioridadHabitacion = h.estado === 'Mantenimiento' ? `<span class="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full ${prioridadColor}"><span class="text-[7px] font-black leading-none">${prioridadIcono}</span><span class="text-[7px] font-black uppercase tracking-wide leading-none">${prioridadHab}</span></span>` : '';

                const botonGestion = PUEDE_EDITAR_HABITACIONES
                    ? `<button type="button" data-action="gestionar-habitacion" data-room-id="${Number(h.id)}" data-room-number="${escaparHTML(h.numero)}" data-room-state="${escaparHTML(h.estado)}" class="w-full text-center bg-[#eef4f4] hover:bg-primary hover:text-white text-primary font-bold text-[10px] py-2 rounded-lg uppercase tracking-widest transition-colors">
                        Cambiar Estado
                       </button>`
                    : `<div class="inline-flex w-fit border border-slate-200 px-2 py-1 text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                        Solo Recepción
                       </div>`;

                gridHab.insertAdjacentHTML('beforeend', `
                    <div class="habitacion-card ${colorTarjeta} p-4 rounded-xl flex flex-col justify-between h-auto shadow-sm relative">
                        <div class="flex justify-between items-start mb-3">
                            <span class="text-2xl font-black text-primary">${escaparHTML(h.numero)}</span>
                            <div class="flex flex-col items-end">
                                <span class="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wide ${color}">${escaparHTML(h.estado)}</span>
                                ${prioridadHabitacion}
                            </div>
                        </div>
                        <div>
                            <p class="text-[9px] font-bold text-slate-400 uppercase tracking-wide mb-1">${escaparHTML(h.tipo)}</p>
                            ${bloqueReserva}
                            ${botonGestion}
                        </div>
                    </div>
                `);
            });
        }

    } catch (error) {
        console.error("Error crítico al cargar la interfaz:", error);
    }
}

function navegar(sec, btn) {
    document.querySelectorAll('.seccion-contenido').forEach(seccion => {
        seccion.classList.add('hidden');
    });

    const seccion = document.getElementById('sec-' + sec);
    if (seccion) {
        seccion.classList.remove('hidden');
    }

    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active-nav');
    });

    if (btn) {
        btn.classList.add('active-nav');
    }
}

function inicializarSidebarEmpleado() {
    const sidebar = document.getElementById('empleadoSidebar');
    if (!sidebar) return;
    const guardado = localStorage.getItem('hotel_empleado_sidebar_collapsed');
    const colapsado = guardado === null
        ? window.matchMedia('(max-width: 900px)').matches
        : guardado === '1';
    aplicarEstadoSidebarEmpleado(colapsado);
}

function aplicarEstadoSidebarEmpleado(colapsado) {
    document.body.classList.toggle('sidebar-collapsed', colapsado);
    const boton = document.getElementById('empleadoSidebarToggle');
    if (!boton) return;
    boton.setAttribute('aria-expanded', String(!colapsado));
    boton.setAttribute('aria-label', colapsado ? 'Expandir menú' : 'Contraer menú');
    boton.title = colapsado ? 'Expandir menú' : 'Contraer menú';
    boton.querySelector('.material-symbols-outlined').textContent = colapsado
        ? 'left_panel_open'
        : 'left_panel_close';
}

function alternarSidebarEmpleado() {
    const colapsado = !document.body.classList.contains('sidebar-collapsed');
    localStorage.setItem('hotel_empleado_sidebar_collapsed', colapsado ? '1' : '0');
    aplicarEstadoSidebarEmpleado(colapsado);
}

function abrirModalLogoutEmpleado() {
    const modal = document.getElementById('modalLogoutEmpleado');
    const caja = document.getElementById('cajaLogoutEmpleado');
    if (!modal || !caja) return;
    modal.classList.remove('hidden');
    requestAnimationFrame(() => {
        caja.classList.remove('scale-95', 'opacity-0');
        caja.classList.add('scale-100', 'opacity-100');
    });
}

function cerrarModalLogoutEmpleado() {
    const modal = document.getElementById('modalLogoutEmpleado');
    const caja = document.getElementById('cajaLogoutEmpleado');
    if (!modal || !caja) return;
    caja.classList.remove('scale-100', 'opacity-100');
    caja.classList.add('scale-95', 'opacity-0');
    window.setTimeout(() => modal.classList.add('hidden'), 200);
}

function abrirModal() {
    const modal = document.getElementById('modalTarea');
    if (modal) {
        modal.classList.remove('modal-oculto');
        modal.classList.add('modal-visible');
    }
}

function cerrarModal() {
    const modal = document.getElementById('modalTarea');
    if (modal) {
        modal.classList.remove('modal-visible');
        modal.classList.add('modal-oculto');
    }
}

let habitacionesEmpleadoState = [];
let intervaloTareasEmpleado = null;
const tareasEmpleadoIds = new Set();

function escaparHTML(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, caracter => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    }[caracter]));
}

function redirigirDesdeDash(sec) {
    const boton = document.querySelector(`.nav-item[data-section="${sec}"]`);
    if (boton) navegar(sec, boton);
}

function obtenerUIEstadoHabitacion(estado) {
    const estilos = {
        Mantenimiento: ['bg-red-50 text-red-600 border border-red-100', 'habitacion-card--mantenimiento'],
        Limpio: ['bg-cyan-50 text-cyan-700 border border-cyan-100', 'habitacion-card--limpio'],
        Ocupada: ['bg-orange-50 text-orange-600 border border-orange-100', 'habitacion-card--ocupada'],
        Sucia: ['bg-stone-100 text-stone-700 border border-stone-200', 'habitacion-card--sucia']
    };
    const [etiqueta, tarjeta] = estilos[estado] || ['bg-green-50 text-green-700 border border-green-100', 'habitacion-card--disponible'];
    return { etiqueta, tarjeta };
}

function formatearFechaHotel(fecha) {
    const valor = String(fecha || '').trim();
    if (!valor || valor === '-') return '';
    const fechaFormateada = new Date(valor.replace(' ', 'T'));
    if (Number.isNaN(fechaFormateada.getTime())) return '';
    return new Intl.DateTimeFormat('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }).format(fechaFormateada).replace('.', '');
}

function renderizarHuespedesEmpleado(huespedes) {
    const grid = document.getElementById('gridHuespedes');
    const contador = document.getElementById('contadorHuespedes');
    if (!grid || !contador) return;

    contador.textContent = `${huespedes.length} ${huespedes.length === 1 ? 'huésped' : 'huéspedes'}`;
    if (huespedes.length === 0) {
        grid.innerHTML = '<p class="empleado-guest-state">Todavía no hay huéspedes registrados como clientes.</p>';
        return;
    }

    grid.innerHTML = huespedes.map(huesped => {
        const reservas = Array.isArray(huesped.reservas) ? huesped.reservas : [];
        const alojamientoActual = reservas.some(reserva => reserva.en_estancia);
        const resumen = alojamientoActual ? 'Alojado ahora' : reservas.length ? 'Próxima estancia' : 'Sin estancia vigente/próxima';
        const contacto = [
            huesped.correo ? `Correo: ${huesped.correo}` : '',
            huesped.telefono ? `Teléfono: ${huesped.telefono}` : ''
        ].filter(Boolean);
        const datosContacto = contacto.length
            ? contacto.map(dato => `<p class="empleado-guest-contact">${escaparHTML(dato)}</p>`).join('')
            : '<p class="empleado-guest-contact">Sin datos de contacto adicionales.</p>';
        const filasReservas = reservas.map(reserva => {
            const entrada = formatearFechaHotel(reserva.entrada);
            const salida = formatearFechaHotel(reserva.salida);
            const fechas = entrada && salida ? `${entrada} – ${salida}` : 'Fechas por confirmar';
            const etiqueta = reserva.en_estancia ? 'Alojado ahora' : `Próxima · ${reserva.estado || 'Reserva'}`;
            const habitacion = reserva.habitaciones
                ? `${reserva.habitaciones.includes(',') ? 'Habitaciones' : 'Habitación'} ${reserva.habitaciones}`
                : 'Habitación por asignar';
            return `<div class="empleado-guest-stay">
                <span class="empleado-guest-stay-badge">${escaparHTML(etiqueta)}</span>
                <span>Reserva #${escaparHTML(reserva.id)}</span>
                <span>${escaparHTML(habitacion)}</span>
                <span>${escaparHTML(fechas)}</span>
            </div>`;
        }).join('');

        return `<article class="empleado-guest-card">
            <header class="empleado-guest-top">
                <div>
                    <h3>${escaparHTML(huesped.nombre || 'Huésped')}</h3>
                </div>
                <span class="empleado-guest-summary">${escaparHTML(resumen)}</span>
            </header>
            <div class="empleado-guest-contacts">${datosContacto}</div>
            ${filasReservas || '<p class="empleado-guest-contact">Sin estancia vigente o próxima.</p>'}
        </article>`;
    }).join('');
}

async function cargarHuespedesEmpleado() {
    const grid = document.getElementById('gridHuespedes');
    const contador = document.getElementById('contadorHuespedes');
    if (!grid || !contador) return;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 15000);
    try {
        const respuesta = await fetch('../../controladores/obtener_huespedes_empleado.php', {
            cache: 'no-store',
            headers: { Accept: 'application/json' },
            signal: controller.signal
        });
        const resultado = await respuesta.json();
        if (!respuesta.ok || resultado.status !== 'exito' || !Array.isArray(resultado.huespedes)) {
            throw new Error(resultado.mensaje || 'No se pudieron cargar los huéspedes.');
        }
        renderizarHuespedesEmpleado(resultado.huespedes);
    } catch (error) {
        console.error('Error al cargar los huéspedes:', error);
        contador.textContent = 'No disponible';
        const mensaje = error.name === 'AbortError'
            ? 'La consulta de huéspedes tardó demasiado. Intenta actualizar la página.'
            : 'No se pudo cargar la información de huéspedes. Intenta actualizar la página.';
        grid.innerHTML = `<p class="empleado-guest-state empleado-guest-state--error">${mensaje}</p>`;
    } finally {
        window.clearTimeout(timeoutId);
    }
}

function obtenerBadgeReservaEmpleado(estado) {
    const clases = {
        Pendiente: 'bg-amber-50 text-amber-700 border border-amber-100',
        Confirmada: 'bg-emerald-50 text-emerald-700 border border-emerald-100',
        'En Casa': 'bg-blue-50 text-blue-700 border border-blue-100',
        Ocupada: 'bg-blue-50 text-blue-700 border border-blue-100',
        Cancelada: 'bg-red-50 text-red-700 border border-red-100'
    };
    return clases[String(estado || 'Ocupada').trim()] || 'bg-slate-100 text-slate-600 border border-slate-200';
}

function crearBloqueReservaHabitacion(habitacion) {
    if (!habitacion.huesped_nombre) return '<p class="text-xs font-black text-heading mb-3">Disponible para reserva</p>';
    const entrada = formatearFechaHotel(habitacion.fec_ent_res);
    const salida = formatearFechaHotel(habitacion.fec_sal_res);
    const fechas = entrada && salida ? `${entrada} - ${salida}` : '';
    const estado = habitacion.est_res || habitacion.estado || 'Ocupada';
    return `<div class="space-y-2 mb-5">
        <div class="flex items-center gap-2">
            <span class="material-symbols-outlined text-[16px] text-primary">person</span>
            <span class="text-[14px] font-black text-heading leading-tight">${escaparHTML(habitacion.huesped_nombre)}</span>
        </div>
        ${habitacion.cod_res ? `<div class="flex items-center gap-2 text-[#64748b]"><span class="material-symbols-outlined text-[15px]">confirmation_number</span><span class="text-[11px] font-bold">Reserva #${escaparHTML(habitacion.cod_res)}</span></div>` : ''}
        ${fechas ? `<div class="flex items-center gap-2 text-[#64748b]"><span class="material-symbols-outlined text-[15px]">calendar_month</span><span class="text-[11px] font-bold">${escaparHTML(fechas)}</span></div>` : ''}
        <div class="flex flex-wrap items-center gap-2">
            <span class="inline-flex w-fit px-2.5 py-1 rounded-full text-[8px] font-black uppercase tracking-widest ${obtenerBadgeReservaEmpleado(estado)}">${escaparHTML(estado)}</span>
            <span class="inline-flex w-fit px-2.5 py-1 rounded-full bg-primary/5 text-primary border border-primary/10 text-[8px] font-black uppercase tracking-widest">Preparar habitación</span>
        </div>
    </div>`;
}

let cargaTareasEmpleadoEnCurso = false;

async function cargarTareasEmpleado() {
    const contenedor = document.getElementById('contenedorTareas');
    if (!contenedor || cargaTareasEmpleadoEnCurso) return;
    cargaTareasEmpleadoEnCurso = true;
    try {
        const respuesta = await fetch('../../controladores/obtener_tareas.php', { cache: 'no-store', headers: { Accept: 'application/json' } });
        const tareas = await respuesta.json();
        if (!respuesta.ok || !Array.isArray(tareas)) throw new Error('No se pudo cargar la cola de tareas');
        contenedor.innerHTML = '';
        tareasEmpleadoIds.clear();
        tareas.forEach(tarea => insertarTareaEmpleadoDesdeServidor(tarea));
        actualizarContadorTareas();
    } catch (error) {
        console.error('Error al cargar las tareas:', error);
    } finally {
        cargaTareasEmpleadoEnCurso = false;
    }
}

function insertarTareaEmpleadoDesdeServidor(tarea) {
    if (!tarea || !tarea.id || tareasEmpleadoIds.has(String(tarea.id))) return;
    tareasEmpleadoIds.add(String(tarea.id));
    anadirTareaHTML(tarea.id, tarea.titulo, tarea.categoria || tarea.cat, tarea.descripcion || tarea.desc, tarea.creador_formateado, tarea.prioridad);
}

function anadirTareaHTML(id, titulo, categoria, descripcion, creadorFormateado = '', prioridad = 'MODERADO') {
    const contenedor = document.getElementById('contenedorTareas');
    const idTarea = Number(id);
    if (!contenedor || !Number.isSafeInteger(idTarea) || idTarea < 1) return;
    const categoriaNormalizada = String(categoria || 'GENERAL').toUpperCase();
    const borde = categoriaNormalizada === 'URGENTE' ? 'border-red-400 bg-red-50/70' : categoriaNormalizada === 'LIMPIEZA' ? 'border-amber-400 bg-amber-50/70' : 'border-primary bg-[#fbfdfd]';
    const texto = categoriaNormalizada === 'URGENTE' ? 'text-red-500 bg-red-100' : categoriaNormalizada === 'LIMPIEZA' ? 'text-amber-700 bg-amber-100' : 'text-primary bg-accent';
    const icono = categoriaNormalizada === 'URGENTE' ? '▲' : categoriaNormalizada === 'LIMPIEZA' ? '◆' : '●';
    const prioridadNormalizada = String(prioridad || 'MODERADO').toUpperCase();
    const prioridadClases = prioridadNormalizada === 'URGENTE' ? 'text-red-600 bg-red-100' : prioridadNormalizada === 'BAJO' ? 'text-slate-600 bg-slate-100' : 'text-amber-700 bg-amber-100';
    contenedor.insertAdjacentHTML('afterbegin', `<div id="tarea-${idTarea}" draggable="true" class="task-item p-6 rounded-lg border border-primary/10 border-l-4 ${borde} shadow-md group relative transition-all duration-300 ease-out"><div class="mb-3 flex flex-wrap gap-1"><p class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[7px] font-black uppercase tracking-wide ${texto}"><span>${icono}</span>${escaparHTML(categoriaNormalizada)}</p><p class="inline-flex items-center px-2 py-0.5 rounded-full text-[7px] font-black uppercase tracking-wide ${prioridadClases}">${escaparHTML(prioridadNormalizada)}</p></div><h4 class="text-xs font-bold text-heading leading-tight">${escaparHTML(titulo)}</h4><p class="text-[10px] text-slate-400 mt-2">${escaparHTML(descripcion)}</p><p class="text-[9px] font-black uppercase tracking-tight text-primary bg-primary/5 px-2 py-1 rounded mt-3">${escaparHTML(creadorFormateado || 'Sistema - Hotel')}</p><button type="button" data-action="completar-tarea" data-task-id="${idTarea}" class="mt-4 text-[9px] font-bold text-primary underline uppercase opacity-0 group-hover:opacity-100 transition-all">Hecho</button></div>`);
    initDragAndDrop();
}

async function marcarTareaComoHecha(id, boton) {
    const tarea = boton.closest('.task-item');
    const textoOriginal = boton.innerHTML;
    boton.disabled = true;
    boton.innerHTML = 'Cargando...';
    const datos = new FormData();
    datos.append('id_tarea', id);
    datos.append('csrf_token', CSRF_TOKEN);
    try {
        const respuesta = await fetch('../../controladores/completar_tarea.php', { method: 'POST', body: datos, headers: { Accept: 'application/json' } });
        const resultado = await respuesta.json();
        if (!respuesta.ok || resultado.status !== 'exito') throw new Error(resultado.mensaje || 'No se pudo completar la tarea');
        if (tarea) tarea.remove();
        actualizarContadorTareas();
        localStorage.setItem('tareas_actualizadas', Date.now().toString());
    } catch (error) {
        boton.disabled = false;
        boton.innerHTML = textoOriginal;
        alert(error.message || 'No se pudo completar la tarea.');
    }
}

function initDragAndDrop() {
    const contenedor = document.getElementById('contenedorTareas');
    if (!contenedor || contenedor.dataset.dragInicializado === '1') return;
    contenedor.dataset.dragInicializado = '1';
    contenedor.addEventListener('dragover', evento => {
        evento.preventDefault();
        const arrastrado = contenedor.querySelector('.dragging');
        if (!arrastrado) return;
        const siguiente = [...contenedor.querySelectorAll('.task-item:not(.dragging)')].find(elemento => evento.clientY <= elemento.getBoundingClientRect().top + elemento.offsetHeight / 2);
        siguiente ? contenedor.insertBefore(arrastrado, siguiente) : contenedor.appendChild(arrastrado);
    });
    contenedor.addEventListener('dragstart', evento => evento.target.closest('.task-item')?.classList.add('dragging'));
    contenedor.addEventListener('dragend', evento => evento.target.closest('.task-item')?.classList.remove('dragging'));
}

function actualizarContadorTareas() {
    const contenedor = document.getElementById('contenedorTareas');
    const badge = document.getElementById('badgeNotificaciones');
    if (!contenedor || !badge) return;
    const total = contenedor.querySelectorAll('.task-item').length;
    badge.textContent = total;
    badge.classList.toggle('hidden', total === 0);
}

function abrirColaTareas() {
    const boton = document.getElementById('botonColaTareas');
    const panel = document.getElementById('panelTareasDerecho');
    const cabecera = document.getElementById('cabeceraColaTareas');
    const titulo = document.getElementById('tituloColaTareas');
    const flecha = document.getElementById('flechaCerrarColaTareas');
    const contenedor = document.getElementById('contenedorTareas');
    if (!panel || !cabecera || !titulo || !flecha || !contenedor) return;
    panel.classList.remove('w-16', 'px-3');
    panel.classList.add('w-80', 'p-6');
    cabecera.classList.remove('flex-col', 'gap-0');
    cabecera.classList.add('justify-between');
    titulo.classList.remove('opacity-0', 'w-0', 'overflow-hidden');
    flecha.classList.remove('opacity-0', 'w-0', 'overflow-hidden', 'pointer-events-none');
    contenedor.classList.remove('opacity-0', 'pointer-events-none');
    contenedor.classList.add('opacity-100');
    boton?.setAttribute('aria-expanded', 'true');
    boton?.setAttribute('aria-label', 'Cerrar cola de tareas');
    boton?.setAttribute('title', 'Cola de tareas abierta');
}

function cerrarColaTareas(event) {
    if (event) event.stopPropagation();
    const boton = document.getElementById('botonColaTareas');
    const panel = document.getElementById('panelTareasDerecho');
    const cabecera = document.getElementById('cabeceraColaTareas');
    const titulo = document.getElementById('tituloColaTareas');
    const flecha = document.getElementById('flechaCerrarColaTareas');
    const contenedor = document.getElementById('contenedorTareas');
    if (!panel || !cabecera || !titulo || !flecha || !contenedor) return;
    panel.classList.remove('w-80', 'p-6');
    panel.classList.add('w-16', 'px-3');
    cabecera.classList.add('flex-col', 'gap-0');
    cabecera.classList.remove('justify-between');
    titulo.classList.add('opacity-0', 'w-0', 'overflow-hidden');
    flecha.classList.add('opacity-0', 'w-0', 'overflow-hidden', 'pointer-events-none');
    contenedor.classList.add('opacity-0', 'pointer-events-none');
    contenedor.classList.remove('opacity-100');
    boton?.setAttribute('aria-expanded', 'false');
    boton?.setAttribute('aria-label', 'Abrir cola de tareas');
    boton?.setAttribute('title', 'Abrir cola de tareas');
}

function abrirGestionHabitacion(id, numero, estadoActual) {
    const idInput = document.getElementById('idHabitacionModal');
    const titulo = document.getElementById('tituloModalHab');
    const estado = document.getElementById('estadoHabitacionModal');
    const prioridad = document.getElementById('prioridadMantenimientoModal');
    const descripcion = document.getElementById('descripcionMantenimientoModal');
    if (!idInput || !titulo || !estado || !prioridad || !descripcion) return;
    idInput.value = id;
    titulo.textContent = `Habitación ${numero}`;
    estado.querySelector('[data-estado-actual]')?.remove();
    if (ES_EMPLEADO && !Array.from(estado.options).some(opcion => opcion.value === estadoActual)) {
        const estadoActualOption = document.createElement('option');
        estadoActualOption.value = estadoActual;
        estadoActualOption.textContent = `${estadoActual} (estado actual)`;
        estadoActualOption.disabled = true;
        estadoActualOption.selected = true;
        estadoActualOption.dataset.estadoActual = 'true';
        estado.append(estadoActualOption);
    } else {
        estado.value = estadoActual;
    }
    prioridad.value = 'No urgente';
    descripcion.value = '';
    actualizarPrioridadMantenimiento();
    toggleDescripcionMantenimiento();
    const modal = document.getElementById('modalHabitacion');
    const contenido = document.getElementById('contenidoModalHabitacion');
    if (!modal || !contenido) return;
    modal.classList.remove('opacity-0', 'pointer-events-none');
    modal.classList.add('opacity-100');
    contenido.classList.remove('scale-95', 'translate-y-3');
    contenido.classList.add('scale-100', 'translate-y-0');
}

function cerrarModalHabitacion() {
    const modal = document.getElementById('modalHabitacion');
    const contenido = document.getElementById('contenidoModalHabitacion');
    if (!modal || !contenido) return;
    modal.classList.add('opacity-0', 'pointer-events-none');
    modal.classList.remove('opacity-100');
    contenido.classList.add('scale-95', 'translate-y-3');
    contenido.classList.remove('scale-100', 'translate-y-0');
}

function actualizarPrioridadMantenimiento() {
    const prioridad = document.getElementById('prioridadMantenimientoModal');
    if (!prioridad) return;
    prioridad.classList.remove('border-red-500', 'text-red-600', 'border-orange-500', 'text-orange-600', 'border-green-500', 'text-green-600');
    const clases = prioridad.value === 'Urgente' ? ['border-red-500', 'text-red-600'] : prioridad.value === 'Importante' ? ['border-orange-500', 'text-orange-600'] : ['border-green-500', 'text-green-600'];
    prioridad.classList.add(...clases);
}

function toggleDescripcionMantenimiento() {
    const estado = document.getElementById('estadoHabitacionModal');
    const prioridad = document.getElementById('areaPrioridadMantenimiento');
    const areaDescripcion = document.getElementById('areaDescripcionMantenimiento');
    const descripcion = document.getElementById('descripcionMantenimientoModal');
    const boton = document.getElementById('guardarCambiosHabitacion');
    if (!estado || !prioridad || !areaDescripcion || !descripcion || !boton) return;
    const requiereDescripcion = estado.value === 'Mantenimiento';
    prioridad.classList.toggle('hidden', !requiereDescripcion);
    areaDescripcion.classList.toggle('hidden', !requiereDescripcion);
    descripcion.toggleAttribute('required', requiereDescripcion);
    if (!requiereDescripcion) descripcion.value = '';
    boton.disabled = requiereDescripcion && descripcion.value.trim() === '';
    boton.classList.toggle('opacity-50', boton.disabled);
    boton.classList.toggle('cursor-not-allowed', boton.disabled);
}

function enlazarEventosEmpleado() {
    document.querySelectorAll('.empleado-sidebar [data-section]').forEach(boton => {
        boton.addEventListener('click', () => navegar(boton.dataset.section, boton));
    });
    document.querySelector('[data-action="alternar-sidebar"]')?.addEventListener('click', alternarSidebarEmpleado);
    document.querySelector('[data-action="nueva-tarea"]')?.addEventListener('click', abrirModal);
    document.querySelector('[data-action="abrir-logout"]')?.addEventListener('click', abrirModalLogoutEmpleado);
    document.querySelector('[data-action="cerrar-logout"]')?.addEventListener('click', cerrarModalLogoutEmpleado);
    document.querySelector('[data-action="cancelar-tarea"]')?.addEventListener('click', cerrarModal);

    const botonColaTareas = document.getElementById('botonColaTareas');
    botonColaTareas?.addEventListener('click', evento => {
        if (botonColaTareas.getAttribute('aria-expanded') === 'true') {
            cerrarColaTareas(evento);
        } else {
            abrirColaTareas();
        }
    });
    document.querySelector('[data-action="cerrar-cola"]')?.addEventListener('click', cerrarColaTareas);
    document.querySelector('[data-action="cerrar-modal-hab"]')?.addEventListener('click', cerrarModalHabitacion);
    document.querySelectorAll('[data-dashboard-link]').forEach(boton => {
        boton.addEventListener('click', () => {
            const seccion = boton.dataset.dashboardLink;
            if (seccion) redirigirDesdeDash(seccion);
        });
    });
    document.getElementById('gridHabitaciones')?.addEventListener('click', evento => {
        const boton = evento.target.closest('[data-action="gestionar-habitacion"]');
        if (!boton || !PUEDE_EDITAR_HABITACIONES) return;
        abrirGestionHabitacion(boton.dataset.roomId, boton.dataset.roomNumber, boton.dataset.roomState);
    });
    document.getElementById('contenedorTareas')?.addEventListener('click', evento => {
        const boton = evento.target.closest('[data-action="completar-tarea"]');
        if (boton) marcarTareaComoHecha(boton.dataset.taskId, boton);
    });
    document.getElementById('estadoHabitacionModal')?.addEventListener('change', toggleDescripcionMantenimiento);
    document.getElementById('prioridadMantenimientoModal')?.addEventListener('change', actualizarPrioridadMantenimiento);
    document.getElementById('descripcionMantenimientoModal')?.addEventListener('input', toggleDescripcionMantenimiento);

    const formTarea = document.getElementById('formTarea');
    formTarea?.addEventListener('submit', async evento => {
        evento.preventDefault();
        const boton = formTarea.querySelector('button[type="submit"]');
        const textoOriginal = boton?.innerHTML || '';
        const datos = new FormData();
        datos.append('titulo', document.getElementById('tituloTarea').value.trim());
        datos.append('prioridad', document.getElementById('prioridadTarea').value);
        datos.append('categoria', document.getElementById('categoriaTarea').value);
        datos.append('descripcion', document.getElementById('descTarea').value.trim());
        datos.append('csrf_token', CSRF_TOKEN);
        datos.append('panel_origen', 'empleado');
        try {
            if (boton) { boton.disabled = true; boton.innerHTML = 'Guardando...'; }
            const respuesta = await fetch('../../controladores/guardar_tarea.php', { method: 'POST', body: datos, headers: { Accept: 'application/json' } });
            const resultado = await respuesta.json();
            if (!respuesta.ok || resultado.status !== 'exito') throw new Error(resultado.mensaje || 'No se pudo guardar la tarea');
            anadirTareaHTML(resultado.id_tarea, datos.get('titulo'), datos.get('categoria'), datos.get('descripcion'), resultado.tarea?.creador_formateado, resultado.tarea?.prioridad);
            formTarea.reset();
            cerrarModal();
            actualizarContadorTareas();
            localStorage.setItem('tareas_actualizadas', Date.now().toString());
        } catch (error) {
            alert(error.message || 'No se pudo guardar la tarea.');
        } finally {
            if (boton) { boton.disabled = false; boton.innerHTML = textoOriginal; }
        }
    });

    const formHabitacion = document.getElementById('formGestionHabitacion');
    formHabitacion?.addEventListener('submit', async evento => {
        evento.preventDefault();
        const boton = document.getElementById('guardarCambiosHabitacion');
        const datos = new FormData();
        datos.append('id_hab', document.getElementById('idHabitacionModal').value);
        datos.append('estado', document.getElementById('estadoHabitacionModal').value);
        datos.append('prioridad_mantenimiento', document.getElementById('prioridadMantenimientoModal').value);
        datos.append('descripcion_mantenimiento', document.getElementById('descripcionMantenimientoModal').value.trim());
        datos.append('csrf_token', CSRF_TOKEN);
        if (boton) boton.disabled = true;
        try {
            const respuesta = await fetch('../../controladores/actualizar_estado_habitacion.php', { method: 'POST', body: datos, headers: { Accept: 'application/json' } });
            const resultado = await respuesta.json();
            if (!respuesta.ok || resultado.status !== 'exito') throw new Error(resultado.mensaje || 'No se pudo actualizar la habitación.');
            cerrarModalHabitacion();
            await Promise.all([actualizarInterfaz(), cargarHuespedesEmpleado()]);
            localStorage.setItem('habitaciones_actualizadas', Date.now().toString());
        } catch (error) {
            alert(error.message || 'No se pudo actualizar la habitación.');
        } finally {
            if (boton) boton.disabled = false;
        }
    });
}

document.addEventListener('DOMContentLoaded', async () => {
    inicializarSidebarEmpleado();
    const fecha = document.getElementById('fechaHoy');
    if (fecha) fecha.innerText = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
    enlazarEventosEmpleado();
    void actualizarInterfaz();
    void cargarHuespedesEmpleado();
    await cargarTareasEmpleado();
    intervaloTareasEmpleado = setInterval(cargarTareasEmpleado, 10000);
});

window.addEventListener('storage', evento => {
    if (evento.key === 'tareas_actualizadas') cargarTareasEmpleado();
    if (evento.key === 'reservas_actualizadas') cargarHuespedesEmpleado();
    if (evento.key === 'reservas_actualizadas' || evento.key === 'habitaciones_actualizadas') actualizarInterfaz();
});