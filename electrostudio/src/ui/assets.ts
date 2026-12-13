/** Imágenes incluidas en la app (planos de ejemplo), como data URL. Las fija el arranque (src/boot.ts). */
export interface AppAssets {
  /** Plano arquitectónico de la residencia 16×9 m (plano de referencia) */
  planoResidencia16x9: string;
  /** Plano eléctrico sin ductos de la casa 7×13 m (ejemplo de arranque) */
  planoCasa7x13: string;
}

let assets: AppAssets = { planoResidencia16x9: '', planoCasa7x13: '' };

export function setAppAssets(next: AppAssets): void {
  assets = next;
}

export function appAssets(): AppAssets {
  return assets;
}
