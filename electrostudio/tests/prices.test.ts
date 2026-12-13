import { describe, expect, it } from 'vitest';
import { SYSTEM_CONFIGS, computeBom, type BomCircuit, type BomInput } from '../src/core/index.ts';
import { PRICE_STORAGE_KEY, createPriceBook, memoryStorage } from '../src/state/index.ts';

describe('Lista de precios propia', () => {
  it('guarda, combina Freund/Vidrí y sobrevive a recargar la página', () => {
    const storage = memoryStorage();
    const book = createPriceBook(storage);
    book.set('box_oct', 'freund', 1.2);
    book.set('box_oct', 'vidri', 0.95);
    expect(book.all().box_oct).toMatchObject({ priceF: 1.2, priceV: 0.95 });

    const reloaded = createPriceBook(storage); // como al volver a abrir la herramienta
    expect(reloaded.all().box_oct).toMatchObject({ priceF: 1.2, priceV: 0.95 });
    expect(reloaded.count()).toBe(1);
  });

  it('borrar un precio vuelve al del catálogo; reset sin clave borra toda la lista', () => {
    const storage = memoryStorage();
    const book = createPriceBook(storage);
    book.set('box_oct', 'freund', 1.2);
    book.set('tec_12', 'vidri', 0.5);
    book.set('box_oct', 'freund', null);
    expect(book.all().box_oct).toBeUndefined();
    book.reset();
    expect(book.count()).toBe(0);
    expect(storage.getItem(PRICE_STORAGE_KEY)).toBeNull();
  });

  it('ignora valores inválidos y datos guardados dañados', () => {
    const storage = memoryStorage();
    storage.setItem(PRICE_STORAGE_KEY, '{ esto no es json');
    const book = createPriceBook(storage);
    expect(book.count()).toBe(0);
    book.set('box_oct', 'freund', -5);
    book.set('box_oct', 'vidri', Number.NaN);
    expect(book.count()).toBe(0);
  });

  it('exportar e importar la lista (para pasarla a otra PC)', () => {
    const a = createPriceBook(memoryStorage());
    a.set('brk_2P40', 'freund', 21.5);
    const b = createPriceBook(memoryStorage());
    expect(b.importJson(a.exportJson())).toEqual({ ok: true, count: 1 });
    expect(b.all().brk_2P40.priceF).toBe(21.5);
    expect(b.importJson('{"hola":1}').ok).toBe(false);
  });
});

describe('Precios propios en el BOM', () => {
  const lamp: BomCircuit = { id: 'C-1', iconType: 'lamp', phase: 'A', watts: 300, pf: 1, continuous: true, x: 4, z: 3, mountY: 2.75, nodeId: 'J-1' };
  const range: BomCircuit = { id: 'C-2', iconType: 'outlet240', phase: 'A-B', watts: 6500, pf: 0.99, continuous: true, x: 6, z: 3, mountY: 0.65, nodeId: 'J-1' };
  const input = (extra: Partial<BomInput> = {}): BomInput => ({
    circuits: [lamp, range],
    nodes: [{ id: 'J-1', x: 4, z: 0 }],
    switchLoops: [{ label: 'S', sx: 2, sz: 3, tx: 4, tz: 3 }],
    conduitSegments: [],
    wireMarginPct: 15,
    branchContext: { system: SYSTEM_CONFIGS['120/240-2'], panel: { x: 0, z: 0 }, plan: { wallHeightM: 2.8 }, ambientFactor75: 0.94 },
    panelKey: 'TLM1212C',
    demandPct: 70,
    feederAmbientFactor75: 0.94,
    serviceLengthM: 12,
    storeView: 'freund',
    ...extra,
  });
  const item = (r: ReturnType<typeof computeBom>, id: string) => r.categories.flatMap((c) => c.items).find((it) => it.id === id)!;

  it('el precio propio reemplaza al del catálogo y cambia el total', () => {
    const base = computeBom(input());
    const own = computeBom(input({ priceOverrides: { box_oct: { priceF: 2.0 } } }));
    const qty = item(own, 'box_oct').qty;
    expect(item(own, 'box_oct').puF).toBe(2.0);
    expect(item(own, 'box_oct').userPrice).toBe(true);
    expect(own.grandTotal - base.grandTotal).toBeCloseTo(qty * (2.0 - item(base, 'box_oct').puF), 9);
  });

  it('el precio del tablero se guarda por modelo (no pasa de un tablero de 12 a uno de 16 espacios)', () => {
    const own = { panel_TLM1212C: { priceF: 95 } };
    expect(item(computeBom(input({ priceOverrides: own })), 'sep_panel').puF).toBe(95);
    expect(item(computeBom(input({ priceOverrides: own, panelKey: 'TLM1612C' })), 'sep_panel').puF).toBe(115);
  });

  it('cuenta los precios referenciales que faltan confirmar', () => {
    const base = computeBom(input());
    const ref = base.categories.flatMap((c) => c.items).filter((it) => it.refPrice);
    expect(base.refPriceItems).toBe(ref.length);
    expect(ref.length).toBeGreaterThan(0); // p. ej. el breaker 2P 40 A de la estufa y el breaker principal
    const confirmed = Object.fromEntries(ref.map((it) => [it.priceKey, { priceF: it.puF, priceV: it.puV }]));
    expect(computeBom(input({ priceOverrides: confirmed })).refPriceItems).toBe(0);
  });
});
