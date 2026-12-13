/**
 * Arranque común de ElectroStudio, sin estilos (eso lo agrega src/main.ts).
 * Lo usan el navegador (src/main.ts) y la prueba de integración (tests/app.integration.test.ts),
 * así las pruebas arrancan la app exactamente igual que la página real.
 */
import { ElectroCore } from './core/index.ts';
import { ElectroState } from './state/index.ts';
import type { AppAssets } from './ui/assets.ts';
import { bootstrapUi } from './ui/index.ts';
import { project, ui, view2D } from './ui/state.ts';

export type { AppAssets };

/**
 * Para curiosear desde la consola del navegador (F12): ElectroStudio.proyecto().circuits,
 * ElectroStudio.core.nec.TABLE_310_16, ElectroStudio.pantalla… No lo usa la app.
 */
export const DEBUG_HANDLE = {
  version: ElectroCore.version,
  core: ElectroCore,
  state: ElectroState,
  proyecto: project,
  pantalla: ui,
  camara2d: view2D,
};

export function bootApp(win: Window, assets: AppAssets): void {
  win.ElectroStudio = DEBUG_HANDLE;
  bootstrapUi(win, assets);
}
