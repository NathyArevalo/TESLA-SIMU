/**
 * Estado de la INTERFAZ (no se guarda con el proyecto): qué vista está abierta, qué herramienta
 * está activa, qué circuito o caja está seleccionado, la simulación y la cámara del plano 2D.
 * Antes eran variables `let` en src/legacy/02-estado-global.js.
 */
import { store, type ProjectState } from '../state/store.ts';
import type { InstallRules } from '../state/schema.ts';
import type { ConduitSegment, SegmentOverride } from '../core/bom/network.ts';
import type { QuoteSettings } from '../core/budget/quote.ts';

export type Viewport = '2d' | '3d' | 'tablero' | 'unifilar' | 'balanceo' | 'bom';
export const VIEWPORTS: readonly Viewport[] = ['2d', '3d', 'tablero', 'unifilar', 'balanceo', 'bom'];

export type Tool =
  | 'select'
  | 'calibrate'
  | 'panel'
  | 'switch_loop'
  | 'conduit'
  | 'junction'
  | 'room'
  | 'wall'
  | 'door'
  | 'window'
  | 'eraser'
  | 'place_catalog';

export interface UiState {
  currentViewport: Viewport;
  activeTool: Tool;
  /** Símbolo del catálogo elegido para colocar con clic */
  selectedCatalogIdx: number;
  activeCatalogCategory: string;
  /** Caja de registro seleccionada (índice en junctionNodes; -1 = ninguna) */
  selectedNodeIdx: number;
  /** Circuito seleccionado (índice en circuits; -1 = ninguno) */
  selectedCircuitIdx: number;
  /** La imagen de calco del plano terminó de cargar */
  bgImageLoaded: boolean;
}

export const ui: UiState = {
  currentViewport: '2d',
  activeTool: 'select',
  selectedCatalogIdx: 0,
  activeCatalogCategory: 'lighting',
  selectedNodeIdx: 0,
  selectedCircuitIdx: 0,
  bgImageLoaded: false,
};

// ------------------------------------------------------------------ cámara e interacción del plano 2D
/** Punto del plano en metros: redondeado a 0.25 m (x, z) y sin redondear (rawX, rawZ). */
export interface WorldPoint {
  x: number;
  z: number;
  rawX: number;
  rawZ: number;
}

export type DragTarget =
  | { type: 'junction'; idx: number }
  | { type: 'circuit'; idx: number }
  | { type: 'subDevice'; cIdx: number; sIdx: number }
  | { type: 'panel' };

export interface View2D {
  /** Píxeles por metro */
  scale: number;
  offsetX: number;
  offsetY: number;
  isPanning: boolean;
  panStartX: number;
  panStartY: number;
  isDraggingNode: boolean;
  dragTarget: DragTarget | null;
  /** Primer clic al trazar un muro o un cuarto */
  drawStart: { x: number; z: number } | null;
  mouseWorld: WorldPoint;
}

export const view2D: View2D = {
  scale: 52,
  offsetX: 0,
  offsetY: 0,
  isPanning: false,
  panStartX: 0,
  panStartY: 0,
  isDraggingNode: false,
  dragTarget: null,
  drawStart: null,
  mouseWorld: { x: 0, z: 0, rawX: 0, rawZ: 0 },
};

// ------------------------------------------------------------------ acceso al proyecto desde las vistas
/** Estado del proyecto (siempre el actual: abrir otro proyecto reemplaza el objeto). */
export function project(): ProjectState {
  return store.state;
}

/** Punto de anclaje al trazar tubería a mano (tablero, caja, salida o punto libre). */
export interface AnchorPoint {
  x: number;
  z: number;
  id: string;
  label: string;
  kind: string;
  mountY: number;
  circuitId?: string;
}

/**
 * Cómo ven las vistas la configuración del plano. Además de los campos del esquema
 * (src/state/schema.ts) incluye los que agrega el lienzo mientras se dibuja.
 */
export interface PlanView {
  widthM: number;
  heightM: number;
  aspectRatio?: number;
  wallHeightM: number;
  switchHeightM: number;
  outletHeightM: number;
  panelHeightM: number;
  wireMarginPct: number;
  bgOpacity?: number;
  showConduitsLayer?: boolean;
  showSwitchesLayer?: boolean;
  showTickMarksLayer?: boolean;
  showBgImage?: boolean;
  conduitSegments: ConduitSegment[];
  selectedConduitSegId?: string | null;
  /** Rayitas editadas a mano por tramo */
  segmentWireOverrides?: Record<string, SegmentOverride>;
  /** Calibración de escala en 2 clics (A y B) */
  calibrationPts?: { x: number; z: number }[];
  /** Primer punto al trazar tubería A → B */
  conduitStartPt?: AnchorPoint | null;
  /** Primer punto al trazar el lazo de un apagador */
  switchStartPt?: { x: number; z: number } | null;
  /** Rectángulo de la construcción dentro de la imagen (lo detecta el escáner) */
  bboxPct?: { xmin_pct: number; xmax_pct: number; ymin_pct: number; ymax_pct: number };
  realHouseWidthM?: number;
  realHouseLengthM?: number;
  installRules?: InstallRules;
  quote?: Partial<QuoteSettings>;
}

export function plan(): PlanView {
  return store.state.planConfig as unknown as PlanView;
}

/** Circuito seleccionado (o el primero, si la selección quedó fuera de rango). */
export function selectedCircuit() {
  const { circuits } = store.state;
  return circuits[ui.selectedCircuitIdx] ?? circuits[0];
}
