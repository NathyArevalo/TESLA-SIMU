import { FEEDER_CONDUCTOR_TABLE, STD_MAIN_BREAKERS, type Awg, type SystemConfig } from './tables.ts';

export interface FeederInput {
  /** Corriente de la barra más cargada (A) */
  iMax: number;
  /** Corriente de la barra menos cargada (A) */
  iMin: number;
  /** Carga instalada total (VA) */
  totalVA: number;
  /** Factor de demanda (%) — se limita entre 30 y 100 */
  demandPct: number;
  /** Factor de temperatura de la columna de 75 °C */
  ambientFactor75: number;
  system: SystemConfig;
}

export interface FeederResult {
  fdPct: number;
  tempFactor: number;
  /** Demanda máxima (VA) */
  dmVA: number;
  /** Corriente del alimentador = I_max × FD */
  iAlim: number;
  /** Corriente de diseño = I_alim × 1.25 */
  iDesign: number;
  feederAwg: Awg;
  ampacityAdj75: number;
  ampacityAdj90: number;
  gndAwg: Awg;
  conduitSize: string;
  mainBreaker: number;
  /** Desbalance entre fases (%) = (I_max − I_min) / I_max */
  percentD: number;
}

/** Tierra del equipo según el interruptor principal (NEC Tabla 250.122, cobre). */
export function groundForBreaker(amps: number): Awg {
  if (amps <= 60) return '10';
  if (amps <= 100) return '8';
  return '6';
}

/** Dimensiona acometida/alimentador, tubería y protección principal. */
export function sizeFeeder(input: FeederInput): FeederResult {
  const fd = Math.max(30, Math.min(100, input.demandPct || 70)) / 100;
  const tF = input.ambientFactor75 > 0 ? input.ambientFactor75 : 1.0;
  const dmVA = input.totalVA * fd;
  const iAlim = input.iMax * fd;
  const iDesign = Math.max(iAlim * 1.25, 1);

  const selected =
    FEEDER_CONDUCTOR_TABLE.find((row) => row.amp75 * tF >= iDesign) ??
    FEEDER_CONDUCTOR_TABLE[FEEDER_CONDUCTOR_TABLE.length - 1];

  const conductors = input.system.phases === 3 ? 4 : 3;
  let conduitSize = '1-1/2"';
  if (selected.cond34 >= conductors) conduitSize = '3/4"';
  else if (selected.cond1 >= conductors) conduitSize = '1"';
  else if (selected.cond114 >= conductors) conduitSize = '1-1/4"';

  const mainBreaker = STD_MAIN_BREAKERS.find((b) => b >= iDesign) ?? 225;
  const percentD = input.iMax > 0 ? ((input.iMax - input.iMin) / input.iMax) * 100 : 0;

  return {
    fdPct: Math.round(fd * 100),
    tempFactor: tF,
    dmVA,
    iAlim,
    iDesign,
    feederAwg: selected.awg,
    ampacityAdj75: selected.amp75 * tF,
    ampacityAdj90: selected.amp90 * tF,
    gndAwg: groundForBreaker(mainBreaker),
    conduitSize,
    mainBreaker,
    percentD,
  };
}
