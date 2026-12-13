/** Tasa de IVA en El Salvador. */
export const IVA_SV = 0.13;

export interface QuoteSettings {
  companyName: string;
  clientName: string;
  address: string;
  /** Mano de obra por salida (USD) */
  laborLight: number;
  laborOutlet: number;
  laborSwitch: number;
  labor240: number;
  /** Tablero + acometida + sistema de tierra (precio global, USD) */
  laborPanel: number;
  /** Largo de la acometida (m), usado en el cómputo de cable */
  serviceLengthM: number;
  contingencyPct: number;
  profitPct: number;
  ivaOn: boolean;
  validityDays: number;
  advancePct: number;
}

export const QUOTE_DEFAULTS: Readonly<QuoteSettings> = {
  companyName: '',
  clientName: '',
  address: '',
  laborLight: 12,
  laborOutlet: 12,
  laborSwitch: 10,
  labor240: 25,
  laborPanel: 75,
  serviceLengthM: 12,
  contingencyPct: 5,
  profitPct: 10,
  ivaOn: true,
  validityDays: 15,
  advancePct: 50,
};

/** Cantidades de salidas que salen del plano. */
export interface PointCounts {
  lights: number;
  outlets: number;
  switches: number;
  p240: number;
  circuits?: number;
}

export interface LaborLine {
  desc: string;
  qty: number;
  pu: number;
}

export interface QuoteResult {
  laborLines: LaborLine[];
  materials: number;
  labor: number;
  subtotal: number;
  contingency: number;
  profit: number;
  /** Subtotal + imprevistos + utilidad (base imponible) */
  base: number;
  iva: number;
  total: number;
  /** Factor para repartir imprevistos y utilidad en las partidas que ve el cliente */
  markup: number;
}

const num = (v: unknown): number => Math.max(0, Number(v) || 0);

/**
 * Presupuesto: materiales + mano de obra; imprevistos sobre el subtotal; utilidad sobre
 * (subtotal + imprevistos); IVA 13 % sobre todo lo anterior.
 */
export function computeQuote(materials: number, counts: PointCounts, settings: Partial<QuoteSettings>): QuoteResult {
  const q: QuoteSettings = { ...QUOTE_DEFAULTS, ...settings };
  const laborLines: LaborLine[] = [
    { desc: 'Salida de iluminación (incluye canalización y alambrado)', qty: counts.lights, pu: num(q.laborLight) },
    { desc: 'Tomacorriente 120V / GFCI (incluye canalización y alambrado)', qty: counts.outlets, pu: num(q.laborOutlet) },
    { desc: 'Interruptor sencillo / doble / 3 vías', qty: counts.switches, pu: num(q.laborSwitch) },
    { desc: 'Salida especial 240V (estufa, secadora, calentador)', qty: counts.p240, pu: num(q.labor240) },
    { desc: 'Instalación de tablero, acometida y sistema de tierra', qty: 1, pu: num(q.laborPanel) },
  ].filter((l) => l.qty > 0 && l.pu > 0);

  const mat = num(materials);
  const labor = laborLines.reduce((s, l) => s + l.qty * l.pu, 0);
  const subtotal = mat + labor;
  const contingency = (subtotal * num(q.contingencyPct)) / 100;
  const profit = ((subtotal + contingency) * num(q.profitPct)) / 100;
  const base = subtotal + contingency + profit;
  const iva = q.ivaOn ? base * IVA_SV : 0;

  return {
    laborLines,
    materials: mat,
    labor,
    subtotal,
    contingency,
    profit,
    base,
    iva,
    total: base + iva,
    markup: subtotal > 0 ? base / subtotal : 1,
  };
}
