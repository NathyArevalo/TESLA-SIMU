/**
 * Cómputo métrico de materiales (BOM) y su valorización Freund / Vidrí.
 * Función pura: recibe el proyecto y devuelve la lista completa con totales; no toca la pantalla.
 *
 * El metraje de cable y tubería sale de la red de tuberías del plano (network.ts): las mismas
 * troncales, ramales y bajadas con rayitas que se ven en el Paso 4. Ya no hay cantidades fijas
 * inventadas (antes: 40 m de viajeros, 20 m de #12 rojo, 12 m de tubería de 1", mínimos de compra).
 */
import { sizeBranchCircuit, type BranchCircuit, type BranchContext, type BranchResult } from '../nec/branch.ts';
import { sizeFeeder, type FeederResult } from '../nec/feeder.ts';
import { computePanelSchedule, type PanelSchedule } from '../nec/panel.ts';
import { PANEL_SPECS, type Awg } from '../nec/tables.ts';
import {
  MATERIALS,
  bigWireEntry,
  breakerEntry,
  breakerKey,
  mainBreakerEntry,
  panelEntry,
  REF_PRICE_TAG,
  type BigWireRole,
  type CatalogEntry,
  type MaterialId,
  type StoreView,
} from './catalog.ts';
import {
  NETWORK_RULES,
  TRADE_ORDER,
  buildConduitNetwork,
  parseSwitchLabel,
  type ConduitSegment,
  type ManualSegmentInput,
  type NetworkDevice,
  type NetworkNode,
  type NetworkRules,
  type NetworkSwitchLoop,
  type SegmentOverride,
  type WireRun,
} from './network.ts';

/** Criterios y cantidades fijas que quedan (todas con nombre para ajustarlas con criterio de obra). */
export const BOM_RULES = {
  /** Capacidad de cajas (NEC Tabla 314.16(A)): octogonal 4" × 1-1/2" */
  octagonalBoxIn3: 15.5,
  /** Cuadrada 4×4" × 2-1/8" (la de "uso pesado" del catálogo) */
  squareBoxIn3: 30.3,
  /** Volumen por conductor (NEC Tabla 314.16(B)) */
  conductorVolumeIn3: { '14': 2.0, '12': 2.25, '10': 2.5, '8': 3.0, '6': 5.0 } as Readonly<Record<string, number>>,
  /** Calibres mayores a #6 no tienen valor en la tabla: se usa este y se avisa */
  bigConductorVolumeIn3: 5.0,
  /** Una luminaria a menos de esta distancia de una caja de registro se monta en esa misma caja */
  boxMergeRadiusM: 0.3,
  /** Una abrazadera cada 1.5 m de tecnoducto visto */
  clampSpacingM: 1.5,
  /** Tornillos por abrazadera omega (dos agujeros) */
  screwsPerClamp: 2,
  /** Conductor #6 del electrodo de tierra (m) */
  groundElectrodeWireM: 6,
  tapeRolls: 2,
  /** Reserva sobre los empalmes estimados (%) */
  spliceReservePct: 10,
  /** Margen mínimo de espacios libres de reserva en la caja térmica (%) además de los circuitos instalados */
  panelSparePct: 30,
  /** Si el plano tiene luminarias pero ningún apagador dibujado, se estiman (y se avisa) */
  switchesWithoutLoops: { singleMin: 4, singlePerFixture: 0.6, threeWay: 2, double: 2 },
  /** Recorrido horizontal supuesto de cada bajada a un apagador estimado (m) */
  estimatedSwitchRunM: 2.0,
} as const;

export interface BomDevice extends NetworkDevice {
  name?: string;
}

export interface BomCircuit extends BranchCircuit {
  id: string;
  name?: string;
  nodeId?: string;
  subDevices?: readonly BomDevice[];
}

export type BomSegment = ManualSegmentInput;

export interface BomCustomItem {
  id: string;
  skuKey: string;
  item: string;
  desc: string;
  brand: string;
  skuF: string;
  skuV: string;
  unit: string;
  qty: number;
  puF: number;
  puV: number;
}

