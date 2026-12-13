/**
 * Red de tuberías del plano: troncales (S.E.P. → cajas de registro), ramales (caja → cada salida)
 * y bajadas a apagadores, con los conductores ("rayitas") que lleva cada tramo.
 *
 * Es la ÚNICA fuente del dibujo de rayitas (Paso 4) y del metraje del BOM (Paso 5):
 * lo que se ve en el plano es lo que se presupuesta.
 *
 * La geometría (identificadores, largos con factor de curvatura, bajantes) es la misma que usaba
 * el dibujo original; lo nuevo es el conteo de conductores:
 *  - Las troncales llevan TODOS los circuitos que pasan por ellas (también los de cajas más adelante),
 *    cada uno con su calibre, sin topes.
 *  - Práctica de obra: TODO circuito (luces, tomas, 240 V) sale del tablero y llega a las cajas de
 *    registro en #10 como mínimo (o más grueso si el cálculo lo pide: estufa, secadora…).
 *  - Bajadas de la caja a cada salida: luminarias y apagadores en #14, tomas en #12 (3 × #12: negro,
 *    blanco y verde); más gruesas si el breaker lo exige (NEC 240.4(D)). El breaker siempre protege
 *    al conductor más delgado del circuito, que es el de la bajada.
 *  - Ramal a luminaria: fase + neutro (el retorno va por la bajada al apagador).
 *  - Bajada a apagador según la etiqueta: S, SS, S3, "S3 S"… con viajeros para 3 vías.
 *  - Tierra: solo donde hay tomas y equipos de 240 V; un conductor por tubería (NEC 250.122(C)); si las
 *    fases van más gruesas que lo mínimo, la tierra sube igual (NEC 250.122(B)).
 *  Las reglas de obra se cambian en NETWORK_RULES.
 */
import { CONDUIT_FILL_40, TABLE_310_16, type Awg } from '../nec/tables.ts';
import { busesOf } from '../nec/panel.ts';
import type { BranchResult } from '../nec/branch.ts';

export type WireRole = 'phase' | 'return' | 'traveler' | 'neutral' | 'ground';
export type WireColor = 'black' | 'red';

/** Grupo de conductores iguales dentro de un tramo. */
export interface WireRun {
  awg: Awg;
  role: WireRole;
  count: number;
  /** Color de la fase en #12 y #10 (en #14 todo activo es rojo, como en el catálogo) */
  color?: WireColor;
  circuitId?: string;
}

export interface NetworkNode {
  id: string;
  x: number;
  z: number;
  parentNode?: string | null;
  conduitTrade?: string;
}

export interface NetworkDevice {
  x: number;
  z: number;
  iconType?: string;
  mountY?: number;
  nodeId?: string;
}

export interface NetworkCircuit extends NetworkDevice {
  id: string;
  phase: string;
  subDevices?: readonly NetworkDevice[];
}

export interface NetworkSwitchLoop {
  label?: string;
  sx: number;
  sz: number;
  tx: number;
  tz: number;
}

/** Tramo trazado a mano (Paso 3, herramienta "Tubería A → B"). */
export interface ManualSegmentInput {
  id?: string;
  isManual?: boolean;
  x1?: number;
  z1?: number;
  x2?: number;
  z2?: number;
  length2D?: number;
  dropsM?: number;
  phases?: number;
  returns?: number;
  travelers?: number;
  neutrals?: number;
  grounds?: number;
  awg?: string;
  conduitTrade?: string;
  [extra: string]: unknown;
}

export type WireCounts = { phases: number; returns: number; travelers: number; neutrals: number; grounds: number };
export type SegmentOverride = Partial<WireCounts> & { awg?: string };

export interface ConduitSegment extends WireCounts {
  id: string;
  kind: 'trunk' | 'branch' | 'switch' | 'manual' | string;
  isManual: boolean;
  circuitId?: string | null;
  fromId: string;
  toId: string;
  fromLabel: string;
  toLabel: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  archSign: number;
  /** Largo en planta (m) con factor de curvatura */
  length2D: number;
  /** Bajantes / subidas verticales (m) */
  dropsM: number;
  totalWires: number;
  /** Calibre mayor del tramo */
  awg: string;
  /** Calibres presentes, p. ej. "14/12/10" (lo muestra el plano) */
  awgLabel: string;
  conduitTrade: string;
  /** Diámetro mínimo por relleno al 40 % (NEC Cap. 9) */
  requiredTrade: string;
  /** Relleno de la tubería elegida (%) */
  fillPct: number;
  wires: WireRun[];
  /** El usuario editó las rayitas de este tramo */
  overridden: boolean;
}

export type GroundMode = 'sv_12' | 'nec_upsize' | 'all_12' | 'all_10';

