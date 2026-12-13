import { describe, expect, it } from 'vitest';
import { SETTINGS_STORAGE_KEY, createUserSettings, memoryStorage } from '../src/state/index.ts';

describe('Ajustes del usuario (todos los proyectos)', () => {
  it('recuerda empresa y tarifas, pero no los datos del cliente ni de la obra', () => {
    const s = createUserSettings(memoryStorage());
    expect(s.rememberQuoteField('companyName', 'Instalaciones Acevedo')).toBe(true);
    expect(s.rememberQuoteField('laborOutlet', 14)).toBe(true);
    expect(s.rememberQuoteField('ivaOn', false)).toBe(true);
    expect(s.rememberQuoteField('clientName', 'Juan')).toBe(false);
    expect(s.rememberQuoteField('serviceLengthM', 20)).toBe(false);
    expect(s.quoteDefaults()).toEqual({ companyName: 'Instalaciones Acevedo', laborOutlet: 14, ivaOn: false });
  });

  it('rechaza tarifas inválidas', () => {
    const s = createUserSettings(memoryStorage());
    expect(s.rememberQuoteField('laborLight', -3)).toBe(false);
    expect(s.rememberQuoteField('laborLight', 'doce')).toBe(false);
    expect(s.quoteDefaults()).toEqual({});
  });

  it('se conserva al volver a abrir la herramienta', () => {
    const storage = memoryStorage();
    createUserSettings(storage).rememberQuoteField('laborPanel', 90);
    expect(createUserSettings(storage).quoteDefaults().laborPanel).toBe(90);
    expect(storage.getItem(SETTINGS_STORAGE_KEY)).toContain('laborPanel');
  });

  it('numera las cotizaciones por año: COT-2026-0001, 0002… y reinicia en enero', () => {
    const storage = memoryStorage();
    const s = createUserSettings(storage);
    expect(s.nextQuoteNumber(new Date(2026, 10, 28))).toBe('COT-2026-0001');
    expect(s.nextQuoteNumber(new Date(2026, 11, 1))).toBe('COT-2026-0002');
    expect(createUserSettings(storage).nextQuoteNumber(new Date(2026, 11, 2))).toBe('COT-2026-0003');
    expect(s.nextQuoteNumber(new Date(2027, 0, 3))).toBe('COT-2027-0001');
  });

  it('datos guardados dañados no rompen la herramienta', () => {
    const storage = memoryStorage();
    storage.setItem(SETTINGS_STORAGE_KEY, '{"version":9}');
    expect(createUserSettings(storage).quoteDefaults()).toEqual({});
  });
});