export interface BomInput {
  circuits: readonly BomCircuit[];
  /** Cajas de registro del plano (árbol desde el S.E.P.) */
  nodes: readonly NetworkNode[];
  /** Lazos de apagadores: del interruptor (sx, sz) a la luminaria (tx, tz) */
  switchLoops: readonly NetworkSwitchLoop[];
  /** Tramos del plano; solo se usan los trazados a mano (los demás se recalculan) */
  conduitSegments: readonly (BomSegment | null | undefined)[];
  /** Rayitas editadas a mano por tramo (planConfig.segmentWireOverrides) */
  segmentOverrides?: Readonly<Record<string, SegmentOverride | undefined>>;
  networkRules?: Partial<NetworkRules>;
  /** Margen de desperdicio de cable (%) */
  wireMarginPct?: number;
  /** Contexto del plano para dimensionar circuitos (sin fallas: el presupuesto ignora la simulación) */
  branchContext: Pick<BranchContext, 'system' | 'panel' | 'plan' | 'ambientFactor75' | 'maxVoltageDropPct'>;
  /** Tablero elegido en el cuadro de balanceo (se amplía si no alcanza con el margen de reserva) */
  panelKey: string;
  /** Margen mínimo de espacios libres de reserva en la caja térmica (%; por defecto 30%) */
  panelSparePct?: number;
  /** ¿La caja térmica lleva dado térmico principal (Main)? En El Salvador casi todas las casas van con zapatas directas (false). */
  hasMainBreaker?: boolean;
  /** Capacidad manual del dado térmico principal (A), o null/undefined para usar el calculado por demanda NEC */
  mainBreakerAmpsOverride?: number | null;
  demandPct: number;
  /** Factor de temperatura 75 °C para la acometida */
  feederAmbientFactor75: number;
  serviceLengthM?: number;
  storeView: StoreView;
  qtyOverrides?: Readonly<Record<string, number>>;
  /** Precios propios del usuario por clave de precio (ver BomItem.priceKey) */
  priceOverrides?: Readonly<Record<string, { priceF?: number; priceV?: number } | undefined>>;
  customItems?: readonly BomCustomItem[];
}

export interface BomItem {
  id: string;
  skuKey: string;
  item: string;
  desc: string;
  brand: string;
  skuF: string;
  skuV: string;
  unit: string;
  qty: number;
  puF: number;
  puV: number;
  /** Precio unitario según la ferretería activa */
  pu: number;
  /** Clave con la que se guarda un precio propio (el tablero y el main incluyen su modelo) */
  priceKey: string;
  /** El usuario fijó su propio precio para este artículo */
  userPrice: boolean;
  /** Precio referencial del catálogo, sin código verificado ni precio propio */
  refPrice: boolean;
}

export interface BomCategory {
  name: string;
  items: BomItem[];
  subtotal: number;
}

export interface BomCounts {
  lights: number;
  outlets: number;
  switches: number;
  p240: number;
  circuits: number;
}

export interface JunctionBoxReport {
  nodeId: string;
  /** Volumen ocupado por conductores (in³, NEC 314.16) */
  volumeIn3: number;
  type: 'octagonal' | 'square';
  /** Supera incluso la caja cuadrada 4×4" × 2-1/8" */
  overfull: boolean;
}

export interface BomBreakdown {
  junctionOctagonal: number;
  junctionSquare: number;
  fixtureBoxes: number;
  octBoxes: number;
  squareBoxes: number;
  handyBoxes: number;
  duplexOutlets: number;
  gfciOutlets: number;
  weatherproofOutlets: number;
  outlets240: number;
  ceilingFixtures: number;
  singleMechanisms: number;
  threeWayMechanisms: number;
  switchBoxes: number;
  plates: { m1: number; m2: number; m3: number };
  switchesEstimated: boolean;
  loadDevices: number;
  /** Metros de tubería por diámetro */
  conduitByTrade: Record<string, number>;
}

export interface BomResult {
  categories: BomCategory[];
  grandTotal: number;
  totalFreund: number;
  totalVidri: number;
  totalMix: number;
  totalPoints: number;
  totalBoxes: number;
  totalWireMeters: number;
  totalConduitMeters: number;
  counts: BomCounts;
  breakdown: BomBreakdown;
  junctionBoxes: JunctionBoxReport[];
  segments: ConduitSegment[];
  warnings: string[];
  /** Partidas con precio referencial que el usuario aún no confirmó */
  refPriceItems: number;
  feeder: FeederResult;
  panelKey: string;
  hasMainBreaker: boolean;
  effectiveMainBreaker: number;
  panelUpgraded: boolean;
  spacesNeeded: number;
  minSpacesWithMargin: number;
  spareSpaces: number;
  schedule: PanelSchedule<BomCircuit>;
}