/** Criterios simplificados que guarda el proyecto desde los selectores de la interfaz. */
export interface InstallRulesInput {
  trunkMinAwg?: '10' | '12' | 'nec' | null;
  outletDropAwg?: '12' | '10' | 'nec' | null;
  lightingDropAwg?: '14' | '12' | 'nec' | null;
  groundMode?: GroundMode;
  groundToLighting?: boolean;
  groundToSwitches?: boolean;
}

/** Criterios de cálculo (editables con criterio de obra). */
export interface NetworkRules {
  /** NEC 250.122(C): un solo conductor de tierra por tubería, del calibre mayor que se necesite */
  oneGroundPerRaceway: boolean;
  /** Tierra hasta los apagadores (NEC 404.9(B) la pide; en la práctica de obra no se lleva) */
  groundToSwitches: boolean;
  /** Tierra hasta las luminarias */
  groundToLighting: boolean;
  /** Criterio de calibre para la tierra física (sv_12 = #12 en tomas 120V y #10+ en ≥30A) */
  groundMode: GroundMode;
  /** Calibre mínimo de TODOS los circuitos desde el tablero hasta las cajas de registro (null = el calculado) */
  trunkMinAwg: Awg | null;
  /** Calibre de la bajada de la caja de registro a cada toma: fase y neutro (null = el calculado) */
  outletDropAwg: Awg | null;
  /** Calibre de la bajada de la caja a cada luminaria y a los apagadores (null = el calculado) */
  lightingDropAwg: Awg | null;
  /** Factores de curvatura del recorrido (los mismos del dibujo original) */
  trunkFactor: number;
  branchFactor: number;
  switchFactor: number;
  /** Tramos más cortos que esto no se dibujan (la salida está en la misma caja) */
  minTrunkM: number;
  minBranchM: number;
}

/** Reglas por defecto = práctica de obra El Salvador: #10 a cajas, bajadas #14 a luces y #12 a tomas, tierra #12 en tomas (#10+ en fuerza ≥30A). */
export const NETWORK_RULES: Readonly<NetworkRules> = {
  oneGroundPerRaceway: true,
  groundToSwitches: false,
  groundToLighting: false,
  groundMode: 'sv_12',
  trunkMinAwg: '10',
  outletDropAwg: '12',
  lightingDropAwg: '14',
  trunkFactor: 1.03,
  branchFactor: 1.04,
  switchFactor: 1.05,
  minTrunkM: 0.05,
  minBranchM: 0.08,
};

/** Convierte la configuración de criterios de la interfaz en reglas parciales del motor de red. */
export function toNetworkRules(r?: InstallRulesInput | null): Partial<NetworkRules> {
  if (!r) return {};
  const out: Partial<NetworkRules> = {};
  if (r.trunkMinAwg !== undefined) out.trunkMinAwg = r.trunkMinAwg === 'nec' || r.trunkMinAwg === null ? null : r.trunkMinAwg;
  if (r.outletDropAwg !== undefined) out.outletDropAwg = r.outletDropAwg === 'nec' || r.outletDropAwg === null ? null : r.outletDropAwg;
  if (r.lightingDropAwg !== undefined) out.lightingDropAwg = r.lightingDropAwg === 'nec' || r.lightingDropAwg === null ? null : r.lightingDropAwg;
  if (r.groundMode !== undefined) out.groundMode = r.groundMode;
  if (r.groundToLighting !== undefined) out.groundToLighting = !!r.groundToLighting;
  if (r.groundToSwitches !== undefined) out.groundToSwitches = !!r.groundToSwitches;
  return out;
}

export interface NetworkInput<C extends NetworkCircuit = NetworkCircuit> {
  panel: { x: number; z: number };
  nodes: readonly NetworkNode[];
  circuits: readonly C[];
  switchLoops: readonly NetworkSwitchLoop[];
  plan: { wallHeightM?: number; switchHeightM?: number; outletHeightM?: number; panelHeightM?: number };
  /** Dimensionamiento NEC de cada circuito (calibre, polos, breaker, tubería) */
  size: (c: C) => BranchResult;
  manualSegments?: readonly (ManualSegmentInput | null | undefined)[];
  overrides?: Readonly<Record<string, SegmentOverride | undefined>>;
  rules?: Partial<NetworkRules>;
}

// ------------------------------------------------------------------ utilidades NEC

const AWG_ORDER = TABLE_310_16.map((r) => r.awg);
const awgIndex = (awg: string) => {
  const i = AWG_ORDER.indexOf(awg as Awg);
  return i < 0 ? 1 : i;
};
const thicker = (a: Awg, b: Awg): Awg => (awgIndex(a) >= awgIndex(b) ? a : b);
const toAwg = (v: string | undefined, fallback: Awg): Awg => (AWG_ORDER.includes(v as Awg) ? (v as Awg) : fallback);

