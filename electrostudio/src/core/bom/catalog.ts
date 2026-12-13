/**
 * Catálogo de materiales con códigos (SKU) y precios de Ferretería Freund y Vidrí (El Salvador), en USD.
 *
 * Todo precio vive AQUÍ. Los artículos sin código verificado llevan "(precio ref.)" en la marca y
 * SKU "—": son estimaciones que hay que confirmar en la ferretería antes de cotizar.
 * (Etapa 5: este catálogo será editable desde la app.)
 */
import type { Awg } from '../nec/tables.ts';

export type StoreView = 'freund' | 'vidri' | 'compare';

export interface CatalogEntry {
  /** Clave del dibujo/miniatura en la interfaz (HARDWARE_STORE_CATALOG del código legado) */
  skuKey: string;
  /** Número de ítem o etiqueta corta que se muestra en la tabla */
  item: string;
  desc: string;
  brand: string;
  unit: 'Pza' | 'm' | 'Rollo';
  skuF: string;
  skuV: string;
  priceF: number;
  priceV: number;
}

const NO_SKU = '—';
export const REF_PRICE_TAG = '(precio ref.)';

/** Materiales de cantidad calculada con precio fijo (código verificado). */
export const MATERIALS = {
  // 1. Cajas
  box_oct: { skuKey: 'box_oct_44', item: '1.1', desc: 'Caja octogonal 4" acero galvanizado KO 1/2"-3/4"', brand: 'Metálica UL', unit: 'Pza', skuF: '11054530', skuV: '160142', priceF: 1.0, priceV: 0.7 },
  tapa_oct: { skuKey: 'box_oct_44', item: '1.2', desc: 'Tapadera ciega para caja octogonal 4" acero galv.', brand: 'Metálica UL', unit: 'Pza', skuF: '49634230', skuV: '21593', priceF: 0.75, priceV: 0.7 },
  box_sq: { skuKey: 'box_sq_44', item: '1.3', desc: 'Caja cuadrada 4×4" acero galv. uso pesado', brand: 'Metálica UL', unit: 'Pza', skuF: '11054430', skuV: '3035', priceF: 1.55, priceV: 1.55 },
  tapa_sq: { skuKey: 'box_sq_44', item: '1.4', desc: 'Tapadera ciega para caja cuadrada 4×4" acero galv.', brand: 'Metálica UL', unit: 'Pza', skuF: '49634330', skuV: '24765', priceF: 1.25, priceV: 0.95 },
  box_rec: { skuKey: 'box_handy_24', item: '1.5', desc: 'Caja rectangular plástica 4×2" (Chalupa empotrar)', brand: 'PBOX-50G PVC', unit: 'Pza', skuF: '753121', skuV: '62677', priceF: 0.5, priceV: 0.45 },

  // 2. Mecanismos
  toma_120: { skuKey: 'toma_120', item: '2.1', desc: 'Tomacorriente doble polarizado empotrar 15A 125V', brand: 'EAGLE 270W', unit: 'Pza', skuF: '520377', skuV: '61679', priceF: 0.8, priceV: 0.8 },
  placa_toma: { skuKey: 'placa_toma_eagle', item: '2.2', desc: 'Placa sencilla para tomacorriente doble baquelita', brand: 'EAGLE 2132', unit: 'Pza', skuF: '49001530', skuV: '11968', priceF: 0.3, priceV: 0.3 },
  toma_gfci: { skuKey: 'toma_gfci', item: '2.3', desc: 'Tomacorriente GFCI 15A/20A 125V autoprueba', brand: 'EAGLE 1018', unit: 'Pza', skuF: '730606', skuV: '121969', priceF: 24.0, priceV: 15.95 },
  toma_240: { skuKey: 'toma_240', item: '2.4', desc: 'Tomacorriente especial empotrar 240V/250V 50A', brand: 'EAGLE 32', unit: 'Pza', skuF: '8458030', skuV: '14856', priceF: 4.5, priceV: 5.95 },
  lum_18w: { skuKey: 'lum_panel_18w', item: '2.5', desc: 'Luminaria Panel LED superficial 18W luz blanca', brand: 'Tecnolite / RCA', unit: 'Pza', skuF: '575482', skuV: '414985', priceF: 8.5, priceV: 4.85 },
  sw_1v: { skuKey: 'sw_simple', item: '2.6', desc: 'Switch sencillo (1 vía) dado Bticino Matix Go', brand: 'Bticino JW4001', unit: 'Pza', skuF: '749716', skuV: '450399', priceF: 4.25, priceV: 3.5 },
  sw_3v: { skuKey: 'sw_3way', item: '2.7', desc: 'Switch 3 vías (cambio) dado Bticino Matix Go', brand: 'Bticino JW4003', unit: 'Pza', skuF: '749787', skuV: '450402', priceF: 5.0, priceV: 4.25 },
  chasis_m: { skuKey: 'chasis_matix', item: '2.8', desc: 'Soporte / Chasis 3 módulos Bticino Matix Go', brand: 'Bticino J4703M3', unit: 'Pza', skuF: '749532', skuV: '450432', priceF: 1.05, priceV: 1.05 },
  placa_m1: { skuKey: 'placa_matix', item: '2.9', desc: 'Placa 1 módulo Bticino Matix Go', brand: 'Bticino JA4803M1', unit: 'Pza', skuF: '749534', skuV: '450436', priceF: 2.6, priceV: 1.95 },
  placa_m2: { skuKey: 'placa_matix', item: '2.10', desc: 'Placa 2 módulos Bticino Matix Go', brand: 'Bticino JA4803M2', unit: 'Pza', skuF: '749600', skuV: '450439', priceF: 1.95, priceV: 1.9 },
  placa_m3: { skuKey: 'placa_matix', item: '2.11', desc: 'Placa 3 módulos Bticino Matix Go', brand: 'Bticino JA4803M3 (precio ref.)', unit: 'Pza', skuF: '—', skuV: '—', priceF: 2.95, priceV: 2.75 },

  // 3. Conductores (#14 a #10 por color) — USD por metro
  w14_r: { skuKey: 'cable_thhn_14', item: '#14 AWG', desc: 'Alambre THHN Cobre #14 Rojo (Fase alumbrado y retornos)', brand: 'Phelps Dodge / Viakon', unit: 'm', skuF: '49923137', skuV: '46344', priceF: 0.5, priceV: 0.7 },
  w14_b: { skuKey: 'cable_thhn_14', item: '#14 AWG', desc: 'Alambre THHN Cobre #14 Blanco (Neutro alumbrado)', brand: 'Phelps Dodge / Viakon', unit: 'm', skuF: '3617637', skuV: '444762', priceF: 0.65, priceV: 0.5 },
  w14_a: { skuKey: 'cable_thhn_14', item: '#14 AWG', desc: 'Alambre THHN Cobre #14 Amarillo (Viajeros 3 vías / retornos)', brand: 'Phelps Dodge / Viakon', unit: 'm', skuF: '632979', skuV: '46300', priceF: 0.5, priceV: 0.65 },
  w12_n: { skuKey: 'cable_thhn_12', item: '#12 AWG', desc: 'Alambre THHN Cobre #12 Negro (Fase L1 tomas)', brand: 'Phelps Dodge / Viakon', unit: 'm', skuF: '17617037', skuV: '2732', priceF: 0.85, priceV: 0.85 },
  w12_r: { skuKey: 'cable_thhn_12', item: '#12 AWG', desc: 'Alambre THHN Cobre #12 Rojo (Fase L2 tomas)', brand: 'Phelps Dodge / Viakon', unit: 'm', skuF: '49920437', skuV: '444768', priceF: 0.75, priceV: 0.85 },
  w12_b: { skuKey: 'cable_thhn_12', item: '#12 AWG', desc: 'Alambre THHN Cobre #12 Blanco (Neutro tomas 120V)', brand: 'Phelps Dodge / Viakon', unit: 'm', skuF: '49948637', skuV: '46338', priceF: 0.75, priceV: 0.85 },
  w12_v: { skuKey: 'cable_thhn_12', item: '#12 AWG', desc: 'Alambre THHN Cobre #12 Verde (Puesta a tierra ramales)', brand: 'Phelps Dodge / Viakon', unit: 'm', skuF: '3618837', skuV: '437434', priceF: 0.85, priceV: 0.8395 },
  w10_n: { skuKey: 'cable_thhn_10', item: '#10 AWG', desc: 'Cable THHN Cobre #10 Negro (Fuerza 240V L1)', brand: 'Phelps Dodge / Viakon', unit: 'm', skuF: '520413', skuV: '444771', priceF: 1.2, priceV: 1.25 },
  w10_r: { skuKey: 'cable_thhn_10', item: '#10 AWG', desc: 'Cable THHN Cobre #10 Rojo (Fuerza 240V L2)', brand: 'Phelps Dodge / Viakon', unit: 'm', skuF: '3619637', skuV: '444772', priceF: 1.45, priceV: 1.25 },
  w10_b: { skuKey: 'cable_thhn_10', item: '#10 AWG', desc: 'Cable THHN Cobre #10 Blanco (Neutro fuerza)', brand: 'Phelps Dodge / Viakon', unit: 'm', skuF: '13759537', skuV: '444770', priceF: 1.45, priceV: 1.25 },
  w10_v: { skuKey: 'cable_thhn_10', item: '#10 AWG', desc: 'Cable THHN Cobre #10 Verde (Tierra circuitos 240V)', brand: 'Phelps Dodge / Viakon', unit: 'm', skuF: '20015037', skuV: '46336', priceF: 1.45, priceV: 1.45 },
  w6_v: { skuKey: 'cable_thhn_6', item: '#6 AWG', desc: 'Cable THHN Cobre #6 Verde (Electrodo puesta a tierra)', brand: 'Phelps Dodge', unit: 'm', skuF: '10302237', skuV: '444782', priceF: 3.75, priceV: 3.2 },

  // 4. Canalización
  tec_12: { skuKey: 'conduit_tec_12', item: '1/2"', desc: 'Tecnoducto 1/2" corrugado flexible (Amanco/Durman)', brand: 'Durman/Amanco', unit: 'm', skuF: '629985', skuV: '72371', priceF: 0.5, priceV: 0.45 },
  tec_34: { skuKey: 'conduit_tec_34', item: '3/4"', desc: 'Tecnoducto 3/4" corrugado flexible (Amanco/Durman)', brand: 'Durman/Amanco', unit: 'm', skuF: '629987', skuV: '72372', priceF: 0.633, priceV: 0.65 },
  tec_1: { skuKey: 'conduit_tec_1', item: '1"', desc: 'Tecnoducto flexible corrugado 1" acometida', brand: 'PVC Flexible', unit: 'm', skuF: '3652837', skuV: '82025', priceF: 0.8, priceV: 0.9 },
  tec_114: { skuKey: 'conduit_tec_1', item: '1-1/4"', desc: 'Poliducto / tubería PVC 1-1/4" (troncal o acometida)', brand: 'PVC (precio ref.)', unit: 'm', skuF: '—', skuV: '—', priceF: 1.35, priceV: 1.3 },
  tec_112: { skuKey: 'conduit_tec_1', item: '1-1/2"', desc: 'Poliducto / tubería PVC 1-1/2" (troncal o acometida)', brand: 'PVC (precio ref.)', unit: 'm', skuF: '—', skuV: '—', priceF: 1.75, priceV: 1.7 },
  tec_2: { skuKey: 'conduit_tec_1', item: '2"', desc: 'Poliducto / tubería PVC 2" (troncal o acometida)', brand: 'PVC (precio ref.)', unit: 'm', skuF: '—', skuV: '—', priceF: 2.6, priceV: 2.5 },
  con_12: { skuKey: 'conduit_tec_12', item: 'Acc.', desc: 'Conector recto EMT/ducto 1/2" con contratuerca', brand: 'Estándar UL', unit: 'Pza', skuF: '1840037', skuV: '23739', priceF: 0.4, priceV: 0.4 },
  con_34: { skuKey: 'conduit_tec_34', item: 'Acc.', desc: 'Conector recto ducto 3/4" con contratuerca', brand: 'Estándar UL (precio ref.)', unit: 'Pza', skuF: '—', skuV: '—', priceF: 0.55, priceV: 0.55 },
  con_1: { skuKey: 'conduit_tec_1', item: 'Acc.', desc: 'Conector recto ducto 1" o mayor con contratuerca', brand: 'Estándar UL (precio ref.)', unit: 'Pza', skuF: '—', skuV: '—', priceF: 0.95, priceV: 0.95 },
  abraz_12: { skuKey: 'conduit_tec_12', item: 'Acc.', desc: 'Abrazadera uña / omega 1/2" sujeción ducto', brand: 'Estándar UL', unit: 'Pza', skuF: '607386', skuV: '7221', priceF: 0.4, priceV: 0.2 },
  abraz_34: { skuKey: 'conduit_tec_34', item: 'Acc.', desc: 'Abrazadera uña / omega 3/4" sujeción ducto', brand: 'Estándar UL', unit: 'Pza', skuF: '623361', skuV: '7222', priceF: 0.15, priceV: 0.25 },
  cuerpo_t1: { skuKey: 'conduit_tec_1', item: '1"', desc: 'Cuerpo terminal / cabeza de servicio 1" acometida', brand: 'Weatherhead UL', unit: 'Pza', skuF: '12205837', skuV: '454470', priceF: 2.5, priceV: 2.25 },

  // 5. Centro de carga (accesorios fijos)
  ypc_con: { skuKey: 'panel_sqd_qod', item: 'Emp.', desc: 'Conector derivación bimetálico #8-#2 YPC2A8U', brand: 'Burndy / UL', unit: 'Pza', skuF: '585382', skuV: '109966', priceF: 0.95, priceV: 1.5 },
  gnd_rod: { skuKey: 'ground_rod', item: 'GND', desc: 'Varilla Copperweld 5/8" puesta a tierra', brand: 'Copperweld UL', unit: 'Pza', skuF: '553857', skuV: '45769', priceF: 18.95, priceV: 11.25 },
  cepo_58: { skuKey: 'ground_rod', item: 'GND', desc: 'Cepo / grapa bronce para varilla 5/8"', brand: 'Bronce UL', unit: 'Pza', skuF: '50495737', skuV: '3494', priceF: 1.5, priceV: 1.5 },

  // 6. Empalmes y consumibles
  sc_red: { skuKey: 'scotchlok_red', item: '6.1', desc: 'Conector aislado 3M Scotchlok Rojo (18-10 AWG) - Sugerido auto', brand: '3M Original', unit: 'Pza', skuF: '49934537', skuV: '22549', priceF: 0.26, priceV: 0.25 },
  sc_yel: { skuKey: 'scotchlok_yellow', item: '6.2', desc: 'Conector aislado 3M Scotchlok Amarillo (18-12 AWG) - Sugerido auto', brand: '3M Original', unit: 'Pza', skuF: '49540237', skuV: '22548', priceF: 0.26, priceV: 0.25 },
  cinta_33: { skuKey: 'wire_nuts_ideal', item: '6.3', desc: 'Cinta aislante eléctrica 3M Scotch Super 33+ (3/4"×20m)', brand: '3M Super 33+', unit: 'Rollo', skuF: '1440437', skuV: '22536', priceF: 7.0, priceV: 6.95 },
  torn_gol: { skuKey: 'box_oct_44', item: '6.4', desc: 'Tornillo goloso zincado 1/2" fijación dispositivos', brand: 'Estándar', unit: 'Pza', skuF: '9898509', skuV: '38527', priceF: 0.05, priceV: 0.05 },
  torn_p8: { skuKey: 'box_oct_44', item: '6.5', desc: 'Tornillo punta broca #8×1/2" fijación abrazaderas', brand: 'Estándar', unit: 'Pza', skuF: '550081', skuV: '466481', priceF: 0.0085, priceV: 0.012 },
} as const satisfies Record<string, CatalogEntry>;