export interface ResolvedPanel {
  panelKey: string;
  spacesNeeded: number;
  minSpacesWithMargin: number;
  totalSpaces: number;
  spareSpaces: number;
  sparePctActual: number;
  upgraded: boolean;
}

/**
 * Garantiza que la caja térmica tenga al menos `sparePct` % de espacios adicionales libres
 * sobre los polos ocupados por los circuitos instalados (por defecto +30 %), evitando tableros saturados.
 * Si el usuario ya eligió un modelo más grande, conserva su selección.
 */
export function resolvePanelWithMargin(
  requestedKey: string,
  spacesNeeded: number,
  sparePct: number = BOM_RULES.panelSparePct,
): ResolvedPanel {
  const baseKey = PANEL_SPECS[requestedKey] ? requestedKey : 'TLM1212C';
  const safePct = Math.max(0, Number.isFinite(sparePct) ? sparePct : BOM_RULES.panelSparePct);
  const minSpacesWithMargin = spacesNeeded > 0 ? Math.ceil(spacesNeeded * (1 + safePct / 100)) : 0;
  const target = Math.max(spacesNeeded, minSpacesWithMargin);
  let panelKey = baseKey;
  let upgraded = false;
  if (target > PANEL_SPECS[panelKey].spaces) {
    const sorted = Object.keys(PANEL_SPECS).sort((a, b) => PANEL_SPECS[a].spaces - PANEL_SPECS[b].spaces);
    const bigger = sorted.find((k) => PANEL_SPECS[k].spaces >= target) ?? sorted[sorted.length - 1]!;
    if (bigger && PANEL_SPECS[bigger].spaces > PANEL_SPECS[panelKey].spaces) {
      panelKey = bigger;
      upgraded = true;
    }
  }
  const totalSpaces = PANEL_SPECS[panelKey].spaces;
  const spareSpaces = Math.max(0, totalSpaces - spacesNeeded);
  const sparePctActual = spacesNeeded > 0 ? Math.round((spareSpaces / spacesNeeded) * 100) : 100;
  return { panelKey, spacesNeeded, minSpacesWithMargin, totalSpaces, spareSpaces, sparePctActual, upgraded };
}

export const BOM_CATEGORY_NAMES = [
  'Cajas de Registro y Paso',
  'Mecanismos y Dispositivos',
  'Conductores THHN / THWN-2',
  'Canalizaciones Conduit',
  'Centro de Carga y Protecciones',
  'Empalmes 3M Scotchlok y Consumibles',
] as const;

/** Precio unitario según la ferretería: Freund, Vidrí o el menor de ambos (compra mixta). */
export function unitPrice(priceF: number, priceV: number, view: StoreView): number {
  if (view === 'vidri') return priceV;
  if (view === 'compare') return Math.min(priceF, priceV);
  return priceF;
}

/** Tipo de una etiqueta de apagador: con algún 3 vías → 'threeWay'; con dos o más sencillos → 'double'. */
export function classifySwitch(label: string | undefined): 'threeWay' | 'double' | 'single' {
  const p = parseSwitchLabel(label);
  if (p.threeWays > 0) return 'threeWay';
  return p.singles >= 2 ? 'double' : 'single';
}

/** Volumen que ocupan los conductores dentro de una caja (NEC 314.16(B)). Las tierras cuentan como una sola. */
export function junctionBoxFill(runs: readonly WireRun[]): number {
  const vol = (awg: Awg) => BOM_RULES.conductorVolumeIn3[awg] ?? BOM_RULES.bigConductorVolumeIn3;
  let total = 0;
  let largestGround = 0;
  for (const w of runs) {
    if (w.role === 'ground') largestGround = Math.max(largestGround, vol(w.awg));
    else total += vol(w.awg) * w.count;
  }
  return total + largestGround;
}

const isWeatherproof = (name: string) => name.includes('exterior') || name.includes('wp') || name.includes('intemperie');
const isCeiling = (t: string | undefined) => t === 'lamp' || t === 'fan';

