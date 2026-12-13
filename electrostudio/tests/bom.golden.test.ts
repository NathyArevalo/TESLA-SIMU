/**
 * Pruebas de paridad ("golden tests") contra 5 proyectos de referencia calculados con el código
 * de la Etapa 1 (tests/fixtures/bom-golden.json).
 *
 * Desde la Etapa 2b el metraje de cable/tubería, las cajas y los apagadores salen de la red de
 * tuberías del plano (cambio intencional, cubierto por tests/bom.metraje.test.ts). Todo lo demás
 * —breakers, tablero, acometida, balanceo, tomas, luminarias— debe seguir siendo IDÉNTICO.
 * Además, el resultado completo nuevo queda fijado con un snapshot para detectar cambios futuros.
 */
import { describe, expect, it } from 'vitest';
import golden from './fixtures/bom-golden.json';
import {
  SYSTEM_CONFIGS,
  computeBom,
  computePanelSchedule,
  resolvePanelWithMargin,
  sizeBranchCircuit,
  type BomCircuit,
  type BomInput,
  type BomResult,
  type StoreView,
} from '../src/core/index.ts';

type Scenario = (typeof golden.scenarios)[number];

function inputFrom(s: Scenario): BomInput {
  const i = s.input;
  return {
    circuits: i.circuits as unknown as BomCircuit[],
    nodes: i.nodes,
    switchLoops: i.switchLoops,
    conduitSegments: i.conduitSegments as BomInput['conduitSegments'],
    segmentOverrides: i.segmentOverrides as BomInput['segmentOverrides'],
    wireMarginPct: i.wireMarginPct,
    branchContext: {
      system: SYSTEM_CONFIGS[i.systemKey],
      panel: i.panel,
      plan: i.plan,
      // En el DOM simulado los selectores están vacíos: los circuitos usan 0.94 por defecto…
      ambientFactor75: 0.94,
    },
    panelKey: 'TLM1212C',
    // …y la acometida recibe NaN (equivale a factor 1.00 y FD 70 %), igual que el código legado.
    demandPct: Number.NaN,
    feederAmbientFactor75: Number.NaN,
    serviceLengthM: (i as { serviceLengthM?: number }).serviceLengthM,
    storeView: i.storeView as StoreView,
    qtyOverrides: i.qtyOverrides as Record<string, number>,
    customItems: i.customItems as BomInput['customItems'],
  };
}

const allItems = <T extends { id: string }>(r: { categories: { items: T[] }[] }) => r.categories.flatMap((c) => c.items);

/** Partidas cuyo criterio NO cambió respecto a la Etapa 1 (el dado Main ahora es opcional y la caja térmica ahora deja ≥30% de reserva). */
const UNCHANGED_IDS = /^(brk_(?!main$)|gnd_rod$|cepo_58$|toma_120$|placa_toma$|toma_gfci$|toma_240$|lum_18w$|box_rec$|cuerpo_t1$|cinta_33$|custom_)/;

describe.each(golden.scenarios.map((s) => [s.name, s] as const))('Paridad con la Etapa 1: %s', (_name, s) => {
  const result = computeBom(inputFrom(s));
  const resultNoMargin = computeBom({ ...inputFrom(s), panelSparePct: 0 });
  const exp = s.expected;

  it('salidas contadas, puntos y circuitos', () => {
    expect(result.counts).toEqual(exp.counts);
    expect(result.totalPoints).toBe(exp.totalPoints);
  });

  it('tablero (con ≥30% de reserva por defecto y paridad exacta en panelSparePct: 0) y acometida', () => {
    const resolved = resolvePanelWithMargin('TLM1212C', exp.spacesNeeded);
    expect(result.panelKey).toBe(resolved.panelKey);
    expect(result.panelUpgraded).toBe(resolved.upgraded);
    expect(result.spacesNeeded).toBe(exp.spacesNeeded);
    expect(result.spareSpaces).toBeGreaterThan(0);
    // Sin margen de reserva reproduce exactamente el modelo de la Etapa 1
    expect(resultNoMargin.panelKey).toBe(exp.panelKey);
    expect(resultNoMargin.panelUpgraded).toBe(exp.panelUpgraded);

    expect(result.feeder.feederAwg).toBe(exp.feeder.feederAwg);
    expect(result.feeder.gndAwg).toBe(exp.feeder.gndAwg);
    expect(result.feeder.mainBreaker).toBe(exp.feeder.mainBreaker);
    expect(result.feeder.iAlim).toBeCloseTo(exp.feeder.iAlim, 9);
  });

  it('breakers, tablero, tomas, luminarias y accesorios sin cambio de criterio', () => {
    const got = allItems(result).filter((it) => UNCHANGED_IDS.test(it.id));
    const want = allItems(exp).filter((it) => UNCHANGED_IDS.test(it.id));
    expect(got.map((it) => it.id)).toEqual(want.map((it) => it.id));
    got.forEach((it, j) => {
      const w = want[j];
      expect({ id: it.id, desc: it.desc, qty: it.qty }).toEqual({ id: w.id, desc: w.desc, qty: w.qty });
      expect(it.pu).toBeCloseTo(w.pu, 9);
    });
  });

  it('cuadro de balanceo: espacios y corrientes por barra', () => {
    const i = s.input;
    const system = SYSTEM_CONFIGS[i.systemKey];
    const ctx = { system, panel: i.panel, plan: i.plan, ambientFactor75: 0.94, energized: false };
    const schedule = computePanelSchedule(i.circuits as unknown as BomCircuit[], {
      panelSpaces: 12,
      system,
      size: (c) => sizeBranchCircuit(c, ctx),
    });
    const sch = exp.schedule;
    expect(schedule.totalVA).toBeCloseTo(sch.totalVA, 9);
    for (const k of ['wA', 'wB', 'wC', 'iBusA', 'iBusB', 'iBusC'] as const) expect(schedule[k]).toBeCloseTo(sch[k], 9);
    expect(schedule.rows.map((r) => r.spaces)).toEqual(sch.rows.map((r) => r.spaces));
  });

  it('resultado completo nuevo (snapshot)', () => {
    expect(summarize(result)).toMatchSnapshot();
  });
});

/** Resumen legible del BOM para el snapshot: cantidades por partida y totales al centavo. */
function summarize(r: BomResult) {
  return {
    totales: {
      freund: r.totalFreund.toFixed(2),
      vidri: r.totalVidri.toFixed(2),
      mixta: r.totalMix.toFixed(2),
      cableM: r.totalWireMeters,
      tuberiaM: r.totalConduitMeters.toFixed(2),
      cajas: r.totalBoxes,
    },
    partidas: Object.fromEntries(allItems(r).map((it) => [it.id, it.qty])),
    cajasDeRegistro: r.junctionBoxes.map((b) => `${b.nodeId}:${b.type}:${b.volumeIn3.toFixed(2)}`),
    avisos: r.warnings,
  };
}
