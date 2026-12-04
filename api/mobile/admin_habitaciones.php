<?php
declare(strict_types=1);

require_once __DIR__ . '/cors_helper.php';
require_once __DIR__ . '/../../configuracion/conexion.php';
require_once __DIR__ . '/../../configuracion/capacidad_habitaciones.php';
require_once __DIR__ . '/../../src/Reserva/RoomRateSchemaMigrator.php';
require_once __DIR__ . '/../../src/Reserva/RoomRateCalculator.php';
require_once __DIR__ . '/../../src/Admin/AdminDashboardRepository.php';
require_once __DIR__ . '/../../src/Logger.php';

use App\Reserva\RoomRateSchemaMigrator;
use App\Reserva\RoomRateCalculator;
use App\Admin\AdminDashboardRepository;
use App\Logger;

const DIR_IMAGENES_HAB = 'assets/uploads/habitaciones';

function resolverUrlImagenHabitacion(?string $imgHab, string $tipo): string
{
    $img = trim((string) $imgHab);
    if ($img !== '') {
        if (str_starts_with($img, 'http')) {
            return $img;
        }
        $hostBase = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off' ? 'https://' : 'http://')
            . ($_SERVER['HTTP_HOST'] ?? '192.168.1.3')
            . '/Hotel-Aurora/';
        return $hostBase . ltrim($img, '/');
    }

    $t = mb_strtolower($tipo, 'UTF-8');
    if (str_contains($t, 'suite premium')) {
        return 'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&q=85&w=1200';
    }
    if (str_contains($t, 'suite')) {
        return 'https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&q=85&w=1200';
    }
    if (str_contains($t, 'doble')) {
        return 'https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&q=85&w=1200';
    }
    return 'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&q=85&w=1200';
}

function borrarImagenHabitacion(?string $rutaRelativa): void
{
    if (!is_string($rutaRelativa) || $rutaRelativa === '') return;
    $ruta = realpath(__DIR__ . '/../../' . $rutaRelativa);
    $dir = realpath(__DIR__ . '/../../' . DIR_IMAGENES_HAB);
    if ($ruta !== false && $dir !== false && str_starts_with($ruta, $dir . DIRECTORY_SEPARATOR) && is_file($ruta)) {
        @unlink($ruta);
    }
}

$auth = autenticarToken($conexion, 1); // Exclusivo Admin
RoomRateSchemaMigrator::ensureOffers($conexion);

