<?php
$translateAssetsPath = str_contains(
    (string) ($_SERVER['SCRIPT_NAME'] ?? ''),
    '/interfaz_usu.php'
) ? 'assets' : '../../assets';
?>
<link rel="stylesheet" href="<?php echo $translateAssetsPath; ?>/css/translate.css?v=2">

<div class="interface-controls" role="group" aria-label="Preferencias de interfaz">
    <button class="interface-theme-toggle" type="button" data-interface-theme-toggle aria-label="Cambiar a modo oscuro" aria-pressed="false" title="Cambiar a modo oscuro">
        <svg data-theme-icon="dark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M20.2 15.1A8.5 8.5 0 0 1 8.9 3.8 8.5 8.5 0 1 0 20.2 15.1Z"></path>
        </svg>
        <svg data-theme-icon="light" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" hidden>
            <circle cx="12" cy="12" r="4"></circle>
            <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"></path>
        </svg>
    </button>
    <div class="language-switcher">
        <svg class="language-switcher__icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="9"></circle>
            <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"></path>
        </svg>
        <label id="language-select-label" for="language-select">Idioma</label>
        <select id="language-select" aria-labelledby="language-select-label" data-action="change-language">
            <option value="es">Español</option>
            <option value="en">English</option>
            <option value="pt">Português</option>
            <option value="fr">Français</option>
            <option value="it">Italiano</option>
        </select>
    </div>
</div>

<div id="google_translate_element" class="language-translate-target"></div>
<script src="<?php echo $translateAssetsPath; ?>/js/translate.js?v=2"></script>
<script src="https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit"></script>
