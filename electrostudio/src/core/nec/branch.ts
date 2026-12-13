import {
  TABLE_310_16,
  CONDUIT_FILL_40,
  STD_BRANCH_BREAKERS,
  ambientFactor90From75,
  type ConductorRow,
  type SystemConfig,
  type Awg,
} from './tables.ts';

/** Fases a las que se conecta un circuito: 'A', 'B', 'C', 'A-B' (240 V), 'A-B-C' (trifásico). */
export type PhaseCode = string;

export type FaultMode = 'none' | 'short' | 'overload' | 'ground' | 'vdrop' | string;

/** Datos mínimos de un circuito ramal (los mismos campos que usa el plano). */
export interface BranchCircuit {
  x: number;
  z: number;
  mountY?: number;
  phase: PhaseCode;
  watts: number;
  pf: number;
  continuous: boolean;
  iconType?: string;
  fault?: FaultMode;
}

export interface BranchContext {
  system: SystemConfig;
  /** Posición del tablero en el plano (m) */
  panel: { x: number; z: number };
  plan: { wallHeightM?: number; panelHeightM?: number; outletHeightM?: number; switchHeightM?: number };
  /** Factor de temperatura de la columna de 75 °C elegido en la interfaz (1.00, 0.94, 0.88…) */
  ambientFactor75?: number;
  /** Falla simulada aplicada a toda la instalación */
  globalFault?: FaultMode;
  /** ¿El circuito está energizado en la simulación? */
  energized: boolean;
  /** Caída de tensión máxima admisible en el ramal (%). NEC 210.19 nota informativa: 3 % */
  maxVoltageDropPct?: number;
}

export interface BranchResult {
  lengthM: number;
  opVoltage: number;
  phasesCount: 1 | 2 | 3;
  currentNominal: number;
  activeCurrent: number;
  currentDesign: number;
  finalAwg: Awg;
  finalMm2: number;
  upgradedForVD: boolean;
  vdVolts: number;
  vdPercent: number;
  numWires: number;
  conduitTrade: string;
  fillPct: number;
  breakerAmps: number;
  poles: 1 | 2 | 3;
  wireTempC: number;
  isEnergized: boolean;
}

/** Número de conductores activos según el código de fases. */
export function phasesOf(phase: PhaseCode): 1 | 2 | 3 {
  if (phase === 'A-B-C') return 3;
  return phase.includes('-') ? 2 : 1;
}

/**
 * Recorrido del cable por la losa: sube del tablero al cielo, recorre en "L" hasta el punto y baja
 * al dispositivo. Se agregan 1.5 m de holgura para conexiones en cajas.
 */
export function branchLengthM(c: BranchCircuit, ctx: BranchContext): number {
  const ceilingH = ctx.plan.wallHeightM || 2.8;
  const dx = Math.abs(c.x - ctx.panel.x);
  const dz = Math.abs(c.z - ctx.panel.z);
  const risePanel = Math.abs(ceilingH - (ctx.plan.panelHeightM || 1.65));
  const dropDevice = Math.abs(ceilingH - (c.mountY || ctx.plan.outletHeightM || 0.4));
  return risePanel + dx + dz + dropDevice + 1.5;
}

/**
 * Caída de tensión porcentual: %VD = k · I · R · L / V · 100
 * con k = 2 en monofásico/bifásico (ida y vuelta) y k = √3 en trifásico.
 */
export function voltageDropPercent(amps: number, lengthM: number, ohmKm: number, volts: number, phases: 1 | 2 | 3): number {
  const k = phases === 3 ? Math.sqrt(3) : 2;
  return ((k * amps * (lengthM / 1000) * ohmKm) / volts) * 100;
}

/** Ampacidad utilizable de un conductor: mínimo entre 75 °C (terminales), 90 °C corregido y 240.4(D). */
export function usableAmpacity(row: ConductorRow, factor90: number): number {
  return Math.min(row.amp75, row.amp90 * factor90, row.maxBreaker);
}