/** Conductor de tierra de equipos según el breaker (NEC Tabla 250.122, cobre). */
export function egcForBreaker(amps: number): Awg {
  if (amps <= 15) return '14';
  if (amps <= 20) return '12';
  if (amps <= 60) return '10';
  if (amps <= 100) return '8';
  if (amps <= 200) return '6';
  return '4';
}

export const TRADE_ORDER = CONDUIT_FILL_40.map((c) => c.trade);
const tradeIndex = (t: string | undefined) => {
  const i = TRADE_ORDER.indexOf(t ?? '');
  return i < 0 ? 0 : i;
};
export const largerTrade = (a: string, b: string) => (tradeIndex(a) >= tradeIndex(b) ? a : b);

/** Área total de los conductores (THHN, mm²) y diámetro mínimo al 40 % de relleno. */
export function conduitFill(wires: readonly WireRun[]): { areaMm2: number; requiredTrade: string } {
  const areaMm2 = wires.reduce((s, w) => s + w.count * (TABLE_310_16[awgIndex(w.awg)]?.areaTHHN ?? 8.58), 0);
  const fit = CONDUIT_FILL_40.find((c) => c.area40 >= areaMm2) ?? CONDUIT_FILL_40[CONDUIT_FILL_40.length - 1];
  return { areaMm2, requiredTrade: fit.trade };
}

/** Desglose de una etiqueta de apagadores ("S", "SS", "S3", "S S SF", "S3 S"…) en mecanismos. */
export function parseSwitchLabel(label: string | undefined): { singles: number; threeWays: number; mechanisms: number } {
  const tokens = (label || 'S').toUpperCase().split(/[\s,+/]+/).filter(Boolean);
  let singles = 0, threeWays = 0;
  for (const t of tokens.length ? tokens : ['S']) {
    if (t.includes('3') || t.includes('SC') || t.includes('4')) threeWays++;
    else if (t === 'SS' || t.includes('2')) singles += 2;
    else singles++;
  }
  return { singles, threeWays, mechanisms: singles + threeWays };
}

/** ¿El circuito necesita neutro? Las cargas 240 V puras (calentador de agua) no. */
export function circuitNeedsNeutral(c: { iconType?: string }, eng: { poles: number }): boolean {
  return eng.poles < 2 || c.iconType !== 'heater';
}

/** Calibre mínimo que puede proteger el breaker (NEC 240.4(D)). */
export function minAwgForBreaker(amps: number, fallback: Awg): Awg {
  if (amps <= 15) return '14';
  if (amps <= 20) return '12';
  if (amps <= 30) return '10';
  return fallback;
}

export type CircuitKind = 'outlets' | 'lighting' | 'power240' | 'other';

const isOutletType = (t: string | undefined) => t === 'outlet120' || t === 'gfci';
const isCeiling = (t: string | undefined) => t === 'lamp' || t === 'fan';

/** Tipo de circuito según sus salidas: tomas 120 V, alumbrado, fuerza 240 V u otro. */
export function circuitKind(c: { iconType?: string; subDevices?: readonly { iconType?: string }[] }, eng: { poles: number }): CircuitKind {
  if (eng.poles >= 2) return 'power240';
  const types = [c.iconType, ...(c.subDevices ?? []).map((d) => d.iconType)];
  if (types.some(isOutletType)) return 'outlets';
  if (types.some(isCeiling)) return 'lighting';
  return 'other';
}

type SizedForRules = { finalAwg: Awg; breakerAmps: number };

/** Calibre del circuito desde el tablero hasta las cajas de registro: #10 como mínimo, o el calculado si es mayor. */
export function trunkAwg(eng: SizedForRules, R: NetworkRules = NETWORK_RULES): Awg {
  return R.trunkMinAwg ? thicker(R.trunkMinAwg, eng.finalAwg) : eng.finalAwg;
}

/**
 * Calibre de la bajada de la caja a una salida: tomas #12 y luminarias / apagadores #14, o más grueso
 * si el breaker lo exige (NEC 240.4(D)); las demás salidas (240 V, motores) llevan el calibre calculado.
 */
export function dropAwg(eng: SizedForRules, outlet: 'toma' | 'luz' | 'otra', R: NetworkRules = NETWORK_RULES): Awg {
  const min = minAwgForBreaker(eng.breakerAmps, eng.finalAwg);
  if (outlet === 'toma' && R.outletDropAwg) return thicker(R.outletDropAwg, min);
  if (outlet === 'luz' && R.lightingDropAwg) return thicker(R.lightingDropAwg, min);
  return eng.finalAwg;
}

