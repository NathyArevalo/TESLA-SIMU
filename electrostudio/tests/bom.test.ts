import { describe, expect, it } from 'vitest';
import {
  BOM_RULES,
  MATERIALS,
  SYSTEM_CONFIGS,
  breakerEntry,
  classifySwitch,
  computeBom,
  unitPrice,
  type BomCircuit,
  type BomInput,
} from '../src/core/index.ts';

function baseInput(circuits: BomCircuit[], extra: Partial<BomInput> = {}): BomInput {
  return {
    circuits,
    nodes: [],
    switchLoops: [{ label: 'S', sx: 1, sz: 1, tx: 3, tz: 2 }],
    conduitSegments: [],
    wireMarginPct: 15,
    branchContext: {
      system: SYSTEM_CONFIGS['120/240-2'],
      panel: { x: 0, z: 0 },
      plan: { wallHeightM: 2.8, panelHeightM: 1.65, outletHeightM: 0.4 },
      ambientFactor75: 0.94,
    },
    panelKey: 'TLM1212C',
    demandPct: 70,
    feederAmbientFactor75: 0.94,
    serviceLengthM: 12,
    storeView: 'freund',
    ...extra,
  };
}

const lamp: BomCircuit = { id: 'C-1', name: 'Luces', iconType: 'lamp', phase: 'A', watts: 600, pf: 0.95, continuous: true, x: 3, z: 2, mountY: 2.75 };
const outlets: BomCircuit = { id: 'C-2', name: 'Tomas', iconType: 'outlet120', phase: 'B', watts: 1500, pf: 0.9, continuous: false, x: 4, z: 1, mountY: 0.4 };
const heater: BomCircuit = { id: 'C-3', name: 'Calentador', iconType: 'heater', phase: 'A-B', watts: 4500, pf: 1, continuous: true, x: 2, z: 3, mountY: 1.5 };
const range: BomCircuit = { id: 'C-4', name: 'Estufa', iconType: 'outlet240', phase: 'A-B', watts: 6500, pf: 0.99, continuous: true, x: 5, z: 2, mountY: 0.65 };

const find = (r: ReturnType<typeof computeBom>, id: string) => r.categories.flatMap((c) => c.items).find((it) => it.id === id);

