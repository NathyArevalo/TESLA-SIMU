import { describe, expect, it } from 'vitest';
import { computeQuote, IVA_SV, QUOTE_DEFAULTS } from '../src/core/index.ts';

describe('Presupuesto al cliente', () => {
  const counts = { lights: 2, outlets: 3, switches: 1, p240: 0 };
  const rates = { laborLight: 10, laborOutlet: 10, laborSwitch: 5, laborPanel: 0, contingencyPct: 5, profitPct: 10, ivaOn: true };

  it('suma mano de obra por salida y omite líneas en cero', () => {
    const r = computeQuote(100, counts, rates);
    expect(r.labor).toBe(2 * 10 + 3 * 10 + 1 * 5);
    expect(r.laborLines.map((l) => l.qty)).toEqual([2, 3, 1]); // sin 240V ni tablero
  });

  it('imprevistos sobre subtotal, utilidad sobre (subtotal + imprevistos), IVA 13 % al final', () => {
    const r = computeQuote(100, counts, rates);
    const subtotal = 155;
    const contingency = subtotal * 0.05;
    const profit = (subtotal + contingency) * 0.1;
    const base = subtotal + contingency + profit;
    expect(r.subtotal).toBe(subtotal);
    expect(r.contingency).toBeCloseTo(contingency, 10);
    expect(r.profit).toBeCloseTo(profit, 10);
    expect(r.iva).toBeCloseTo(base * IVA_SV, 10);
    expect(r.total).toBeCloseTo(base * 1.13, 10);
  });

  it('sin IVA cuando se desactiva', () => {
    const r = computeQuote(100, counts, { ...rates, ivaOn: false });
    expect(r.iva).toBe(0);
    expect(r.total).toBeCloseTo(r.base, 10);
  });

  it('el markup reparte imprevistos y utilidad: partidas × markup = base', () => {
    const r = computeQuote(250, counts, rates);
    expect((r.materials + r.labor) * r.markup).toBeCloseTo(r.base, 10);
  });

  it('valores inválidos o negativos se tratan como cero', () => {
    const r = computeQuote(-50, counts, { laborLight: -3 as number, laborOutlet: Number.NaN, laborSwitch: 0, laborPanel: 0 });
    expect(r.materials).toBe(0);
    expect(r.labor).toBe(0);
  });

  it('valores por defecto razonables para El Salvador', () => {
    expect(QUOTE_DEFAULTS.ivaOn).toBe(true);
    expect(IVA_SV).toBe(0.13);
  });
});
