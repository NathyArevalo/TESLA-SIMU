/**
 * Ferreterías de El Salvador (Freund y Vidrí): fichas de los artículos con su código (SKU), precio
 * de referencia e ilustraciones vectoriales realistas para la tabla y galería de materiales.
 */
import type { BomItem } from '../../core/bom/bom.ts';
import { escHtml } from '../dom.ts';
import { showToast } from '../toast.ts';

export interface HardwareStoreItem {
  name: string;
  brand: string;
  freundSku: string;
  freundPrice: number;
  vidriSku: string;
  vidriPrice: number;
  unit: string;
  spec?: string;
  /** Miniatura SVG realista que se muestra en la tabla de materiales */
  svgThumb: string;
}

export function getFreundProductUrl(sku: string): string {
  return `https://www.freundferreteria.com/productos?Keyword=${encodeURIComponent(String(sku || '').trim())}`;
}

export function getVidriProductUrl(sku: string): string {
  return `https://www.vidri.com.sv/producto/${encodeURIComponent(String(sku || '').trim())}`;
}

export function copySkuToClipboard(sku: string, storeName: string): void {
  const clean = String(sku || '').trim();
  if (!clean) return;
  navigator.clipboard?.writeText(clean).catch(() => {});
  showToast(`📋 Código ${storeName} copiado: ${clean}`);
}

/** Genera un rollo de cable THHN realista con el color real del aislamiento, hebras de cobre y etiqueta AWG. */
export function wireCoilSvg(jacketHex: string, jacketStroke: string, awgLabel: string, cls = 'w-10 h-10'): string {
  const txtCol = jacketHex === '#f8fafc' || jacketHex === '#facc15' ? '#0f172a' : '#ffffff';
  return `<svg viewBox="0 0 64 64" class="${cls} drop-shadow inline-block" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="32" cy="34" rx="24" ry="20" fill="${jacketStroke}" opacity="0.45"/>
    <circle cx="32" cy="31" r="23" fill="${jacketHex}" stroke="${jacketStroke}" stroke-width="2.2"/>
    <circle cx="32" cy="31" r="18.5" fill="none" stroke="${jacketStroke}" stroke-width="1.3" stroke-dasharray="5,2"/>
    <circle cx="32" cy="31" r="14.5" fill="none" stroke="${jacketStroke}" stroke-width="1.3"/>
    <circle cx="32" cy="31" r="9.5" fill="#090d16" stroke="#475569" stroke-width="1.6"/>
    <!-- Punta pelada con cobre brillante -->
    <path d="M 48 16 L 56 9" stroke="${jacketHex}" stroke-width="4.2" stroke-linecap="round"/>
    <path d="M 55 10 L 60 5" stroke="#f59e0b" stroke-width="2.6" stroke-linecap="round"/>
    <rect x="15" y="45" width="34" height="13" rx="3.5" fill="${jacketHex}" stroke="#0f172a" stroke-width="1.2"/>
    <text x="32" y="54" text-anchor="middle" font-size="8" font-weight="900" fill="${txtCol}" font-family="monospace">${escHtml(awgLabel)}</text>
  </svg>`;
}

