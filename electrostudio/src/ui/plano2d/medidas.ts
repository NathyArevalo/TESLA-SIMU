/**
 * Paso 1: medidas del plano (frente, fondo, alturas), margen de cable, capas visibles (tuberías,
 * apagadores, rayitas) y transparencia del calco. Antes: src/legacy/05 y parte de src/legacy/15.
 */
import { refreshAllCalculations } from '../app.ts';
import { byId, fieldValue, setFieldValue, setText } from '../dom.ts';
import type { ActionMap } from '../events.ts';
import { userSettings } from '../../state/settings.ts';
import { DEFAULT_INSTALL_RULES } from '../nec.ts';
import { plan, project, ui } from '../state.ts';
import { showToast } from '../toast.ts';
import { rebuild3DArchitecture } from '../vista3d.ts';
import { syncConduitSegmentsFromTopology } from './ductos.ts';

/** Copia las medidas del plano a los campos del Paso 1 y a la etiqueta del encabezado. */
export function syncPlanMetricsInputs(): void {
  const p = plan();
  setFieldValue('quick-plan-width', Number(p.widthM || 16).toFixed(2));
  setFieldValue('quick-plan-height', Number(p.heightM || 9).toFixed(2));
  setFieldValue('quick-wall-height', Number(p.wallHeightM || 2.8).toFixed(2));
  setFieldValue('quick-switch-height', Number(p.switchHeightM || 1.2).toFixed(2));
  setFieldValue('quick-outlet-height', Number(p.outletHeightM || 0.4).toFixed(2));
  setFieldValue('quick-wire-margin', Math.round(p.wireMarginPct ?? 15));
  setText('plan-dimensions-badge', `${p.widthM.toFixed(1)}m × ${p.heightM.toFixed(1)}m • H: ${p.wallHeightM.toFixed(2)}m`);
  setText('step5-summary-margin', `${Math.round(p.wireMarginPct ?? 15)}%`);
}

/**
 * Plano propio que ocupa toda la hoja: las medidas reales de la construcción (la cota que se dibuja)
 * son las del plano. Antes quedaban las del plano anterior (p. ej. "16.00 m" en una casa de 10 m).
 */
export function setWholeSheetDimensions(widthM: number, heightM: number): void {
  const p = plan();
  p.widthM = widthM;
  p.heightM = heightM;
  p.aspectRatio = widthM / Math.max(1, heightM);
  p.realHouseWidthM = widthM;
  p.realHouseLengthM = heightM;
  p.bboxPct = undefined;
}

/** Al reescalar la hoja, la construcción se reescala igual (su cota sigue siendo correcta). */
export function scaleRealDimensions(fx: number, fz: number): void {
  const p = plan();
  if (p.realHouseWidthM) p.realHouseWidthM = parseFloat((p.realHouseWidthM * fx).toFixed(2));
  if (p.realHouseLengthM) p.realHouseLengthM = parseFloat((p.realHouseLengthM * fz).toFixed(2));
}

/** Aplica las medidas escritas en el Paso 1 (con mínimos razonables). */
export function applyInlinePlanMetrics(): void {
  const p = plan();
  const oldW = p.widthM;
  const oldH = p.heightM;
  const num = (id: string) => parseFloat(fieldValue(id) ?? '');
  const w = num('quick-plan-width');
  const h = num('quick-plan-height');
  const wh = num('quick-wall-height');
  const sh = num('quick-switch-height');
  const oh = num('quick-outlet-height');
  if (w >= 2) p.widthM = w;
  if (h >= 2) p.heightM = h;
  if (wh >= 1.8) p.wallHeightM = wh;
  if (sh >= 0.4) p.switchHeightM = sh;
  if (oh >= 0.1) p.outletHeightM = oh;
  p.aspectRatio = p.widthM / Math.max(1, p.heightM);
  scaleRealDimensions(p.widthM / oldW, p.heightM / oldH);
  syncPlanMetricsInputs();
  syncConduitSegmentsFromTopology();
  rebuild3DArchitecture();
  refreshAllCalculations();
}

/** Margen de desperdicio de cable (0–60 %). */
export function setWireMarginPct(value: string | number): void {
  const p = plan();
  const pct = Math.max(0, Math.min(60, parseFloat(String(value))));
  p.wireMarginPct = Number.isNaN(pct) ? 15 : pct;
  const el = byId<HTMLInputElement>('quick-wire-margin');
  if (el && Number(el.value) !== p.wireMarginPct) el.value = String(p.wireMarginPct);
  setText('step5-summary-margin', `${Math.round(p.wireMarginPct)}%`);
  syncConduitSegmentsFromTopology();
  refreshAllCalculations();
}