export type MaterialId = keyof typeof MATERIALS;

// ------------------------------------------------------------------ conductores #8 y mayores
interface BigWirePrice {
  f: number;
  v: number;
  skuF?: Partial<Record<BigWireRole, string>>;
  skuV?: Partial<Record<BigWireRole, string>>;
}
export type BigWireRole = 'hot' | 'neu' | 'gnd';

/** USD por metro. Solo #8 tiene SKU verificado; el resto es precio referencial. */
export const BIG_WIRE_PRICES: Partial<Record<Awg, BigWirePrice>> = {
  '8': { f: 2.05, v: 2.05, skuF: { hot: '728119', neu: '11537937' }, skuV: { hot: '444776', neu: '444775' } },
  '6': { f: 3.25, v: 3.1 },
  '4': { f: 5.1, v: 4.9 },
  '2': { f: 7.9, v: 7.6 },
  '1/0': { f: 12.5, v: 12.0 },
  '2/0': { f: 15.5, v: 15.0 },
  '3/0': { f: 19.5, v: 18.8 },
  '4/0': { f: 24.0, v: 23.0 },
};

const ROLE_LABEL: Record<BigWireRole, string> = { hot: 'Negro/Rojo (fases)', neu: 'Blanco (neutro)', gnd: 'Verde (tierra)' };

