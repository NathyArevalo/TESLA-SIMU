/**
 * Tablas normativas NEC (NFPA 70) usadas por ElectroStudio.
 * Conductores de cobre THHN/THWN-2. Todas las áreas en mm² y resistencias en Ω/km.
 */

export type Awg = '14' | '12' | '10' | '8' | '6' | '4' | '2' | '1/0' | '2/0' | '3/0' | '4/0';

export interface ConductorRow {
  awg: Awg;
  /** Sección del conductor en mm² */
  mm2: number;
  /** Área del conductor THHN con aislamiento (NEC Cap. 9, Tabla 5), mm² */
  areaTHHN: number;
  /** Ampacidad NEC 310.16 por columna de temperatura (30 °C) */
  amp60: number;
  amp75: number;
  amp90: number;
  /** Protección máxima: NEC 240.4(D) para #14/#12/#10; para el resto, la ampacidad a 75 °C */
  maxBreaker: number;
  /** Resistencia en c.c. de cobre sin recubrir (NEC Cap. 9, Tabla 8), Ω/km */
  ohmKm: number;
}

/** NEC Tabla 310.16 (cobre) + datos de Cap. 9 para cálculo de relleno y caída de tensión. */
export const TABLE_310_16: readonly ConductorRow[] = [
  { awg: '14', mm2: 2.08, areaTHHN: 6.26, amp60: 15, amp75: 20, amp90: 25, maxBreaker: 15, ohmKm: 10.1 },
  { awg: '12', mm2: 3.31, areaTHHN: 8.58, amp60: 20, amp75: 25, amp90: 30, maxBreaker: 20, ohmKm: 6.34 },
  { awg: '10', mm2: 5.26, areaTHHN: 13.61, amp60: 30, amp75: 35, amp90: 40, maxBreaker: 30, ohmKm: 3.98 },
  { awg: '8', mm2: 8.37, areaTHHN: 23.61, amp60: 40, amp75: 50, amp90: 55, maxBreaker: 50, ohmKm: 2.55 },
  { awg: '6', mm2: 13.3, areaTHHN: 32.71, amp60: 55, amp75: 65, amp90: 75, maxBreaker: 65, ohmKm: 1.61 },
  { awg: '4', mm2: 21.15, areaTHHN: 53.16, amp60: 70, amp75: 85, amp90: 95, maxBreaker: 85, ohmKm: 1.02 },
  { awg: '2', mm2: 33.62, areaTHHN: 74.71, amp60: 95, amp75: 115, amp90: 130, maxBreaker: 115, ohmKm: 0.64 },
  { awg: '1/0', mm2: 53.49, areaTHHN: 119.7, amp60: 125, amp75: 150, amp90: 170, maxBreaker: 150, ohmKm: 0.4 },
  { awg: '2/0', mm2: 67.43, areaTHHN: 143.4, amp60: 145, amp75: 175, amp90: 195, maxBreaker: 175, ohmKm: 0.317 },
  { awg: '3/0', mm2: 85.01, areaTHHN: 172.8, amp60: 165, amp75: 200, amp90: 225, maxBreaker: 200, ohmKm: 0.251 },
  { awg: '4/0', mm2: 107.2, areaTHHN: 208.8, amp60: 195, amp75: 230, amp90: 260, maxBreaker: 230, ohmKm: 0.199 },
];

export interface ConduitRow {
  trade: string;
  /** Área interna utilizable al 40 % (NEC Cap. 9, Tabla 4, EMT), mm² */
  area40: number;
}

/** Relleno máximo 40 % para más de 2 conductores (NEC Cap. 9, Tabla 1 y Tabla 4 – EMT). */
export const CONDUIT_FILL_40: readonly ConduitRow[] = [
  { trade: '1/2"', area40: 78 },
  { trade: '3/4"', area40: 137 },
  { trade: '1"', area40: 222 },
  { trade: '1-1/4"', area40: 387 },
  { trade: '1-1/2"', area40: 526 },
  { trade: '2"', area40: 866 },
];

export interface SystemConfig {
  label: string;
  phases: 1 | 2 | 3;
  vLN: number;
  vLL: number;
}

export const SYSTEM_CONFIGS: Readonly<Record<string, SystemConfig>> = {
  '120-1': { label: '120V Monofásico (1L + N)', phases: 1, vLN: 120, vLL: 120 },
  '120/240-2': { label: '120/240V Bifásico Residencial S.E.P. (L1-L2-N)', phases: 2, vLN: 120, vLL: 240 },
  '120/208-3': { label: '120/208V Trifásico Estrella (L1-L2-L3-N)', phases: 3, vLN: 120, vLL: 208 },
  '240/120-3': { label: '240/120V Trifásico Delta High-Leg', phases: 3, vLN: 120, vLL: 240 },
  '480/277-3': { label: '480/277V Trifásico Industrial', phases: 3, vLN: 277, vLL: 480 },
};

