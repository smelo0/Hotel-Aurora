<!-- Modificación: Se mantiene la cabecera del administrador sin botón duplicado de salida. -->
<header class="admin-topbar flex-1 min-w-full flex items-center justify-between px-12 h-24 bg-[#f8fbfb]/90 backdrop-blur-md sticky top-0 z-30 border-b border-primary/10 shadow-sm">
    <div>
        <h2 class="font-headline font-black text-primary text-2xl tracking-tight">
            Hola, <?php echo explode(' ', $_SESSION['emp_auth']['nombre_usuario'])[0]; ?>
        </h2>
        <div class="flex items-center gap-2 mt-0.5">
            <p id="fechaHoy" class="text-[10px] font-bold text-slate-400 uppercase tracking-widest"></p>
            <span class="text-primary/20">•</span>
            <p class="text-[10px] font-bold text-secondary uppercase tracking-widest">Panel Admin</p>
        </div>
        <!-- boton de traduccion gon google -->
        
    </div>
    
    <div class="admin-topbar-controls">
        <div class="admin-topbar-status">
            <?php include __DIR__ . '/../../../includes/CLINotificator.php' ?>
            <?php include __DIR__ . '/../../../includes/AppNotificator.php' ?>
        </div>
        <?php include __DIR__ . '/../../../includes/translate.php' ?>
    </div>
    <!-- Modificación: Se eliminó botón duplicado de salida en el header; el cierre de sesión queda solo en el sidebar. -->
</header>
