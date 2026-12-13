import { phasesOf, type BranchResult, type PhaseCode } from './branch.ts';
import type { SystemConfig } from './tables.ts';

/** Datos mínimos de un circuito para el cuadro de balanceo. */
export interface ScheduleCircuit {
  phase: PhaseCode;
  /** Carga del circuito. El cuadro la trata como VA (igual que el formato de balanceo original). */
  watts: number;
}

export type BusLetter = 'A' | 'B' | 'C';

export interface ScheduleCircuitRow<C extends ScheduleCircuit = ScheduleCircuit> {
  type: 'circuit';
  /** Índice del circuito en la lista original */
  idx: number;
  c: C;
  eng: BranchResult;
  /** Espacios del tablero que ocupa (1-based) */
  spaces: number[];
  spaceLabel: string;
  /** Conductores activos (+ tierra aparte): 2 = F+N, 3 = 2F+N, 4 = 3F+N */
  wiresDesc: number;
  ia: number;
  ib: number;
  ic: number;
  /** Carga por fase del circuito */
  pwrSingle: number;
}

export interface ScheduleReserveRow {
  type: 'reserva';
  spaces: [number];
  spaceLabel: string;
  phase: BusLetter;
}

export type ScheduleRow<C extends ScheduleCircuit = ScheduleCircuit> = ScheduleCircuitRow<C> | ScheduleReserveRow;

export interface PanelSchedule<C extends ScheduleCircuit = ScheduleCircuit> {
  rows: ScheduleRow<C>[];
  totalVA: number;
  /** Carga por barra (VA) */
  wA: number;
  wB: number;
  wC: number;
  /** Corriente por barra (A) */
  iBusA: number;
  iBusB: number;
  iBusC: number;
  iMax: number;
  iMin: number;
  /** Desbalance (%): monofásico (I_max − I_min)/I_max; trifásico, desviación máxima respecto al promedio */
  unbalancePct: number;
  /** Espacios ocupados por los circuitos (suma de polos) */
  spacesUsed: number;
}

const MAX_SPACES = 42;

/** Fases a las que conecta un circuito, p. ej. 'A-C' → ['A', 'C']. */
export function busesOf(phase: PhaseCode): BusLetter[] {
  const letters = phase.split('-').filter((p): p is BusLetter => p === 'A' || p === 'B' || p === 'C');
  return letters.length ? letters : ['A'];
}

/**
 * Fase del primer polo. En un tablero, los polos de un breaker van en renglones consecutivos
 * (A → B → C → A…). Un 2P en A-C se instala empezando en C (renglones C y A).
 */
function startPhaseFor(buses: BusLetter[], is3Phase: boolean): BusLetter {
  if (is3Phase && buses.length === 2 && buses.includes('A') && buses.includes('C')) return 'C';
  return buses[0];
}

/**
 * Asigna espacios del tablero y calcula corrientes por barra.
 * Numeración estándar: espacios 1-2 en el renglón de la barra A, 3-4 en B, 5-6 en C (trifásico)…
 * Un breaker de 2 o 3 polos ocupa espacios del mismo lado: s, s+2, s+4.
 *
 * @param size función que dimensiona cada circuito (se inyecta para usar el contexto del plano)
 */
export function computePanelSchedule<C extends ScheduleCircuit>(
  circuits: readonly C[],
  opts: { panelSpaces: number; system: SystemConfig; size: (c: C) => BranchResult },
): PanelSchedule<C> {
  const cfg = opts.system;
  const is3Phase = cfg.phases === 3;
  const cycle: BusLetter[] = is3Phase ? ['A', 'B', 'C'] : ['A', 'B'];
  const used = new Set<number>();

  const findFreeSpaces = (startPhase: BusLetter, poles: number): number[] => {
    const phaseIdx = Math.max(0, cycle.indexOf(startPhase));
    for (let s = 1; s <= MAX_SPACES; s++) {
      const rung = Math.floor((s - 1) / 2);
      if (rung % cycle.length !== phaseIdx) continue;
      const candidate = Array.from({ length: poles }, (_, p) => s + p * 2);
      if (candidate.every((sp) => !used.has(sp))) {
        candidate.forEach((sp) => used.add(sp));
        return candidate;
      }
    }
    // Tablero lleno: se numera después del último espacio usado
    let next = Math.max(MAX_SPACES, ...used) + 1;
    const extra: number[] = [];
    for (let p = 0; p < poles; p++) {
      used.add(next);
      extra.push(next++);
    }
    return extra;
  };

  let wA = 0, wB = 0, wC = 0;
  let iBusA = 0, iBusB = 0, iBusC = 0;
  let totalVA = 0;
  let spacesUsed = 0;

  const circuitRows: ScheduleCircuitRow<C>[] = circuits.map((c, idx) => {
    const eng = opts.size(c);
    const poles = eng.poles || 1;
    const buses = busesOf(c.phase);
    const spaces = findFreeSpaces(startPhaseFor(buses, is3Phase), poles);
    spacesUsed += poles;

    // Corriente de línea por barra
    let ia = 0, ib = 0, ic = 0;
    const nPhases = phasesOf(c.phase);
    if (nPhases === 1) {
      const i = c.watts / cfg.vLN;
      if (buses[0] === 'A') ia = i;
      else if (buses[0] === 'B') ib = i;
      else ic = i;
    } else if (nPhases === 2) {
      const i = c.watts / (cfg.vLL || 240);
      if (buses.includes('A')) ia = i;
      if (buses.includes('B')) ib = i;
      if (buses.includes('C')) ic = i;
    } else {
      const i = c.watts / ((cfg.vLL || 208) * Math.sqrt(3));
      ia = i; ib = i; ic = i;
    }

    // Carga por barra (VA repartidos entre las fases del circuito)
    const share = c.watts / buses.length;
    if (buses.includes('A')) wA += share;
    if (buses.includes('B')) wB += share;
    if (buses.includes('C')) wC += share;

    iBusA += ia; iBusB += ib; iBusC += ic;
    totalVA += c.watts;

    return {
      type: 'circuit',
      idx,
      c,
      eng,
      spaces,
      spaceLabel: spaces.join(','),
      wiresDesc: nPhases === 1 ? 2 : nPhases === 2 ? 3 : 4,
      ia,
      ib,
      ic,
      pwrSingle: c.watts / nPhases,
    };
  });

  const reserveRows: ScheduleReserveRow[] = [];
  for (let s = 1; s <= opts.panelSpaces; s++) {
    if (!used.has(s)) {
      const rung = Math.floor((s - 1) / 2);
      reserveRows.push({ type: 'reserva', spaces: [s], spaceLabel: String(s), phase: cycle[rung % cycle.length] });
    }
  }

  const rows: ScheduleRow<C>[] = [...circuitRows, ...reserveRows].sort((r1, r2) => r1.spaces[0] - r2.spaces[0]);

  const buses = is3Phase ? [iBusA, iBusB, iBusC] : [iBusA, iBusB];
  const iMax = Math.max(...buses, 0.01);
  const iMin = Math.min(...buses);
  let unbalancePct = iMax > 0 ? ((iMax - iMin) / iMax) * 100 : 0;
  if (is3Phase && iBusA + iBusB + iBusC > 0) {
    const avg = (iBusA + iBusB + iBusC) / 3;
    unbalancePct = (Math.max(Math.abs(iBusA - avg), Math.abs(iBusB - avg), Math.abs(iBusC - avg)) / avg) * 100;
  }

  return { rows, totalVA, wA, wB, wC, iBusA, iBusB, iBusC, iMax, iMin, unbalancePct, spacesUsed };
}
