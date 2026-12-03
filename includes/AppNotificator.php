    <div id="APPMovil" class="APPClean" title="Estado de la App Móvil Hotel Aurora">
        <span class="app-dot"></span>
        <p>APP MÓVIL</p>
    </div>

    <script>
    function verificarEstadoAppMovil() {
        fetch('/Hotel-Aurora/api/mobile/estado_actividad.php')
            .then(response => response.json())
            .then(activa => {
                const elemento = document.getElementById('APPMovil');
                if (!elemento) return;

                if (activa) {
                    elemento.classList.remove('APPClean');
                    elemento.classList.add('APPAnimation');
                    elemento.setAttribute('title', 'App Móvil: Usuario Activo en Línea');
                } else {
                    elemento.classList.remove('APPAnimation');
                    elemento.classList.add('APPClean');
                    elemento.setAttribute('title', 'App Móvil: Sin actividad reciente');
                }
            })
            .catch(error => console.error('Error al verificar actividad móvil:', error));
    }

    // 1. Ejecutar de inmediato al cargar la página
    verificarEstadoAppMovil();

    // 2. Repetir la validación cada 3 segundos
    setInterval(verificarEstadoAppMovil, 3000);
    </script>
    
    <style>
    @keyframes neonVerdeFlicker {
        0%, 100% {
            background-image: radial-gradient(circle, #00e676 20%, #00a152 90%);
            color: #ffffff;
            text-shadow: 
                0 0 5px #ffffff,
                0 0 10px #00e676,
                0 0 20px #00e676,
                0 0 35px #00e676;
            box-shadow: 
                0 4px 15px rgba(0, 230, 118, 0.5),
                inset 0 0 10px rgba(0, 0, 0, 0.4);
            border-color: #00e676;
        }
        50% {
            background-image: radial-gradient(circle, #00b359 20%, #008744 90%);
            color: #e0ffe8;
            text-shadow: 
                0 0 5px #00e676;
            box-shadow: 
                0 2px 8px rgba(0, 230, 118, 0.3);
            border-color: #00b359;
        }
    }

    .APPAnimation {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        padding: 6px 16px;
        border-radius: 8px;
        border: 2px solid #00e676;
        font-family: 'Arial Black', sans-serif;
        font-size: 0.85rem;
        font-weight: 900;
        letter-spacing: 2px;
        cursor: pointer;
        transition: all 0.3s ease;
        animation: neonVerdeFlicker 2s ease-in-out infinite;
    }

    .APPAnimation .app-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background-color: #ffffff;
        box-shadow: 0 0 8px #ffffff;
    }

    .APPClean {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        padding: 6px 16px;
        border-radius: 8px;
        background-color: #2b2b2b;
        border: 2px solid #3d3d3d;
        color: #888888;
        font-family: 'Arial Black', sans-serif;
        font-size: 0.85rem;
        font-weight: 900;
        letter-spacing: 2px;
        cursor: pointer;
        transition: all 0.3s ease;
    }

    .APPClean .app-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background-color: #555555;
    }
    </style>
