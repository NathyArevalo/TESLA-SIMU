/**
 * Lista de proyectos (planos trabajados): los ejemplos incluidos y los que crea el usuario. Se guarda en
 * el navegador (localStorage "electro_worked_projects_v2"); el trabajo de cada plano se guarda aparte
 * (src/ui/proyectos/guardado.ts). Antes: src/legacy/15.
 */
import type { VisionPlan } from '../../core/diseno/desde-plano.ts';

export interface WorkedProject {
  id: string;
  category: string;
  name: string;
  shortName?: string;
  desc: string;
  badge?: string;
  badgeColor?: string;
  thumbIcon?: string;
  /**
   * Qué abre: '2d' (plano propio o la residencia 16×9), '2d_casa7x13', '2d_custom_gemini' (escaneado con IA),
   * 'balanceo_6cktos', y vistas de consulta: 'cajas_modal', 'unifilar', 'balanceo', 'bom'.
   */
  viewportTarget: string;
  /** Copia de un ejemplo que todavía no se guardó: el ejemplo que debe cargar la primera vez */
  presetTarget?: string;
  date?: string;
  specs?: string;
  isDefault: boolean;
  lastSavedAt?: string;
  customVisionData?: VisionPlan;
  customBgImageSrc?: string;
  customW?: number;
  customH?: number;
  customWallH?: number;
}

