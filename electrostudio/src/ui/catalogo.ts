/**
 * Catálogo de simbología (Paso 2 · Elementos): luminarias, tomas, apagadores, equipos de 240 V y cajas,
 * por grupos con íconos grandes y un buscador.
 * Antes: CATALOG_ITEMS en src/legacy/01 y su panel en src/legacy/10.
 */
import { HARDWARE_STORE_CATALOG } from './bom/ferreterias.ts';
import type { ActionMap } from './events.ts';
import { byId, escHtml, fieldValue, setHtml } from './dom.ts';
import { ui } from './state.ts';
import { setTool } from './plano2d/herramientas.ts';

export type CatalogCategory = 'lighting' | 'outlet' | 'switch' | 'power' | 'box';

export interface CatalogItem {
  id: string;
  name: string;
  category?: CatalogCategory;
  iconType: string;
  symbolCode?: string;
  watts: number;
  voltage: number;
  /** 1 = 120 V (fase + neutro), 2 = 240 V (dos fases) */
  phases: number;
  pf: number;
  continuous: boolean;
  color: string;
  desc?: string;
}

// Catálogo extendido de simbología arquitectónica y equipos (basado en NEMA/IEC y el plano del usuario)
export const CATALOG_ITEMS: CatalogItem[] = [
  // ILUMINACIÓN (LIGHTING)
  { id: "lum_ceiling", name: "Salida para Luz en Cielo (Roseta)", category: "lighting", iconType: "lamp", symbolCode: "lum_c", watts: 100, voltage: 120, phases: 1, pf: 0.95, continuous: true, color: "#facc15", desc: "Círculo con 4 marcas ortogonales" },
  { id: "lum_general", name: "Lámpara (Símbolo General con X)", category: "lighting", iconType: "lamp", symbolCode: "lum_x", watts: 100, voltage: 120, phases: 1, pf: 0.95, continuous: true, color: "#facc15", desc: "Círculo con aspa cruzada interior" },
  { id: "lum_wall", name: "Salida para Alumbrado en Pared (Braquet)", category: "lighting", iconType: "lamp", symbolCode: "lum_w", watts: 60, voltage: 120, phases: 1, pf: 0.95, continuous: true, color: "#f59e0b", desc: "Aplique mural adosado a tabique" },
  { id: "lum_incand_wall", name: "Lámpara Incandescente Empotrada", category: "lighting", iconType: "lamp", symbolCode: "lum_inc", watts: 75, voltage: 120, phases: 1, pf: 0.95, continuous: true, color: "#fbbf24", desc: "Punto circular relleno con brazo a pared" },
  { id: "lum_troffer", name: "Artefacto Fluorescente / Troffer LED", category: "lighting", iconType: "lamp", symbolCode: "lum_troff", watts: 80, voltage: 120, phases: 1, pf: 0.92, continuous: true, color: "#e2e8f0", desc: "Rectángulo de cielo con luminaria lineal" },
  { id: "fan_light", name: "Ventilador de Techo con Luz (F)", category: "lighting", iconType: "fan", symbolCode: "fan", watts: 220, voltage: 120, phases: 1, pf: 0.92, continuous: true, color: "#fde047", desc: "Círculo con hélices y letra F en centro" },
  { id: "lum_island", name: "Luminaria Colgante Isla / Barra (R)", category: "lighting", iconType: "lamp", symbolCode: "lum_r", watts: 120, voltage: 120, phases: 1, pf: 0.95, continuous: true, color: "#38bdf8", desc: "Plafón suspendido sobre mesón o barra" },
  { id: "lum_closet_ps", name: "Luz de Closet c/ Interruptor Tirón (PS)", category: "lighting", iconType: "lamp", symbolCode: "lum_ps", watts: 60, voltage: 120, phases: 1, pf: 0.95, continuous: false, color: "#fef08a", desc: "Roseta accionada por cordón de tirón" },
  { id: "lum_wp", name: "Luminaria Exterior Impermeable (WP)", category: "lighting", iconType: "lamp", symbolCode: "lum_wp", watts: 100, voltage: 120, phases: 1, pf: 0.95, continuous: true, color: "#a855f7", desc: "Reflector hermético a prueba de intemperie" },

  // TOMACORRIENTES (OUTLETS)
  { id: "toma_simple", name: "Tomacorriente Simple Bipolar", category: "outlet", iconType: "outlet120", symbolCode: "toma_1", watts: 180, voltage: 120, phases: 1, pf: 0.90, continuous: false, color: "#38bdf8", desc: "Círculo con 1 espiga unipolar" },
  { id: "toma_120", name: "Tomacorriente Doble 120V (NEMA 5-15R)", category: "outlet", iconType: "outlet120", symbolCode: "toma_2", watts: 360, voltage: 120, phases: 1, pf: 0.90, continuous: false, color: "#38bdf8", desc: "Círculo con 2 espigas paralelas y dígito 2" },
  { id: "toma_tierra", name: "Tomacorriente Monofásico Puesta a Tierra", category: "outlet", iconType: "outlet120", symbolCode: "toma_gnd", watts: 180, voltage: 120, phases: 1, pf: 0.90, continuous: false, color: "#10b981", desc: "Círculo con símbolo de tierra física" },
  { id: "toma_piso", name: "Tomacorriente en Piso (Floor Outlet)", category: "outlet", iconType: "outlet120", symbolCode: "toma_piso", watts: 180, voltage: 120, phases: 1, pf: 0.90, continuous: false, color: "#06b6d4", desc: "Cuadrado exterior con receptáculo interior" },
  { id: "toma_triple", name: "Tres Tomas / Tomacorriente Triple", category: "outlet", iconType: "outlet120", symbolCode: "toma_3", watts: 540, voltage: 120, phases: 1, pf: 0.90, continuous: false, color: "#38bdf8", desc: "Círculo con 3 derivaciones paralelas" },
  { id: "toma_gfci", name: "Tomacorriente GFCI Falla a Tierra", category: "outlet", iconType: "gfci", symbolCode: "toma_gfci", watts: 600, voltage: 120, phases: 1, pf: 0.92, continuous: false, color: "#fb923c", desc: "Interrupción diferencial 5mA (Baños/Cocina/WP)" },
  { id: "toma_wp", name: "Tomacorriente Intemperie WP con Tapa", category: "outlet", iconType: "gfci", symbolCode: "toma_wp", watts: 360, voltage: 120, phases: 1, pf: 0.90, continuous: false, color: "#f97316", desc: "Caja estanca NEMA 3R tipo burbuja" },
  { id: "toma_sw", name: "Tomacorriente con Switch Unipolar", category: "outlet", iconType: "outlet120", symbolCode: "toma_sw", watts: 500, voltage: 120, phases: 1, pf: 0.90, continuous: false, color: "#6366f1", desc: "Receptáculo combinado con palanca de mando" },

  // INTERRUPTORES (SWITCHES)
  { id: "sw_simple", name: "Interruptor Simple (S)", category: "switch", iconType: "switch", symbolCode: "sw_s", watts: 0, voltage: 120, phases: 1, pf: 1.0, continuous: false, color: "#facc15", desc: "Punto con palanca inclinada y letra S" },
  { id: "sw_double", name: "Interruptor Doble (SS / S1)", category: "switch", iconType: "switch", symbolCode: "sw_s1", watts: 0, voltage: 120, phases: 1, pf: 1.0, continuous: false, color: "#facc15", desc: "Dos palancas de corte independientes" },
  { id: "sw_3way", name: "Interruptor de 3 Vías (S3 Conmutador)", category: "switch", iconType: "switch", symbolCode: "sw_s3", watts: 0, voltage: 120, phases: 1, pf: 1.0, continuous: false, color: "#facc15", desc: "Control de escalera o pasillo de 2 puntos" },
  { id: "sw_4way", name: "Interruptor de 4 Vías (S4 Cruce)", category: "switch", iconType: "switch", symbolCode: "sw_s4", watts: 0, voltage: 120, phases: 1, pf: 1.0, continuous: false, color: "#eab308", desc: "Control conmutado para 3 o más estaciones" },
  { id: "sw_pilot", name: "Interruptor con Luz Piloto", category: "switch", iconType: "switch", symbolCode: "sw_pilot", watts: 5, voltage: 120, phases: 1, pf: 1.0, continuous: false, color: "#ef4444", desc: "Mando con indicador de neón o LED" },
  { id: "btn_doorbell", name: "Pulsador de Timbre / Botón de Presión", category: "switch", iconType: "switch", symbolCode: "btn_bell", watts: 15, voltage: 24, phases: 1, pf: 1.0, continuous: false, color: "#cbd5e1", desc: "Contacto normalmente abierto NA de retorno" },
  { id: "buzzer", name: "Zumbador / Timbre Acústico", category: "switch", iconType: "switch", symbolCode: "buzzer", watts: 20, voltage: 24, phases: 1, pf: 1.0, continuous: false, color: "#94a3b8", desc: "Señalizador sonoro de puerta" },

  // FUERZA Y 240V (HEAVY POWER)
  { id: "range_240", name: "Estufa Eléctrica (RANGE 240V 50A)", category: "power", iconType: "outlet240", symbolCode: "range", watts: 6500, voltage: 240, phases: 2, pf: 0.99, continuous: true, color: "#f43f5e", desc: "Toma NEMA 14-50R con 2 fases + N + GND" },
  { id: "dryer_240", name: "Secadora de Ropa (DRYER 240V 30A)", category: "power", iconType: "outlet240", symbolCode: "dryer", watts: 5000, voltage: 240, phases: 2, pf: 0.95, continuous: true, color: "#ec4899", desc: "Toma NEMA 14-30R para lavandería" },
  { id: "wh_240", name: "Calentador de Agua (WH 240V 30A)", category: "power", iconType: "heater", symbolCode: "wh", watts: 4500, voltage: 240, phases: 2, pf: 1.00, continuous: true, color: "#ef4444", desc: "Termotanque acumulador de agua caliente" },
  { id: "toma_ac", name: "Aire Acondicionado (Mini-Split 240V)", category: "power", iconType: "outlet240", symbolCode: "ac", watts: 2500, voltage: 240, phases: 2, pf: 0.92, continuous: true, color: "#0284c7", desc: "Receptáculo dedicado de climatización" },
  { id: "motor_pump", name: "Bomba Hidroneumática / Cisterna 1HP", category: "power", iconType: "motor", symbolCode: "motor", watts: 1100, voltage: 120, phases: 1, pf: 0.85, continuous: false, color: "#10b981", desc: "Motor de inducción para suministro hídrico" },

  // CAJAS Y TABLEROS (BOXES & PANELS)
  { id: "box_oct_ceiling", name: "Caja de Unión (Pase) en Techo (P)", category: "box", iconType: "junction", symbolCode: "box_p", watts: 0, voltage: 120, phases: 1, pf: 1.0, continuous: false, color: "#facc15", desc: "Caja octogonal 4x4 metálica / PVC en losa" },
  { id: "box_wall_handy", name: "Caja de Paso en Pared (Handy 2×4)", category: "box", iconType: "junction", symbolCode: "box_w", watts: 0, voltage: 120, phases: 1, pf: 1.0, continuous: false, color: "#f59e0b", desc: "Chalupa galvanizada / PVC empotrada" },
  { id: "box_sq_splice", name: "Caja Conexión / Derivación 4×4 Cuadrada", category: "box", iconType: "junction", symbolCode: "box_sq", watts: 0, voltage: 120, phases: 1, pf: 1.0, continuous: false, color: "#d946ef", desc: "Caja profunda con tapa ciega para empalmes" },
  { id: "panel_sep", name: "Tablero General (S.E.P. 12 Espacios)", category: "box", iconType: "panel", symbolCode: "panel_gen", watts: 0, voltage: 240, phases: 2, pf: 1.0, continuous: false, color: "#10b981", desc: "Rectángulo mitad relleno mitad blanco" },
  { id: "panel_sub", name: "Tablero Empotrado Secundario", category: "box", iconType: "panel", symbolCode: "panel_sub", watts: 0, voltage: 240, phases: 2, pf: 1.0, continuous: false, color: "#06b6d4", desc: "Subpanel para distribución por zonas" },
  { id: "meter_kwh", name: "Medidor de Energía Eléctrica (kWh)", category: "box", iconType: "meter", symbolCode: "meter", watts: 0, voltage: 240, phases: 2, pf: 1.0, continuous: false, color: "#facc15", desc: "Contador de acometida kWh / KW" }
];