$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($metodo === 'GET') {
    $sql = "SELECT h.cod_hab, h.num_hab, h.tipo_hab, h.pre_hab, h.precio_hab, h.est_hab, h.obs_hab, h.des_hab, h.img_hab, h.car_hab,
                   h.oferta_precio, h.oferta_inicio, h.oferta_fin,
                   (SELECT COUNT(*) FROM detalle d WHERE d.cod_hab_det = h.cod_hab) AS total_reservas
            FROM habitacion h
            ORDER BY CAST(h.num_hab AS UNSIGNED) ASC";
    $res = $conexion->query($sql);
    if (!$res) {
        responderJson(false, 'Error al cargar habitaciones.', null, 500);
    }

    $habitaciones = [];
    $pos = [];
    while ($fila = $res->fetch_assoc()) {
        $precioConfig = (float) $fila['pre_hab'] > 0 ? (float) $fila['pre_hab'] : (float) $fila['precio_hab'];
        $precio = RoomRateCalculator::standardNightlyRate((string) $fila['tipo_hab'], $precioConfig);
        $ofertaPrecio = $fila['oferta_precio'] !== null ? (float) $fila['oferta_precio'] : null;
        $ofertaActiva = RoomRateCalculator::activeOfferPrice(
            $ofertaPrecio,
            $fila['oferta_inicio'],
            $fila['oferta_fin']
        );
        $comodidades = json_decode((string) $fila['car_hab'], true);
        if (!is_array($comodidades)) {
            $comodidades = [];
        }

        $habitaciones[] = [
            'cod_hab' => (int) $fila['cod_hab'],
            'num_hab' => (string) $fila['num_hab'],
            'tipo_hab' => (string) $fila['tipo_hab'],
            'categoria' => strtoupper((string) $fila['tipo_hab']),
            'capacidad_maxima' => (int) capacidad_habitacion((string) $fila['tipo_hab'])['personas'],
            'precio_base' => $precio,
            'precio_vigente' => $ofertaActiva ?? $precio,
            'oferta_precio' => $ofertaPrecio,
            'oferta_inicio' => $fila['oferta_inicio'],
            'oferta_fin' => $fila['oferta_fin'],
            'tiene_oferta' => $ofertaActiva !== null,
            'est_hab' => (string) $fila['est_hab'],
            'des_hab' => (string) ($fila['des_hab'] ?? ''),
            'car_hab' => array_values(array_filter(array_map('strval', $comodidades))),
            'imagen' => resolverUrlImagenHabitacion($fila['img_hab'], (string) $fila['tipo_hab']),
            'img_propia' => !empty($fila['img_hab']),
            'noches' => 1,
            'total_estancia' => $ofertaActiva ?? $precio,
            'total_reservas' => (int) $fila['total_reservas'],
            'ocupacion' => 'libre',
            'reservas' => [],
        ];
        $pos[(int) $fila['cod_hab']] = count($habitaciones) - 1;
    }
    $res->free();

    $ahoraBogota = (new DateTimeImmutable('now', new DateTimeZone('America/Bogota')))->format('Y-m-d H:i:s');
    $condEnCurso = AdminDashboardRepository::condicionEstanciaEnCurso('r');
    $sqlRes = "SELECT d.cod_hab_det AS cod_hab, r.cod_res, r.est_res, r.fec_ent_res, r.fec_sal_res, u.nom_usu AS huesped,
                      {$condEnCurso} AS en_curso
               FROM detalle d
               INNER JOIN reservas r ON r.cod_res = d.cod_res_det
               LEFT JOIN usuario u ON u.id_usu = r.id_usu_res
               WHERE LOWER(TRIM(r.est_res)) NOT IN ('cancelada', 'cancelado', 'finalizada')
                 AND r.fec_sal_res > ?
               ORDER BY d.cod_hab_det ASC, r.fec_ent_res ASC";
    $stmtR = $conexion->prepare($sqlRes);
    if ($stmtR) {
        $stmtR->bind_param('sss', $ahoraBogota, $ahoraBogota, $ahoraBogota);
        $stmtR->execute();
        $resR = $stmtR->get_result();
        while ($r = $resR->fetch_assoc()) {
            $idx = $pos[(int) $r['cod_hab']] ?? null;
            if ($idx === null) continue;
            $enCurso = (int) $r['en_curso'] === 1;
            $habitaciones[$idx]['reservas'][] = [
                'cod_res' => (int) $r['cod_res'],
                'estado' => (string) $r['est_res'],
                'entrada' => (string) $r['fec_ent_res'],
                'salida' => (string) $r['fec_sal_res'],
                'huesped' => (string) ($r['huesped'] ?? ''),
                'en_curso' => $enCurso,
            ];
            if ($enCurso) {
                $habitaciones[$idx]['ocupacion'] = 'en_curso';
            } elseif ($habitaciones[$idx]['ocupacion'] === 'libre') {
                $habitaciones[$idx]['ocupacion'] = 'reservada';
            }
        }
        $stmtR->close();
    }

    responderJson(true, 'Habitaciones cargadas.', ['habitaciones' => $habitaciones]);
}

if ($metodo !== 'POST') {
    responderJson(false, 'Método HTTP no permitido.', null, 405);
}

$body = leerJsonBody();
$accion = trim((string) ($body['accion'] ?? 'guardar'));