export function bigWireEntry(awg: string, role: BigWireRole): CatalogEntry {
  const p = BIG_WIRE_PRICES[awg as Awg] ?? { f: 3.0, v: 3.0 };
  return {
    skuKey: awg === '8' ? 'cable_thhn_8' : 'cable_thhn_6',
    item: `#${awg} AWG`,
    desc: `Cable THHN Cobre #${awg} ${ROLE_LABEL[role]} — ramales 240V y acometida`,
    brand: p.skuF ? 'Viakon / Phelps' : `Viakon / Phelps ${REF_PRICE_TAG}`,
    unit: 'm',
    skuF: p.skuF?.[role] ?? NO_SKU,
    skuV: p.skuV?.[role] ?? NO_SKU,
    priceF: p.f,
    priceV: p.v,
  };
}

// ------------------------------------------------------------------ tableros
const PANEL_PRICES: Record<string, { d: string; skuF: string; skuV: string; f: number; v: number; brand: string }> = {
  TLM412C: { d: 'Caja térmica 4 esp. GE/ABB TLM412C (Zapatas 125A)', skuF: NO_SKU, skuV: NO_SKU, f: 29.5, v: 27.95, brand: `GE / ABB ${REF_PRICE_TAG}` },
  TLM812C: { d: 'Caja térmica 8 esp. GE/ABB TLM812C (Zapatas 125A)', skuF: NO_SKU, skuV: NO_SKU, f: 52.0, v: 48.95, brand: `GE / ABB ${REF_PRICE_TAG}` },
  TLM1212C: { d: 'Caja térmica 12 esp. GE/ABB TLM1212CCU', skuF: '1053730', skuV: '473227', f: 89.0, v: 78.95, brand: 'GE / ABB' },
  TLM1612C: { d: 'Caja térmica 16 esp. GE/ABB TLM1612C', skuF: NO_SKU, skuV: NO_SKU, f: 115.0, v: 109.0, brand: `GE / ABB ${REF_PRICE_TAG}` },
  SQD20: { d: 'Centro de carga 20 esp. 150A', skuF: NO_SKU, skuV: NO_SKU, f: 165.0, v: 159.0, brand: `Square D / GE ${REF_PRICE_TAG}` },
  IND24: { d: 'Centro de carga 24 esp. 200A', skuF: NO_SKU, skuV: NO_SKU, f: 239.0, v: 229.0, brand: `Genérico ${REF_PRICE_TAG}` },
  IND30: { d: 'Centro de carga 30 esp. 225A (residencia grande / comercial)', skuF: NO_SKU, skuV: NO_SKU, f: 295.0, v: 285.0, brand: `Square D / GE ${REF_PRICE_TAG}` },
};