/** Plano en blanco (mismas medidas): sin muros, cajas, salidas ni tuberías; el tablero en una esquina. */
export function clearFloorPlanForNewDesign(): void {
  const s = project();
  const p = plan();
  s.archWalls = [];
  s.archDoors = [];
  s.archWindows = [];
  s.roomLabels = [];
  s.junctionNodes = [];
  s.circuits = [];
  s.switchControlLoops = [];
  p.conduitSegments = [];
  p.selectedConduitSegId = null;
  p.calibrationPts = [];
  p.conduitStartPt = null;
  p.switchStartPt = null;
  ui.selectedNodeIdx = -1;
  ui.selectedCircuitIdx = -1;
  const pref = userSettings.installDefaults();
  p.installRules = { ...DEFAULT_INSTALL_RULES, ...pref };
  s.panelBoard = {
    x: parseFloat((p.widthM * 0.4).toFixed(2)),
    z: parseFloat((-p.heightM * 0.35).toFixed(2)),
    mainBreakerOn: true,
    hasMainBreaker: !!pref.hasMainBreaker,
    mainBreakerAmps: null,
    label: 'S.E.P.',
  };
}

// ------------------------------------------------------------------ capas
type Layer = 'conduits' | 'switches' | 'ticks';
const LAYER_ON: Record<Layer, string> = {
  conduits: 'px-2 py-1 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold',
  switches: 'px-2 py-1 rounded bg-sky-500/20 text-sky-300 border border-sky-500/40 text-[10px] font-bold',
  ticks: 'px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold',
};
const LAYER_OFF = 'px-2 py-1 rounded bg-slate-900 text-slate-500 border border-slate-800 text-[10px] font-bold';

/** Mostrar u ocultar tuberías, lazos de apagadores o rayitas en el plano. */
export function toggleLayer(layer: Layer): void {
  const p = plan();
  const key = ({ conduits: 'showConduitsLayer', switches: 'showSwitchesLayer', ticks: 'showTickMarksLayer' } as const)[layer];
  if (!key) return;
  p[key] = !p[key];
  const btn = byId(`layer-btn-${layer}`);
  if (btn) btn.className = p[key] ? LAYER_ON[layer] : LAYER_OFF;
  if (layer === 'ticks') setText('step4-ticks-toggle-btn', p.showTickMarksLayer ? '👁️ Ocultar Rayitas (////) en Plano' : '👁️ Mostrar Rayitas (////) en Plano');
}

// ------------------------------------------------------------------ transparencia del calco
/** Opacidad del calco (0–100 %), desde la barra del plano. */
export function setBlueprintOpacity(value: string | number): void {
  const pct = parseFloat(String(value)) || 0;
  plan().bgOpacity = pct / 100;
  setText('lbl-bg-opacity', `${Math.round(pct)}%`);
  setFieldValue('slider-blueprint-opacity', pct);
}

/** Opacidad del calco desde el Paso 1. */
export function updateBgOpacity(value: string): void {
  plan().bgOpacity = parseInt(value, 10) / 100;
  setText('bg-opacity-label', `${value}%`);
}

/** Deja ambos controles de opacidad (barra del plano y Paso 1) en el mismo valor. */
export function setAllOpacityControls(pct: number): void {
  plan().bgOpacity = pct / 100;
  setFieldValue('bg-opacity-slider', pct);
  setText('bg-opacity-label', `${pct}%`);
  setFieldValue('slider-blueprint-opacity', pct);
  setText('lbl-bg-opacity', `${pct}%`);
}

let savedOpacity = 0.75;
/** Ocultar o volver a mostrar el calco. */
export function toggleBlueprintUnderlay(): void {
  const p = plan();
  const btn = byId('btn-toggle-underlay');
  if ((p.bgOpacity ?? 0) > 0.05) {
    savedOpacity = p.bgOpacity ?? 0.75;
    setBlueprintOpacity(0);
    if (btn) {
      btn.textContent = 'Oculto';
      btn.className = 'px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700 font-bold text-[9px]';
    }
    showToast('🖼️ Plano de Fondo: Oculto');
  } else {
    setBlueprintOpacity(savedOpacity > 0.1 ? savedOpacity * 100 : 75);
    if (btn) {
      btn.textContent = '👁️ Visible';
      btn.className = 'px-1.5 py-0.5 rounded bg-blue-600/30 text-blue-300 border border-blue-500/50 font-bold text-[9px] hover:bg-blue-600/50';
    }
    showToast('🖼️ Plano de Fondo: Visible');
  }
}

export const medidasActions = {
  applyInlinePlanMetrics: () => applyInlinePlanMetrics(),
  setWireMarginPct: ({ value }) => setWireMarginPct(value),
  toggleLayer: ({ arg }) => toggleLayer(arg as Layer),
  setBlueprintOpacity: ({ value }) => setBlueprintOpacity(value),
  updateBgOpacity: ({ value }) => updateBgOpacity(value),
  toggleBlueprintUnderlay: () => toggleBlueprintUnderlay(),
} satisfies ActionMap;
