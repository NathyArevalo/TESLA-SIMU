/**
 * Pegar imágenes (Ctrl+V) y soltar archivos de imagen sobre la app. Según dónde esté el usuario, la
 * imagen va al escáner de planos, al proyecto nuevo del gestor o al asistente "Imagen pegada"
 * (usarla como plano a escala o solo como calco). Antes: src/legacy/11.
 */
import { refreshAllCalculations, switchViewportMode } from './app.ts';
import { byId, fieldValue, setFieldValue, setText } from './dom.ts';
import type { ActionMap } from './events.ts';
import { buildReferenceFloorPlan } from './ejemplos/residencia-16x9.ts';
import { syncConduitSegmentsFromTopology } from './plano2d/ductos.ts';
import { isScannerOpen, readFileAsDataUrl, syncAspectRatioFromWidth } from './plano2d/escaner.ts';
import { blueprintImage } from './plano2d/fondo.ts';
import { resetCanvasView, resize2DCanvas } from './plano2d/lienzo.ts';
import { clearFloorPlanForNewDesign, setAllOpacityControls, setWholeSheetDimensions, syncPlanMetricsInputs } from './plano2d/medidas.ts';
import { isProjectsManagerOpen, renderProjectsManagerUI, setPendingNewProjectImage, toggleNewProjectForm } from './proyectos/gestor.ts';
import { saveBeforeLeaving } from './proyectos/guardado.ts';
import { addProject, setActiveProjectId, shortName } from './proyectos/lista.ts';
import { plan, ui } from './state.ts';
import { showToast } from './toast.ts';
import { rebuild3DArchitecture } from './vista3d.ts';

export interface PastedImage {
  dataUrl: string;
  width: number;
  height: number;
  aspectRatio: number;
  name: string;
}

let lastPasted: PastedImage | null = null;

/** La última imagen pegada o soltada (la usa el copiloto IA). */
export function lastPastedImage(): PastedImage | null {
  return lastPasted;
}

export function initClipboardAndDropHandlers(): void {
  window.addEventListener('paste', handleGlobalClipboardPaste);
  window.addEventListener('dragover', (e) => {
    if (e.dataTransfer?.types && Array.from(e.dataTransfer.types).includes('Files')) e.preventDefault();
  });
  window.addEventListener('drop', (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (!file || !file.type?.startsWith('image/')) return;
    e.preventDefault();
    void readFileAsDataUrl(file).then((url) => processPastedImage(url, file.name));
  });
}

function handleGlobalClipboardPaste(e: ClipboardEvent): void {
  const items = e.clipboardData?.items;
  const imageItem = items ? Array.from(items).find((it) => it.type?.includes('image')) : undefined;
  if (!imageItem) return; // sin imagen: pegado normal de texto
  e.preventDefault();
  const file = imageItem.getAsFile();
  if (!file) return;
  void readFileAsDataUrl(file).then((url) => processPastedImage(url, file.name || 'Captura del Portapapeles'));
}

/** Botón "Pegar plano": intenta leer el portapapeles (si el navegador lo permite). */
export async function triggerPasteImageFromClipboard(): Promise<void> {
  if (!navigator.clipboard?.read) {
    showToast('📋 Presiona [Ctrl + V] en tu teclado ahora mismo para pegar la imagen copiada.');
    return;
  }
  try {
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find((t) => t.startsWith('image/'));
      if (!type) continue;
      processPastedImage(await readFileAsDataUrl(await item.getType(type)), 'Imagen del Portapapeles');
      return;
    }
    showToast('ℹ️ El portapapeles no contiene una imagen. Copia una imagen con [Win + Shift + S] y presiona [Ctrl + V].');
  } catch {
    // El navegador no dio permiso: pedir el atajo de teclado
    showToast('📋 Presiona [Ctrl + V] en tu teclado ahora mismo para pegar la imagen copiada.');
  }
}

/** Decide qué hacer con la imagen según lo que el usuario tenga abierto. */
export function processPastedImage(dataUrl: string, sourceName: string): void {
  const img = new Image();
  img.onload = () => {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const ratio = w / h;
    lastPasted = { dataUrl, width: w, height: h, aspectRatio: ratio, name: sourceName || 'Plano Pegado' };

    // 1. Escáner de planos abierto: la imagen es el plano a calibrar
    if (isScannerOpen()) {
      blueprintImage().src = dataUrl;
      ui.bgImageLoaded = true;
      plan().aspectRatio = ratio;
      const preview = byId<HTMLImageElement>('scanner-preview-img');
      if (preview) preview.src = dataUrl;
      setText('scanner-img-res', `${w} × ${h} px (${ratio.toFixed(2)}:1)`);
      setText('loaded-plan-name', sourceName || 'Plano Pegado');
      syncAspectRatioFromWidth(fieldValue('cal-width-m') ?? '');
      showToast(`📋 ¡Plano "${sourceName || 'Portapapeles'}" pegado con éxito! Revisa las cotas y pulsa Procesar.`);
      return;
    }
    // 2. Gestor de proyectos abierto: la imagen es el calco del proyecto nuevo
    if (isProjectsManagerOpen()) {
      toggleNewProjectForm(true);
      const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setFieldValue('pm-new-name', sourceName && !sourceName.includes('Portapapeles') ? sourceName : `Plano Pegado ${time}`);
      byId('pm-new-name')?.focus();
      setFieldValue('pm-new-h', ((parseFloat(fieldValue('pm-new-w') ?? '') || 16.0) / ratio).toFixed(2));
      setPendingNewProjectImage(dataUrl);
      showToast('📋 ¡Imagen pegada para el nuevo proyecto! Confirma el nombre y dimensiones.');
      return;
    }
    // 3. Lo demás: asistente "Imagen pegada"
    openSmartPasteModal(lastPasted);
  };
  img.src = dataUrl;
}

