(() => {
    const root = document.documentElement;
    const storageKey = 'hotel_interface_theme';
    const legacyStorageKey = 'hotel_admin_theme';

    function storedTheme() {
        try {
            return localStorage.getItem(storageKey) || localStorage.getItem(legacyStorageKey);
        } catch (error) {
            console.warn('No se pudo leer la preferencia visual.', error);
            return null;
        }
    }

    function prefersDark() {
        return typeof window.matchMedia === 'function'
            && window.matchMedia('(prefers-color-scheme: dark)').matches;
    }

    function applyTheme(theme) {
        const isDark = theme === 'dark';
        root.classList.toggle('dark', isDark);
        root.classList.toggle('light', !isDark);
        root.classList.add('ui-angular');

        document.querySelectorAll('[data-interface-theme-toggle]').forEach(button => {
            const label = isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
            button.setAttribute('aria-label', label);
            button.setAttribute('aria-pressed', String(isDark));
            button.title = label;
            const darkIcon = button.querySelector('[data-theme-icon="dark"]');
            const lightIcon = button.querySelector('[data-theme-icon="light"]');
            if (darkIcon) darkIcon.hidden = isDark;
            if (lightIcon) lightIcon.hidden = !isDark;
        });
    }

    const savedTheme = storedTheme();
    applyTheme(savedTheme === 'dark' || (savedTheme !== 'light' && prefersDark()) ? 'dark' : 'light');

    function initializeToggles() {
        document.querySelectorAll('[data-interface-theme-toggle]').forEach(button => {
            if (button.dataset.themeReady === 'true') return;
            button.dataset.themeReady = 'true';
            button.addEventListener('click', () => {
                const theme = root.classList.contains('dark') ? 'light' : 'dark';
                applyTheme(theme);
                try {
                    localStorage.setItem(storageKey, theme);
                } catch (error) {
                    console.warn('No se pudo guardar la preferencia visual.', error);
                }
            });
        });
        applyTheme(root.classList.contains('dark') ? 'dark' : 'light');
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initializeToggles, { once: true });
    } else {
        initializeToggles();
    }

    window.addEventListener('storage', event => {
        if (event.key === storageKey && (event.newValue === 'dark' || event.newValue === 'light')) {
            applyTheme(event.newValue);
        }
    });
})();