const CATEGORY_FILTERS = ['lighting', 'outlet', 'switch', 'power', 'box'] as const;

export function catalogItemCategory(item: Pick<CatalogItem, 'category' | 'iconType' | 'name'>): CatalogCategory {
  if (item.category) return item.category;
  const t = item.iconType || '';
  if (t === 'lamp' || t === 'fan') return 'lighting';
  if (t === 'outlet120' || t === 'gfci') return 'outlet';
  if (t === 'outlet240' || t === 'heater' || t === 'motor') return 'power';
  if (t.startsWith('sw') || (item.name || '').toLowerCase().includes('apagador')) return 'switch';
  if (t === 'box') return 'box';
  return 'outlet';
}

/** Texto del buscador del catálogo (busca en todos los grupos). */
let searchText = '';

/** Sin tildes ni mayúsculas, para que "lampara" encuentre "Lámpara". */
const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Índices (en CATALOG_ITEMS) de lo que se muestra: el grupo elegido o lo que coincide con la búsqueda. */
export function visibleCatalogItems(): number[] {
  const q = norm(searchText.trim());
  return CATALOG_ITEMS.flatMap((item, idx) => {
    if (q) return norm(`${item.name} ${item.desc ?? ''} ${item.symbolCode ?? ''}`).includes(q) ? [idx] : [];
    if (ui.activeCatalogCategory !== 'all' && catalogItemCategory(item) !== ui.activeCatalogCategory) return [];
    return [idx];
  });
}