export const DEFAULT_WORKED_PROJECTS: readonly WorkedProject[] = [
  {
    id: "casa_7x13_oficial_6cktos",
    category: "architectural",
    name: "Casa 7×13m • Cuadro Oficial 6 Circuitos (13,460 VA • GE TLM1212C + SKUs Freund/Vidrí)",
    shortName: "📋 Casa 7×13m (6 Cktos Oficial)",
    desc: "Proyecto oficial equilibrado con 6 circuitos ramales (C-1..C-6, 13,460 VA totales, FD 70%, DM 9,422 VA, acometida #8 AWG THHN, GE TLM1212C) + lista completa de materiales verificada con SKUs directos de Ferretería Freund y Vidrí y cálculo automático de 3M Scotchlok.",
    badge: "📋 Oficial Balanceo + BOM",
    badgeColor: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
    thumbIcon: "📋",
    viewportTarget: "balanceo_6cktos",
    date: "Formato Oficial Vigente",
    specs: "6 Circuitos • 13,460 VA • %D < 5% • GE TLM1212C • SKUs Reales Freund/Vidrí",
    isDefault: true
  },
  {
    id: "plan_casa_7x13_ia",
    category: "architectural",
    name: "Casa 7×13m • Plano Eléctrico Sin Ductos (Instalación Virtual Lógica Generada por IA)",
    shortName: "✨ Casa 7×13m (Instalación IA)",
    desc: "Plano residencial de 7.0m × 13.0m (91 m²) sin ductos originales, interpretado por Gemini Vision AI: 9 habitaciones, 9 Cajas Octogonales 4×4\" en árbol lógico MST desde el Centro de Carga (S.E.P.), 11 luminarias y ventilador, 11 apagadores ($a, $c, $) con lazos de control curvos, 13 tomacorrientes (120V, GFCI, Estufa 240V y Secadora 240V) y 10 circuitos NEC.",
    badge: "✨ Auto-Ruteado Lógico IA",
    badgeColor: "bg-purple-500/20 text-purple-300 border-purple-500/40",
    thumbIcon: "✨",
    viewportTarget: "2d_casa7x13",
    date: "Analizado con Gemini Vision AI",
    specs: "7.0m × 13.0m • 9 Cajas J-1..J-9 • 11 Luces • 11 Switches • 13 Tomas • 10 Circuitos NEC",
    isDefault: true
  },
  {
    id: "plan_residencia_16x9",
    category: "architectural",
    name: "Residencia Unifamiliar 16×9m • Plano Arquitectónico e Instalación Eléctrica Completa",
    shortName: "Residencia 16×9m (Principal)",
    desc: "Plano de planta arquitectónica de 16.0m × 9.0m (144 m²) con 10 ambientes (Dormitorios 1, 2, 3, Baños, Sala, Cocina, Lavandería, Garaje), 9 Cajas de Registro octogonales en losa (CR-1..CR-9), 12 circuitos ramales NEC, 7 apagadores (S, S3 conmutados), balanceo bifásico 120/240V y cálculo de caída de tensión.",
    badge: "Arquitectónico + Eléctrico (Principal)",
    badgeColor: "bg-blue-500/20 text-blue-300 border-blue-500/40",
    thumbIcon: "🏠",
    viewportTarget: "2d",
    date: "Recuperado de sesión inicial",
    specs: "16.0m × 9.0m • 9 Cajas Octogonales • 12 Circuitos • Tablero S.E.P. • Calco Visible",
    isDefault: true
  },
  {
    id: "cajas_registro_3d",
    category: "details",
    name: "Detalle Constructivo 3D / Realista de Cajas de Registro y Nudos de Empalme",
    shortName: 'Cajas 4×4" & Nudos de Empalme',
    desc: 'Visualización técnica detallada de las 9 Cajas de Registro octogonales 4×4" Royer galvanizadas con troqueles concéntricos 1/2" y 3/4", tornillo de puesta a tierra hexagonal verde #10-32 con estrella, nudos de empalme con capuchones roscados industriales (Wire-Nuts) en colores normados (Amarillo, Rojo, Naranja, Verde) y cubicaje NEC 314.16.',
    badge: 'Detalle Cajas 4×4"',
    badgeColor: "bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/40",
    thumbIcon: "🔗",
    viewportTarget: "cajas_modal",
    date: "Recuperado de sesión",
    specs: '9 Cajas Octogonales 4×4" • 45 Empalmes con Capuchones • Llenado Volumétrico 21.5 in³',
    isDefault: true
  },
  {
    id: "unifilar_sep",
    category: "diagrams",
    name: "Diagrama Unifilar Dinámico S.E.P. (Acometida 120/240V Split-Phase)",
    shortName: "Diagrama Unifilar S.E.P.",
    desc: "Esquema unifilar interactivo conforme a normas NEC Art. 210/215: acometida aérea/subterránea, medidor kWh, interruptor principal 2P 100A, barras colectoras de fases A/B, barrajes de neutro y tierra, y los 12 interruptores termomagnéticos Square D QO 1P y 2P con calibres AWG y ampacidades.",
    badge: "Unifilar NEC",
    badgeColor: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
    thumbIcon: "⚡",
    viewportTarget: "unifilar",
    date: "Recuperado de sesión",
    specs: "120/240V Bifásico • Barrajes 100A • 12 Breakers QO • Caída de Tensión < 3%",
    isDefault: true
  },
  {
    id: "balanceo_cargas",
    category: "diagrams",
    name: "Cuadro de Cargas y Balanceo Multifásico (Panel Schedule S.E.P.)",
    shortName: "Balanceo de Cargas S.E.P.",
    desc: "Planilla de cargas con cálculo de VA, corriente nominal por fase, demanda diversificada según NEC 220 y algoritmo de autobalanceo automático por fase para sistemas Monofásicos, Bifásicos (120/240V) y Trifásicos en Centroamérica.",
    badge: "Balanceo de Cargas",
    badgeColor: "bg-indigo-500/20 text-indigo-300 border-indigo-500/40",
    thumbIcon: "⚖️",
    viewportTarget: "balanceo",
    date: "Recuperado de sesión",
    specs: "Potencia Total: 33,260 VA • Desbalance < 5% • Monofásico / Bifásico / Trifásico",
    isDefault: true
  },
  {
    id: "bom_freund_vidri",
    category: "budget",
    name: "Cómputo Métrico de Materiales (BOM) y Presupuesto Comercial (Freund vs Vidrí)",
    shortName: "Cómputo BOM & Presupuesto",
    desc: "Metrado exhaustivo de materiales con SKUs y precios reales de Ferretería Freund y Vidrí El Salvador: miniaturas vectoriales de productos, metraje de cable THHN (#14 a #4), tecnoducto Durman, cajas Royer y comparativa de ahorro directo.",
    badge: "Presupuesto Real USD",
    badgeColor: "bg-teal-500/20 text-teal-300 border-teal-500/40",
    thumbIcon: "📋",
    viewportTarget: "bom",
    date: "Recuperado de sesión",
    specs: "44 Artículos • Precios Freund & Vidrí • Exportable a Excel (.CSV)",
    isDefault: true
  }
];

