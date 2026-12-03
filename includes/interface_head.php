<?php
$interfaceAssetsPath = str_contains(
    (string) ($_SERVER['SCRIPT_NAME'] ?? ''),
    '/interfaz_usu.php'
) ? 'assets' : '../../assets';
?>
<script src="<?php echo $interfaceAssetsPath; ?>/js/interface-theme.js?v=1"></script>
<link rel="stylesheet" href="<?php echo $interfaceAssetsPath; ?>/css/interface-design.css?v=4">