export const HARDWARE_STORE_CATALOG: Readonly<Record<string, HardwareStoreItem>> = {
  toma_120: {
    name: 'Tomacorriente doble polarizado empotrar 15A 125V Blanco (EAGLE)',
    brand: 'EAGLE Mod. 270W / KOB-77',
    freundSku: '520377',
    freundPrice: 0.8,
    vidriSku: '61679',
    vidriPrice: 0.8,
    unit: 'Pza',
    spec: 'NEMA 5-15R polarizado con tierra física • Código directo web verificado',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <!-- Orejas metálicas galvanizadas -->
      <rect x="25" y="2" width="14" height="6" rx="1.5" fill="#94a3b8" stroke="#475569"/>
      <circle cx="32" cy="5" r="1.5" fill="#0f172a"/>
      <rect x="25" y="56" width="14" height="6" rx="1.5" fill="#94a3b8" stroke="#475569"/>
      <circle cx="32" cy="59" r="1.5" fill="#0f172a"/>
      <!-- Cuerpo marfil/blanco Eagle -->
      <rect x="16" y="7" width="32" height="50" rx="5" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.8"/>
      <!-- Toma superior -->
      <rect x="20" y="11" width="24" height="18" rx="7" fill="#e2e8f0" stroke="#cbd5e1" stroke-width="1.2"/>
      <rect x="25.5" y="14" width="2.4" height="7.5" rx="0.8" fill="#0f172a"/>
      <rect x="36" y="15" width="2.4" height="6" rx="0.8" fill="#0f172a"/>
      <path d="M 29.5 25 A 2.5 2.5 0 0 1 34.5 25 L 34.5 27 L 29.5 27 Z" fill="#0f172a"/>
      <!-- Tornillo central -->
      <circle cx="32" cy="32" r="2.2" fill="#cbd5e1" stroke="#64748b"/>
      <!-- Toma inferior -->
      <rect x="20" y="35" width="24" height="18" rx="7" fill="#e2e8f0" stroke="#cbd5e1" stroke-width="1.2"/>
      <rect x="25.5" y="38" width="2.4" height="7.5" rx="0.8" fill="#0f172a"/>
      <rect x="36" y="39" width="2.4" height="6" rx="0.8" fill="#0f172a"/>
      <path d="M 29.5 49 A 2.5 2.5 0 0 1 34.5 49 L 34.5 51 L 29.5 51 Z" fill="#0f172a"/>
      <!-- Tornillos laterales bronce/plata -->
      <circle cx="15" cy="19" r="2" fill="#d97706"/><circle cx="49" cy="19" r="2" fill="#e2e8f0"/>
      <circle cx="15" cy="45" r="2" fill="#d97706"/><circle cx="49" cy="48" r="2.2" fill="#10b981"/>
    </svg>`,
  },
  placa_toma_eagle: {
    name: 'Placa sencilla para tomacorriente doble (EAGLE baquelita)',
    brand: 'EAGLE 2132W / 2132V',
    freundSku: '49001530',
    freundPrice: 0.3,
    vidriSku: '11968',
    vidriPrice: 0.3,
    unit: 'Pza',
    spec: 'Baquelita blanca/marfil para receptáculo duplex NEMA 5-15R',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="13" y="5" width="38" height="54" rx="5" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.8"/>
      <rect x="16" y="8" width="32" height="48" rx="3.5" fill="none" stroke="#e2e8f0" stroke-width="1.2"/>
      <rect x="21" y="13" width="22" height="15" rx="7" fill="#1e293b" stroke="#cbd5e1"/>
      <circle cx="32" cy="32" r="2.2" fill="#e2e8f0" stroke="#64748b"/>
      <rect x="21" y="36" width="22" height="15" rx="7" fill="#1e293b" stroke="#cbd5e1"/>
    </svg>`,
  },
  toma_gfci: {
    name: 'Tomacorriente GFCI 15A/20A 125V (EAGLE)',
    brand: 'EAGLE Mod. 1018 / TST20W',
    freundSku: '730606',
    freundPrice: 24.0,
    vidriSku: '121969',
    vidriPrice: 15.95,
    unit: 'Pza',
    spec: 'Interrupción de falla a tierra 5mA clase A (Baños, Cocina, Lavandería)',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="13" y="5" width="38" height="54" rx="4.5" fill="#ffffff" stroke="#94a3b8" stroke-width="1.8"/>
      <rect x="19" y="10" width="26" height="44" rx="2" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="1.3"/>
      <!-- Ranuras T-Slot 20A arriba -->
      <path d="M 25 13 V 20 M 23 16.5 H 25.5" stroke="#0f172a" stroke-width="2" stroke-linecap="round"/>
      <line x1="38" y1="13.5" x2="38" y2="19.5" stroke="#0f172a" stroke-width="2" stroke-linecap="round"/>
      <circle cx="32" cy="22" r="2" fill="#0f172a"/>
      <!-- Botones TEST y RESET -->
      <rect x="21.5" y="27" width="9.5" height="8" rx="1.2" fill="#ef4444" stroke="#991b1b" stroke-width="0.8"/>
      <text x="26.2" y="32.2" font-size="3.4" font-weight="900" fill="#ffffff" text-anchor="middle">RESET</text>
      <rect x="33" y="27" width="9.5" height="8" rx="1.2" fill="#1e293b" stroke="#0f172a" stroke-width="0.8"/>
      <text x="37.7" y="32.2" font-size="3.4" font-weight="900" fill="#e2e8f0" text-anchor="middle">TEST</text>
      <circle cx="41" cy="38" r="1.8" fill="#10b981"/>
      <!-- Ranuras abajo -->
      <path d="M 25 40 V 47 M 23 43.5 H 25.5" stroke="#0f172a" stroke-width="2" stroke-linecap="round"/>
      <line x1="38" y1="40.5" x2="38" y2="46.5" stroke="#0f172a" stroke-width="2" stroke-linecap="round"/>
      <circle cx="32" cy="49.5" r="2" fill="#0f172a"/>
    </svg>`,
  },
  toma_wp: {
    name: 'Tomacorriente Intemperie WP con Tapa Burbuja NEMA 3R',
    brand: 'Cooper / Eagle Weatherproof',
    freundSku: '730606',
    freundPrice: 24.0,
    vidriSku: '121969',
    vidriPrice: 15.95,
    unit: 'Pza',
    spec: 'Protección GFCI exterior / zona húmeda',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="11" y="7" width="42" height="50" rx="6" fill="#475569" stroke="#94a3b8" stroke-width="1.8"/>
      <rect x="16" y="12" width="32" height="40" rx="5" fill="#bae6fd" fill-opacity="0.38" stroke="#38bdf8" stroke-width="1.6"/>
      <rect x="23" y="17" width="18" height="30" rx="2" fill="#f8fafc" fill-opacity="0.75"/>
      <rect x="25" y="29" width="6" height="5" rx="1" fill="#ef4444"/>
      <rect x="33" y="29" width="6" height="5" rx="1" fill="#0f172a"/>
    </svg>`,
  },
  toma_240: {
    name: 'Tomacorriente especial empotrar 240V/250V 50A (cocina/secadora)',
    brand: 'EAGLE Mod. 32 / Cooper',
    freundSku: '8458030',
    freundPrice: 4.5,
    vidriSku: '14856',
    vidriPrice: 5.95,
    unit: 'Pza',
    spec: 'Receptáculo 240V 2F+N/T para Estufa y Secadora',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="8" y="8" width="48" height="48" rx="6" fill="#cbd5e1" stroke="#64748b" stroke-width="1.8"/>
      <circle cx="14" cy="14" r="2" fill="#475569"/><circle cx="50" cy="14" r="2" fill="#475569"/>
      <circle cx="14" cy="50" r="2" fill="#475569"/><circle cx="50" cy="50" r="2" fill="#475569"/>
      <circle cx="32" cy="32" r="19" fill="#0f172a" stroke="#334155" stroke-width="2"/>
      <path d="M 29 18 A 3 3 0 0 1 35 18 V 22 H 29 Z" fill="#10b981"/>
      <rect x="20" y="26" width="3.5" height="10" rx="1" fill="#fbbf24"/>
      <rect x="40.5" y="26" width="3.5" height="10" rx="1" fill="#fbbf24"/>
      <rect x="30.2" y="38" width="3.5" height="8" rx="1" fill="#e2e8f0"/>
    </svg>`,
  },
  lum_panel_18w: {
    name: 'Luminaria Panel LED superficial 18W luz blanca/fría',
    brand: 'Tecnolite / RCA',
    freundSku: '575482',
    freundPrice: 8.5,
    vidriSku: '414985',
    vidriPrice: 4.85,
    unit: 'Pza',
    spec: 'Panel LED 18W 120V alto brillo para techo/cielo falso',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <!-- Driver LED superior -->
      <rect x="22" y="4" width="20" height="8" rx="2" fill="#f97316" stroke="#9a3412"/>
      <path d="M 28 12 V 16 M 36 12 V 16" stroke="#475569" stroke-width="1.6"/>
      <!-- Aro aluminio blanco y difusor LED -->
      <circle cx="32" cy="37" r="22" fill="#f8fafc" stroke="#94a3b8" stroke-width="2.2"/>
      <circle cx="32" cy="37" r="17.5" fill="#fef9c3" stroke="#fde047" stroke-width="1.5"/>
      <circle cx="32" cy="37" r="10" fill="#ffffff" opacity="0.85"/>
    </svg>`,
  },
  sw_simple: {
    name: 'Switch sencillo (1 vía / 2 terminales) tipo dado Bticino Matix Go',
    brand: 'Bticino Matix Go JW4001',
    freundSku: '749716',
    freundPrice: 4.25,
    vidriSku: '450399',
    vidriPrice: 3.5,
    unit: 'Pza',
    spec: 'Interruptor unipolar 15A blanco modular',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="19" y="8" width="26" height="48" rx="4" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.8"/>
      <rect x="22" y="12" width="20" height="40" rx="2.5" fill="#e2e8f0" stroke="#cbd5e1"/>
      <line x1="28" y1="32" x2="36" y2="32" stroke="#38bdf8" stroke-width="2.2" stroke-linecap="round"/>
      <text x="32" y="50" text-anchor="middle" font-size="5.5" font-weight="900" fill="#64748b">1P 15A</text>
    </svg>`,
  },
  sw_3way: {
    name: 'Switch 3 vías (cambio) tipo dado Bticino Matix Go blanco 15A',
    brand: 'Bticino Matix Go JW4003',
    freundSku: '749787',
    freundPrice: 5.0,
    vidriSku: '450402',
    vidriPrice: 4.25,
    unit: 'Pza',
    spec: 'Conmutador de 3 vías para pasillos y escaleras',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="19" y="8" width="26" height="48" rx="4" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.8"/>
      <rect x="22" y="12" width="20" height="40" rx="2.5" fill="#e2e8f0" stroke="#cbd5e1"/>
      <path d="M 27 28 L 32 23 L 37 28 M 27 36 L 32 41 L 37 36" fill="none" stroke="#d97706" stroke-width="1.8" stroke-linecap="round"/>
      <text x="32" y="50" text-anchor="middle" font-size="5.8" font-weight="900" fill="#b45309">3-WAY</text>
    </svg>`,
  },
  chasis_matix: {
    name: 'Soporte / chasis plástico 3 módulos Bticino Matix Go',
    brand: 'Bticino J4703M3',
    freundSku: '749532',
    freundPrice: 1.05,
    vidriSku: '450432',
    vidriPrice: 1.05,
    unit: 'Pza',
    spec: 'Chasis portamecanismos para dados Matix Go',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="8" y="14" width="48" height="36" rx="4" fill="#3b82f6" stroke="#1d4ed8" stroke-width="1.8"/>
      <rect x="15" y="20" width="10" height="24" rx="1" fill="#0f172a"/>
      <rect x="27" y="20" width="10" height="24" rx="1" fill="#0f172a"/>
      <rect x="39" y="20" width="10" height="24" rx="1" fill="#0f172a"/>
      <circle cx="11.5" cy="32" r="2" fill="#e2e8f0"/><circle cx="52.5" cy="32" r="2" fill="#e2e8f0"/>
    </svg>`,
  },
  placa_matix: {
    name: 'Placa sencilla (1 módulo) Bticino Matix Go sin soporte',
    brand: 'Bticino JA4803M1',
    freundSku: '749534',
    freundPrice: 2.6,
    vidriSku: '450436',
    vidriPrice: 1.95,
    unit: 'Pza',
    spec: 'Placa decorativa 1 módulo (doble: Freund 749600 / Vidrí 450439)',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="11" y="10" width="42" height="44" rx="5" fill="#ffffff" stroke="#94a3b8" stroke-width="1.8"/>
      <rect x="14" y="13" width="36" height="38" rx="3.5" fill="none" stroke="#e2e8f0"/>
      <rect x="25" y="19" width="14" height="26" rx="2" fill="#0f172a" stroke="#cbd5e1"/>
    </svg>`,
  },
  box_oct_44: {
    name: 'Caja octogonal 4" metálica con knockouts 1/2" y 3/4"',
    brand: 'Metálica UL',
    freundSku: '11054530',
    freundPrice: 1.0,
    vidriSku: '160142',
    vidriPrice: 0.7,
    unit: 'Pza',
    spec: 'Caja octogonal de techo/losa + tapadera (49634230 / 21593)',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <polygon points="21,8 43,8 56,21 56,43 43,56 21,56 8,43 8,21" fill="#94a3b8" stroke="#475569" stroke-width="2"/>
      <polygon points="23,12 41,12 52,23 52,41 41,52 23,52 12,41 12,23" fill="#475569" stroke="#334155" stroke-width="1.4"/>
      <circle cx="32" cy="32" r="6.5" fill="none" stroke="#cbd5e1" stroke-width="1.4" stroke-dasharray="4,2"/>
      <circle cx="20" cy="24" r="4" fill="none" stroke="#cbd5e1" stroke-dasharray="3,2"/>
      <circle cx="44" cy="40" r="4" fill="none" stroke="#cbd5e1" stroke-dasharray="3,2"/>
      <rect x="29" y="8" width="6" height="4" fill="#e2e8f0"/><rect x="29" y="52" width="6" height="4" fill="#e2e8f0"/>
    </svg>`,
  },
  box_handy_24: {
    name: 'Caja rectangular plástica 4×2" PVC para empotrar',
    brand: 'PBOX-50G / PVC',
    freundSku: '753121',
    freundPrice: 0.5,
    vidriSku: '62677',
    vidriPrice: 0.45,
    unit: 'Pza',
    spec: 'Chalupa 4×2" para tomas e interruptores en pared',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="16" y="7" width="32" height="50" rx="4" fill="#2563eb" stroke="#1d4ed8" stroke-width="2"/>
      <rect x="20" y="11" width="24" height="42" rx="2" fill="#1e3a8a" stroke="#60a5fa" stroke-width="1"/>
      <circle cx="32" cy="22" r="5" fill="none" stroke="#93c5fd" stroke-dasharray="3,2"/>
      <circle cx="32" cy="42" r="5" fill="none" stroke="#93c5fd" stroke-dasharray="3,2"/>
      <rect x="29" y="7" width="6" height="4" fill="#bfdbfe"/><rect x="29" y="53" width="6" height="4" fill="#bfdbfe"/>
    </svg>`,
  },
  box_sq_44: {
    name: 'Caja cuadrada 4×4" acero galv. KO 1/2"-3/4"',
    brand: 'Uso Pesado UL',
    freundSku: '11054430',
    freundPrice: 1.55,
    vidriSku: '3035',
    vidriPrice: 1.55,
    unit: 'Pza',
    spec: 'Caja de paso/derivación 4×4" + tapadera ciega (49634330 / 24765)',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="9" y="9" width="46" height="46" rx="4" fill="#94a3b8" stroke="#475569" stroke-width="2.2"/>
      <rect x="13" y="13" width="38" height="38" rx="2" fill="#475569" stroke="#334155" stroke-width="1.4"/>
      <circle cx="23" cy="23" r="4.5" fill="none" stroke="#cbd5e1" stroke-dasharray="3,2"/>
      <circle cx="41" cy="23" r="4.5" fill="none" stroke="#cbd5e1" stroke-dasharray="3,2"/>
      <circle cx="32" cy="39" r="5.5" fill="none" stroke="#cbd5e1" stroke-dasharray="4,2"/>
      <circle cx="16" cy="48" r="2.5" fill="#10b981"/>
    </svg>`,
  },
  conduit_tec_12: {
    name: 'Tecnoducto 1/2" corrugado flexible (Amanco / Durman)',
    brand: 'Amanco / Durman',
    freundSku: '629985',
    freundPrice: 0.5,
    vidriSku: '72371',
    vidriPrice: 0.45,
    unit: 'm',
    spec: 'Freund rollo 30m ($15.00 = $0.50/m) | Vidrí $0.45/m',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <circle cx="32" cy="32" r="22" fill="none" stroke="#ea580c" stroke-width="8"/>
      <circle cx="32" cy="32" r="22" fill="none" stroke="#fdba74" stroke-width="8" stroke-dasharray="3,4"/>
      <circle cx="32" cy="32" r="14" fill="none" stroke="#c2410c" stroke-width="5"/>
      <rect x="16" y="46" width="32" height="12" rx="3" fill="#0f172a" stroke="#fb923c"/>
      <text x="32" y="54.5" text-anchor="middle" font-size="8" font-weight="900" fill="#fdba74" font-family="monospace">1/2"</text>
    </svg>`,
  },
  conduit_tec_34: {
    name: 'Tecnoducto 3/4" corrugado flexible (Amanco / Durman)',
    brand: 'Amanco / Durman',
    freundSku: '629987',
    freundPrice: 0.633,
    vidriSku: '72372',
    vidriPrice: 0.65,
    unit: 'm',
    spec: 'Freund rollo 30m ($19.00 = $0.633/m) | Vidrí $0.65/m',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <circle cx="32" cy="32" r="22" fill="none" stroke="#d97706" stroke-width="10"/>
      <circle cx="32" cy="32" r="22" fill="none" stroke="#fde68a" stroke-width="10" stroke-dasharray="3.5,4"/>
      <rect x="16" y="46" width="32" height="12" rx="3" fill="#0f172a" stroke="#fbbf24"/>
      <text x="32" y="54.5" text-anchor="middle" font-size="8" font-weight="900" fill="#fde68a" font-family="monospace">3/4"</text>
    </svg>`,
  },
  conduit_tec_1: {
    name: 'Tecnoducto / tubo conduit flexible corrugado 1" (25.4 mm)',
    brand: 'PVC Flexible 1"',
    freundSku: '3652837',
    freundPrice: 0.8,
    vidriSku: '82025',
    vidriPrice: 0.9,
    unit: 'm',
    spec: 'Ducto de acometida principal 1" (admite hasta 6 cond. #8)',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <circle cx="32" cy="32" r="22" fill="none" stroke="#0284c7" stroke-width="11"/>
      <circle cx="32" cy="32" r="22" fill="none" stroke="#7dd3fc" stroke-width="11" stroke-dasharray="4,4"/>
      <rect x="16" y="46" width="32" height="12" rx="3" fill="#0f172a" stroke="#38bdf8"/>
      <text x="32" y="54.5" text-anchor="middle" font-size="8" font-weight="900" fill="#7dd3fc" font-family="monospace">1" PVC</text>
    </svg>`,
  },
  cable_thhn_14: {
    name: 'Cable/Alambre THHN Cobre #14 AWG (600V 90°C)',
    brand: 'Enerwire / Phelps Dodge / Viakon',
    freundSku: '49923137',
    freundPrice: 0.5,
    vidriSku: '46344',
    vidriPrice: 0.7,
    unit: 'm',
    spec: 'Rojo 49923137/46344 | Blanco 3617637/444762 | Amarillo 632979/46300',
    svgThumb: wireCoilSvg('#dc2626', '#991b1b', '#14 AWG'),
  },
  cable_thhn_12: {
    name: 'Cable/Alambre THHN Cobre #12 AWG (600V 90°C)',
    brand: 'Phelps Dodge / Enerwire / Viakon',
    freundSku: '17617037',
    freundPrice: 0.85,
    vidriSku: '2732',
    vidriPrice: 0.85,
    unit: 'm',
    spec: 'Negro 17617037/2732 | Blanco 49948637/46338 | Rojo 49920437/444768 | Verde 3618837/437434',
    svgThumb: wireCoilSvg('#1e293b', '#475569', '#12 AWG'),
  },
  cable_thhn_10: {
    name: 'Cable/Alambre THHN Cobre #10 AWG (600V 90°C)',
    brand: 'Phelps Dodge / Enerwire / Viakon',
    freundSku: '520413',
    freundPrice: 1.2,
    vidriSku: '444771',
    vidriPrice: 1.25,
    unit: 'm',
    spec: 'Negro 520413/444771 | Rojo 3619637/444772 | Blanco 13759537/444770 | Verde 20015037/46336',
    svgThumb: wireCoilSvg('#0f172a', '#38bdf8', '#10 AWG'),
  },
  cable_thhn_8: {
    name: 'Cable THHN Cobre #8 AWG (600V 90°C)',
    brand: 'Viakon / Phelps Dodge',
    freundSku: '728119',
    freundPrice: 2.05,
    vidriSku: '444776',
    vidriPrice: 2.05,
    unit: 'm',
    spec: 'Negro 728119/444776 | Blanco 11537937/444775 (50A @75°C / 55A @90°C)',
    svgThumb: wireCoilSvg('#1e293b', '#f59e0b', '#8 AWG'),
  },
  cable_thhn_6: {
    name: 'Cable THHN AWG #6 Verde (Puesta a tierra principal)',
    brand: 'Phelps Dodge / Viakon',
    freundSku: '10302237',
    freundPrice: 3.75,
    vidriSku: '444782',
    vidriPrice: 3.2,
    unit: 'm',
    spec: 'Conductor de puesta a tierra del tablero S.E.P. a varilla Copperweld',
    svgThumb: wireCoilSvg('#16a34a', '#14532d', '#6 GND'),
  },
  breaker_qo_1p: {
    name: 'Dado térmico (Breaker enchufable) GE/ABB THQL 1 Polo (15A / 20A)',
    brand: 'General Electric / ABB',
    freundSku: '8075030',
    freundPrice: 7.25,
    vidriSku: '5063',
    vidriPrice: 7.1,
    unit: 'Pza',
    spec: '15A THQL1115: Freund 8056030 / Vidrí 5062 | 20A THQL1120: Freund 8075030 / Vidrí 5063',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="18" y="6" width="28" height="52" rx="4" fill="#0f172a" stroke="#475569" stroke-width="1.8"/>
      <circle cx="32" cy="12" r="3" fill="#cbd5e1" stroke="#334155"/>
      <rect x="22" y="18" width="20" height="20" rx="2.5" fill="#020617" stroke="#334155"/>
      <rect x="24" y="20" width="16" height="10" rx="1.8" fill="#2563eb"/>
      <text x="32" y="27.5" font-size="6.5" font-weight="900" fill="#ffffff" text-anchor="middle" font-family="monospace">20A</text>
      <text x="32" y="47" font-size="5.8" font-weight="900" fill="#94a3b8" text-anchor="middle">GE THQL</text>
      <text x="32" y="54" font-size="5" font-weight="800" fill="#10b981" text-anchor="middle">1 POLO</text>
    </svg>`,
  },
  breaker_qo_2p: {
    name: 'Dado térmico (Breaker enchufable) GE/ABB THQL 2 Polos 30A',
    brand: 'General Electric / ABB',
    freundSku: '5012230',
    freundPrice: 17.95,
    vidriSku: '5067',
    vidriPrice: 17.95,
    unit: 'Pza',
    spec: 'THQL2130 2 Polos 30A maneta enlazada para Estufa / Secadora 240V',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="10" y="6" width="44" height="52" rx="4" fill="#0f172a" stroke="#475569" stroke-width="1.8"/>
      <line x1="32" y1="7" x2="32" y2="57" stroke="#334155" stroke-width="1"/>
      <circle cx="21" cy="12" r="2.8" fill="#cbd5e1"/><circle cx="43" cy="12" r="2.8" fill="#cbd5e1"/>
      <rect x="14" y="19" width="36" height="19" rx="2.5" fill="#020617" stroke="#334155"/>
      <!-- Barra común de disparo 2P -->
      <rect x="16" y="21" width="32" height="10" rx="2" fill="#e11d48"/>
      <text x="32" y="28.5" font-size="6.5" font-weight="900" fill="#ffffff" text-anchor="middle" font-family="monospace">2P 30A</text>
      <text x="32" y="48" font-size="5.8" font-weight="900" fill="#cbd5e1" text-anchor="middle">240V THQL</text>
    </svg>`,
  },
  panel_sqd_qod: {
    name: 'Caja térmica / Centro de carga monofásico GE/ABB NEMA 1',
    brand: 'GE / ABB (Electrix alt. Vidrí)',
    freundSku: '1053730',
    freundPrice: 89.0,
    vidriSku: '473227',
    vidriPrice: 78.95,
    unit: 'Pza',
    spec: 'Centro de carga monofásico 120/240V NEMA 1 con barras Neutro y Tierra',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="11" y="5" width="42" height="54" rx="4.5" fill="#94a3b8" stroke="#475569" stroke-width="2"/>
      <rect x="15" y="9" width="34" height="46" rx="2.5" fill="#cbd5e1" stroke="#64748b"/>
      <rect x="21" y="12" width="22" height="5" rx="1" fill="#0f172a"/>
      <rect x="20" y="20" width="24" height="28" rx="2" fill="#0f172a"/>
      <!-- Filas de breakers izquierda y derecha -->
      <rect x="22" y="22" width="9" height="4" rx="0.6" fill="#38bdf8"/><rect x="33" y="22" width="9" height="4" rx="0.6" fill="#38bdf8"/>
      <rect x="22" y="28" width="9" height="4" rx="0.6" fill="#38bdf8"/><rect x="33" y="28" width="9" height="4" rx="0.6" fill="#ef4444"/>
      <rect x="22" y="34" width="9" height="4" rx="0.6" fill="#facc15"/><rect x="33" y="34" width="9" height="4" rx="0.6" fill="#ef4444"/>
      <rect x="22" y="40" width="9" height="4" rx="0.6" fill="#475569"/><rect x="33" y="40" width="9" height="4" rx="0.6" fill="#475569"/>
    </svg>`,
  },
  scotchlok_red: {
    name: 'Conector aislado 3M Scotchlok Rojo (18-10 AWG)',
    brand: '3M Original',
    freundSku: '49934537',
    freundPrice: 0.26,
    vidriSku: '22549',
    vidriPrice: 0.25,
    unit: 'Pza',
    spec: 'Empalme seguro para cajas 4×4" y derivaciones calibre #12 / #10 AWG',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <!-- Aletas laterales 3M Scotchlok Rojo + falda amarilla inferior -->
      <path d="M 20 22 Q 10 28 18 40 L 22 38 Z" fill="#dc2626" stroke="#991b1b"/>
      <path d="M 44 22 Q 54 28 46 40 L 42 38 Z" fill="#dc2626" stroke="#991b1b"/>
      <polygon points="22,10 42,10 39,40 25,40" fill="#ef4444" stroke="#991b1b" stroke-width="1.6"/>
      <rect x="24" y="40" width="16" height="8" rx="2" fill="#facc15" stroke="#ca8a04" stroke-width="1.2"/>
      <ellipse cx="32" cy="10" rx="10" ry="3" fill="#fca5a5" stroke="#991b1b"/>
      <line x1="29" y1="48" x2="27" y2="58" stroke="#d97706" stroke-width="2.2"/>
      <line x1="35" y1="48" x2="37" y2="58" stroke="#b45309" stroke-width="2.2"/>
    </svg>`,
  },
  scotchlok_yellow: {
    name: 'Conector aislado 3M Scotchlok Amarillo (18-12 AWG)',
    brand: '3M Original',
    freundSku: '49540237',
    freundPrice: 0.26,
    vidriSku: '22548',
    vidriPrice: 0.25,
    unit: 'Pza',
    spec: 'Empalme seguro para cajas octogonales y luminarias #14 / #12 AWG',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <path d="M 21 22 Q 12 28 19 39 L 23 37 Z" fill="#eab308" stroke="#a16207"/>
      <path d="M 43 22 Q 52 28 45 39 L 41 37 Z" fill="#eab308" stroke="#a16207"/>
      <polygon points="23,11 41,11 38,40 26,40" fill="#facc15" stroke="#a16207" stroke-width="1.6"/>
      <rect x="25" y="40" width="14" height="7" rx="2" fill="#dc2626" stroke="#991b1b" stroke-width="1"/>
      <ellipse cx="32" cy="11" rx="9" ry="2.8" fill="#fef9c3" stroke="#a16207"/>
      <line x1="29" y1="47" x2="28" y2="57" stroke="#d97706" stroke-width="2"/>
      <line x1="35" y1="47" x2="36" y2="57" stroke="#b45309" stroke-width="2"/>
    </svg>`,
  },
  wire_nuts_ideal: {
    name: 'Cinta aislante eléctrica 3M Scotch Super 33+ (3/4" × 20m)',
    brand: '3M Scotch Super 33+',
    freundSku: '1440437',
    freundPrice: 7.0,
    vidriSku: '22536',
    vidriPrice: 6.95,
    unit: 'Rollo',
    spec: 'Vinilo profesional alta rigidez dieléctrica 600V',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <circle cx="31" cy="32" r="22" fill="#090d16" stroke="#334155" stroke-width="2.2"/>
      <circle cx="31" cy="32" r="14" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
      <circle cx="31" cy="32" r="7.5" fill="#0f172a"/>
      <path d="M 47 17 L 58 22 L 54 30 L 49 26" fill="#090d16" stroke="#475569"/>
      <text x="31" y="22" text-anchor="middle" font-size="5.5" font-weight="900" fill="#dc2626">3M 33+</text>
    </svg>`,
  },
  ground_rod: {
    name: 'Barra Copperweld / polarización tierra 5/8"',
    brand: 'Copperweld UL',
    freundSku: '553857',
    freundPrice: 18.95,
    vidriSku: '45769',
    vidriPrice: 11.25,
    unit: 'Pza',
    spec: 'Freund 5/8"×8ft ($18.95) | Vidrí 5/8"×6ft ($11.25) + Cepo 5/8" (50495737 / 3494)',
    svgThumb: `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <polygon points="29,7 35,7 35,51 32,59 29,51" fill="#d97706" stroke="#78350f" stroke-width="1.5"/>
      <rect x="24" y="13" width="16" height="9" rx="2.5" fill="#fbbf24" stroke="#92400e" stroke-width="1.3"/>
      <circle cx="32" cy="17.5" r="2.2" fill="#451a03"/>
      <path d="M 38 17 Q 49 18 52 8" fill="none" stroke="#16a34a" stroke-width="3" stroke-linecap="round"/>
    </svg>`,
  },
};