if ($accion === 'guardar') {
    $idRaw = $body['cod_hab'] ?? $body['id'] ?? null;
    $id = ($idRaw === null || $idRaw === '' || (int) $idRaw <= 0) ? null : (int) $idRaw;
    $numero = filter_var($body['num_hab'] ?? $body['numero'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 99999]]);
    $tipo = trim((string) ($body['tipo_hab'] ?? $body['tipo'] ?? ''));
    $precioNum = (int) ($body['precio_base'] ?? $body['precio'] ?? 0);
    $descripcion = trim((string) ($body['des_hab'] ?? $body['descripcion'] ?? ''));
    $estado = trim((string) ($body['est_hab'] ?? $body['estado'] ?? ''));

    if (!$numero) {
        responderJson(false, 'El número de habitación debe ser un entero entre 1 y 99999.', null, 422);
    }
    if ($tipo === '' || mb_strlen($tipo) > 50) {
        responderJson(false, 'El tipo es obligatorio y admite máximo 50 caracteres.', null, 422);
    }
    if ($precioNum < 1 || $precioNum > 99999999) {
        responderJson(false, 'El precio por noche debe ser un monto entero mayor a 0 (COP).', null, 422);
    }
    if (mb_strlen($descripcion) > 500) {
        responderJson(false, 'La descripción admite máximo 500 caracteres.', null, 422);
    }

    $ofertaRaw = trim((string) ($body['oferta_precio'] ?? ''));
    $ofertaInicio = trim((string) ($body['oferta_inicio'] ?? ''));
    $ofertaFin = trim((string) ($body['oferta_fin'] ?? ''));
    $ofertaPrecioSql = null;
    $ofertaInicioSql = null;
    $ofertaFinSql = null;

    if ($ofertaRaw !== '' && (int) $ofertaRaw > 0) {
        $ofertaNum = (int) $ofertaRaw;
        if ($ofertaNum >= $precioNum) {
            responderJson(false, 'El precio de oferta debe ser menor al precio normal de la habitación.', null, 422);
        }
        foreach ([['inicio', $ofertaInicio], ['fin', $ofertaFin]] as [$lbl, $val]) {
            if ($val === '') continue;
            $d = DateTimeImmutable::createFromFormat('!Y-m-d', $val);
            if (!$d || $d->format('Y-m-d') !== $val) {
                responderJson(false, "La fecha de {$lbl} de la oferta no es válida.", null, 422);
            }
        }
        if ($ofertaInicio !== '' && $ofertaFin !== '' && $ofertaFin < $ofertaInicio) {
            responderJson(false, 'La fecha final de la oferta no puede ser anterior a la inicial.', null, 422);
        }
        $ofertaPrecioSql = $ofertaNum . '.00';
        $ofertaInicioSql = $ofertaInicio !== '' ? $ofertaInicio : null;
        $ofertaFinSql = $ofertaFin !== '' ? $ofertaFin : null;
    }

    // Comodidades
    $rawCom = $body['car_hab'] ?? $body['comodidades'] ?? [];
    $listaRaw = is_array($rawCom) ? $rawCom : (preg_split('/\R/u', (string) $rawCom) ?: []);
    $comodidades = [];
    foreach ($listaRaw as $c) {
        $c = trim((string) $c);
        if ($c === '') continue;
        if (mb_strlen($c) > 40) {
            responderJson(false, 'Cada comodidad admite máximo 40 caracteres.', null, 422);
        }
        $comodidades[mb_strtolower($c, 'UTF-8')] = $c;
    }
    $comodidades = array_values($comodidades);
    if (count($comodidades) > 8) {
        responderJson(false, 'Puedes registrar hasta 8 comodidades.', null, 422);
    }
    $comodidadesJson = $comodidades === [] ? null : json_encode($comodidades, JSON_UNESCAPED_UNICODE);

    // Verificar duplicado de número
    $idCmp = $id ?? 0;
    $stmtDup = $conexion->prepare('SELECT cod_hab FROM habitacion WHERE num_hab = ? AND cod_hab <> ? LIMIT 1');
    $stmtDup->bind_param('ii', $numero, $idCmp);
    $stmtDup->execute();
    $stmtDup->store_result();
    if ($stmtDup->num_rows > 0) {
        $stmtDup->close();
        responderJson(false, "Ya existe una habitación con el número {$numero}.", null, 409);
    }
    $stmtDup->close();

    // Imagen actual (si edita)
    $imagenActual = null;
    $estadoActual = null;
    if ($id !== null) {
        $stmtChk = $conexion->prepare('SELECT img_hab, est_hab FROM habitacion WHERE cod_hab = ? LIMIT 1');
        $stmtChk->bind_param('i', $id);
        $stmtChk->execute();
        $rowCur = $stmtChk->get_result()->fetch_assoc();
        $stmtChk->close();
        if (!$rowCur) {
            responderJson(false, 'Habitación no encontrada.', null, 404);
        }
        $imagenActual = $rowCur['img_hab'];
        $estadoActual = $rowCur['est_hab'];
    }

    // Guardar imagen nueva si llega como base64 (desde app móvil) o archivo multipart
    $imagenNueva = null;
    $base64Raw = trim((string) ($body['imagen_base64'] ?? ''));
    if ($base64Raw !== '') {
        if (preg_match('#^data:image/(jpeg|jpg|png|webp);base64,(.+)$#i', $base64Raw, $m)) {
            $ext = strtolower($m[1]) === 'jpeg' ? 'jpg' : strtolower($m[1]);
            $bin = base64_decode($m[2], true);
            if ($bin === false || strlen($bin) > 5 * 1024 * 1024) {
                responderJson(false, 'La imagen no es válida o supera los 5 MB.', null, 422);
            }
            $dir = __DIR__ . '/../../' . DIR_IMAGENES_HAB;
            if (!is_dir($dir)) {
                @mkdir($dir, 0750, true);
            }
            $nombreArchivo = bin2hex(random_bytes(16)) . '.' . $ext;
            if (file_put_contents($dir . '/' . $nombreArchivo, $bin) === false) {
                responderJson(false, 'No se pudo guardar la imagen en el servidor.', null, 500);
            }
            $imagenNueva = DIR_IMAGENES_HAB . '/' . $nombreArchivo;
        } else {
            responderJson(false, 'Formato de imagen no permitido (usa JPG, PNG o WebP).', null, 422);
        }
    }

    $quitarImagen = !empty($body['quitar_imagen']) && ($body['quitar_imagen'] === true || $body['quitar_imagen'] === '1' || $body['quitar_imagen'] === 1);
    $imagenFinal = $imagenNueva ?? ($quitarImagen ? null : $imagenActual);

    $precioStr = $precioNum . '.00';
    $descVal = $descripcion !== '' ? $descripcion : null;
    $estadosPermitidos = ['Disponible', 'Ocupada', 'Sucia', 'Mantenimiento'];

    if ($id !== null) {
        $estadoFinal = in_array($estado, $estadosPermitidos, true) ? $estado : (string) $estadoActual;

        $stmtUp = $conexion->prepare(
            'UPDATE habitacion SET num_hab = ?, tipo_hab = ?, pre_hab = ?, est_hab = ?, des_hab = ?, img_hab = ?, car_hab = ?,
                    oferta_precio = ?, oferta_inicio = ?, oferta_fin = ? WHERE cod_hab = ?'
        );
        $stmtUp->bind_param('isssssssssi', $numero, $tipo, $precioStr, $estadoFinal, $descVal, $imagenFinal, $comodidadesJson, $ofertaPrecioSql, $ofertaInicioSql, $ofertaFinSql, $id);
        $stmtUp->execute();
        $stmtUp->close();

        if ($imagenActual !== null && $imagenActual !== $imagenFinal) {
            borrarImagenHabitacion($imagenActual);
        }

        Logger::registrarLog('INFO', 'Habitación actualizada desde app móvil', ['admin_id' => $auth['id_usu'], 'cod_hab' => $id]);
        responderJson(true, 'Habitación actualizada correctamente.', ['cod_hab' => $id]);
    } else {
        $estadoFinal = in_array($estado, $estadosPermitidos, true) ? $estado : 'Disponible';
        $stmtIns = $conexion->prepare(
            'INSERT INTO habitacion (num_hab, tipo_hab, pre_hab, est_hab, des_hab, img_hab, car_hab, oferta_precio, oferta_inicio, oferta_fin)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmtIns->bind_param('isssssssss', $numero, $tipo, $precioStr, $estadoFinal, $descVal, $imagenFinal, $comodidadesJson, $ofertaPrecioSql, $ofertaInicioSql, $ofertaFinSql);
        $stmtIns->execute();
        $nuevoId = (int) $conexion->insert_id;
        $stmtIns->close();

        Logger::registrarLog('INFO', 'Habitación creada desde app móvil', ['admin_id' => $auth['id_usu'], 'cod_hab' => $nuevoId]);
        responderJson(true, 'Habitación creada correctamente.', ['cod_hab' => $nuevoId], 201);
    }
}

