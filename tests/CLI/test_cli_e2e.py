#!/usr/bin/env python3
"""
Prueba E2E para la interfaz CLI de Hotel Aurora (CLI/logTasks.php) usando pexpect en Linux CI.

Flujo probado:
1. Inicia `php CLI/logTasks.php` con CLI_NO_AUDIO=1 en un pseudo-terminal (PTY).
2. Verifica rechazo ante clave incorrecta.
3. Inicia sesión con el usuario administrador de prueba (`admin.test@hotel.com`).
4. Selecciona opción `2` (Agregar tareas), registra una tarea única y verifica éxito.
5. Cierra sesión (`0`) comprobando código de salida 0.
6. Confirma en la base de datos MySQL que la tarea quedó persistida.
"""

import os
import subprocess
import sys
import time
import pexpect


def assert_task_in_db(title: str) -> None:
    php_check = """
require 'vendor/autoload.php';
Dotenv\\Dotenv::createImmutable(__DIR__)->safeLoad();
$host = getenv('DB_HOST') ?: ($_ENV['DB_HOST'] ?? '127.0.0.1');
$db   = getenv('DB_NAME') ?: ($_ENV['DB_NAME'] ?? 'hotel_test');
$user = getenv('DB_USER') ?: ($_ENV['DB_USER'] ?? 'root');
$pass = getenv('DB_PASS') !== false ? getenv('DB_PASS') : ($_ENV['DB_PASS'] ?? '');
$port = getenv('DB_PORT') ?: ($_ENV['DB_PORT'] ?? '3306');
$pdo = new PDO("mysql:host=$host;port=$port;dbname=$db;charset=utf8mb4", $user, $pass, [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
]);
$stmt = $pdo->prepare("SELECT tit_tar, cat_tar, prioridad_tar FROM tarea WHERE tit_tar = ? LIMIT 1");
$stmt->execute([$argv[1]]);
$row = $stmt->fetch(PDO::FETCH_ASSOC);
if (!$row) {
    fwrite(STDERR, "Tarea no encontrada en BD: {$argv[1]}\\n");
    exit(1);
}
echo json_encode($row) . "\\n";
"""
    res = subprocess.run(
        ["php", "-r", php_check, "--", title],
        capture_output=True,
        text=True,
        check=False,
    )
    if res.returncode != 0:
        raise AssertionError(f"Falló verificación en MySQL: {res.stderr}\n{res.stdout}")
    print(f"[CLI E2E] Verificado en MySQL: {res.stdout.strip()}")


def main() -> int:
    env = os.environ.copy()
    env["CLI_NO_AUDIO"] = "1"
    env.setdefault("TERM", "xterm-256color")

    unique_title = f"Tarea E2E CI {int(time.time())}"
    print("[CLI E2E] Iniciando php CLI/logTasks.php...")

    child = pexpect.spawn(
        "php",
        ["CLI/logTasks.php"],
        env=env,
        encoding="utf-8",
        timeout=20,
        dimensions=(40, 120),
    )

    try:
        # 1. Intento de login fallido
        child.expect("Ingrese su correo:")
        child.sendline("admin.test@hotel.com")
        child.expect("Ingrese su contraseña:")
        child.sendline("ClaveMala123!")
        child.expect("ACCESO DENEGADO")
        print("[CLI E2E] Validado rechazo con clave incorrecta.")

        # 2. Login exitoso como Gerente/Admin (rol 1)
        child.expect("Ingrese su correo:")
        child.sendline("admin.test@hotel.com")
        child.expect("Ingrese su contraseña:")
        child.sendline("AuroraAdmin2026!")
        child.expect("ACCESO PERMITIDO")
        print("[CLI E2E] Login exitoso.")

        # 3. Menú principal -> opción 2 (Agregar tareas)
        child.expect("Seleccione una tarea para continuar:")
        child.sendline("2")

        # 4. Formulario de nueva tarea
        child.expect("1\\. Título de la tarea:")
        child.sendline(unique_title)
        child.expect("2\\. Categoría")
        child.sendline("GENERAL")
        child.expect("3\\. Prioridad")
        child.sendline("Alta")
        child.expect("4\\. Descripción detallada:")
        child.sendline("Tarea registrada automáticamente por pexpect")

        child.expect("Tarea agregada exitosamente")
        print(f"[CLI E2E] Tarea '{unique_title}' agregada desde CLI.")

        # 5. Salir limpiamente del menú posterior
        child.expect("Seleccione una tarea para continuar:")
        child.sendline("0")
        child.expect("Sesión cerrada correctamente")
        child.expect(pexpect.EOF)
        child.close()

        if child.exitstatus not in (0, None):
            raise AssertionError(f"Código de salida inesperado de la CLI: {child.exitstatus}")

        # 6. Verificar persistencia real en MySQL
        assert_task_in_db(unique_title)
        print("[CLI E2E] Prueba E2E de CLI completada con éxito.")
        return 0
    except Exception as exc:
        print(f"[CLI E2E] ERROR: {exc}", file=sys.stderr)
        print("--- Última salida capturada ---", file=sys.stderr)
        print(child.before or "", file=sys.stderr)
        child.close(force=True)
        return 1


if __name__ == "__main__":
    sys.exit(main())