export function panelEntry(panelKey: string, note = ''): CatalogEntry {
  const p = PANEL_PRICES[panelKey] ?? PANEL_PRICES.TLM1212C;
  return { skuKey: 'panel_sqd_qod', item: 'S.E.P.', desc: p.d + note, brand: p.brand, unit: 'Pza', skuF: p.skuF, skuV: p.skuV, priceF: p.f, priceV: p.v };
}

// ------------------------------------------------------------------ breakers
/** Breakers con código verificado: [modelo, SKU Freund, SKU Vidrí, precio Freund, precio Vidrí] */
const KNOWN_BREAKERS: Record<string, [string, string, string, number, number]> = {
  '1P15': ['THQL1115', '8056030', '5062', 7.25, 6.95],
  '1P20': ['THQL1120', '8075030', '5063', 7.25, 7.1],
  '2P30': ['THQL2130', '5012230', '5067', 17.95, 17.95],
};

export function breakerKey(poles: number, amps: number): string {
  return `${Math.min(3, poles)}P${amps}`;
}

export function breakerEntry(poles: number, amps: number): CatalogEntry {
  const key = breakerKey(poles, amps);
  const known = KNOWN_BREAKERS[key];
  const model = known ? known[0] : poles <= 2 ? `THQL${poles}1${amps}` : `3P ${amps}A`;
  const priceF = known ? known[3] : poles === 1 ? 6.5 + amps * 0.06 : poles === 2 ? 14 + amps * 0.13 : 45 + amps * 0.4;
  return {
    skuKey: poles >= 2 ? 'breaker_qo_2p' : 'breaker_qo_1p',
    item: `${poles}P ${amps}A`,
    desc: `Dado térmico enchufable GE/ABB ${model} (${poles}P ${amps}A)`,
    brand: known ? 'GE / ABB' : `GE / ABB ${REF_PRICE_TAG}`,
    unit: 'Pza',
    skuF: known ? known[1] : NO_SKU,
    skuV: known ? known[2] : NO_SKU,
    priceF,
    priceV: known ? known[4] : priceF * 0.97,
  };
}

export function mainBreakerEntry(phases: 1 | 2 | 3, amps: number): CatalogEntry {
  const poles = phases === 3 ? '3P' : phases === 2 ? '2P' : '1P';
  return {
    skuKey: 'breaker_qo_2p',
    item: 'Main',
    desc: `Breaker principal ${poles} ${amps}A (según cuadro de balanceo)`,
    brand: `GE / ABB ${REF_PRICE_TAG}`,
    unit: 'Pza',
    skuF: NO_SKU,
    skuV: NO_SKU,
    priceF: 30 + amps * 0.3,
    priceV: 28 + amps * 0.3,
  };
}