if ($accion === 'eliminar') {
    $id = (int) ($body['cod_hab'] ?? $body['id'] ?? 0);
    if ($id <= 0) {
        responderJson(false, 'Habitación no válida.', null, 422);
    }
    $stmtH = $conexion->prepare('SELECT num_hab, est_hab, img_hab FROM habitacion WHERE cod_hab = ? LIMIT 1');
    $stmtH->bind_param('i', $id);
    $stmtH->execute();
    $hab = $stmtH->get_result()->fetch_assoc();
    $stmtH->close();
    if (!$hab) {
        responderJson(false, 'Habitación no encontrada.', null, 404);
    }
    if ($hab['est_hab'] === 'Ocupada') {
        responderJson(false, 'No puedes eliminar una habitación ocupada.', null, 409);
    }
    $stmtCnt = $conexion->prepare('SELECT COUNT(*) AS c FROM detalle WHERE cod_hab_det = ?');
    $stmtCnt->bind_param('i', $id);
    $stmtCnt->execute();
    $c = (int) $stmtCnt->get_result()->fetch_assoc()['c'];
    $stmtCnt->close();
    if ($c > 0) {
        responderJson(false, 'Esta habitación tiene reservas asociadas y no puede eliminarse. Cámbiala a Mantenimiento.', null, 409);
    }
    $stmtDel = $conexion->prepare('DELETE FROM habitacion WHERE cod_hab = ?');
    $stmtDel->bind_param('i', $id);
    $stmtDel->execute();
    $stmtDel->close();
    borrarImagenHabitacion($hab['img_hab'] ?? null);
    Logger::registrarLog('INFO', 'Habitación eliminada desde app móvil', ['admin_id' => $auth['id_usu'], 'cod_hab' => $id]);
    responderJson(true, 'Habitación eliminada correctamente.');
}

responderJson(false, 'Acción no válida.', null, 400);
