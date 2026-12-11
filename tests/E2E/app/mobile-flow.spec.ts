import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('App Móvil (Emulación Pixel 7 / PWA) - E2E y Usabilidad', () => {
  test('pantalla de login móvil no tiene desbordamiento horizontal y pasa chequeo WCAG crítico', async ({ page }, testInfo) => {
    await page.goto('/login');
    await expect(page.getByPlaceholder('gerente@hotel.com o tu correo')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ingresar a mi cuenta' })).toBeVisible();

    // Verificar responsive (que nada se salga del ancho de la pantalla móvil)
    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasHorizontalOverflow).toBe(false);

    const axeResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();

    await testInfo.attach('axe-app-login.json', {
      body: JSON.stringify(axeResults.violations, null, 2),
      contentType: 'application/json',
    });

    const critical = axeResults.violations.filter((v) => v.impact === 'critical');
    expect(critical).toEqual([]);
  });

  test('login de cliente en App y carga de habitaciones disponibles', async ({ page }, testInfo) => {
    await page.goto('/login');

    await page.getByPlaceholder('gerente@hotel.com o tu correo').fill('cliente.test@hotel.com');
    await page.getByPlaceholder('••••••••').fill('AuroraClient2026!');
    await page.getByRole('button', { name: 'Ingresar a mi cuenta' }).click();

    await page.waitForURL(/\/cliente\/reservar/);
    await expect(page.locator('body')).toContainText(/Sencilla|Doble|Suite|Reservar/i);

    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasHorizontalOverflow).toBe(false);

    const screenshot = await page.screenshot({ fullPage: true });
    await testInfo.attach('app-cliente-reservar-mobile.png', {
      body: screenshot,
      contentType: 'image/png',
    });

    const axeResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();

    await testInfo.attach('axe-app-reservar.json', {
      body: JSON.stringify(axeResults.violations, null, 2),
      contentType: 'application/json',
    });

    const critical = axeResults.violations.filter((v) => v.impact === 'critical');
    expect(critical).toEqual([]);
  });

  test('manifiesto PWA se genera y responde correctamente', async ({ request }) => {
    const res = await request.get('/manifest.webmanifest');
    expect(res.status()).toBe(200);
    const manifest = await res.json();
    expect(manifest.short_name).toBe('Hotel Aurora');
    expect(manifest.display).toBe('standalone');
  });
});
