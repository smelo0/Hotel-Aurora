import { expect, test } from '@playwright/test';

const WEB_BASE = process.env.WEB_BASE_URL || 'http://127.0.0.1:8000';

test.describe('API Móvil (/api/mobile)', () => {
  test('rechaza credenciales inválidas con HTTP 401', async ({ request }) => {
    const res = await request.post(`${WEB_BASE}/api/mobile/auth_login.php`, {
      data: {
        corr_usu: 'cliente.test@hotel.com',
        psw_usu: 'ClaveIncorrecta123!',
      },
    });

    expect(res.status()).toBe(401);
    const json = await res.json();
    expect(json.ok).toBe(false);
  });

  test('autentica cliente de prueba y devuelve token válido', async ({ request }) => {
    const res = await request.post(`${WEB_BASE}/api/mobile/auth_login.php`, {
      data: {
        corr_usu: 'cliente.test@hotel.com',
        psw_usu: 'AuroraClient2026!',
      },
    });

    expect(res.status()).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.data.token).toBeTruthy();
    expect(json.data.usuario.cod_rol_usu).toBe(6);
  });

  test('consulta habitaciones disponibles para rango futuro', async ({ request }) => {
    const hoy = new Date();
    const entrada = new Date(hoy.getTime() + 10 * 86400_000).toISOString().slice(0, 10);
    const salida = new Date(hoy.getTime() + 12 * 86400_000).toISOString().slice(0, 10);

    const res = await request.get(
      `${WEB_BASE}/api/mobile/habitaciones_disponibles.php?fec_ent=${entrada}&fec_sal=${salida}`
    );

    expect(res.status()).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(Array.isArray(json.data.habitaciones)).toBe(true);
  });
});
