<?php
if (!usuario_tiene_permiso($conexion, 'finanzas.ver')) {
    return;
}
?>
<section id="sec-facturas" class="seccion-contenido hidden">
    <?php require __DIR__ . '/../../../includes/facturas_historial.php'; ?>
</section>
