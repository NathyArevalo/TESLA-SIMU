/**
 * Imagen de calco del plano (la foto o PDF del arquitecto que se dibuja encima).
 * Antes: `const bgBlueprintImg = new Image()` en src/legacy/02.
 */
import { setText } from '../dom.ts';
import { plan, ui } from '../state.ts';

let img: HTMLImageElement | null = null;

/** La imagen de calco (se crea la primera vez que se pide). */
export function blueprintImage(): HTMLImageElement {
  if (!img) {
    img = new Image();
    const created = img;
    created.addEventListener('load', () => {
      ui.bgImageLoaded = true;
      plan().aspectRatio = created.width / created.height;
      setText('scanner-img-res', `${created.width} × ${created.height} px (${(plan().aspectRatio ?? 1).toFixed(2)}:1)`);
    });
  }
  return img;
}

/** Carga el plano de referencia incluido en la app (src/assets) al arrancar. */
export function loadDefaultBlueprint(dataUrl: string): void {
  const image = blueprintImage();
  image.src = dataUrl;
  if (image.complete && image.naturalWidth > 0) ui.bgImageLoaded = true;
}