/**
 * Ilustración realista específica para CADA partida del BOM (distingue color real de cada rollo de cable,
 * tapas octogonales/cuadradas, placas de 1/2/3 módulos, conectores, abrazaderas, cepo, mufa y tornillos).
 */
export function realisticBomItemSvg(
  it: Pick<BomItem, 'id' | 'skuKey' | 'item' | 'desc'>,
  sizeCls = 'w-10 h-10',
): string {
  const id = it.id;

  // Tapaderas ciegas metálicas
  if (id === 'tapa_oct') {
    return `<svg viewBox="0 0 64 64" class="${sizeCls} drop-shadow inline-block">
      <polygon points="21,9 43,9 55,21 55,43 43,55 21,55 9,43 9,21" fill="#cbd5e1" stroke="#64748b" stroke-width="2"/>
      <circle cx="32" cy="15" r="2.2" fill="#334155"/><circle cx="32" cy="49" r="2.2" fill="#334155"/>
      <text x="32" y="35" text-anchor="middle" font-size="6.5" font-weight="900" fill="#475569">TAPA 4"</text>
    </svg>`;
  }
  if (id === 'tapa_sq') {
    return `<svg viewBox="0 0 64 64" class="${sizeCls} drop-shadow inline-block">
      <rect x="10" y="10" width="44" height="44" rx="4" fill="#cbd5e1" stroke="#64748b" stroke-width="2"/>
      <circle cx="16" cy="16" r="2.2" fill="#334155"/><circle cx="48" cy="48" r="2.2" fill="#334155"/>
      <text x="32" y="35" text-anchor="middle" font-size="6.5" font-weight="900" fill="#475569">TAPA 4×4</text>
    </svg>`;
  }

  // Placas Bticino 2 y 3 módulos
  if (id === 'placa_m2' || id === 'placa_m3') {
    const n = id === 'placa_m3' ? 3 : 2;
    return `<svg viewBox="0 0 64 64" class="${sizeCls} drop-shadow inline-block">
      <rect x="8" y="12" width="48" height="40" rx="5" fill="#ffffff" stroke="#94a3b8" stroke-width="1.8"/>
      ${
        n === 2
          ? `<rect x="18" y="20" width="12" height="24" rx="1.8" fill="#0f172a"/><rect x="34" y="20" width="12" height="24" rx="1.8" fill="#0f172a"/>`
          : `<rect x="13" y="20" width="11" height="24" rx="1.5" fill="#0f172a"/><rect x="26.5" y="20" width="11" height="24" rx="1.5" fill="#0f172a"/><rect x="40" y="20" width="11" height="24" rx="1.5" fill="#0f172a"/>`
      }
    </svg>`;
  }

  // Rollos de cable THHN por color y calibre exactos
  if (id === 'w14_r') return wireCoilSvg('#dc2626', '#991b1b', '#14 ROJO', sizeCls);
  if (id === 'w14_b') return wireCoilSvg('#f8fafc', '#94a3b8', '#14 BLAN', sizeCls);
  if (id === 'w14_a') return wireCoilSvg('#facc15', '#a16207', '#14 AMAR', sizeCls);
  if (id === 'w12_n') return wireCoilSvg('#1e293b', '#64748b', '#12 NEGR', sizeCls);
  if (id === 'w12_r') return wireCoilSvg('#dc2626', '#991b1b', '#12 ROJO', sizeCls);
  if (id === 'w12_b') return wireCoilSvg('#f8fafc', '#94a3b8', '#12 BLAN', sizeCls);
  if (id === 'w12_v') return wireCoilSvg('#16a34a', '#14532d', '#12 VERD', sizeCls);
  if (id === 'w10_n') return wireCoilSvg('#0f172a', '#38bdf8', '#10 NEGR', sizeCls);
  if (id === 'w10_r') return wireCoilSvg('#dc2626', '#991b1b', '#10 ROJO', sizeCls);
  if (id === 'w10_b') return wireCoilSvg('#f8fafc', '#94a3b8', '#10 BLAN', sizeCls);
  if (id === 'w10_v') return wireCoilSvg('#16a34a', '#14532d', '#10 VERD', sizeCls);
  if (id === 'w6_v') return wireCoilSvg('#16a34a', '#14532d', '#6 TIERRA', sizeCls);
  if (id.startsWith('wbig_')) {
    const [, awg = '8', role = 'hot'] = id.split('_');
    const col = role === 'neu' ? ['#f8fafc', '#94a3b8'] : role === 'gnd' ? ['#16a34a', '#14532d'] : ['#1e293b', '#f59e0b'];
    return wireCoilSvg(col[0]!, col[1]!, `#${awg} AWG`, sizeCls);
  }

  // Conectores rectos con contratuerca
  if (id.startsWith('con_')) {
    const sz = id === 'con_12' ? '1/2"' : id === 'con_34' ? '3/4"' : '1"';
    return `<svg viewBox="0 0 64 64" class="${sizeCls} drop-shadow inline-block">
      <rect x="18" y="14" width="28" height="20" rx="3" fill="#94a3b8" stroke="#475569" stroke-width="1.8"/>
      <rect x="13" y="32" width="38" height="7" rx="2" fill="#cbd5e1" stroke="#475569" stroke-width="1.5"/>
      <rect x="22" y="39" width="20" height="12" rx="1.5" fill="#64748b" stroke="#334155"/>
      <line x1="25" y1="21" x2="39" y2="21" stroke="#334155" stroke-width="2"/>
      <text x="32" y="29" text-anchor="middle" font-size="6.5" font-weight="900" fill="#0f172a" font-family="monospace">${sz}</text>
    </svg>`;
  }

  // Abrazaderas omega / uña metálicas
  if (id.startsWith('abraz_')) {
    return `<svg viewBox="0 0 64 64" class="${sizeCls} drop-shadow inline-block">
      <path d="M 8 44 H 19 C 19 20, 45 20, 45 44 H 56" fill="none" stroke="#cbd5e1" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M 8 44 H 19 C 19 20, 45 20, 45 44 H 56" fill="none" stroke="#475569" stroke-width="1.5" stroke-linecap="round"/>
      <circle cx="13" cy="44" r="2.2" fill="#0f172a"/><circle cx="51" cy="44" r="2.2" fill="#0f172a"/>
    </svg>`;
  }

  // Cuerpo terminal / mufa de acometida (weatherhead)
  if (id === 'cuerpo_t1') {
    return `<svg viewBox="0 0 64 64" class="${sizeCls} drop-shadow inline-block">
      <rect x="26" y="32" width="12" height="24" rx="2" fill="#64748b" stroke="#334155" stroke-width="1.8"/>
      <path d="M 16 28 Q 32 10 48 28 L 42 35 H 22 Z" fill="#94a3b8" stroke="#475569" stroke-width="1.8"/>
      <path d="M 22 33 Q 15 41 12 46" fill="none" stroke="#0f172a" stroke-width="2.5" stroke-linecap="round"/>
      <path d="M 42 33 Q 49 41 52 46" fill="none" stroke="#dc2626" stroke-width="2.5" stroke-linecap="round"/>
    </svg>`;
  }

  // Conector bimetálico de acometida
  if (id === 'ypc_con') {
    return `<svg viewBox="0 0 64 64" class="${sizeCls} drop-shadow inline-block">
      <rect x="16" y="16" width="32" height="32" rx="5" fill="#94a3b8" stroke="#334155" stroke-width="2"/>
      <circle cx="25" cy="26" r="4.5" fill="#0f172a"/><circle cx="39" cy="38" r="4.5" fill="#0f172a"/>
      <line x1="16" y1="32" x2="48" y2="32" stroke="#475569" stroke-width="1.5"/>
    </svg>`;
  }

  // Cepo / grapa de bronce para varilla Copperweld
  if (id === 'cepo_58') {
    return `<svg viewBox="0 0 64 64" class="${sizeCls} drop-shadow inline-block">
      <path d="M 18 36 C 18 16, 46 16, 46 36 C 46 47, 18 47, 18 36 Z" fill="#d97706" stroke="#78350f" stroke-width="2"/>
      <circle cx="32" cy="35" r="8" fill="#0f172a"/>
      <rect x="28" y="10" width="8" height="12" rx="1.5" fill="#fbbf24" stroke="#78350f" stroke-width="1.4"/>
      <rect x="25" y="8" width="14" height="5" rx="1.5" fill="#fde68a" stroke="#78350f"/>
    </svg>`;
  }

  // Tornillería
  if (id === 'torn_gol' || id === 'torn_p8') {
    return `<svg viewBox="0 0 64 64" class="${sizeCls} drop-shadow inline-block">
      <rect x="21" y="10" width="22" height="7" rx="2.5" fill="#cbd5e1" stroke="#475569" stroke-width="1.5"/>
      <polygon points="27,17 37,17 34,54 32,58 30,54" fill="#94a3b8" stroke="#475569" stroke-width="1.4"/>
      <path d="M 27 24 L 37 27 M 28 31 L 36 34 M 28 38 L 36 41 M 29 45 L 35 48" stroke="#334155" stroke-width="1.6"/>
    </svg>`;
  }

  // Dados térmicos con su amperaje real impreso
  if (id.startsWith('brk_') || id === 'brk_main') {
    const is2P = it.skuKey === 'breaker_qo_2p' || id === 'brk_main';
    const label = escHtml(it.item);
    return is2P
      ? `<svg viewBox="0 0 64 64" class="${sizeCls} drop-shadow inline-block">
          <rect x="10" y="6" width="44" height="52" rx="4" fill="#0f172a" stroke="#475569" stroke-width="1.8"/>
          <line x1="32" y1="7" x2="32" y2="57" stroke="#334155" stroke-width="1"/>
          <circle cx="21" cy="12" r="2.8" fill="#cbd5e1"/><circle cx="43" cy="12" r="2.8" fill="#cbd5e1"/>
          <rect x="14" y="19" width="36" height="19" rx="2.5" fill="#020617" stroke="#334155"/>
          <rect x="16" y="21" width="32" height="10" rx="2" fill="${id === 'brk_main' ? '#10b981' : '#e11d48'}"/>
          <text x="32" y="28.5" font-size="6.2" font-weight="900" fill="#ffffff" text-anchor="middle" font-family="monospace">${label}</text>
          <text x="32" y="48" font-size="5.5" font-weight="900" fill="#cbd5e1" text-anchor="middle">GE/ABB THQL</text>
        </svg>`
      : `<svg viewBox="0 0 64 64" class="${sizeCls} drop-shadow inline-block">
          <rect x="18" y="6" width="28" height="52" rx="4" fill="#0f172a" stroke="#475569" stroke-width="1.8"/>
          <circle cx="32" cy="12" r="3" fill="#cbd5e1" stroke="#334155"/>
          <rect x="22" y="18" width="20" height="20" rx="2.5" fill="#020617" stroke="#334155"/>
          <rect x="24" y="20" width="16" height="10" rx="1.8" fill="#2563eb"/>
          <text x="32" y="27.5" font-size="6" font-weight="900" fill="#ffffff" text-anchor="middle" font-family="monospace">${label}</text>
          <text x="32" y="48" font-size="5.5" font-weight="900" fill="#94a3b8" text-anchor="middle">GE THQL</text>
        </svg>`;
  }

  const hw = HARDWARE_STORE_CATALOG[it.skuKey];
  if (hw) return hw.svgThumb.replace('w-10 h-10', sizeCls);
  return HARDWARE_STORE_CATALOG.toma_120!.svgThumb.replace('w-10 h-10', sizeCls);
}
