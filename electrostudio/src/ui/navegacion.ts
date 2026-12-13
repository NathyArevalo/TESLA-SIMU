/**
 * Los 5 pasos del trabajo (barra de arriba): cada paso muestra solo sus herramientas en el panel
 * izquierdo, las vistas del centro que le sirven y, si hace falta, el panel derecho de datos.
 *
 *   1. Plano            → subir y calibrar el plano          · vistas: plano, 3D
 *   2. Elementos        → luces, tomas, apagadores, tablero    · vistas: plano, 3D
 *   3. Cajas y tubería  → cajas, tubería y conductores         · vistas: plano, 3D
 *   4. Revisar          → balanceo, unifilar, maqueta 3D       · vistas: balanceo, unifilar, 3D, plano
 *   5. Entregar         → materiales, cotización y documentos  · vista: materiales y presupuesto
 *
 * También el menú 🧰 Herramientas y la simulación (energizar, fallas, multímetro), que quedan
 * escondidos hasta que el usuario los pide.
 */
import { renderStep5SummaryCard, switchViewportMode } from './app.ts';
import { calculateDetailedBOM } from './bom/materiales.ts';
import { byId } from './dom.ts';
import type { ActionMap } from './events.ts';
import { setRightInspectorAuto } from './paneles.ts';
import { renderStep4ConduitList, syncConduitSegmentsFromTopology } from './plano2d/ductos.ts';
import { syncPlanMetricsInputs } from './plano2d/medidas.ts';
import { ui, type Viewport } from './state.ts';

export type Step = 1 | 2 | 3 | 4 | 5;

interface StepDef {
  panel: string;
  views: readonly Viewport[];
  /** Panel derecho (datos de la caja / tubería / circuito seleccionado) */
  inspector: boolean;
}

const STEPS: Record<Step, StepDef> = {
  1: { panel: 'arq', views: ['2d', '3d'], inspector: false },
  2: { panel: 'cargas', views: ['2d', '3d'], inspector: true },
  3: { panel: 'nodos', views: ['2d', '3d'], inspector: true },
  4: { panel: 'revisar', views: ['balanceo', 'tablero', 'unifilar', '3d', '2d'], inspector: false },
  5: { panel: 'prot', views: ['bom'], inspector: false },
};
const PANELS = ['arq', 'cargas', 'nodos', 'revisar', 'prot'] as const;
const ALL_VIEWS: readonly Viewport[] = ['2d', '3d', 'tablero', 'unifilar', 'balanceo', 'bom'];

let current: Step = 1;

export function currentStep(): Step {
  return current;
}

const STEP_ON = 'flex items-center justify-center gap-2 py-1.5 px-2 rounded-xl bg-blue-600 text-white shadow-lg shadow-blue-600/25 border border-blue-400 transition';
const STEP_DONE = 'flex items-center justify-center gap-2 py-1.5 px-2 rounded-xl bg-slate-900 text-slate-200 hover:bg-slate-800 border border-slate-700 transition';
const STEP_OFF = 'flex items-center justify-center gap-2 py-1.5 px-2 rounded-xl bg-slate-900/60 text-slate-400 hover:text-white hover:bg-slate-800 border border-slate-800 transition';
const NUM_ON = 'step-num w-6 h-6 rounded-full bg-white text-blue-700 text-xs font-black flex items-center justify-center shrink-0';
const NUM_OFF = 'step-num w-6 h-6 rounded-full bg-slate-800 text-slate-300 text-xs font-black flex items-center justify-center shrink-0 border border-slate-600';
const TXT = 'step-txt text-xs sm:text-sm font-black truncate';

/** Pinta la barra de pasos, el panel izquierdo, las pestañas de vista y el panel derecho. */
function applyStepChrome(): void {
  const def = STEPS[current];
  for (const p of PANELS) byId(`lib-panel-${p}`)?.classList.toggle('hidden', p !== def.panel);
  for (let n = 1; n <= 5; n++) {
    const btn = byId(`step-btn-${n}`);
    if (!btn) continue;
    btn.className = n === current ? STEP_ON : n < current ? STEP_DONE : STEP_OFF;
    btn.setAttribute('aria-current', n === current ? 'step' : 'false');
    const num = btn.querySelector('.step-num');
    if (num) num.className = n === current ? NUM_ON : NUM_OFF;
    const txt = btn.querySelector('.step-txt');
    if (txt) txt.className = TXT;
  }
  updateViewTabs();
  setRightInspectorAuto(def.inspector);
}

/** Solo las pestañas de vista que le sirven al paso (si hay una sola, no se muestra la barra). */
export function updateViewTabs(): void {
  const views = STEPS[current].views;
  for (const v of ALL_VIEWS) byId(`vp-btn-${v}`)?.classList.toggle('hidden', !views.includes(v));
  byId('view-tabs')?.classList.toggle('hidden', views.length < 2);
  // En "Revisar", resaltar el botón de la vista abierta
  for (const b of document.querySelectorAll<HTMLElement>('#lib-panel-revisar .review-btn')) {
    const on = b.dataset.arg === ui.currentViewport;
    b.classList.toggle('border-blue-400', on);
    b.classList.toggle('bg-blue-600/25', on);
    b.classList.toggle('border-slate-700', !on);
    b.classList.toggle('bg-slate-900/90', !on);
  }
}

export function goToStep(step: Step): void {
  if (!STEPS[step]) step = 1;
  const entering = step !== current;
  current = step;
  applyStepChrome();
  const views = STEPS[step].views;
  // Al entrar a "Revisar" se abre primero el balanceo, aunque el plano también esté en sus vistas
  if (!views.includes(ui.currentViewport) || (entering && step === 4)) switchViewportMode(views[0]!);
  if (step === 1) syncPlanMetricsInputs();
  if (step === 3) {
    syncConduitSegmentsFromTopology();
    renderStep4ConduitList();
  }
  if (step === 5) {
    calculateDetailedBOM();
    renderStep5SummaryCard();
  }
}

/**
 * Al abrir una vista desde otro lado (un proyecto que abre en el balanceo, por ejemplo), pasar al
 * paso que la contiene para que la barra de pasos y el panel izquierdo no queden desfasados.
 */
export function syncStepWithViewport(v: Viewport): void {
  if (!STEPS[current].views.includes(v)) {
    current = v === 'bom' ? 5 : v === 'balanceo' || v === 'tablero' || v === 'unifilar' ? 4 : current === 5 ? 2 : current;
    applyStepChrome();
  } else updateViewTabs();
}

// ------------------------------------------------------------------ menú 🧰 Herramientas
function closeToolsMenu(): void {
  byId<HTMLDetailsElement>('tools-menu')?.removeAttribute('open');
}

/** Cerrar el menú al hacer clic fuera de él o al elegir una opción; arrancar en el Paso 1. */
export function installNavigation(doc: Document): void {
  doc.addEventListener('click', (e) => {
    const menu = byId('tools-menu');
    if (!menu?.hasAttribute('open')) return;
    const t = e.target as Node | null;
    if (!t || !menu.contains(t) || (t instanceof Element && t.closest('#tools-menu [data-action]'))) closeToolsMenu();
  });
  doc.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeToolsMenu();
  });
  applyStepChrome();
}

export const navegacionActions = {
  goToStep: ({ arg }) => goToStep(Number(arg) as Step),
} satisfies ActionMap;
