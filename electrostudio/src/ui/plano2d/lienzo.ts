/**
 * Lienzo del plano 2D: el <canvas>, la cámara (zoom y desplazamiento) y la conversión entre
 * píxeles de pantalla y metros del plano. Antes: primera parte de src/legacy/06.
 */
import { requestRender } from '../app.ts';
import { plan, view2D, type WorldPoint } from '../state.ts';
import { resetOrbit3D, zoomOrbit3D } from '../vista3d.ts';

/** El <canvas> del plano y su contexto de dibujo (null hasta init2DCanvas). */
export let canvas2d: HTMLCanvasElement | null = null;
export let ctx2d: CanvasRenderingContext2D | null = null;

export function attachCanvas(el: HTMLCanvasElement): void {
  canvas2d = el;
  ctx2d = el.getContext('2d');
}

/** Ajusta el canvas al tamaño de su contenedor (al cambiar la ventana o maximizar). */
export function resize2DCanvas(): void {
  if (!canvas2d) return;
  const rect = canvas2d.parentElement?.getBoundingClientRect();
  canvas2d.width = rect?.width || 800;
  canvas2d.height = rect?.height || 600;
  if (view2D.offsetX === 0 && view2D.offsetY === 0) fitPlanInView();
  requestRender();
}

function fitPlanInView(): void {
  if (!canvas2d) return;
  const p = plan();
  view2D.offsetX = canvas2d.width / 2;
  view2D.offsetY = canvas2d.height / 2;
  view2D.scale = Math.min(canvas2d.width / (p.widthM + 1.5), canvas2d.height / (p.heightM + 1.5));
}

/** Píxel de pantalla → metros del plano (redondeado a 0.25 m para que los símbolos queden alineados). */
export function screenToWorld(sx: number, sy: number): WorldPoint {
  const x = (sx - view2D.offsetX) / view2D.scale;
  const z = (sy - view2D.offsetY) / view2D.scale;
  return { x: Math.round(x * 4) / 4, z: Math.round(z * 4) / 4, rawX: x, rawZ: z };
}

/** Metros del plano → píxel de pantalla. */
export function worldToScreen(wx: number, wz: number): { x: number; y: number } {
  return { x: view2D.offsetX + wx * view2D.scale, y: view2D.offsetY + wz * view2D.scale };
}

/** Punto del plano bajo el mouse para un evento del canvas. */
export function eventToWorld(e: MouseEvent): WorldPoint & { sx: number; sy: number } {
  const rect = canvas2d?.getBoundingClientRect();
  const sx = e.clientX - (rect?.left ?? 0);
  const sy = e.clientY - (rect?.top ?? 0);
  return { ...screenToWorld(sx, sy), sx, sy };
}

/** Acercar (f > 1) o alejar (f < 1) el plano 2D y la maqueta 3D a la vez. */
export function zoomCanvas(f: number): void {
  view2D.scale = Math.max(20, Math.min(115, view2D.scale * f));
  zoomOrbit3D(f);
  requestRender();
}

/** Centrar el plano completo en pantalla (y la cámara 3D en su vista inicial). */
export function resetCanvasView(): void {
  fitPlanInView();
  resetOrbit3D();
  requestRender();
}