function openSmartPasteModal(pasted: PastedImage): void {
  const modal = byId('modal-smart-paste');
  if (!modal) return;
  const preview = byId<HTMLImageElement>('smart-paste-preview-img');
  if (preview) preview.src = pasted.dataUrl;
  setText('smart-paste-img-res', `Resolución: ${pasted.width} × ${pasted.height} px`);
  setText('smart-paste-img-ratio', `Proporción: ${pasted.aspectRatio.toFixed(2)}:1`);
  // Medidas proporcionales de partida (el usuario pone las reales)
  const w = 16.0;
  setFieldValue('smart-paste-width-m', w.toFixed(1));
  setFieldValue('smart-paste-height-m', Math.max(4.0, parseFloat((w / pasted.aspectRatio).toFixed(2))).toFixed(2));
  setFieldValue('smart-paste-plan-name', `Plano Eléctrico Pegado (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`);
  modal.classList.remove('hidden');
}

export function closeSmartPasteModal(): void {
  byId('modal-smart-paste')?.classList.add('hidden');
}

/** Al escribir el frente, el fondo sigue la proporción de la imagen (y viceversa). */
export function syncSmartPasteAspect(value: string, isWidth: boolean): void {
  const ratio = lastPasted?.aspectRatio;
  const num = parseFloat(value);
  if (!ratio || Number.isNaN(num) || num <= 0) return;
  if (isWidth) setFieldValue('smart-paste-height-m', (num / ratio).toFixed(2));
  else setFieldValue('smart-paste-width-m', (num * ratio).toFixed(2));
}

/** Usar la imagen como plano a escala real: proyecto nuevo en el gestor, listo para los pasos 1 a 5. */
export async function applySmartPasteAsFloorPlan(): Promise<void> {
  const pasted = lastPasted;
  if (!pasted) return;
  const name = (fieldValue('smart-paste-plan-name') ?? '').trim() || 'Plano Pegado del Portapapeles';
  const w = parseFloat(fieldValue('smart-paste-width-m') ?? '') || 16.0;
  const h = parseFloat(fieldValue('smart-paste-height-m') ?? '') || 9.0;
  const wallH = parseFloat(fieldValue('smart-paste-wall-h') ?? '') || 2.8;
  const autoDetect = !!byId<HTMLInputElement>('smart-paste-chk-auto')?.checked;
  const clearFirst = byId<HTMLInputElement>('smart-paste-chk-clear')?.checked ?? true;

  // El plano que estaba abierto se guarda antes de reemplazarlo
  await saveBeforeLeaving();

  blueprintImage().src = pasted.dataUrl;
  ui.bgImageLoaded = true;
  const p = plan();
  setWholeSheetDimensions(w, h);
  p.wallHeightM = wallH;
  p.showBgImage = true;
  setText('loaded-plan-name', name);
  setAllOpacityControls(80);
  syncPlanMetricsInputs();
  if (autoDetect) buildReferenceFloorPlan();
  else if (clearFirst) clearFloorPlanForNewDesign();
  syncConduitSegmentsFromTopology();
  rebuild3DArchitecture();
  refreshAllCalculations();

  // El trabajo sobre este plano se guarda en su propio proyecto
  const newId = 'proj_' + Date.now();
  addProject({
    id: newId,
    category: 'architectural',
    name,
    shortName: shortName(name),
    desc: `Plano pegado como calco limpio a escala real: ${w.toFixed(1)}m × ${h.toFixed(1)}m (H: ${wallH.toFixed(2)}m).`,
    badge: 'Plano Base (Ctrl+V)',
    badgeColor: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
    thumbIcon: '📋',
    viewportTarget: '2d',
    date: 'Pegado hoy: ' + new Date().toLocaleDateString(),
    specs: `${w.toFixed(1)}m × ${h.toFixed(1)}m • Paso 1→5`,
    isDefault: false,
  });
  setActiveProjectId(newId);
  renderProjectsManagerUI();

  closeSmartPasteModal();
  switchViewportMode('2d');
  setTimeout(() => {
    resize2DCanvas();
    resetCanvasView();
  }, 60);
  showToast(`📐 Plano "${name}" cargado (${w.toFixed(1)}m × ${h.toFixed(1)}m). Usa 📏 Calibrar Escala o pasa al Paso 2 para poner símbolos.`);
}

/** Usar la imagen solo como calco del plano actual (sin tocar lo dibujado). */
export function applySmartPasteAsDirectUnderlay(): void {
  if (!lastPasted) return;
  blueprintImage().src = lastPasted.dataUrl;
  ui.bgImageLoaded = true;
  plan().showBgImage = true;
  setAllOpacityControls(80);
  closeSmartPasteModal();
  switchViewportMode('2d');
  setTimeout(() => resetCanvasView(), 50);
  showToast('🖼️ Imagen proyectada en el fondo del lienzo 2D al 80% de opacidad.');
}

export const pegarActions = {
  triggerPasteImageFromClipboard: () => triggerPasteImageFromClipboard(),
  closeSmartPasteModal: () => closeSmartPasteModal(),
  syncSmartPasteAspect: ({ value, arg }) => syncSmartPasteAspect(value, arg === 'width'),
  applySmartPasteAsFloorPlan: () => applySmartPasteAsFloorPlan(),
  applySmartPasteAsDirectUnderlay: () => applySmartPasteAsDirectUnderlay(),
} satisfies ActionMap;
