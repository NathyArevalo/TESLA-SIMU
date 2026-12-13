/**
 * Ventana "Escáner de plano": subir la imagen del plano (o croquis), indicar cotas reales y alturas,
 * y calibrar el lienzo. Antes: src/legacy/05.
 */
import { refreshAllCalculations } from '../app.ts';
import { appAssets } from '../assets.ts';
import { buildReferenceFloorPlan } from '../ejemplos/residencia-16x9.ts';
import { byId, fieldValue, setFieldValue, setText } from '../dom.ts';
import type { ActionMap } from '../events.ts';
import { plan, ui } from '../state.ts';
import { showToast } from '../toast.ts';
import { rebuild3DArchitecture } from '../vista3d.ts';
import { syncConduitSegmentsFromTopology } from './ductos.ts';
import { blueprintImage } from './fondo.ts';
import { clearFloorPlanForNewDesign, setWholeSheetDimensions, syncPlanMetricsInputs } from './medidas.ts';

export function openBlueprintScannerModal(): void {
  byId('blueprint-scanner-modal')?.classList.remove('hidden');
}

export function closeBlueprintScannerModal(): void {
  byId('blueprint-scanner-modal')?.classList.add('hidden');
}

export function isScannerOpen(): boolean {
  const m = byId('blueprint-scanner-modal');
  return !!m && !m.classList.contains('hidden');
}

const ratio = () => plan().aspectRatio || 16 / 9;

/** Cómo se dan las medidas: por cotas, por una puerta de referencia o automático por proporción. */
export function setScaleMode(mode: 'cotas' | 'referencia' | 'auto'): void {
  for (const m of ['cotas', 'referencia', 'auto'] as const) {
    const btn = byId(`scale-mode-${m}`);
    if (btn) btn.className = m === mode ? 'p-2.5 rounded-xl border border-blue-500 bg-blue-600/20 text-white text-left transition' : 'p-2.5 rounded-xl border border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800 text-left transition';
  }
  if (mode === 'auto') {
    const w = 16.0;
    const h = parseFloat((w / ratio()).toFixed(2));
    setFieldValue('cal-width-m', w.toFixed(2));
    setFieldValue('cal-height-m', h.toFixed(2));
    showToast(`🤖 Medidas simuladas automáticamente: ${w.toFixed(2)}m × ${h.toFixed(2)}m (Proporción ${ratio().toFixed(2)}:1)`);
  } else if (mode === 'referencia') {
    byId('cal-door-ref')?.focus();
    showToast('🎯 Ingresa el ancho de una puerta estándar (ej. 0.90m) para escalar todo el plano proporcionalmente');
  }
}

/** Al escribir el frente, el fondo sale de la proporción de la imagen (y viceversa). */
export function syncAspectRatioFromWidth(value: string): void {
  setFieldValue('cal-height-m', ((parseFloat(value) || 12) / ratio()).toFixed(2));
}

export function syncAspectRatioFromHeight(value: string): void {
  setFieldValue('cal-width-m', ((parseFloat(value) || 8) * ratio()).toFixed(2));
}

/** Estimación por una puerta: en un plano típico una puerta mide ~1/17.8 del frente. */
export function estimatePlanFromDoorRef(value: string): void {
  const w = (parseFloat(value) || 0.9) * 17.77;
  setFieldValue('cal-width-m', w.toFixed(2));
  setFieldValue('cal-height-m', (w / ratio()).toFixed(2));
}

/** Lee un archivo de imagen como data URL. */
export function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Imagen del plano subida desde el escáner: queda de calco y fija la proporción. */
export async function handleBlueprintImageUpload(input: HTMLInputElement): Promise<void> {
  const file = input.files?.[0];
  if (!file) return;
  const dataUrl = await readFileAsDataUrl(file);
  const img = blueprintImage();
  // Solo para esta carga (antes reemplazaba para siempre el aviso de carga de la imagen de calco)
  img.addEventListener('load', () => {
    ui.bgImageLoaded = true;
    plan().aspectRatio = img.width / img.height;
    const preview = byId<HTMLImageElement>('scanner-preview-img');
    if (preview) preview.src = img.src;
    setText('scanner-img-res', `${img.width} × ${img.height} px (${ratio().toFixed(2)}:1)`);
    setText('loaded-plan-name', file.name);
    syncAspectRatioFromWidth(fieldValue('cal-width-m') ?? '');
    showToast(`📷 Imagen "${file.name}" analizada. Verifica las cotas y alturas y pulsa Procesar.`);
  }, { once: true });
  img.src = dataUrl;
}

export function useReferencePlanPreset(): void {
  const src = appAssets().planoResidencia16x9;
  blueprintImage().src = src;
  const preview = byId<HTMLImageElement>('scanner-preview-img');
  if (preview) preview.src = src;
  setText('loaded-plan-name', 'Plano Residencial (ELECTRONICAONLINE)');
  setFieldValue('cal-width-m', '16.00');
  setFieldValue('cal-height-m', '9.00');
  showToast('🏠 Plano de referencia seleccionado');
}

/** "Procesar": aplica cotas y alturas del escáner al plano (y opcionalmente limpia o carga la plantilla). */
export function applyBlueprintCalibration(): void {
  const p = plan();
  const num = (id: string, def: number) => parseFloat(fieldValue(id) ?? '') || def;
  setWholeSheetDimensions(num('cal-width-m', 16.0), num('cal-height-m', 9.0));
  p.wallHeightM = num('cal-wall-h', 2.8);
  p.switchHeightM = num('cal-switch-h', 1.2);
  p.outletHeightM = num('cal-outlet-h', 0.4);
  p.panelHeightM = num('cal-panel-h', 1.65);
  syncPlanMetricsInputs();
  if (byId<HTMLInputElement>('chk-auto-detect-symbols')?.checked) buildReferenceFloorPlan();
  else if (byId<HTMLInputElement>('chk-clean-canvas-on-upload')?.checked) clearFloorPlanForNewDesign();
  syncConduitSegmentsFromTopology();
  rebuild3DArchitecture();
  refreshAllCalculations();
  closeBlueprintScannerModal();
  showToast(`✅ Plano calibrado a ${p.widthM.toFixed(1)}m × ${p.heightM.toFixed(1)}m (Losa: ${p.wallHeightM.toFixed(2)}m)`);
}

export const escanerActions = {
  openBlueprintScannerModal: () => openBlueprintScannerModal(),
  closeBlueprintScannerModal: () => closeBlueprintScannerModal(),
  setScaleMode: ({ arg }) => setScaleMode(arg as 'cotas' | 'referencia' | 'auto'),
  syncAspectRatioFromWidth: ({ value }) => syncAspectRatioFromWidth(value),
  syncAspectRatioFromHeight: ({ value }) => syncAspectRatioFromHeight(value),
  estimatePlanFromDoorRef: ({ value }) => estimatePlanFromDoorRef(value),
  handleBlueprintImageUpload: ({ el }) => handleBlueprintImageUpload(el as HTMLInputElement),
  useReferencePlanPreset: () => useReferencePlanPreset(),
  applyBlueprintCalibration: () => applyBlueprintCalibration(),
} satisfies ActionMap;