const TILE_BASE = 'p-2 rounded-xl border transition cursor-pointer flex flex-col gap-1 text-left min-h-[74px]';
const TILE_ON = 'bg-blue-600/30 border-blue-400 text-white ring-2 ring-blue-400/40';
const TILE_OFF = 'bg-slate-900/90 border-slate-700 text-slate-200 hover:bg-slate-800 hover:border-slate-500';
const CAT_ON = 'py-1.5 rounded-xl bg-blue-600 text-white border border-blue-400 flex flex-col items-center gap-0.5 text-[10px] font-bold transition';
const CAT_OFF = 'py-1.5 rounded-xl bg-slate-900 text-slate-300 border border-slate-700 hover:bg-slate-800 hover:text-white flex flex-col items-center gap-0.5 text-[10px] font-bold transition';

function paintCategoryButtons(): void {
  for (const c of CATEGORY_FILTERS) {
    const btn = byId(`cat-filter-${c}`);
    if (btn) btn.className = !searchText.trim() && c === ui.activeCatalogCategory ? CAT_ON : CAT_OFF;
  }
}

/** Ilustración vectorial realista del dispositivo físico para mostrar en cada tarjeta del catálogo del Paso 2. */
export function catalogItemRealisticSvg(item: Pick<CatalogItem, 'id' | 'iconType' | 'symbolCode'>): string {
  const id = item.id;

  // Iluminación y ventilación
  if (id === 'fan_light' || item.iconType === 'fan') {
    return `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <line x1="8" y1="32" x2="56" y2="32" stroke="#92400e" stroke-width="6" stroke-linecap="round"/>
      <line x1="32" y1="8" x2="32" y2="56" stroke="#b45309" stroke-width="6" stroke-linecap="round"/>
      <circle cx="32" cy="32" r="11" fill="#475569" stroke="#cbd5e1" stroke-width="1.6"/>
      <circle cx="32" cy="32" r="6" fill="#fef08a" stroke="#eab308"/>
    </svg>`;
  }
  if (id === 'lum_troffer') {
    return `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="6" y="18" width="52" height="28" rx="4" fill="#cbd5e1" stroke="#64748b" stroke-width="1.8"/>
      <rect x="10" y="23" width="44" height="7" rx="2" fill="#fef9c3" stroke="#fde047"/>
      <rect x="10" y="34" width="44" height="7" rx="2" fill="#fef9c3" stroke="#fde047"/>
    </svg>`;
  }
  if (id === 'lum_wall' || id === 'lum_incand_wall') {
    return `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="10" y="14" width="8" height="36" rx="2" fill="#64748b" stroke="#cbd5e1"/>
      <path d="M 18 32 H 32 L 36 24" fill="none" stroke="#94a3b8" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="42" cy="24" r="11" fill="#fef08a" stroke="#f59e0b" stroke-width="1.8"/>
    </svg>`;
  }
  if (id === 'lum_island') {
    return `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="22" y="6" width="20" height="5" rx="2" fill="#64748b"/>
      <line x1="32" y1="11" x2="32" y2="28" stroke="#cbd5e1" stroke-width="2"/>
      <path d="M 14 42 Q 32 22 50 42 Z" fill="#1e293b" stroke="#94a3b8" stroke-width="1.6"/>
      <ellipse cx="32" cy="43" rx="14" ry="4" fill="#fef08a"/>
    </svg>`;
  }
  if (id === 'lum_wp') {
    return `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="12" y="14" width="40" height="30" rx="4" fill="#1e293b" stroke="#94a3b8" stroke-width="2"/>
      <rect x="17" y="19" width="30" height="20" rx="2" fill="#fef9c3" stroke="#facc15"/>
      <path d="M 22 44 L 18 54 H 46 L 42 44" fill="none" stroke="#64748b" stroke-width="2.5"/>
    </svg>`;
  }
  if (item.iconType === 'lamp') {
    return HARDWARE_STORE_CATALOG.lum_panel_18w!.svgThumb;
  }

  // Tomacorrientes 120V y GFCI
  if (id === 'toma_wp') return HARDWARE_STORE_CATALOG.toma_wp!.svgThumb;
  if (item.iconType === 'gfci') return HARDWARE_STORE_CATALOG.toma_gfci!.svgThumb;
  if (id === 'toma_piso') {
    return `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="9" y="9" width="46" height="46" rx="5" fill="#d97706" stroke="#78350f" stroke-width="2"/>
      <circle cx="32" cy="32" r="15" fill="#fef3c7" stroke="#92400e" stroke-width="1.5"/>
      <line x1="27" y1="26" x2="27" y2="33" stroke="#0f172a" stroke-width="2.2"/>
      <line x1="37" y1="27" x2="37" y2="33" stroke="#0f172a" stroke-width="2.2"/>
      <circle cx="32" cy="38" r="2.2" fill="#10b981"/>
    </svg>`;
  }
  if (item.iconType === 'outlet120') return HARDWARE_STORE_CATALOG.toma_120!.svgThumb;

  // Apagadores y timbres
  if (id === 'sw_3way' || id === 'sw_4way') return HARDWARE_STORE_CATALOG.sw_3way!.svgThumb;
  if (id === 'sw_double') {
    return `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="13" y="8" width="38" height="48" rx="4.5" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.8"/>
      <rect x="20" y="14" width="24" height="16" rx="2" fill="#e2e8f0" stroke="#94a3b8"/>
      <rect x="20" y="34" width="24" height="16" rx="2" fill="#e2e8f0" stroke="#94a3b8"/>
      <circle cx="32" cy="22" r="1.8" fill="#f59e0b"/><circle cx="32" cy="42" r="1.8" fill="#f59e0b"/>
    </svg>`;
  }
  if (id === 'btn_doorbell' || id === 'buzzer') {
    return `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="16" y="10" width="32" height="44" rx="5" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.8"/>
      <circle cx="32" cy="32" r="9" fill="#e2e8f0" stroke="#64748b" stroke-width="1.6"/>
      <circle cx="32" cy="32" r="4" fill="#f59e0b"/>
    </svg>`;
  }
  if (item.iconType === 'switch') return HARDWARE_STORE_CATALOG.sw_simple!.svgThumb;

  // Fuerza 240V, calentador, A/C y bomba
  if (item.iconType === 'heater' || id === 'wh_240') {
    return `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="18" y="10" width="28" height="46" rx="8" fill="#f8fafc" stroke="#94a3b8" stroke-width="2"/>
      <line x1="25" y1="6" x2="25" y2="11" stroke="#ef4444" stroke-width="3"/>
      <line x1="39" y1="6" x2="39" y2="11" stroke="#3b82f6" stroke-width="3"/>
      <circle cx="32" cy="44" r="3.5" fill="#ef4444"/>
      <text x="32" y="31" text-anchor="middle" font-size="6.5" font-weight="900" fill="#334155">240V WH</text>
    </svg>`;
  }
  if (id === 'toma_ac') {
    return `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="6" y="18" width="52" height="24" rx="5" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.8"/>
      <line x1="12" y1="36" x2="52" y2="36" stroke="#64748b" stroke-width="2"/>
      <rect x="44" y="23" width="8" height="5" rx="1" fill="#0284c7"/>
      <path d="M 18 47 Q 16 53 20 56 M 32 47 Q 30 53 34 56 M 46 47 Q 44 53 48 56" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"/>
    </svg>`;
  }
  if (item.iconType === 'motor') {
    return `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="14" y="20" width="30" height="24" rx="4" fill="#059669" stroke="#047857" stroke-width="2"/>
      <line x1="18" y1="25" x2="40" y2="25" stroke="#6ee7b7" stroke-width="1.5"/>
      <line x1="18" y1="32" x2="40" y2="32" stroke="#6ee7b7" stroke-width="1.5"/>
      <line x1="18" y1="39" x2="40" y2="39" stroke="#6ee7b7" stroke-width="1.5"/>
      <rect x="44" y="26" width="10" height="12" rx="2" fill="#64748b" stroke="#cbd5e1"/>
    </svg>`;
  }
  if (item.iconType === 'outlet240') return HARDWARE_STORE_CATALOG.toma_240!.svgThumb;

  // Cajas, tableros y medidor
  if (id === 'box_wall_handy') return HARDWARE_STORE_CATALOG.box_handy_24!.svgThumb;
  if (id === 'box_sq_splice') return HARDWARE_STORE_CATALOG.box_sq_44!.svgThumb;
  if (item.iconType === 'junction') return HARDWARE_STORE_CATALOG.box_oct_44!.svgThumb;
  if (item.iconType === 'panel') return HARDWARE_STORE_CATALOG.panel_sqd_qod!.svgThumb;
  if (item.iconType === 'meter') {
    return `<svg viewBox="0 0 64 64" class="w-10 h-10 drop-shadow inline-block">
      <rect x="14" y="10" width="36" height="44" rx="5" fill="#64748b" stroke="#cbd5e1" stroke-width="1.8"/>
      <circle cx="32" cy="29" r="14" fill="#e2e8f0" stroke="#334155" stroke-width="1.6"/>
      <rect x="22" y="23" width="20" height="8" rx="1.5" fill="#0f172a"/>
      <text x="32" y="29" text-anchor="middle" font-size="5.5" font-weight="900" fill="#34d399" font-family="monospace">01482</text>
      <text x="32" y="39" text-anchor="middle" font-size="5.5" font-weight="900" fill="#334155">kWh</text>
    </svg>`;
  }

  return HARDWARE_STORE_CATALOG.toma_120!.svgThumb;
}

