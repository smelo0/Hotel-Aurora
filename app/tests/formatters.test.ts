import { describe, expect, it } from 'vitest';
import { addDaysToISO, formatCOP, formatDateSpanish } from '../src/utils/formatters';

describe('formatters', () => {
  it('formatea valores en pesos colombianos (COP)', () => {
    const formatted = formatCOP(150000);
    expect(formatted).toContain('150.000');
  });

  it('suma días correctamente sobre una fecha ISO', () => {
    expect(addDaysToISO('2026-10-30', 3)).toBe('2026-11-02');
    expect(addDaysToISO('2026-10-10', -2)).toBe('2026-10-08');
  });

  it('formatea fechas en español o devuelve vacío si no hay fecha', () => {
    expect(formatDateSpanish('')).toBe('');
    const formatted = formatDateSpanish('2026-10-15 15:00:00');
    expect(formatted).toContain('2026');
    expect(formatted).toContain('15');
  });
});
