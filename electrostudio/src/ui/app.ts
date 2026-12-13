/**
 * Orquestación de la pantalla: recalcular todo, cambiar de vista (plano 2D, 3D, unifilar,
 * balanceo y materiales), el ciclo de animación y el arranque. Los 5 pasos están en navegacion.ts.
 * Antes: src/legacy/10 (refreshAllCalculations, switchViewportMode…) y src/legacy/11 (window.onload).
 */
import { SYSTEM_CONFIGS } from '../core/nec/tables.ts';
import { renderBalanceo } from './balanceo.ts';
import { calculateDetailedBOM, lastBom } from './bom/materiales.ts';
import { renderJunctionNodesInspector } from './cajas/inspector.ts';
import { renderCatalogLists } from './catalogo.ts';
import { byId, setText } from './dom.ts';
import type { ActionMap } from './events.ts';
import { loadCasa7x13PresetPlan } from './ejemplos/casa-7x13.ts';
import { renderStep4ConduitList, syncConduitSegmentsFromTopology, updateSegmentInspectorUI } from './plano2d/ductos.ts';
import { render2DFrame } from './plano2d/dibujo.ts';
import { init2DCanvas } from './plano2d/herramientas.ts';
import { syncPlanMetricsInputs } from './plano2d/medidas.ts';
import { renderProjectsManagerUI } from './proyectos/gestor.ts';
import { restoreLastProject, startAutosave } from './proyectos/guardado.ts';
import { resetCanvasView, resize2DCanvas } from './plano2d/lienzo.ts';
import { updateCircuitInspector } from './inspector.ts';
import { plan, project, ui, VIEWPORTS, type Viewport } from './state.ts';
import { showToast } from './toast.ts';
import { syncStepWithViewport } from './navegacion.ts';
import { renderRealisticPanelView } from './tablero.ts';
import { renderInteractiveUnifilar } from './unifilar.ts';
import { init3DScene, rebuild3DElectrical, render3DFrame, resize3D } from './vista3d.ts';

let dirty3D = true;

let renderQueued = false;
/**
 * Solicita un único redibujado del lienzo activo (2D o 3D) en el siguiente cuadro.
 * Evita el bucle infinito a 60 FPS en reposo y mantiene la interacción fluida.
 */
export function requestRender(): void {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    if (ui.currentViewport === '2d') render2DFrame();
    else if (ui.currentViewport === '3d') render3DFrame();
  });
}

function flushActiveViewport(): void {
  if (ui.currentViewport === '2d') {
    requestRender();
    return;
  }
  if (ui.currentViewport === '3d') {
    if (dirty3D) {
      rebuild3DElectrical();
      dirty3D = false;
    }
    requestRender();
  }
}

/**
 * Recalcula la topología, inspectores, presupuesto/BOM, unifilar, balanceo y tablero.
 * La escena 3D (Three.js) se reconstruye de forma diferida solo cuando la vista 3D está activa.
 */
export function refreshAllCalculations(): void {
  refreshPending = false;
  syncConduitSegmentsFromTopology();
  renderJunctionNodesInspector();
  renderStep4ConduitList();
  updateSegmentInspectorUI();
  updateCircuitInspector();
  calculateDetailedBOM();
  renderStep5SummaryCard();
  renderInteractiveUnifilar();
  renderBalanceo();
  renderRealisticPanelView();
  dirty3D = true;
  flushActiveViewport();
}

let refreshPending = false;
/** Como refreshAllCalculations, pero a lo sumo una vez por cuadro (para arrastrar sin trabar la pantalla). */
export function scheduleRefresh(): void {
  if (refreshPending) return;
  refreshPending = true;
  requestAnimationFrame(() => {
    if (refreshPending) refreshAllCalculations();
  });
}

/** Tarjeta de resumen del Paso 5. */
export function renderStep5SummaryCard(): void {
  const d = lastBom();
  setText('step5-summary-pts', `${d?.totalPoints ?? 0} pts (${project().circuits.length} ctos)`);
  setText('step5-summary-pipe', `${Math.ceil(d?.totalConduitMeters ?? 0)} m`);
  setText('step5-summary-wire', `${Math.ceil(d?.totalWireMeters ?? 0)} m`);
  setText('step5-summary-margin', `${Math.round(plan().wireMarginPct ?? 15)}%`);
  setText('step5-summary-budget', `$${(d?.totalMix || d?.grandTotal || 0).toFixed(2)}`);
}