export function renderCatalogLists(): void {
  paintCategoryButtons();
  if (!byId('full-catalog-list')) return;
  const placing = (idx: number) => ui.activeTool === 'place_catalog' && ui.selectedCatalogIdx === idx;
  const html = visibleCatalogItems()
    .map((idx) => {
      const item = CATALOG_ITEMS[idx]!;
      const power = item.watts > 0 ? `${item.watts} W` : 'sin carga';
      const svg = catalogItemRealisticSvg(item);
      return `
        <button type="button" draggable="true" data-dragstart="catalogDragStart" data-action="selectCatalogForPlacement" data-arg="${idx}"
            title="${escHtml(item.desc ?? item.name)}" class="${TILE_BASE} ${placing(idx) ? TILE_ON : TILE_OFF}">
            <span class="flex items-center justify-between w-full gap-1.5">
                <span class="w-11 h-11 rounded-lg bg-slate-950/90 border border-slate-700/80 flex items-center justify-center p-0.5 shrink-0">${svg}</span>
                <span class="flex flex-col items-end text-right">
                    <span class="text-[9px] mono font-bold text-sky-300">${item.voltage} V</span>
                    <span class="text-[9px] mono text-amber-300">${power}</span>
                </span>
            </span>
            <span class="text-[11px] font-bold leading-tight line-clamp-2 pt-0.5">${escHtml(item.name)}</span>
        </button>`;
    })
    .join('');
  setHtml('full-catalog-list', html || '<div class="col-span-2 text-[11px] text-slate-500 text-center py-3">No hay elementos con ese nombre</div>');
}

