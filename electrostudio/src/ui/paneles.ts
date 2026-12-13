/**
 * Maximizar el plano, ocultar las barras laterales y pantalla completa (teclas M y Esc).
 * Antes: src/legacy/16.
 */
import { byId } from './dom.ts';
import type { ActionMap } from './events.ts';
import { resetCanvasView, resize2DCanvas } from './plano2d/lienzo.ts';
import { ui } from './state.ts';
import { showToast } from './toast.ts';
import { resize3D } from './vista3d.ts';

/** rightAuto: el paso actual no usa el panel derecho (navegacion.ts) */
const layout = { maximized: false, leftCollapsed: false, rightCollapsed: false, rightAuto: true };

const MAX_BTN_ON =
  'px-3 py-1 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black flex items-center gap-1.5 shadow-lg shadow-emerald-600/30 border border-emerald-400/40 transition active:scale-95';
const MAX_BTN_OFF =
  'px-3 py-1 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-black flex items-center gap-1.5 shadow-lg shadow-indigo-600/30 border border-indigo-400/40 transition active:scale-95';

function setText(id: string, t: string): void {
  const el = byId(id);
  if (el) el.textContent = t;
}

function setMainCols(cols: 6 | 9 | 12): void {
  const main = byId('main-viewport');
  if (!main) return;
  main.classList.remove('col-span-6', 'col-span-9', 'col-span-12');
  main.classList.add(`col-span-${cols}`);
}

/** Tras cambiar el tamaño del área de trabajo, ajustar los lienzos 2D y 3D. */
function refitCanvases(): void {
  setTimeout(() => {
    resize2DCanvas();
    resetCanvasView();
    if (ui.currentViewport === '3d') resize3D();
  }, 60);
}

export function isCanvasMaximized(): boolean {
  return layout.maximized;
}

export function toggleMaximizeCanvas(): void {
  layout.maximized = !layout.maximized;
  const max = layout.maximized;
  byId('left-sidebar')?.classList.toggle('hidden', max);
  byId('right-inspector')?.classList.toggle('hidden', max || !layout.rightAuto);
  byId('maximized-floating-banner')?.classList.toggle('hidden', !max);
  const btn = byId('btn-maximize-canvas');
  if (btn) btn.className = max ? MAX_BTN_ON : MAX_BTN_OFF;
  setText('maximize-icon', max ? '🗗' : '⛶');
  setText('maximize-text', max ? 'Restaurar' : 'Maximizar Plano');
  setText('btn-toggle-left-sidebar', max ? '▶' : '◀');
  setText('btn-toggle-right-inspector', max ? '◀' : '▶');
  if (!max) {
    layout.leftCollapsed = false;
    layout.rightCollapsed = false;
  }
  if (max) setMainCols(12);
  else updateMainViewportCols(false);
  showToast(max ? '⛶ Plano Maximizado: Área de trabajo expandida al 100%' : '🗗 Paneles Restaurados');
  refitCanvases();
}

function updateMainViewportCols(refit = true): void {
  const rightHidden = layout.rightCollapsed || !layout.rightAuto;
  const collapsed = Number(layout.leftCollapsed) + Number(rightHidden);
  setMainCols(collapsed === 2 ? 12 : collapsed === 1 ? 9 : 6);
  byId('btn-toggle-right-inspector')?.classList.toggle('hidden', !layout.rightAuto);
  if (refit) refitCanvases();
}

/** El paso actual usa (true) o no (false) el panel derecho de datos. */
export function setRightInspectorAuto(show: boolean): void {
  if (layout.rightAuto === show && !layout.maximized) {
    byId('right-inspector')?.classList.toggle('hidden', layout.rightCollapsed || !show);
    updateMainViewportCols(false);
    return;
  }
  layout.rightAuto = show;
  if (layout.maximized) return;
  byId('right-inspector')?.classList.toggle('hidden', layout.rightCollapsed || !show);
  updateMainViewportCols();
}

export function toggleLeftSidebar(): void {
  if (layout.maximized) return toggleMaximizeCanvas();
  layout.leftCollapsed = !layout.leftCollapsed;
  byId('left-sidebar')?.classList.toggle('hidden', layout.leftCollapsed);
  setText('btn-toggle-left-sidebar', layout.leftCollapsed ? '▶' : '◀');
  updateMainViewportCols();
}

export function toggleRightInspector(): void {
  if (layout.maximized) return toggleMaximizeCanvas();
  layout.rightCollapsed = !layout.rightCollapsed;
  byId('right-inspector')?.classList.toggle('hidden', layout.rightCollapsed);
  setText('btn-toggle-right-inspector', layout.rightCollapsed ? '◀' : '▶');
  updateMainViewportCols();
}

export function toggleBrowserFullscreen(): void {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch((err: Error) => showToast('Pantalla completa del navegador: ' + err.message));
  } else {
    void document.exitFullscreen?.();
  }
}

/** Atajos de teclado: M maximiza / restaura el plano; Esc restaura. */
export function installPanelShortcuts(): void {
  window.addEventListener('keydown', (e) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.key === 'm' || e.key === 'M') toggleMaximizeCanvas();
    else if (e.key === 'Escape' && layout.maximized) toggleMaximizeCanvas();
  });
}

export const panelesActions = {
  toggleMaximizeCanvas: () => toggleMaximizeCanvas(),
  toggleLeftSidebar: () => toggleLeftSidebar(),
  toggleRightInspector: () => toggleRightInspector(),
  toggleBrowserFullscreen: () => toggleBrowserFullscreen(),
} satisfies ActionMap;
