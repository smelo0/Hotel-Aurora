# Hotel Aurora — App Móvil de Reservas y Cobros (Android APK)

Aplicación móvil oficial de **Hotel Aurora** construida con **React + TypeScript + Tailwind CSS** y empaquetada como **APK nativa para Android** mediante **Capacitor**. Conectada al backend PHP 8 y a la base de datos MariaDB `hotel`.

---

## 📱 Archivo APK Generado

El archivo instalable se encuentra listo en la raíz del proyecto:
- **Ruta completa:** `C:\xampp\htdocs\Hotel-Aurora\Hotel-Aurora-debug.apk`
- **Tamaño:** ~5.3 MB
- **Nombre de la App:** Hotel Aurora
- **Identificador de la App (App ID):** `co.hotelaurora.app`

---

## 🚀 Cómo instalar la APK en tu celular Android

1. **Pasar la APK a tu celular:**
   - Puedes enviarte el archivo `Hotel-Aurora-debug.apk` por **Google Drive**, **WhatsApp Web** o conectando el teléfono a la PC mediante cable USB.
2. **Habilitar orígenes desconocidos:**
   - En tu teléfono Android, abre el archivo APK descargado. Si Android te avisa que la app proviene de una fuente desconocida, pulsa en **Ajustes** y activa la opción **"Permitir desde esta fuente"**.
3. **Instalar:**
   - Pulsa **Instalar**. En pocos segundos verás el icono de **Hotel Aurora** en tu pantalla de inicio.
4. **Conexión al servidor local:**
   - Asegúrate de que tu celular esté conectado a la **misma red Wi-Fi** que tu computador.
   - Ten iniciado el servidor **Apache** y **MySQL** en el Panel de Control de XAMPP.
   - La app se comunica automáticamente con la IP de tu PC: `http://192.168.1.3/Hotel-Aurora/api/mobile`.

---

## 🔑 Credenciales para Probar la App

La aplicación cuenta con **detección automática de rol** al iniciar sesión:

### 1. Rol Cliente (`cod_rol = 6`)
- **Correo:** `dana_sara123@gmail.com` o `aa.gomez@gmail.com`
- **Contraseña:** la contraseña registrada en BD para ese usuario.
- **Flujo:** Abre directo en la pestaña **Reservar** con catálogo de habitaciones en tiempo real → Selección de fechas y huéspedes → Resumen con cálculo de impuestos y desglose en servidor → Confirmación y pagos Wompi/Recepción → Ver reservas activas en **Mis Reservas** y **Facturas**.

### 2. Rol Administrador (`cod_rol = 1` - Gerente General)
- **Correo:** `gerente@hotel.com`
- **Flujo:** Abre directo en el **Dashboard General** con métricas en tiempo real (ocupación, check-ins de hoy, ingresos) → **Reservas** (gestión de todos los clientes) → **Cobros** (registro de abonos y pagos manuales en efectivo/datáfono con validación de saldo) → **Reembolsos** (aprobar o rechazar solicitudes de cancelación) → **Más** (inventario de habitaciones y exportación de ingresos a CSV).

---

## 🛠️ Comandos para regenerar la APK cuando hagas cambios

Si realizas cambios en el código de la app móvil (`app/`), puedes regenerar la APK siguiendo estos sencillos pasos:

1. **Abrir la consola de Windows (Símbolo del sistema / CMD):**
   ```cmd
   cd C:\xampp\htdocs\Hotel-Aurora\app
   ```

2. **Compilar los cambios web y sincronizar con Android:**
   ```cmd
   npm run build
   npx cap sync android
   ```

3. **Compilar la APK final:**
   ```powershell
   $env:JAVA_HOME = "C:\Program Files\Microsoft\jdk-21.0.13.102-hotspot"
   $env:ANDROID_HOME = "C:\Users\yulia\AppData\Local\Android\Sdk"
   cd C:\xampp\htdocs\Hotel-Aurora\app\android
   .\gradlew.bat assembleDebug
   ```

4. **Copiar a la raíz:**
   ```cmd
   copy C:\xampp\htdocs\Hotel-Aurora\app\android\app\build\outputs\apk\debug\app-debug.apk C:\xampp\htdocs\Hotel-Aurora\Hotel-Aurora-debug.apk
   ```

---

## 🔒 Decisiones de Seguridad y Arquitectura
- **Protección de Secretos:** Claves privadas de Wompi alojadas en el `.env` del servidor en Apache; ninguna clave privada viaja a la app ni a la APK.
- **Idempotencia de Pagos:** Control estricto por `referencia_pago` e índice único en BD para evitar cobros duplicados.
- **Cálculo de Precios en Servidor:** La app no define las tarifas; `RoomRateCalculator` y `RoomAvailabilityService` calculan todo con consultas transaccionales con bloqueo (`SELECT ... FOR UPDATE`).
- **Seguridad en Red Local:** Configurado `network_security_config.xml` para permitir la comunicación HTTP de pruebas limitada a la IP de desarrollo local `192.168.1.3`.