/**
 * Calibre del conductor de puesta a tierra de un circuito según el modo configurado:
 *  - 'sv_12' (práctica El Salvador): #12 AWG en tomas 120V y circuitos ≤20 A; #10+ según breaker en ≥30 A.
 *  - 'nec_upsize' (NEC 250.122(B)): si las fases van más gruesas que el mínimo del breaker, sube igual.
 *  - 'all_12': #12 AWG en todos los ramales y troncales con tierra.
 *  - 'all_10': #10 AWG mínimo en troncales con tierra y #12 en bajadas a tomas.
 * Ningún modo baja de la Tabla 250.122: un circuito de 30 A o más (secadora, estufa, calentador) siempre
 * lleva al menos la tierra que pide su breaker (#10 o mayor), aunque el modo diga "#12".
 */
export function circuitGroundAwg(
  kind: CircuitKind,
  eng: SizedForRules,
  phaseAwg: Awg,
  isDrop: boolean,
  R: NetworkRules = NETWORK_RULES,
): Awg | null {
  if (kind === 'lighting' && !R.groundToLighting) return null;
  const egc = egcForBreaker(eng.breakerAmps);
  if (R.groundMode === 'all_12') return thicker('12', egc);
  if (R.groundMode === 'all_10') {
    if (!isDrop) return thicker('10', egc);
    return kind === 'outlets' ? thicker('12', egc) : egc;
  }
  if (R.groundMode === 'nec_upsize') {
    const upsized = awgIndex(phaseAwg) > awgIndex(minAwgForBreaker(eng.breakerAmps, eng.finalAwg));
    return upsized ? thicker(egc, phaseAwg) : egc;
  }
  // 'sv_12' (por defecto): tierra #12 en tomas 120V y ≤20A; #10+ según Tabla 250.122 en fuerza ≥30A
  if (kind === 'lighting') return egc;
  return thicker('12', egc);
}

/**
 * Conductores que realmente se instalan en un circuito según las reglas de obra, para mostrarlos en el
 * cuadro de balanceo, la caja térmica, el unifilar y el directorio del tablero.
 */
export function installedConductors(
  c: { iconType?: string; subDevices?: readonly { iconType?: string }[] },
  eng: { poles: number; finalAwg: Awg; breakerAmps: number },
  rules: Partial<NetworkRules> = {},
): { trunk: Awg; drop: Awg; ground: Awg | null; groundLabel: string | null; label: string; detail: string } {
  const R = { ...NETWORK_RULES, ...rules };
  const kind = circuitKind(c, eng);
  const trunk = trunkAwg(eng, R);
  const drop = dropAwg(eng, kind === 'outlets' ? 'toma' : kind === 'lighting' ? 'luz' : 'otra', R);
  const gTrunk = circuitGroundAwg(kind, eng, trunk, false, R);
  const gDrop = circuitGroundAwg(kind, eng, drop, true, R);
  const groundLabel = gTrunk ? (gDrop && gDrop !== gTrunk ? `#${gTrunk}/#${gDrop}` : `#${gTrunk}`) : null;
  const gSuffix = groundLabel ? ` · Tierra ${groundLabel} AWG` : '';
  if (trunk === drop) {
    return { trunk, drop, ground: gTrunk, groundLabel, label: `#${trunk}`, detail: `#${trunk} AWG${gSuffix}` };
  }
  const where = kind === 'outlets' ? 'cada toma' : kind === 'lighting' ? 'cada luminaria y apagador' : 'cada salida';
  return {
    trunk,
    drop,
    ground: gTrunk,
    groundLabel,
    label: `#${trunk}/#${drop}`,
    detail: `#${trunk} AWG del tablero a las cajas de registro · #${drop} AWG en la bajada a ${where}${gSuffix}`,
  };
}

const round2 = (n: number) => parseFloat(n.toFixed(2));
const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Conductores activos y neutro de un circuito (la tierra se agrega por tramo). */
function circuitConductors(c: NetworkCircuit, eng: BranchResult, awg: Awg = eng.finalAwg, phaseColor?: WireColor): WireRun[] {
  const poles = Math.max(1, Math.min(3, eng.poles || 1));
  const buses = busesOf(c.phase);
  const runs: WireRun[] = [];
  for (let p = 1; p <= poles; p++) {
    const color: WireColor = phaseColor ?? (poles > 1 ? (p === 2 ? 'red' : 'black') : buses[0] === 'B' ? 'red' : 'black');
    runs.push({ awg, role: 'phase', count: 1, color, circuitId: c.id });
  }
  if (circuitNeedsNeutral(c, eng)) runs.push({ awg, role: 'neutral', count: 1, circuitId: c.id });
  return runs;
}