const VIEW_HINTS: Record<Viewport, string> = {
  '2d': 'Haz clic en cualquier <b>Caja de Registro Amarilla</b>, <b>Ducto</b> o <b>Equipo</b> para inspeccionar hilos NEC, o pega un plano nuevo con <b>Ctrl + V</b>.',
  '3d': '<b>Maqueta 3D Interactiva:</b> Arrastra cualquier <b>Caja, Toma, Luminaria, Apagador o Tablero</b> para moverlo; haz clic en una <b>tubería</b> (o elígela en la lista) para iluminarla en cian y ver sus cables.',
  tablero: '<b>Caja Térmica Realista:</b> Haz clic en cualquier <b>Dado Térmico</b> para abrir/cerrar (ON/OFF), alterna entre <b>Frente con Etiquetas</b> e <b>Interior Cableado</b>, o activa/desactiva el <b>Dado Main</b>.',
  unifilar: '<b>Diagrama Unifilar S.E.P.:</b> Haz clic en cualquier Breaker para abrir/cerrar (ON/OFF) o descarga el esquema en <b>.SVG</b>.',
  balanceo: '<b>Cuadro Oficial de Balanceo:</b> Haz clic en el distintivo de fase <b>[A / B]</b> de cualquier circuito para rebalancear o usa <b>Auto-Balancear (&lt;5%)</b>.',
  bom: '<b>Lista Real Freund vs Vidrí:</b> Haz clic en cualquier código numérico (SKU) para abrir la ficha en línea, o edita cantidades directamente.',
};

export function switchViewportMode(mode: Viewport): void {
  if (!VIEWPORTS.includes(mode)) mode = '2d';
  ui.currentViewport = mode;
  for (const m of VIEWPORTS) {
    byId(`viewport-${m}`)?.classList.toggle('hidden', m !== mode);
    const btn = byId(`vp-btn-${m}`);
    if (btn) {
      btn.className =
        m === mode
          ? 'px-2.5 py-1 rounded-lg text-xs font-extrabold transition bg-blue-600 text-white shadow'
          : 'px-2.5 py-1 rounded-lg text-xs font-extrabold transition text-slate-400 hover:text-white';
    }
  }
  syncStepWithViewport(mode);
  // Calco, ductos y zoom solo tienen sentido en el plano 2D y la maqueta 3D
  byId('canvas-2d-tools')?.classList.toggle('hidden', mode !== '2d' && mode !== '3d');
  const helper = byId('canvas-helper-text');
  if (helper) helper.innerHTML = VIEW_HINTS[mode];

  if (mode === '2d') resize2DCanvas();
  if (mode === '3d') resize3D();
  flushActiveViewport();
}

export function changeSystemVoltage(key: string): void {
  if (!SYSTEM_CONFIGS[key]) return;
  project().currentSystemKey = key;
  refreshAllCalculations();
  showToast(`⚡ Sistema cambiado a ${SYSTEM_CONFIGS[key].label}`);
}

// ------------------------------------------------------------------ renderizado bajo demanda
export function startAnimationLoop(): void {
  requestRender();
}

/**
 * Arranque de la pantalla (antes window.onload en src/legacy/11 y src/legacy/18): plano de ejemplo,
 * animación, gestor de proyectos y, si hay, el último trabajo guardado. Después empieza el autoguardado.
 */
export async function startApp(): Promise<void> {
  init2DCanvas();
  init3DScene();
  renderCatalogLists();
  loadCasa7x13PresetPlan();
  syncPlanMetricsInputs();
  syncConduitSegmentsFromTopology();
  renderStep4ConduitList();
  renderStep5SummaryCard();
  startAnimationLoop();
  renderProjectsManagerUI();
  setTimeout(() => {
    resize2DCanvas();
    resetCanvasView();
  }, 90);
  startAutosave();
  await restoreLastProject();
}

export const appActions = {
  switchViewportMode: ({ arg }) => switchViewportMode(arg as Viewport),
  changeSystemVoltage: ({ value }) => changeSystemVoltage(value),
} satisfies ActionMap;