const STORAGE_KEY = 'electro_worked_projects_v2';
/** Categorías que ya no existen (el análisis de circuitos Boylestad se quitó en la versión 3.1). */
const REMOVED_CATEGORIES = new Set(['circuits']);
/** Proyectos cuyo trabajo se guarda (los de solo consulta, como "Diagrama unifilar", no). */
const PLAN_TARGETS = ['2d', '2d_casa7x13', '2d_custom_gemini', 'balanceo_6cktos'];

const state = { list: [] as WorkedProject[], activeId: 'plan_casa_7x13_ia', loaded: false };

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage ?? null : null;
  } catch {
    return null;
  }
}

const copyDefaults = () => DEFAULT_WORKED_PROJECTS.map((p) => structuredClone(p));

/** Lee la lista guardada (agrega los ejemplos que falten y quita los de categorías eliminadas). */
export function loadProjects(): WorkedProject[] {
  let stored: unknown = null;
  try {
    const raw = storage()?.getItem(STORAGE_KEY);
    if (raw) stored = JSON.parse(raw);
  } catch {
    stored = null;
  }
  if (Array.isArray(stored)) {
    const valid = (stored as WorkedProject[]).filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string');
    const kept = valid.filter((p) => !REMOVED_CATEGORIES.has(p.category) && p.viewportTarget !== 'circuits');
    const ids = new Set(kept.map((p) => p.id));
    state.list = [...copyDefaults().filter((d) => !ids.has(d.id)), ...kept];
    if (kept.length !== (stored as unknown[]).length) saveProjects();
  } else {
    state.list = copyDefaults();
    saveProjects();
  }
  state.loaded = true;
  return state.list;
}

export function projectList(): WorkedProject[] {
  if (!state.loaded) loadProjects();
  return state.list;
}

export function saveProjects(): void {
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(state.list));
  } catch {
    /* almacenamiento lleno o bloqueado: la lista sigue en memoria */
  }
}

export function findProject(id: string | null | undefined): WorkedProject | undefined {
  return projectList().find((p) => p.id === id);
}

export function activeProjectId(): string {
  return state.activeId;
}

export function setActiveProjectId(id: string): void {
  state.activeId = id;
}

export function activeProject(): WorkedProject | undefined {
  return findProject(state.activeId);
}

/** Nombre del proyecto abierto (lo usa la cotización al cliente). */
export function activeProjectName(): string {
  return activeProject()?.name || 'Instalación eléctrica';
}

export function addProject(p: WorkedProject): void {
  projectList().unshift(p);
  saveProjects();
}

export function removeProject(id: string): void {
  state.list = projectList().filter((p) => p.id !== id);
  saveProjects();
}

export function resetProjects(): void {
  state.list = copyDefaults();
  saveProjects();
}

/** ¿El proyecto guarda trabajo propio? (los ejemplos de solo consulta no) */
export function isPlanProject(p: WorkedProject | undefined): p is WorkedProject {
  return !!p && (!p.isDefault || PLAN_TARGETS.includes(p.viewportTarget));
}

/** Nombre corto para el selector del encabezado. */
export function shortName(name: string, max = 28): string {
  return name.length > max ? name.substring(0, max - 3) + '...' : name;
}
