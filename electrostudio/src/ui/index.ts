/**
 * Arranque de la interfaz (TypeScript).
 *
 *   1. Guarda las imágenes incluidas (planos de ejemplo) y carga el calco inicial.
 *   2. Registra todas las acciones y conecta el escuchador único de eventos (data-action…).
 *   3. Atajos de teclado, pegar con Ctrl+V y soltar imágenes.
 *   4. window.onload → startApp(): plano de arranque, animación y restaurar el último trabajo.
 */
import { ALL_ACTIONS } from './acciones.ts';
import { startApp } from './app.ts';
import { setAppAssets, type AppAssets } from './assets.ts';
import { installEventDelegation, registerActions } from './events.ts';
import { installNavigation } from './navegacion.ts';
import { installPanelShortcuts } from './paneles.ts';
import { initClipboardAndDropHandlers } from './pegar.ts';
import { loadDefaultBlueprint } from './plano2d/fondo.ts';
import { reportActionError } from './toast.ts';

export function bootstrapUi(win: Window, assets: AppAssets): void {
  setAppAssets(assets);
  loadDefaultBlueprint(assets.planoResidencia16x9);
  registerActions(ALL_ACTIONS);
  installEventDelegation(win.document, reportActionError);
  installPanelShortcuts();
  installNavigation(win.document);
  initClipboardAndDropHandlers();
  win.onload = () => {
    void startApp();
  };
}

export { startApp };