function summarize(wires: readonly WireRun[]): WireCounts & { awg: Awg; awgLabel: string; totalWires: number } {
  const counts: WireCounts = { phases: 0, returns: 0, travelers: 0, neutrals: 0, grounds: 0 };
  const key: Record<WireRole, keyof WireCounts> = { phase: 'phases', return: 'returns', traveler: 'travelers', neutral: 'neutrals', ground: 'grounds' };
  const sizes = new Set<Awg>();
  let awg: Awg = '14';
  let any = false;
  for (const w of wires) {
    counts[key[w.role]] += w.count;
    if (w.role !== 'ground') {
      sizes.add(w.awg);
      awg = any ? thicker(awg, w.awg) : w.awg;
      any = true;
    }
  }
  if (!any) awg = '12';
  const awgLabel = [...sizes].sort((a, b) => awgIndex(a) - awgIndex(b)).join('/') || awg;
  const totalWires = counts.phases + counts.returns + counts.travelers + counts.neutrals + counts.grounds;
  return { ...counts, awg, awgLabel, totalWires };
}

/** Conductores a partir de conteos (tramos manuales y tramos editados a mano). */
export function wiresFromCounts(counts: Partial<WireCounts>, awgIn: string | undefined, groundAwg?: Awg): WireRun[] {
  const awg = toAwg(awgIn, '12');
  const runs: WireRun[] = [];
  const phases = Math.max(0, Math.round(num(counts.phases)));
  // Fases alternadas negro/rojo (L1/L2), como se compran los rollos
  const black = Math.ceil(phases / 2), red = Math.floor(phases / 2);
  if (black) runs.push({ awg, role: 'phase', count: black, color: 'black' });
  if (red) runs.push({ awg, role: 'phase', count: red, color: 'red' });
  const add = (role: WireRole, n: unknown, a: Awg = awg) => {
    const k = Math.max(0, Math.round(num(n)));
    if (k) runs.push({ awg: a, role, count: k });
  };
  add('return', counts.returns);
  add('traveler', counts.travelers);
  add('neutral', counts.neutrals);
  add('ground', counts.grounds, groundAwg ?? awg);
  return runs;
}

/**
 * Aplica las rayitas editadas a mano: para cada tipo de conductor se agregan o quitan solo los que
 * cambiaron, respetando el calibre de los demás (en una troncal con #14, #12 y #10 mezclados, sumar
 * una fase no convierte todo al calibre mayor). Si el usuario fija un calibre (`awg`), se aplica a
 * todos los conductores activos del tramo.
 */
export function applyWireOverride(wires: readonly WireRun[], ov: SegmentOverride): WireRun[] {
  const runs = wires.map((w) => ({ ...w }));
  const key: Record<WireRole, keyof WireCounts> = { phase: 'phases', return: 'returns', traveler: 'travelers', neutral: 'neutrals', ground: 'grounds' };
  const mostCommonAwg = (list: WireRun[]): Awg | undefined => {
    const tally = new Map<Awg, number>();
    list.forEach((w) => tally.set(w.awg, (tally.get(w.awg) ?? 0) + w.count));
    // el calibre más usado; si empatan, el más grueso (criterio conservador)
    return [...tally.entries()].sort((a, b) => b[1] - a[1] || awgIndex(b[0]) - awgIndex(a[0]))[0]?.[0];
  };
  for (const role of ['phase', 'return', 'traveler', 'neutral', 'ground'] as const) {
    const target = ov[key[role]];
    if (target == null || !Number.isFinite(target)) continue;
    const ofRole = runs.filter((w) => w.role === role);
    const current = ofRole.reduce((s, w) => s + w.count, 0);
    const wanted = Math.max(0, Math.round(target));
    if (wanted > current) {
      const active = runs.filter((w) => w.role !== 'ground');
      const awg = mostCommonAwg(ofRole) ?? mostCommonAwg(active) ?? (role === 'ground' ? '12' : '14');
      runs.push({ awg, role, count: wanted - current });
    } else if (wanted < current) {
      let toRemove = current - wanted;
      for (let i = runs.length - 1; i >= 0 && toRemove > 0; i--) {
        if (runs[i].role !== role) continue;
        const take = Math.min(runs[i].count, toRemove);
        runs[i].count -= take;
        toRemove -= take;
      }
    }
  }
  const fixed = ov.awg && AWG_ORDER.includes(ov.awg as Awg) ? (ov.awg as Awg) : null;
  return runs.filter((w) => w.count > 0).map((w) => (fixed && w.role !== 'ground' ? { ...w, awg: fixed } : w));
}

// ------------------------------------------------------------------ red completa

/** Lo que pasa con un circuito en una caja de registro (para la hoja de obra). */
export interface BoxCircuitInfo {
  circuitId: string;
  /** Salidas del circuito que se conectan en esta caja (0 = salida principal, 1… = adicionales) */
  taps: number[];
  /** Cajas siguientes por las que el circuito continúa */
  continuesTo: string[];
}