export function filterCatalogCategory(cat: string): void {
  ui.activeCatalogCategory = cat || 'all';
  searchText = '';
  const input = byId<HTMLInputElement>('catalog-search');
  if (input) input.value = '';
  renderCatalogLists();
}

export function searchCatalog(text: string): void {
  searchText = text;
  renderCatalogLists();
}

/** Elegir un símbolo: el siguiente clic en el plano lo coloca. */
export function selectCatalogForPlacement(idx: number): void {
  ui.selectedCatalogIdx = idx;
  setTool('place_catalog');
}

// ------------------------------------------------------------------ material o equipo personalizado
export function openCustomMaterialModal(): void {
  byId('custom-mat-modal')?.classList.remove('hidden');
}

export function closeCustomMaterialModal(): void {
  byId('custom-mat-modal')?.classList.add('hidden');
}

export function saveCustomMaterial(): void {
  const name = (fieldValue('new-mat-name') ?? '').trim() || 'Equipo Especial';
  const iconType = fieldValue('new-mat-icon') || 'outlet120';
  const watts = parseFloat(fieldValue('new-mat-watts') ?? '') || 1500;
  const voltage = parseInt(fieldValue('new-mat-volts') ?? '', 10) || 120;
  const phases = parseInt(fieldValue('new-mat-phases') ?? '', 10) || 1;
  CATALOG_ITEMS.push({ id: `custom_${Date.now()}`, name, iconType, watts, voltage, phases, pf: 0.9, continuous: true, color: '#10b981' });
  renderCatalogLists();
  closeCustomMaterialModal();
  selectCatalogForPlacement(CATALOG_ITEMS.length - 1);
}

export const catalogActions = {
  filterCatalogCategory: ({ arg }) => filterCatalogCategory(arg),
  searchCatalog: ({ value }) => searchCatalog(value),
  selectCatalogForPlacement: ({ arg }) => selectCatalogForPlacement(Number(arg)),
  catalogDragStart: ({ arg, event }) => (event as DragEvent).dataTransfer?.setData('text/plain', arg),
  openCustomMaterialModal: () => openCustomMaterialModal(),
  closeCustomMaterialModal: () => closeCustomMaterialModal(),
  saveCustomMaterial: () => saveCustomMaterial(),
} satisfies ActionMap;