describe('Cómputo de materiales (BOM)', () => {
  it('cuenta salidas: luminarias, tomas e interruptores', () => {
    const r = computeBom(baseInput([lamp, { ...outlets, subDevices: [{ iconType: 'outlet120', x: 5, z: 1 }, { iconType: 'outlet120', x: 6, z: 1 }] }]));
    expect(r.counts.lights).toBe(1);
    expect(r.counts.outlets).toBe(3);
    expect(r.counts.switches).toBe(1);
    expect(find(r, 'toma_120')?.qty).toBe(3);
  });

  it('GFCI de exterior se cuenta como intemperie (WP)', () => {
    const r = computeBom(baseInput([{ ...outlets, iconType: 'gfci', name: 'Toma exterior patio' }]));
    expect(r.breakdown.weatherproofOutlets).toBe(1);
    expect(r.breakdown.gfciOutlets).toBe(0);
  });

  it('no inventa mecanismos que el plano no tiene', () => {
    const r = computeBom(baseInput([lamp]));
    expect(find(r, 'toma_120')).toBeUndefined();
    expect(find(r, 'toma_gfci')).toBeUndefined();
    expect(find(r, 'toma_240')).toBeUndefined();
  });

  it('breakers según el cálculo NEC de cada circuito', () => {
    const r = computeBom(baseInput([lamp, outlets, heater, range]));
    expect(find(r, 'brk_2P30')?.qty).toBe(1); // calentador
    expect(find(r, 'brk_2P40')?.qty).toBe(1); // estufa
    expect(find(r, 'brk_2P40')?.brand).toContain('precio ref.');
  });

  it('el calentador 240 V no lleva neutro; la estufa sí', () => {
    const soloCalentador = computeBom(baseInput([heater]));
    expect(find(soloCalentador, 'w10_b')).toBeUndefined();
    const conEstufa = computeBom(baseInput([range]));
    expect(find(conEstufa, 'wbig_8_neu')?.qty).toBeGreaterThan(0);
  });

  it('amplía el tablero dejando ≥30% de margen de reserva para que no quede saturado (y permite panelSparePct: 0)', () => {
    const many: BomCircuit[] = Array.from({ length: 7 }, (_, k) => ({ ...range, id: `C-${k}` })); // 14 polos
    const r = computeBom(baseInput(many));
    expect(r.spacesNeeded).toBe(14);
    expect(r.panelUpgraded).toBe(true);
    // 14 polos × 1.30 = 18.2 → mínimo 19 espacios → sube a SQD20 (20 espacios: 14 ocupados + 6 libres)
    expect(r.panelKey).toBe('SQD20');
    expect(r.spareSpaces).toBe(6);
    expect(find(r, 'sep_panel')?.desc).toContain('se requieren 14 espacios');

    // Con panelSparePct: 0 recupera el ajuste exacto sin margen (TLM1612C de 16 espacios)
    const rSinMargen = computeBom(baseInput(many, { panelSparePct: 0 }));
    expect(rSinMargen.panelKey).toBe('TLM1612C');
  });

  it('el presupuesto ignora las fallas simuladas (la falla "caída de tensión" no suma 60 m de cable)', () => {
    const normal = computeBom(baseInput([lamp, outlets]));
    const conFalla = computeBom(baseInput([{ ...lamp, fault: 'vdrop' }, outlets]));
    expect(conFalla.totalWireMeters).toBe(normal.totalWireMeters);
    expect(conFalla.grandTotal).toBeCloseTo(normal.grandTotal, 9);
  });

  it('acometida: largo editable en el presupuesto', () => {
    const corta = computeBom(baseInput([lamp, outlets, range], { serviceLengthM: 5 }));
    const larga = computeBom(baseInput([lamp, outlets, range], { serviceLengthM: 25 }));
    expect(larga.totalWireMeters - corta.totalWireMeters).toBe(20 * 4); // 2 fases + neutro + tierra
  });

  it('cantidades editadas a mano y materiales agregados', () => {
    const r = computeBom(
      baseInput([lamp], {
        qtyOverrides: { box_oct: 10 },
        customItems: [{ id: 'custom_1', skuKey: 'toma_120', item: '6.6', desc: 'Reflector LED 50W', brand: 'Agregado Manual', skuF: '0', skuV: '0', unit: 'Pza', qty: 2, puF: 15, puV: 14 }],
      }),
    );
    expect(find(r, 'box_oct')?.qty).toBe(10);
    expect(find(r, 'custom_1')?.qty).toBe(2);
    const consumibles = r.categories[5].items;
    expect(consumibles[consumibles.length - 1].desc).toBe('Reflector LED 50W');
  });

  it('precio según ferretería: Freund, Vidrí o el menor (compra mixta)', () => {
    expect(unitPrice(10, 8, 'freund')).toBe(10);
    expect(unitPrice(10, 8, 'vidri')).toBe(8);
    expect(unitPrice(10, 8, 'compare')).toBe(8);
    const f = computeBom(baseInput([lamp, outlets], { storeView: 'freund' }));
    const m = computeBom(baseInput([lamp, outlets], { storeView: 'compare' }));
    expect(m.grandTotal).toBeLessThanOrEqual(f.grandTotal);
    expect(m.grandTotal).toBeCloseTo(m.totalMix, 9);
  });

  it('los subtotales suman el total', () => {
    const r = computeBom(baseInput([lamp, outlets, heater, range]));
    const sum = r.categories.reduce((s, c) => s + c.subtotal, 0);
    expect(r.grandTotal).toBeCloseTo(sum, 9);
    expect(r.categories).toHaveLength(6);
  });
});

describe('Catálogo', () => {
  it('cada artículo tiene precio en ambas ferreterías', () => {
    for (const [id, e] of Object.entries(MATERIALS)) {
      expect(e.priceF, id).toBeGreaterThan(0);
      expect(e.priceV, id).toBeGreaterThan(0);
    }
  });

  it('breakers con código verificado vs. precio referencial', () => {
    expect(breakerEntry(1, 20).skuF).toBe('8075030');
    expect(breakerEntry(2, 50).skuF).toBe('—');
    expect(breakerEntry(2, 50).desc).toContain('THQL2150');
  });

  it('clasifica las etiquetas de apagadores del plano', () => {
    expect(classifySwitch('S3')).toBe('threeWay');
    expect(classifySwitch('SS')).toBe('double');
    expect(classifySwitch('S')).toBe('single');
    expect(classifySwitch(undefined)).toBe('single');
  });

  it('ya no hay cantidades fijas de cable ni tubería; las que quedan tienen nombre', () => {
    expect('travelerWireM' in BOM_RULES).toBe(false);
    expect('minRedWire12M' in BOM_RULES).toBe(false);
    expect('serviceConduitM' in BOM_RULES).toBe(false);
    expect(BOM_RULES.groundElectrodeWireM).toBe(6);
  });
});
