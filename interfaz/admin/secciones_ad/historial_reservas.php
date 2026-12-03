<?php
if (!usuario_tiene_permiso($conexion, 'reservas.ver')) {
    return;
}

require_once __DIR__ . '/../../../vendor/autoload.php';

$filtrosHistorialReserva = [
    'q' => trim((string) ($_GET['historial_q'] ?? '')),
    'origen' => trim((string) ($_GET['historial_origen'] ?? '')),
    'estado' => trim((string) ($_GET['historial_estado'] ?? '')),
    'fecha_tipo' => trim((string) ($_GET['historial_fecha_tipo'] ?? 'creacion')),
    'desde' => trim((string) ($_GET['historial_desde'] ?? '')),
    'hasta' => trim((string) ($_GET['historial_hasta'] ?? '')),
];
$paginaHistorialReserva = filter_input(INPUT_GET, 'historial_pagina', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
$errorHistorialReserva = '';
$datosHistorialReserva = ['reservas' => [], 'paginacion' => ['pagina' => 1, 'paginas' => 1, 'total' => 0, 'desde' => 0, 'hasta' => 0]];
try {
    $datosHistorialReserva = (new \App\Admin\AdminReservationHistoryRepository($conexion))->obtenerHistorial(
        $filtrosHistorialReserva,
        is_int($paginaHistorialReserva) ? $paginaHistorialReserva : 1
    );
} catch (Throwable $error) {
    error_log('No se pudo cargar el historial de reservas: ' . $error->getMessage());
    $errorHistorialReserva = 'No se pudo cargar el historial de reservas. Actualiza la página o inténtalo más tarde.';
}

$escHistorialReserva = static fn($value): string => htmlspecialchars((string) $value, ENT_QUOTES, 'UTF-8');
$fechaHistorialReserva = static function ($value, bool $dateOnly = false): string {
    if (empty($value)) {
        return 'No registrado';
    }
    $timestamp = strtotime((string) $value);
    return $timestamp === false ? 'No registrado' : date($dateOnly ? 'd/m/Y' : 'd/m/Y H:i', $timestamp);
};
$paginacionHistorialReserva = $datosHistorialReserva['paginacion'];
$queryHistorialReserva = static function (int $page) use ($filtrosHistorialReserva): string {
    return http_build_query(array_filter([
        'admin_seccion' => 'historial_reservas',
        'historial_q' => $filtrosHistorialReserva['q'],
        'historial_origen' => $filtrosHistorialReserva['origen'],
        'historial_estado' => $filtrosHistorialReserva['estado'],
        'historial_fecha_tipo' => $filtrosHistorialReserva['fecha_tipo'],
        'historial_desde' => $filtrosHistorialReserva['desde'],
        'historial_hasta' => $filtrosHistorialReserva['hasta'],
        'historial_pagina' => $page,
    ], static fn($value): bool => $value !== ''));
};
?>
<section id="sec-historial_reservas" class="seccion-contenido hidden">
    <div class="admin-section-panel rounded-xl border border-primary/10 bg-white p-6 shadow-sm md:p-8">
        <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
                <h3 class="text-2xl font-black tracking-tight text-primary">Historial de reservas</h3>
                <p class="mt-1 text-sm text-slate-500">Consulta estancias, pagos, servicios y movimientos registrados.</p>
            </div>
            <p class="text-xs font-bold text-slate-500">
                <?php echo (int) $paginacionHistorialReserva['desde']; ?>–<?php echo (int) $paginacionHistorialReserva['hasta']; ?>
                de <?php echo (int) $paginacionHistorialReserva['total']; ?> reservas
            </p>
        </div>

        <form method="get" action="index_ad.php" class="mb-6 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 md:grid-cols-2 xl:grid-cols-6">
            <input type="hidden" name="admin_seccion" value="historial_reservas">
            <label class="xl:col-span-2">
                <span class="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-500">Buscar</span>
                <input type="search" name="historial_q" value="<?php echo $escHistorialReserva($filtrosHistorialReserva['q']); ?>" maxlength="100" placeholder="Huésped, correo, habitación o AUR-00142" class="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
            </label>
            <label>
                <span class="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-500">Estado</span>
                <select name="historial_estado" class="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
                    <option value="">Todos</option>
                    <?php foreach (['Completada', 'Cancelada', 'No-show', 'Reembolsada', 'Con reembolso', 'En curso', 'Pendiente', 'Confirmada'] as $estadoOpcion): ?>
                        <option value="<?php echo $escHistorialReserva($estadoOpcion); ?>" <?php echo $filtrosHistorialReserva['estado'] === $estadoOpcion ? 'selected' : ''; ?>><?php echo $escHistorialReserva($estadoOpcion); ?></option>
                    <?php endforeach; ?>
                </select>
            </label>
            <label>
                <span class="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-500">Origen</span>
                <select name="historial_origen" class="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
                    <option value="">Todos</option>
                    <?php foreach (['Web', 'Recepción', 'Admin', 'Otro', 'No registrado'] as $origenOpcion): ?>
                        <option value="<?php echo $escHistorialReserva($origenOpcion); ?>" <?php echo $filtrosHistorialReserva['origen'] === $origenOpcion ? 'selected' : ''; ?>><?php echo $escHistorialReserva($origenOpcion); ?></option>
                    <?php endforeach; ?>
                </select>
            </label>
            <label>
                <span class="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-500">Filtrar fecha por</span>
                <select name="historial_fecha_tipo" class="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
                    <option value="creacion" <?php echo $filtrosHistorialReserva['fecha_tipo'] === 'creacion' ? 'selected' : ''; ?>>Creación</option>
                    <option value="checkin" <?php echo $filtrosHistorialReserva['fecha_tipo'] === 'checkin' ? 'selected' : ''; ?>>Check-in</option>
                    <option value="checkout" <?php echo $filtrosHistorialReserva['fecha_tipo'] === 'checkout' ? 'selected' : ''; ?>>Check-out</option>
                </select>
            </label>
            <label>
                <span class="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-500">Desde</span>
                <input type="date" name="historial_desde" value="<?php echo $escHistorialReserva($filtrosHistorialReserva['desde']); ?>" class="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
            </label>
            <label>
                <span class="mb-1 block text-[10px] font-black uppercase tracking-wider text-slate-500">Hasta</span>
                <input type="date" name="historial_hasta" value="<?php echo $escHistorialReserva($filtrosHistorialReserva['hasta']); ?>" class="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
            </label>
            <div class="flex items-end gap-2 xl:col-span-2">
                <button type="submit" class="rounded-md bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-heading">Aplicar filtros</button>
                <a href="index_ad.php?admin_seccion=historial_reservas" class="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-100">Limpiar</a>
            </div>
        </form>

        <?php if ($errorHistorialReserva !== ''): ?>
            <p role="alert" class="mb-4 border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-700"><?php echo $escHistorialReserva($errorHistorialReserva); ?></p>
        <?php endif; ?>

        <div class="overflow-x-auto">
            <table class="w-full min-w-[1250px] text-left">
                <thead class="bg-slate-50 text-[10px] font-black uppercase tracking-wider text-slate-500">
                    <tr>
                        <th class="px-3 py-3">Código / origen</th>
                        <th class="px-3 py-3">Huésped</th>
                        <th class="px-3 py-3">Habitación</th>
                        <th class="px-3 py-3">Estancia programada / real</th>
                        <th class="px-3 py-3">Estado</th>
                        <th class="px-3 py-3 text-right">Monto / pago</th>
                        <th class="px-3 py-3 text-center">Detalle</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 text-sm">
                    <?php if ($datosHistorialReserva['reservas'] === [] && $errorHistorialReserva === ''): ?>
                        <tr><td colspan="7" class="px-4 py-10 text-center text-slate-500">No hay reservas que coincidan con los filtros.</td></tr>
                    <?php endif; ?>
                    <?php foreach ($datosHistorialReserva['reservas'] as $reservaHistorial): ?>
                        <?php
                        $origenReservaFila = (string) $reservaHistorial['origen'];
                        $recurrente = (int) $reservaHistorial['reservas_huesped'] > 1;
                        $walkIn = !$recurrente
                            && $origenReservaFila === 'Recepción'
                            && substr((string) $reservaHistorial['fec_res'], 0, 10) === substr((string) $reservaHistorial['fec_ent_res'], 0, 10);
                        $etiquetaHuesped = $recurrente ? 'Recurrente' : ($walkIn ? 'Walk-in' : 'Primera reserva');
                        $estadoReservaFila = (string) $reservaHistorial['estado_final'];
                        $claseEstado = match ($estadoReservaFila) {
                            'Completada' => 'bg-emerald-100 text-emerald-700',
                            'Cancelada', 'No-show' => 'bg-rose-100 text-rose-700',
                            'Reembolsada' => 'bg-violet-100 text-violet-700',
                            'En curso' => 'bg-sky-100 text-sky-700',
                            default => 'bg-amber-100 text-amber-700',
                        };
                        ?>
                        <tr class="align-top hover:bg-slate-50/70">
                            <td class="px-3 py-4">
                                <span class="font-black text-primary"><?php echo $escHistorialReserva($reservaHistorial['codigo']); ?></span>
                                <span class="mt-1 block text-xs text-slate-500"><?php echo $escHistorialReserva($origenReservaFila); ?></span>
                                <span class="block text-[10px] text-slate-400"><?php echo $fechaHistorialReserva($reservaHistorial['fec_res']); ?></span>
                            </td>
                            <td class="px-3 py-4">
                                <span class="block font-bold text-slate-800"><?php echo $escHistorialReserva($reservaHistorial['nom_usu']); ?></span>
                                <span class="block text-xs text-slate-500"><?php echo $escHistorialReserva(trim((string) ($reservaHistorial['tipo_doc_usu'] ?? '') . ' ' . (string) ($reservaHistorial['doc_usu'] ?? '')) ?: 'Documento no registrado'); ?></span>
                                <span class="block text-xs text-slate-500"><?php echo $escHistorialReserva($reservaHistorial['corr_usu'] ?: 'Correo no registrado'); ?></span>
                                <span class="mt-1 inline-flex border border-slate-200 px-2 py-0.5 text-[10px] font-black uppercase text-slate-500"><?php echo $escHistorialReserva($etiquetaHuesped); ?></span>
                            </td>
                            <td class="px-3 py-4 text-xs text-slate-600">
                                <?php foreach (explode('||', (string) ($reservaHistorial['habitaciones'] ?? '')) as $habitacionHistorial): ?>
                                    <?php if (trim($habitacionHistorial) !== ''): ?><span class="mb-1 block"><?php echo $escHistorialReserva($habitacionHistorial); ?></span><?php endif; ?>
                                <?php endforeach; ?>
                                <?php if (empty($reservaHistorial['habitaciones'])): ?>Sin habitación asignada<?php endif; ?>
                            </td>
                            <td class="px-3 py-4 text-xs text-slate-600">
                                <span class="block">Programado: <?php echo $fechaHistorialReserva($reservaHistorial['fec_ent_res'], true); ?> → <?php echo $fechaHistorialReserva($reservaHistorial['fec_sal_res'], true); ?></span>
                                <span class="mt-1 block text-slate-400">Real: <?php echo $fechaHistorialReserva($reservaHistorial['fec_ent_real'], true); ?> → <?php echo $fechaHistorialReserva($reservaHistorial['fec_sal_real'], true); ?></span>
                            </td>
                            <td class="px-3 py-4"><span class="inline-flex border px-2 py-1 text-[10px] font-black uppercase <?php echo $claseEstado; ?>"><?php echo $escHistorialReserva($estadoReservaFila); ?></span></td>
                            <td class="px-3 py-4 text-right">
                                <span class="block font-black text-slate-800">$<?php echo number_format((float) $reservaHistorial['total_reserva'], 0, ',', '.'); ?></span>
                                <span class="block text-xs text-slate-500">Pagado: $<?php echo number_format((float) $reservaHistorial['pagado'], 0, ',', '.'); ?></span>
                                <span class="block text-xs text-slate-500"><?php echo $escHistorialReserva($reservaHistorial['metodo_pago'] ?: 'Sin pagos registrados'); ?></span>
                                <?php if (!empty($reservaHistorial['tiene_facturas'])): ?><a class="mt-1 inline-block text-[10px] font-bold text-primary underline" href="index_ad.php?admin_seccion=facturas">Facturas</a><?php endif; ?>
                                <?php if (!empty($reservaHistorial['tiene_reembolso'])): ?><a class="mt-1 inline-block text-[10px] font-bold text-primary underline" href="index_ad.php?admin_seccion=reembolsos">Reembolsos</a><?php endif; ?>
                            </td>
                            <td class="px-3 py-4 text-center">
                                <button type="button" data-detalle-historial-reserva="<?php echo (int) $reservaHistorial['cod_res']; ?>" class="inline-flex items-center gap-1 border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:border-primary hover:text-primary">
                                    <span class="material-symbols-outlined text-base">open_in_new</span> Ver
                                </button>
                            </td>
                        </tr>
                    <?php endforeach; ?>
                </tbody>
            </table>
        </div>

        <?php if ((int) $paginacionHistorialReserva['paginas'] > 1): ?>
            <nav aria-label="Paginación del historial de reservas" class="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
                <span class="text-slate-500">Página <?php echo (int) $paginacionHistorialReserva['pagina']; ?> de <?php echo (int) $paginacionHistorialReserva['paginas']; ?></span>
                <div class="flex gap-2">
                    <?php if ((int) $paginacionHistorialReserva['pagina'] > 1): ?><a href="index_ad.php?<?php echo $escHistorialReserva($queryHistorialReserva((int) $paginacionHistorialReserva['pagina'] - 1)); ?>" class="border border-slate-200 px-3 py-2 font-bold text-slate-600">Anterior</a><?php endif; ?>
                    <?php if ((int) $paginacionHistorialReserva['pagina'] < (int) $paginacionHistorialReserva['paginas']): ?><a href="index_ad.php?<?php echo $escHistorialReserva($queryHistorialReserva((int) $paginacionHistorialReserva['pagina'] + 1)); ?>" class="border border-slate-200 px-3 py-2 font-bold text-slate-600">Siguiente</a><?php endif; ?>
                </div>
            </nav>
        <?php endif; ?>
    </div>

    <div id="modalDetalleHistorialReserva" class="hidden fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-3 md:p-6" role="dialog" aria-modal="true" aria-labelledby="tituloDetalleHistorialReserva">
        <div class="max-h-[92vh] w-full max-w-5xl overflow-y-auto border border-slate-200 bg-white shadow-2xl">
            <div class="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4">
                <div>
                    <p class="text-[10px] font-black uppercase tracking-widest text-primary">Reserva</p>
                    <h3 id="tituloDetalleHistorialReserva" class="text-xl font-black text-slate-800">Detalle del historial</h3>
                </div>
                <button type="button" data-cerrar-historial-reserva class="border border-slate-200 px-3 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50" aria-label="Cerrar detalle">Cerrar</button>
            </div>
            <div id="contenidoDetalleHistorialReserva" class="p-5">
                <p class="text-sm text-slate-500">Selecciona una reserva para consultar su detalle.</p>
            </div>
        </div>
    </div>
</section>
