<?php
declare(strict_types=1);

/**
 * Prepara la base de datos para pruebas automatizadas (CI o local).
 *
 * 1. Aplica los migradores idempotentes del proyecto en el orden correcto.
 * 2. Inserta/actualiza usuarios de prueba deterministas para todos los roles
 *    (Admin, Empleado, Recepcionista y Huésped) sin alterar datos reales si se usa
 *    una BD de testing dedicada (por ejemplo `hotel_test`).
 */

require_once __DIR__ . '/../../vendor/autoload.php';

use App\Billing\BillingRegistrar;
use App\Database\AdminReservationHistoryMigrator;
use App\Database\ExperienceSchemaMigrator;
use App\Database\ReceptionGuestSchemaMigrator;
use App\Database\ReservationAdditiveMigrator;
use App\Reception\ReceptionRoleMigrator;
use App\Reserva\RoomRateSchemaMigrator;
use App\RoomService\RoomServiceSchemaMigrator;
use Dotenv\Dotenv;

if (file_exists(__DIR__ . '/../../.env')) {
    Dotenv::createImmutable(__DIR__ . '/../../')->safeLoad();
}

$env = static function (string $key, string $default = ''): string {
    $val = getenv($key);
    if ($val !== false && $val !== '') {
        return $val;
    }
    return (string) ($_ENV[$key] ?? $_SERVER[$key] ?? $default);
};

$host = $env('DB_HOST', '127.0.0.1');
$user = $env('DB_USER', 'root');
$pass = $env('DB_PASS', '');
$name = $env('DB_NAME', 'hotel_test');
$port = (int) $env('DB_PORT', '3306');

mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
$db = new mysqli($host, $user, $pass, $name, $port);
$db->set_charset('utf8mb4');

// 1. Ejecutar migradores en orden para evitar dependencias faltantes (ej. pagos.concepto antes de registrado_por)
BillingRegistrar::asegurarEsquema($db);
ReservationAdditiveMigrator::migrate($db);
AdminReservationHistoryMigrator::ensure($db);
ReceptionGuestSchemaMigrator::ensure($db);
ReceptionRoleMigrator::asegurar($db);
RoomRateSchemaMigrator::ensure($db);
RoomRateSchemaMigrator::ensureOffers($db);
RoomServiceSchemaMigrator::asegurar($db);
(new ExperienceSchemaMigrator($db))->migrate();

// 2. Asegurar usuarios de prueba idempotentes con contraseñas conocidas (>= 12 caracteres)
$usuariosPrueba = [
    [
        'nombre'   => 'Admin Pruebas',
        'correo'   => 'admin.test@hotel.com',
        'password' => 'AuroraAdmin2026!',
        'rol'      => 1,
        'doc'      => '1000000001',
        'tipo_doc' => 'CC',
        'tel'      => '3000000001',
    ],
    [
        'nombre'   => 'Empleado Pruebas',
        'correo'   => 'empleado.test@hotel.com',
        'password' => 'AuroraEmple2026!',
        'rol'      => 3,
        'doc'      => '1000000003',
        'tipo_doc' => 'CC',
        'tel'      => '3000000003',
    ],
    [
        'nombre'   => 'Recepcion Pruebas',
        'correo'   => 'recepcion.test@hotel.com',
        'password' => 'AuroraRecep2026!',
        'rol'      => 7,
        'doc'      => '1000000007',
        'tipo_doc' => 'CC',
        'tel'      => '3000000007',
    ],
    [
        'nombre'   => 'Cliente Pruebas',
        'correo'   => 'cliente.test@hotel.com',
        'password' => 'AuroraClient2026!',
        'rol'      => 6,
        'doc'      => '1000000006',
        'tipo_doc' => 'CC',
        'tel'      => '3000000006',
    ],
];

$stmtCheck = $db->prepare('SELECT id_usu FROM usuario WHERE corr_usu = ? LIMIT 1');
$stmtInsert = $db->prepare(
    'INSERT INTO usuario (doc_usu, tipo_doc_usu, nom_usu, tel_usu, corr_usu, psw_usu, est_usu, cod_rol_usu, data_consent, consent_date, consent_ip)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?, 1, NOW(), ?)'
);
$stmtUpdate = $db->prepare(
    'UPDATE usuario SET doc_usu = ?, tipo_doc_usu = ?, nom_usu = ?, tel_usu = ?, psw_usu = ?, est_usu = 1, cod_rol_usu = ?, data_consent = 1
     WHERE id_usu = ?'
);

$ip = '127.0.0.1';
foreach ($usuariosPrueba as $u) {
    $hash = password_hash($u['password'], PASSWORD_BCRYPT);
    $stmtCheck->bind_param('s', $u['correo']);
    $stmtCheck->execute();
    $res = $stmtCheck->get_result();
    $existente = $res->fetch_assoc();

    if ($existente) {
        $id = (int) $existente['id_usu'];
        $stmtUpdate->bind_param('sssssii', $u['doc'], $u['tipo_doc'], $u['nombre'], $u['tel'], $hash, $u['rol'], $id);
        $stmtUpdate->execute();
    } else {
        $stmtInsert->bind_param('ssssssis', $u['doc'], $u['tipo_doc'], $u['nombre'], $u['tel'], $u['correo'], $hash, $u['rol'], $ip);
        $stmtInsert->execute();
    }
}

$stmtCheck->close();
$stmtInsert->close();
$stmtUpdate->close();
$db->close();

echo "Base de datos de pruebas preparada correctamente ({$name}@{$host}:{$port}).\n";