const CONDUIT_ITEM: Record<string, MaterialId> = {
  '1/2"': 'tec_12',
  '3/4"': 'tec_34',
  '1"': 'tec_1',
  '1-1/4"': 'tec_114',
  '1-1/2"': 'tec_112',
  '2"': 'tec_2',
};

export function computeBom(input: BomInput): BomResult {
  const B = BOM_RULES;
  const overrides = input.qtyOverrides ?? {};
  const view = input.storeView;
  const warnings: string[] = [];

  const prices = input.priceOverrides ?? {};
  const makeItem = (
    id: string,
    e: CatalogEntry | (Omit<CatalogEntry, 'unit'> & { unit: string }),
    defaultQty: number,
    priceKey: string = id,
  ): BomItem => {
    const raw = Object.prototype.hasOwnProperty.call(overrides, id) ? overrides[id] : defaultQty;
    const own = prices[priceKey];
    const ownF = own?.priceF != null && Number.isFinite(own.priceF) ? own.priceF : null;
    const ownV = own?.priceV != null && Number.isFinite(own.priceV) ? own.priceV : null;
    const puF = ownF ?? e.priceF;
    const puV = ownV ?? e.priceV;
    const userPrice = ownF != null || ownV != null;
    return {
      id,
      skuKey: e.skuKey,
      item: e.item,
      desc: e.desc,
      brand: e.brand,
      skuF: String(e.skuF),
      skuV: String(e.skuV),
      unit: e.unit,
      qty: Math.max(0, raw),
      puF,
      puV,
      pu: unitPrice(puF, puV, view),
      priceKey,
      userPrice,
      refPrice: e.brand.includes(REF_PRICE_TAG) && !(ownF != null && ownV != null),
    };
  };
  const mat = (id: MaterialId, qty: number) => makeItem(id, MATERIALS[id], qty);
  const nonZero = (items: BomItem[]) => items.filter((it) => it.qty > 0);

  // ---------------------------------------------------------------- Dimensionamiento (sin fallas simuladas)
  const ctx: BranchContext = { ...input.branchContext, globalFault: 'none', energized: false };
  const sized = new Map<BomCircuit, BranchResult>();
  for (const c of input.circuits) sized.set(c, sizeBranchCircuit({ ...c, fault: 'none' }, ctx));
  const sizeOf = (c: BomCircuit) => sized.get(c) ?? sizeBranchCircuit({ ...c, fault: 'none' }, ctx);

  // ---------------------------------------------------------------- Red de tuberías (la misma que dibuja el plano)
  const networkRules = { ...NETWORK_RULES, ...input.networkRules };
  const network = buildConduitNetwork({
    panel: input.branchContext.panel,
    nodes: input.nodes,
    circuits: input.circuits,
    switchLoops: input.switchLoops,
    plan: input.branchContext.plan,
    size: sizeOf,
    manualSegments: input.conduitSegments,
    overrides: input.segmentOverrides,
    rules: networkRules,
  });

  // ---------------------------------------------------------------- 1. Salidas y mecanismos
  let handyBoxes = 0;
  let duplexOutlets = 0, gfciOutlets = 0, weatherproofOutlets = 0, outlets240 = 0, ceilingFixtures = 0, loadDevices = 0;
  const fixturePoints: { x: number; z: number }[] = [];

  for (const c of input.circuits) {
    for (const d of [c, ...(c.subDevices ?? [])] as BomDevice[]) {
      loadDevices++;
      const type = d.iconType || c.iconType;
      const name = (d.name || c.name || '').toLowerCase();
      if (type === 'outlet120') {
        duplexOutlets++; handyBoxes++;
      } else if (type === 'gfci') {
        if (isWeatherproof(name)) weatherproofOutlets++;
        else gfciOutlets++;
        handyBoxes++;
      } else if (type === 'outlet240' || type === 'heater') {
        outlets240++; handyBoxes++;
      } else if (isCeiling(type)) {
        ceilingFixtures++;
        fixturePoints.push({ x: d.x, z: d.z });
      }
    }
  }

  // Apagadores: cada lazo dibujado es una caja; su etiqueta dice cuántos mecanismos lleva
  let singleMechanisms = 0, threeWayMechanisms = 0, switchBoxes = 0, chassis = 0;
  const plates = { m1: 0, m2: 0, m3: 0 };
  let switchesEstimated = false;
  if (input.switchLoops.length > 0) {
    for (const sw of input.switchLoops) {
      const p = parseSwitchLabel(sw.label);
      singleMechanisms += p.singles;
      threeWayMechanisms += p.threeWays;
      switchBoxes++;
      let left = Math.max(1, p.mechanisms);
      chassis += Math.ceil(left / 3);
      while (left > 0) {
        const take = Math.min(3, left);
        plates[`m${take}` as 'm1' | 'm2' | 'm3']++;
        left -= take;
      }
    }
  } else if (ceilingFixtures > 0) {
    const W = B.switchesWithoutLoops;
    const singles = Math.max(W.singleMin, Math.ceil(ceilingFixtures * W.singlePerFixture));
    singleMechanisms = singles + W.double * 2;
    threeWayMechanisms = W.threeWay;
    switchBoxes = singles + W.threeWay + W.double;
    chassis = switchBoxes;
    plates.m1 = singles + W.threeWay;
    plates.m2 = W.double;
    switchesEstimated = true;
    warnings.push(
      `El plano tiene ${ceilingFixtures} luminarias pero ningún apagador dibujado: se estimaron ${switchBoxes} cajas de apagador. Dibuja los lazos S / S3 para presupuestarlos exactos.`,
    );
  }
  handyBoxes += switchBoxes;
  const totalPoints = loadDevices + switchBoxes;

  // ---------------------------------------------------------------- 2. Cajas de registro (relleno NEC 314.16) y cajas de luminaria
  const junctionBoxes: JunctionBoxReport[] = input.nodes.map((n) => {
    const volumeIn3 = junctionBoxFill(network.nodeConductors.get(n.id) ?? []);
    return {
      nodeId: n.id,
      volumeIn3,
      type: volumeIn3 <= B.octagonalBoxIn3 ? 'octagonal' : 'square',
      overfull: volumeIn3 > B.squareBoxIn3,
    };
  });
  const junctionOctagonal = junctionBoxes.filter((b) => b.type === 'octagonal').length;
  const junctionSquare = junctionBoxes.length - junctionOctagonal;
  const fixtureBoxes = fixturePoints.filter(
    (f) => !input.nodes.some((n) => Math.hypot(n.x - f.x, n.z - f.z) <= B.boxMergeRadiusM),
  ).length;
  const octBoxes = junctionOctagonal + fixtureBoxes;
  const squareBoxes = junctionSquare;
  const totalBoxes = octBoxes + squareBoxes + handyBoxes;
  const overfull = junctionBoxes.filter((b) => b.overfull);
  if (overfull.length) {
    warnings.push(
      `${overfull.length} caja(s) de registro superan ${B.squareBoxIn3} in³ con la distribución dibujada (NEC 314.16): ` +
        overfull.map((b) => `${b.nodeId} (${b.volumeIn3.toFixed(1)} in³)`).join(', ') +
        '. Usa una caja más grande o reparte los circuitos en otra caja.',
    );
  }

  // ---------------------------------------------------------------- 3. Metraje de conductores y tubería (desde la red)
  const margin = 1 + (input.wireMarginPct ?? 15) / 100;
  const w = { w14_r: 0, w14_b: 0, w14_a: 0, w12_n: 0, w12_r: 0, w12_b: 0, w12_v: 0, w10_n: 0, w10_r: 0, w10_b: 0, w10_v: 0 };
  const bigWires: Record<string, Record<BigWireRole, number>> = {};
  const addBig = (awg: string, role: BigWireRole, m: number) => {
    bigWires[awg] ??= { hot: 0, neu: 0, gnd: 0 };
    bigWires[awg][role] += m;
  };
  const addGround = (awg: Awg, m: number) => {
    if (awg === '14' || awg === '12') w.w12_v += m; // no hay #14 verde en el catálogo: se usa #12
    else if (awg === '10') w.w10_v += m;
    else addBig(awg, 'gnd', m);
  };
  const addWire = (run: WireRun, m: number) => {
    const { awg, role } = run;
    if (role === 'ground') return addGround(awg, m);
    if (awg === '14') {
      if (role === 'neutral') w.w14_b += m;
      else if (role === 'traveler') w.w14_a += m;
      else w.w14_r += m;
    } else if (awg === '12') {
      if (role === 'neutral') w.w12_b += m;
      else if (role === 'phase' && run.color !== 'red') w.w12_n += m;
      else w.w12_r += m;
    } else if (awg === '10') {
      if (role === 'neutral') w.w10_b += m;
      else if (role === 'phase' && run.color !== 'red') w.w10_n += m;
      else w.w10_r += m;
    } else {
      addBig(awg, role === 'neutral' ? 'neu' : 'hot', m);
    }
  };

  const conduitByTrade: Record<string, number> = {};
  const conduitEnds: Record<string, number> = {};
  let totalConduitMeters = 0;
  const addConduit = (trade: string, m: number) => {
    const t = TRADE_ORDER.includes(trade) ? trade : '1/2"';
    conduitByTrade[t] = (conduitByTrade[t] ?? 0) + m;
    conduitEnds[t] = (conduitEnds[t] ?? 0) + 2; // un conector en cada extremo del tramo
    totalConduitMeters += m;
  };

  for (const seg of network.segments) {
    const len = (seg.length2D || 0) + (seg.dropsM || 0);
    if (len <= 0) continue;
    addConduit(seg.conduitTrade, len);
    for (const run of seg.wires) addWire(run, len * margin * run.count);
  }

  // Apagadores estimados (sin lazos dibujados): también se presupuesta su bajada
  if (switchesEstimated) {
    const W = B.switchesWithoutLoops;
    const ceilingH = input.branchContext.plan.wallHeightM || 2.8;
    const switchH = input.branchContext.plan.switchHeightM || 1.2;
    const leg = B.estimatedSwitchRunM + Math.abs(ceilingH - switchH);
    const singleBoxes = switchBoxes - W.threeWay - W.double;
    // sencillo: alimentación + retorno · doble: alimentación + 2 retornos · 3 vías: común + 2 viajeros · todos con tierra
    w.w14_r += leg * margin * (singleBoxes * 2 + W.double * 3 + W.threeWay);
    w.w14_a += leg * margin * (W.threeWay * 2);
    if (networkRules.groundToSwitches) w.w12_v += leg * margin * switchBoxes;
    for (let k = 0; k < switchBoxes; k++) addConduit('1/2"', leg);
  }

  // ---------------------------------------------------------------- 4. Tablero (con margen ≥30% de reserva), balanceo y acometida
  const system = input.branchContext.system;
  const spacesNeeded = input.circuits.reduce((s, c) => s + Math.min(3, sizeOf(c).poles || 1), 0);
  const resolvedPanel = resolvePanelWithMargin(input.panelKey, spacesNeeded, input.panelSparePct ?? B.panelSparePct);
  const panelKey = resolvedPanel.panelKey;
  const panelUpgraded = resolvedPanel.upgraded;
  if (networkRules.groundMode === 'all_12' && input.circuits.some((c) => sizeOf(c).breakerAmps > 20)) {
    warnings.push(
      'Tierra #12 AWG en toda la red: los circuitos de más de 20 A (secadora, estufa, calentador) llevan la tierra que pide la Tabla 250.122 del NEC (#10 AWG o mayor), no #12.',
    );
  }
  const schedule = computePanelSchedule(input.circuits, { panelSpaces: PANEL_SPECS[panelKey].spaces, system, size: sizeOf });
  const buses = system.phases === 3 ? [schedule.iBusA, schedule.iBusB, schedule.iBusC] : [schedule.iBusA, schedule.iBusB];
  const feeder = sizeFeeder({
    iMax: Math.max(...buses, 0.01),
    iMin: Math.min(...buses),
    totalVA: schedule.totalVA,
    demandPct: input.demandPct,
    ambientFactor75: input.feederAmbientFactor75,
    system,
  });

  // Acometida: conductores del alimentador y su tubería a lo largo del recorrido indicado
  const serviceLen = Math.max(0, Number(input.serviceLengthM ?? 12) || 0);
  const serviceHots = system.phases === 3 ? 3 : system.phases === 2 ? 2 : 1;
  if (serviceLen > 0) {
    addBig(feeder.feederAwg, 'hot', serviceLen * serviceHots);
    addBig(feeder.feederAwg, 'neu', serviceLen);
    addGround(feeder.gndAwg, serviceLen);
    addConduit(feeder.conduitSize, serviceLen);
  }

  // ---------------------------------------------------------------- 5. Partidas
  const bigWireRows: BomItem[] = [];
  for (const awg of Object.keys(bigWires)) {
    for (const role of ['hot', 'neu', 'gnd'] as const) {
      const m = bigWires[awg][role];
      if (m > 0) bigWireRows.push(makeItem(`wbig_${awg}_${role}`, bigWireEntry(awg, role), Math.ceil(m)));
    }
  }

  const wireItems = nonZero([
    mat('w14_r', Math.ceil(w.w14_r)),
    mat('w14_b', Math.ceil(w.w14_b)),
    mat('w14_a', Math.ceil(w.w14_a)),
    mat('w12_n', Math.ceil(w.w12_n)),
    mat('w12_r', Math.ceil(w.w12_r)),
    mat('w12_b', Math.ceil(w.w12_b)),
    mat('w12_v', Math.ceil(w.w12_v)),
    mat('w10_n', Math.ceil(w.w10_n)),
    mat('w10_r', Math.ceil(w.w10_r)),
    mat('w10_b', Math.ceil(w.w10_b)),
    mat('w10_v', Math.ceil(w.w10_v)),
    ...bigWireRows,
    mat('w6_v', B.groundElectrodeWireM),
  ]);
  const totalWireMeters = wireItems.reduce((s, r) => s + r.qty, 0);

  const reserve = 1 + B.spliceReservePct / 100;
  const splicesYellow = Math.ceil(
    (input.nodes.length * 3 + ceilingFixtures * 2 + (singleMechanisms + threeWayMechanisms) * 2) * reserve,
  );
  const splicesRed = Math.ceil(
    (squareBoxes * 5 + (duplexOutlets + gfciOutlets + weatherproofOutlets) * 2 + input.circuits.length * 3) * reserve,
  );

  const boxItems = nonZero([
    mat('box_oct', octBoxes),
    mat('tapa_oct', junctionOctagonal), // las cajas de luminaria las tapa la propia luminaria
    mat('box_sq', squareBoxes),
    mat('tapa_sq', squareBoxes),
    mat('box_rec', handyBoxes),
  ]);

  const deviceItems = nonZero([
    mat('toma_120', duplexOutlets),
    mat('placa_toma', duplexOutlets + gfciOutlets + weatherproofOutlets),
    mat('toma_gfci', gfciOutlets + weatherproofOutlets),
    mat('toma_240', outlets240),
    mat('lum_18w', ceilingFixtures),
    mat('sw_1v', singleMechanisms),
    mat('sw_3v', threeWayMechanisms),
    mat('chasis_m', chassis),
    mat('placa_m1', plates.m1),
    mat('placa_m2', plates.m2),
    mat('placa_m3', plates.m3),
  ]);

  const q = (trade: string) => Math.ceil(conduitByTrade[trade] ?? 0);
  const endsOf = (trades: string[]) => trades.reduce((s, t) => s + (conduitEnds[t] ?? 0), 0);
  const clamps12 = Math.ceil(q('1/2"') / B.clampSpacingM);
  const clamps34 = Math.ceil(q('3/4"') / B.clampSpacingM);
  const conduitItems = nonZero([
    ...TRADE_ORDER.map((t) => mat(CONDUIT_ITEM[t], q(t))),
    mat('con_12', endsOf(['1/2"'])),
    mat('con_34', endsOf(['3/4"'])),
    mat('con_1', endsOf(['1"', '1-1/4"', '1-1/2"', '2"'])),
    mat('abraz_12', clamps12),
    mat('abraz_34', clamps34),
    mat('cuerpo_t1', serviceLen > 0 ? 1 : 0),
  ]);

  const panelNote = panelUpgraded
    ? ` — ampliado con margen de reserva (+${resolvedPanel.sparePctActual}%): se requieren ${spacesNeeded} espacios + ${resolvedPanel.spareSpaces} libres`
    : ` — ${spacesNeeded} ocupados + ${resolvedPanel.spareSpaces} espacios libres (+${resolvedPanel.sparePctActual}% reserva)`;
  const breakerCounts: Record<string, { poles: number; amps: number; qty: number }> = {};
  for (const c of input.circuits) {
    const eng = sizeOf(c);
    const key = breakerKey(eng.poles, eng.breakerAmps);
    breakerCounts[key] ??= { poles: Math.min(3, eng.poles), amps: eng.breakerAmps, qty: 0 };
    breakerCounts[key].qty++;
  }
  const breakerItems = Object.entries(breakerCounts)
    .sort(([, a], [, b]) => a.poles - b.poles || a.amps - b.amps)
    .map(([key, b]) => makeItem(`brk_${key}`, breakerEntry(b.poles, b.amps), b.qty));
  const hasMainBreaker = input.hasMainBreaker ?? false;
  const effectiveMainBreaker =
    input.mainBreakerAmpsOverride != null && Number.isFinite(input.mainBreakerAmpsOverride) && input.mainBreakerAmpsOverride > 0
      ? Math.round(input.mainBreakerAmpsOverride)
      : feeder.mainBreaker;
  const panelItems = nonZero([
    makeItem('sep_panel', panelEntry(panelKey, panelNote), 1, `panel_${panelKey}`),
    ...(hasMainBreaker
      ? [makeItem('brk_main', mainBreakerEntry(system.phases, effectiveMainBreaker), 1, `brk_main_${system.phases}P${effectiveMainBreaker}`)]
      : []),
    ...breakerItems,
    mat('ypc_con', serviceLen > 0 ? serviceHots + 1 : 0), // un conector por conductor de acometida (fases + neutro)
    mat('gnd_rod', 1),
    mat('cepo_58', 1),
  ]);

  const consumableItems = nonZero([
    mat('sc_red', splicesRed),
    mat('sc_yel', splicesYellow),
    mat('cinta_33', B.tapeRolls),
    mat('torn_gol', totalBoxes * 2),
    mat('torn_p8', (clamps12 + clamps34) * B.screwsPerClamp),
    ...(input.customItems ?? []).map((ci) =>
      makeItem(ci.id, { ...ci, priceF: Number(ci.puF) || 0, priceV: Number(ci.puV) || 0 }, Number(ci.qty) || 0),
    ),
  ]);

  const lists = [boxItems, deviceItems, wireItems, conduitItems, panelItems, consumableItems];
  const categories: BomCategory[] = lists.map((items, i) => ({
    name: BOM_CATEGORY_NAMES[i],
    items,
    subtotal: items.reduce((s, it) => s + it.qty * it.pu, 0),
  }));

  const refPriceItems = categories.reduce((n, c) => n + c.items.filter((it) => it.refPrice && it.qty > 0).length, 0);

  let grandTotal = 0, totalFreund = 0, totalVidri = 0, totalMix = 0;
  for (const cat of categories) {
    grandTotal += cat.subtotal;
    for (const it of cat.items) {
      totalFreund += it.qty * it.puF;
      totalVidri += it.qty * it.puV;
      totalMix += it.qty * Math.min(it.puF, it.puV);
    }
  }

  return {
    categories,
    grandTotal,
    totalFreund,
    totalVidri,
    totalMix,
    totalPoints,
    totalBoxes,
    totalWireMeters,
    totalConduitMeters,
    counts: {
      lights: ceilingFixtures,
      outlets: duplexOutlets + gfciOutlets + weatherproofOutlets,
      switches: switchBoxes,
      p240: outlets240,
      circuits: input.circuits.length,
    },
    breakdown: {
      junctionOctagonal,
      junctionSquare,
      fixtureBoxes,
      octBoxes,
      squareBoxes,
      handyBoxes,
      duplexOutlets,
      gfciOutlets,
      weatherproofOutlets,
      outlets240,
      ceilingFixtures,
      singleMechanisms,
      threeWayMechanisms,
      switchBoxes,
      plates,
      switchesEstimated,
      loadDevices,
      conduitByTrade,
    },
    junctionBoxes,
    segments: network.segments,
    warnings,
    refPriceItems,
    feeder,
    panelKey,
    hasMainBreaker,
    effectiveMainBreaker,
    panelUpgraded,
    spacesNeeded,
    minSpacesWithMargin: resolvedPanel.minSpacesWithMargin,
    spareSpaces: resolvedPanel.spareSpaces,
    schedule,
  };
}