/** Capacidades nominales estándar de interruptores (NEC 240.6(A)) usadas en ramales. */
export const STD_BRANCH_BREAKERS = [15, 20, 30, 40, 50, 60, 70, 100, 125, 150, 200] as const;
/** Capacidades estándar para el interruptor principal. */
export const STD_MAIN_BREAKERS = [40, 50, 60, 70, 80, 90, 100, 125, 150, 175, 200, 225] as const;

export interface PanelSpec {
  name: string;
  shortLabel: string;
  spaces: number;
  mainAmp: number;
}

export const PANEL_SPECS: Readonly<Record<string, PanelSpec>> = {
  TLM412C: { name: 'GE / ABB TLM412C (4 Esp.)', shortLabel: 'GE TLM412C • 4 Esp.', spaces: 4, mainAmp: 125 },
  TLM812C: { name: 'GE / ABB TLM812C (8 Esp.)', shortLabel: 'GE TLM812C • 8 Esp.', spaces: 8, mainAmp: 125 },
  TLM1212C: { name: 'GE / ABB TLM1212C', shortLabel: 'GE TLM1212C • 12 Esp.', spaces: 12, mainAmp: 125 },
  TLM1612C: { name: 'GE / ABB TLM1612C', shortLabel: 'GE TLM1612C • 16 Esp.', spaces: 16, mainAmp: 125 },
  SQD20: { name: 'Square D / GE 20 Esp.', shortLabel: 'SQD QOD20 • 20 Esp.', spaces: 20, mainAmp: 150 },
  IND24: { name: 'Tablero 24 Esp. (200A)', shortLabel: 'IND24 • 24 Esp.', spaces: 24, mainAmp: 200 },
  IND30: { name: 'Tablero 30 Esp. (225A)', shortLabel: 'IND30 • 30 Esp.', spaces: 30, mainAmp: 225 },
};

export interface FeederRow {
  awg: Awg;
  amp75: number;
  amp90: number;
  gnd: Awg;
  /** Número máximo de conductores THHN de este calibre por diámetro de tubería (NEC Anexo C, conservador) */
  cond34: number;
  cond1: number;
  cond114: number;
}

export const FEEDER_CONDUCTOR_TABLE: readonly FeederRow[] = [
  { awg: '8', amp75: 50, amp90: 55, gnd: '10', cond34: 4, cond1: 6, cond114: 10 },
  { awg: '6', amp75: 65, amp90: 75, gnd: '10', cond34: 2, cond1: 4, cond114: 6 },
  { awg: '4', amp75: 85, amp90: 95, gnd: '8', cond34: 1, cond1: 3, cond114: 5 },
  { awg: '2', amp75: 115, amp90: 130, gnd: '6', cond34: 0, cond1: 1, cond114: 3 },
  { awg: '1/0', amp75: 150, amp90: 170, gnd: '6', cond34: 0, cond1: 1, cond114: 2 },
  { awg: '2/0', amp75: 175, amp90: 195, gnd: '6', cond34: 0, cond1: 1, cond114: 1 },
  { awg: '4/0', amp75: 230, amp90: 260, gnd: '4', cond34: 0, cond1: 0, cond114: 1 },
];

/**
 * Factores de corrección por temperatura ambiente, NEC 310.15(B)(1) (base 30 °C).
 * Cada fila: límite superior del rango en °C y factor para las columnas de 60/75/90 °C.
 */
export const AMBIENT_CORRECTION = [
  { upToC: 30, f60: 1.0, f75: 1.0, f90: 1.0 },
  { upToC: 35, f60: 0.91, f75: 0.94, f90: 0.96 },
  { upToC: 40, f60: 0.82, f75: 0.88, f90: 0.91 },
  { upToC: 45, f60: 0.71, f75: 0.82, f90: 0.87 },
] as const;

/**
 * El selector "T° Amb" de la interfaz guarda el factor de la columna de 75 °C (1.00 / 0.94 / 0.87).
 * Esta función devuelve el factor equivalente para la columna de 90 °C del mismo rango de temperatura.
 */
export function ambientFactor90From75(f75: number): number {
  if (!(f75 > 0) || f75 >= 1) return 1.0;
  if (f75 >= 0.94) return 0.96;
  return 0.91;
}
