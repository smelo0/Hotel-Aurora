import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Web Hotel Aurora - E2E y Usabilidad', () => {
  test('página de inicio pública carga correctamente y pasa auditoría crítica WCAG', async ({ page }, testInfo) => {
    const response = await page.goto('/interfaz_usu.php');
    expect(response?.status()).toBe(200);
    await expect(page.locator('body')).toBeVisible();

    const axeResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();

    await testInfo.attach('axe-web-landing.json', {
      body: JSON.stringify(axeResults.violations, null, 2),
      contentType: 'application/json',
    });

    const critical = axeResults.violations.filter((v) => v.impact === 'critical');
    expect(critical, `Violaciones críticas de accesibilidad: ${JSON.stringify(critical)}`).toEqual([]);
  });

  test('flujo de login huésped (fallido y exitoso) y auditoría en panel de usuario', async ({ page }, testInfo) => {
    await page.goto('/interfaz/loggins/index_usu.php');
    await expect(page.getByRole('heading', { name: 'Sea bienvenido' })).toBeVisible();

    // 1. Intento fallido
    await page.locator('#correo_login').fill('cliente.test@hotel.com');
    await page.locator('#password_login').fill('ClaveEquivocada999');
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page.locator('.error-msg')).toContainText('Correo o contraseña incorrectos');

    // 2. Inicio de sesión exitoso (redirige al portal principal interfaz_usu.php)
    await page.locator('#correo_login').fill('cliente.test@hotel.com');
    await page.locator('#password_login').fill('AuroraClient2026!');
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();

    await page.waitForURL(/\/interfaz_usu\.php/);
    await expect(page.locator('#logoutButton')).toBeVisible();
    await expect(page.getByText(/Hola,\s*Cliente Pruebas/i)).toBeVisible();

    // Verificar también el panel dedicado de historial de reservas con la sesión activa
    await page.goto('/interfaz/usuario/index_usua.php');
    await expect(page.getByRole('heading', { name: /Bienvenido a tu panel/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Tus reservas' })).toBeVisible();

    // 3. Auditoría de accesibilidad + captura visual
    const axePanel = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();

    await testInfo.attach('axe-web-panel-usuario.json', {
      body: JSON.stringify(axePanel.violations, null, 2),
      contentType: 'application/json',
    });

    const screenshot = await page.screenshot({ fullPage: true });
    await testInfo.attach('web-panel-usuario.png', {
      body: screenshot,
      contentType: 'image/png',
    });

    const critical = axePanel.violations.filter((v) => v.impact === 'critical');
    expect(critical).toEqual([]);
  });
});