/**
 * Dimensionamiento completo de un circuito ramal según NEC:
 * 1. Corriente de diseño = I × 1.25 si la carga es continua (210.19(A)).
 * 2. Conductor por ampacidad (310.16 + 310.15(B)(1) + 240.4(D)).
 * 3. Mínimo #12 / 20 A en circuitos GFCI de cocina, baño y lavandería (210.11(C)).
 * 4. Se aumenta el calibre hasta que la caída de tensión sea ≤ 3 %.
 * 5. Tubería por relleno al 40 % (Cap. 9) y breaker estándar (240.6(A)).
 */
export function sizeBranchCircuit(c: BranchCircuit, ctx: BranchContext): BranchResult {
  const factor90 = ambientFactor90From75(ctx.ambientFactor75 ?? 0.94);
  const maxVD = ctx.maxVoltageDropPct ?? 3.0;
  const fault = (mode: FaultMode) => c.fault === mode || ctx.globalFault === mode;

  let lengthM = branchLengthM(c, ctx);
  if (fault('vdrop')) lengthM += 60;

  const phasesCount = phasesOf(c.phase);
  const opVoltage = phasesCount === 1 ? ctx.system.vLN : ctx.system.vLL;
  const denom = phasesCount === 3 ? Math.sqrt(3) * opVoltage * c.pf : opVoltage * c.pf;

  const effectiveWatts = fault('overload') ? c.watts * 1.7 : c.watts;
  let currentNominal = effectiveWatts / denom;
  if (fault('short')) currentNominal = 1480;

  const loadCurrent = c.watts / denom;
  const currentDesign = loadCurrent * (c.continuous ? 1.25 : 1.0);

  let ampRow: ConductorRow =
    TABLE_310_16.find((r) => usableAmpacity(r, factor90) >= currentDesign) ?? TABLE_310_16[TABLE_310_16.length - 1];

  const minBreakerAmps = c.iconType === 'gfci' ? 20 : 15;
  if (minBreakerAmps >= 20 && ampRow.awg === '14') ampRow = TABLE_310_16[1];

  // Aumentar calibre por caída de tensión
  const startIdx = TABLE_310_16.indexOf(ampRow);
  let finalRow = ampRow;
  let upgradedForVD = false;
  for (let i = startIdx; i < TABLE_310_16.length; i++) {
    finalRow = TABLE_310_16[i];
    if (voltageDropPercent(loadCurrent, lengthM, finalRow.ohmKm, opVoltage, phasesCount) <= maxVD) {
      upgradedForVD = i > startIdx;
      break;
    }
  }

  const isEnergized = ctx.energized;
  const activeCurrent = isEnergized ? currentNominal : 0;
  const k = phasesCount === 3 ? Math.sqrt(3) : 2;
  const vdVolts = k * (isEnergized ? currentNominal : loadCurrent) * (lengthM / 1000) * finalRow.ohmKm;
  const vdPercent = (vdVolts / opVoltage) * 100;

  // Fase(s) + neutro + tierra (trifásico: 3F + T)
  const numWires = phasesCount === 3 ? 4 : 3;
  const totalArea = finalRow.areaTHHN * numWires;
  const conduit = CONDUIT_FILL_40.find((cd) => cd.area40 >= totalArea) ?? CONDUIT_FILL_40[CONDUIT_FILL_40.length - 1];
  const fillPct = (totalArea / (conduit.area40 / 0.4)) * 100;

  const breakerAmps = Math.max(minBreakerAmps, STD_BRANCH_BREAKERS.find((b) => b >= currentDesign) ?? 200);
  const wireTempC = Math.min(180, Math.round(30 + Math.pow(activeCurrent / finalRow.amp75, 2) * 40));

  return {
    lengthM,
    opVoltage,
    phasesCount,
    currentNominal,
    activeCurrent,
    currentDesign,
    finalAwg: finalRow.awg,
    finalMm2: finalRow.mm2,
    upgradedForVD,
    vdVolts,
    vdPercent,
    numWires,
    conduitTrade: conduit.trade,
    fillPct,
    breakerAmps,
    poles: phasesCount,
    wireTempC,
    isEnergized,
  };
}