export interface ConduitNetwork {
  segments: ConduitSegment[];
  /** Conductores que entran a cada caja de registro (para el relleno NEC 314.16) */
  nodeConductors: Map<string, WireRun[]>;
  /** Por caja: qué circuitos llegan, qué salidas se conectan ahí y a qué cajas siguen */
  boxes: Map<string, BoxCircuitInfo[]>;
}

export function buildConduitNetwork<C extends NetworkCircuit>(input: NetworkInput<C>): ConduitNetwork {
  const R = { ...NETWORK_RULES, ...input.rules };
  const ceilingH = input.plan.wallHeightM || 2.8;
  const switchH = input.plan.switchHeightM || 1.2;
  const outletH = input.plan.outletHeightM || 0.4;
  const panelH = input.plan.panelHeightM || 1.65;
  const riser = Math.abs(ceilingH - panelH);

  const nodeById = new Map(input.nodes.map((n) => [n.id, n]));
  const parentOf = (n: NetworkNode) =>
    n.parentNode && n.parentNode !== 'SEP' ? nodeById.get(n.parentNode) ?? null : null;

  /** Cajas desde la indicada hasta la que sale del tablero (protegido contra ciclos). */
  const pathToPanel = (start: NetworkNode | null): NetworkNode[] => {
    const path: NetworkNode[] = [];
    const seen = new Set<string>();
    for (let n = start; n && !seen.has(n.id); n = parentOf(n)) {
      seen.add(n.id);
      path.push(n);
    }
    return path;
  };

  const sized = new Map<C, BranchResult>();
  for (const c of input.circuits) sized.set(c, input.size(c));

  const kindOf = (c: C) => circuitKind(c, sized.get(c)!);

  /** Calibre del circuito desde el tablero hasta las cajas de registro. */
  const trunkAwgFor = (eng: BranchResult): Awg => trunkAwg(eng, R);

  /** Tierra que aporta el circuito a una tubería según el modo configurado (sv_12, nec_upsize, all_12, all_10). */
  const groundFor = (c: C, eng: BranchResult, phaseAwg: Awg, isDrop: boolean): Awg | null =>
    circuitGroundAwg(kindOf(c), eng, phaseAwg, isDrop, R);

  // Conductores que pasan por cada troncal (clave = caja destino), sin repetir circuitos
  const trunkLoad = new Map<string, { runs: WireRun[]; circuits: Set<string>; egcs: Awg[] }>();
  const addToTrunk = (nodeId: string, c: C, eng: BranchResult) => {
    let t = trunkLoad.get(nodeId);
    if (!t) trunkLoad.set(nodeId, (t = { runs: [], circuits: new Set(), egcs: [] }));
    if (t.circuits.has(c.id)) return;
    t.circuits.add(c.id);
    const awg = trunkAwgFor(eng);
    t.runs.push(...circuitConductors(c, eng, awg));
    const g = groundFor(c, eng, awg, false);
    if (g) t.egcs.push(g);
  };

  const originFor = (c: C, d: NetworkDevice) => nodeById.get(d.nodeId || c.nodeId || '') ?? input.nodes[0] ?? null;

  // Por caja: salidas conectadas ahí y cajas por las que el circuito sigue
  const boxes = new Map<string, BoxCircuitInfo[]>();
  const boxInfo = (nodeId: string, circuitId: string): BoxCircuitInfo => {
    const list = boxes.get(nodeId) ?? [];
    if (!boxes.has(nodeId)) boxes.set(nodeId, list);
    let info = list.find((b) => b.circuitId === circuitId);
    if (!info) list.push((info = { circuitId, taps: [], continuesTo: [] }));
    return info;
  };

  for (const c of input.circuits) {
    const eng = sized.get(c)!;
    [c, ...(c.subDevices ?? [])].forEach((d, i) => {
      const path = pathToPanel(originFor(c, d));
      path.forEach((n, k) => {
        addToTrunk(n.id, c, eng);
        const info = boxInfo(n.id, c.id);
        if (k === 0) info.taps.push(i);
        else if (!info.continuesTo.includes(path[k - 1]!.id)) info.continuesTo.push(path[k - 1]!.id);
      });
    });
  }

  const groundsFor = (egcs: Awg[]): WireRun[] => {
    if (!egcs.length) return [];
    if (R.oneGroundPerRaceway) return [{ awg: egcs.reduce(thicker), role: 'ground', count: 1 }];
    return egcs.map((a) => ({ awg: a, role: 'ground' as const, count: 1 }));
  };

  const segments: ConduitSegment[] = [];
  const nodeConductors = new Map<string, WireRun[]>();
  const noteNode = (nodeId: string, runs: readonly WireRun[]) => {
    const list = nodeConductors.get(nodeId) ?? [];
    list.push(...runs);
    nodeConductors.set(nodeId, list);
  };

  const finish = (
    base: Omit<ConduitSegment, keyof WireCounts | 'totalWires' | 'awg' | 'awgLabel' | 'requiredTrade' | 'fillPct' | 'wires' | 'overridden' | 'conduitTrade'>,
    wires: WireRun[],
    drawnTrade: string,
  ): ConduitSegment => {
    let finalWires = wires;
    let overridden = false;
    const ov = input.overrides?.[base.id];
    if (ov) {
      finalWires = applyWireOverride(wires, ov);
      overridden = true;
    }
    const s = summarize(finalWires);
    const { areaMm2, requiredTrade } = conduitFill(finalWires);
    const conduitTrade = largerTrade(drawnTrade, requiredTrade);
    const area40 = CONDUIT_FILL_40[tradeIndex(conduitTrade)].area40;
    return {
      ...base,
      phases: s.phases,
      returns: s.returns,
      travelers: s.travelers,
      neutrals: s.neutrals,
      grounds: s.grounds,
      totalWires: s.totalWires,
      awg: s.awg,
      awgLabel: s.awgLabel,
      conduitTrade,
      requiredTrade,
      fillPct: (areaMm2 / (area40 / 0.4)) * 100,
      wires: finalWires,
      overridden,
    };
  };

  // 1. Troncales: S.E.P. → caja → caja…
  for (const n of input.nodes) {
    const parent = parentOf(n);
    const from = parent ?? input.panel;
    const parentId = parent ? parent.id : 'SEP';
    const load = trunkLoad.get(n.id);
    const runs = load ? [...load.runs, ...groundsFor(load.egcs)] : [];
    noteNode(n.id, runs); // los conductores que llegan a la caja (pasantes o empalmados) cuentan una vez
    const dist = Math.hypot(n.x - from.x, n.z - from.z);
    if (dist < R.minTrunkM) continue;
    segments.push(
      finish(
        {
          id: `TRK-${n.id}`,
          kind: 'trunk',
          isManual: false,
          fromId: parentId,
          toId: n.id,
          fromLabel: parentId === 'SEP' ? 'S.E.P.' : parentId,
          toLabel: n.id,
          x1: from.x,
          z1: from.z,
          x2: n.x,
          z2: n.z,
          archSign: 0.12,
          length2D: round2(dist * R.trunkFactor),
          dropsM: round2(parent ? 0 : riser),
        },
        runs,
        n.conduitTrade || '3/4"',
      ),
    );
  }

  // 2. Ramales: caja → cada salida del circuito
  for (const c of input.circuits) {
    const eng = sized.get(c)!;
    const devices = [c, ...(c.subDevices ?? [])];
    devices.forEach((d, i) => {
      const origin = originFor(c, d);
      const from = origin ?? input.panel;
      const dist = Math.hypot(d.x - from.x, d.z - from.z);
      const type = d.iconType || c.iconType;
      const kind = kindOf(c);
      let runs: WireRun[];
      // Sin caja de registro (sale directo del tablero) el tramo entero va con el calibre de la troncal
      const fromPanel = !origin;
      if (kind === 'outlets' && !isCeiling(type)) {
        // Bajada de la caja de registro a la toma: fase negra, neutro blanco y tierra según criterio activo (#12 en El Salvador)
        const awg = fromPanel ? trunkAwgFor(eng) : dropAwg(eng, 'toma', R);
        const g = groundFor(c, eng, awg, !fromPanel);
        runs = [...circuitConductors(c, eng, awg, 'black'), ...groundsFor(g ? [g] : [])];
      } else if (isCeiling(type)) {
        // Bajada a la luminaria: fase + neutro en #14 (el retorno va por la bajada al apagador)
        const awg = fromPanel ? trunkAwgFor(eng) : dropAwg(eng, 'luz', R);
        const g = R.groundToLighting ? circuitGroundAwg('lighting', eng, awg, !fromPanel, R) : null;
        runs = [...circuitConductors(c, eng, awg), ...groundsFor(g ? [g] : [])];
      } else {
        const awg = fromPanel ? trunkAwgFor(eng) : eng.finalAwg;
        const g = groundFor(c, eng, awg, !fromPanel);
        runs = [...circuitConductors(c, eng, awg), ...groundsFor(g ? [g] : [])];
      }
      if (origin) noteNode(origin.id, runs.filter((w) => w.role !== 'ground'));
      if (dist < R.minBranchM) return;
      const ceil = isCeiling(type);
      const mountY = d.mountY ?? (ceil ? ceilingH - 0.05 : outletH);
      const drop = ceil ? 0.15 : Math.abs(ceilingH - mountY);
      const label = `${c.id}${i > 0 ? '.' + (i + 1) : ''}`;
      segments.push(
        finish(
          {
            id: `BR-${c.id}-${i}`,
            kind: 'branch',
            isManual: false,
            circuitId: c.id,
            fromId: origin?.id ?? 'SEP',
            toId: label,
            fromLabel: origin?.id ?? 'S.E.P.',
            toLabel: label,
            x1: from.x,
            z1: from.z,
            x2: d.x,
            z2: d.z,
            archSign: i % 2 === 0 ? 0.16 : -0.16,
            length2D: round2(dist * R.branchFactor),
            // Si sale directo del tablero (plano sin cajas), se suma la subida del tablero al cielo
            dropsM: round2(drop + (origin ? 0 : riser)),
          },
          runs,
          eng.conduitTrade || '1/2"',
        ),
      );
    });
  }

  // 3. Bajadas a apagadores: de la luminaria que controlan hasta la caja del apagador
  const fixtures: { x: number; z: number; c: C }[] = [];
  for (const c of input.circuits) {
    for (const d of [c, ...(c.subDevices ?? [])]) if (isCeiling(d.iconType || c.iconType)) fixtures.push({ x: d.x, z: d.z, c });
  }
  input.switchLoops.forEach((sw, i) => {
    const dist = Math.hypot(sw.tx - sw.sx, sw.tz - sw.sz);
    if (dist < R.minBranchM) return;
    // Calibre: el del circuito de la luminaria más cercana al destino del lazo
    let best: { d: number; c: C } | null = null;
    for (const f of fixtures) {
      const d = Math.hypot(f.x - sw.tx, f.z - sw.tz);
      if (!best || d < best.d) best = { d, c: f.c };
    }
    const eng = best && best.d <= 3 ? sized.get(best.c)! : null;
    // Bajada al apagador: #14 (o lo que pida el breaker del circuito de la luminaria)
    const awg: Awg = eng ? dropAwg(eng, 'luz', R) : (R.lightingDropAwg ?? '14');
    const { singles, threeWays } = parseSwitchLabel(sw.label);
    const runs: WireRun[] = [
      // Alimentación compartida de la caja (en un 3 vías solitario es el común / retorno)
      { awg, role: singles > 0 ? 'phase' : 'return', count: 1 },
    ];
    const returns = singles + Math.max(0, threeWays - 1);
    if (returns) runs.push({ awg, role: 'return', count: returns });
    if (threeWays) runs.push({ awg, role: 'traveler', count: 2 * threeWays });
    if (R.groundToSwitches) runs.push({ awg: egcForBreaker(eng ? eng.breakerAmps : 15), role: 'ground', count: 1 });
    const lbl = (sw.label || 'S').toUpperCase();
    segments.push(
      finish(
        {
          id: `SW-${i + 1}`,
          kind: 'switch',
          isManual: false,
          fromId: 'Lum',
          toId: lbl,
          fromLabel: 'Caja/Lum',
          toLabel: `Apag. ${lbl}`,
          x1: sw.tx,
          z1: sw.tz,
          x2: sw.sx,
          z2: sw.sz,
          archSign: -0.22,
          length2D: round2(dist * R.switchFactor),
          dropsM: round2(Math.abs(ceilingH - switchH)),
        },
        runs,
        '1/2"',
      ),
    );
  });

  // 4. Tramos trazados a mano
  for (const m of input.manualSegments ?? []) {
    if (!m || !m.isManual) continue;
    const hasCoords = [m.x1, m.z1, m.x2, m.z2].every((v) => typeof v === 'number');
    const length2D = hasCoords ? round2(Math.hypot(num(m.x2) - num(m.x1), num(m.z2) - num(m.z1))) : num(m.length2D);
    const awg = toAwg(m.awg, '12');
    const groundAwg: Awg = awg === '10' ? '10' : awg === '14' || awg === '12' ? awg : '10';
    const runs = wiresFromCounts(m, awg, groundAwg);
    const seg = finish(
      {
        ...(m as object),
        id: String(m.id ?? `MAN-${segments.length + 1}`),
        kind: 'manual',
        isManual: true,
        fromId: String(m.fromId ?? 'A'),
        toId: String(m.toId ?? 'B'),
        fromLabel: String(m.fromLabel ?? m.fromId ?? 'A'),
        toLabel: String(m.toLabel ?? m.toId ?? 'B'),
        x1: num(m.x1),
        z1: num(m.z1),
        x2: num(m.x2),
        z2: num(m.z2),
        archSign: num(m.archSign, 0.08),
        length2D,
        dropsM: num(m.dropsM),
      } as Parameters<typeof finish>[0],
      runs,
      m.conduitTrade || '1/2"',
    );
    segments.push(seg);
  }

  return { segments, nodeConductors, boxes };
}
