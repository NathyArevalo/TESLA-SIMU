/**
 * Copiloto IA: lee un plano (imagen pegada o subida) con Gemini y diseña la instalación eléctrica a
 * partir de su simbología; también puede leer solo las cotas y los cuartos. Antes: src/legacy/17.
 *
 * Correcciones respecto al original:
 *   - Solo la imagen de ejemplo Casa 7×13 incluida en la app se reconoce sin consultar a la IA (antes
 *     cualquier imagen de 1024×768 —un tamaño común de captura— se tomaba por ese ejemplo).
 *   - Si la IA falla, tu plano queda como estaba (antes se reemplazaba por el ejemplo Casa 7×13).
 *   - Sin clave de Gemini se avisa al principio, sin dejar la ventana de progreso abierta.
 *   - La imagen pasa a ser el calco solo cuando la lectura sale bien (antes el autoguardado podía
 *     guardar el proyecto anterior con la imagen nueva mientras la IA respondía).
 */
import type { VisionPlan } from '../../core/diseno/desde-plano.ts';
import { refreshAllCalculations, switchViewportMode } from '../app.ts';
import { appAssets } from '../assets.ts';
import { byId, escHtml, fieldValue, setText } from '../dom.ts';
import { loadCasa7x13PresetPlan } from '../ejemplos/casa-7x13.ts';
import type { ActionMap } from '../events.ts';
import { lastPastedImage, closeSmartPasteModal } from '../pegar.ts';
import { applyVisionPlan } from '../plano2d/desde-plano.ts';
import { closeBlueprintScannerModal } from '../plano2d/escaner.ts';
import { blueprintImage } from '../plano2d/fondo.ts';
import { resetCanvasView } from '../plano2d/lienzo.ts';
import { setWholeSheetDimensions, syncPlanMetricsInputs } from '../plano2d/medidas.ts';
import { renderProjectsManagerUI } from '../proyectos/gestor.ts';
import { saveBeforeLeaving, saveSnapshot } from '../proyectos/guardado.ts';
import { addProject, setActiveProjectId, shortName } from '../proyectos/lista.ts';
import { plan, project, ui } from '../state.ts';
import { showToast } from '../toast.ts';
import { callGeminiVision, compressImageForGemini, GEMINI_MODELS_CASCADE, getGeminiApiKey, setGeminiApiKey, testGeminiConnection } from './gemini.ts';
import { closeGeminiProgressModal, openGeminiProgressModal, updateGeminiProgressState } from './progreso.ts';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ ajustes (clave de Gemini)
export function openGeminiSettingsModal(): void {
  const m = byId('modal-gemini-settings');
  if (!m) return;
  const input = byId<HTMLInputElement>('input-gemini-api-key');
  if (input) input.value = getGeminiApiKey();
  m.classList.remove('hidden');
}

export function closeGeminiSettingsModal(): void {
  byId('modal-gemini-settings')?.classList.add('hidden');
}

export function toggleGeminiKeyVisibility(): void {
  const input = byId<HTMLInputElement>('input-gemini-api-key');
  if (!input) return;
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  setText('btn-toggle-key-vis', show ? '🔒' : '👁️');
}

export function saveGeminiSettingsFromModal(): void {
  const key = byId<HTMLInputElement>('input-gemini-api-key')?.value.trim();
  if (key) {
    setGeminiApiKey(key);
    showToast('💾 Clave de Gemini API guardada correctamente en almacenamiento local');
  }
  closeGeminiSettingsModal();
}

function showModelBadge(model: string): void {
  setText('header-gemini-model-badge', model.replace('gemini-', '').replace('-preview', ''));
}

export async function testGeminiApiConnection(): Promise<void> {
  if (!getGeminiApiKey()) {
    showToast('🔑 Pega y guarda primero tu API Key de Gemini');
    return;
  }
  const btn = byId('btn-test-gemini-connection');
  const box = byId('gemini-test-result-box');
  const text = byId('gemini-test-result-text');
  if (btn) btn.innerHTML = '<span>⏳</span> <span>Probando Cascada...</span>';
  if (box) box.className = 'p-3 rounded-xl border border-blue-500/50 bg-blue-950/40 text-blue-300 text-xs';
  if (text) text.textContent = 'Iniciando prueba de conexión con la cascada de modelos...';
  const r = await testGeminiConnection((model, i) => {
    if (text) text.textContent = `Probando modelo ${model} (${i + 1}/${GEMINI_MODELS_CASCADE.length})...`;
  });
  if (btn) btn.innerHTML = '<span>🧪</span> <span>Probar Conexión y Cascada</span>';
  if (r.ok && r.model) {
    if (box) box.className = 'p-3 rounded-xl border border-emerald-500/60 bg-emerald-950/50 text-emerald-300 text-xs';
    if (text) text.innerHTML = `🎉 <b>¡Conexión Exitosa con Google AI Studio!</b><br>• Modelo Activo en Cascada: <b class="text-white mono">${escHtml(r.model)}</b><br>• Latencia: ${r.latencyMs} ms<br>• El sistema saltará automáticamente entre modelos si Google actualiza o satura alguno.`;
    showModelBadge(r.model);
    showToast(`⚡ Gemini API verificada con éxito mediante ${r.model} (${r.latencyMs}ms)`);
  } else {
    if (box) box.className = 'p-3 rounded-xl border border-rose-500/60 bg-rose-950/50 text-rose-300 text-xs';
    if (text) text.innerHTML = `❌ <b>No se pudo conectar con los modelos de la cascada</b><br>Error: ${escHtml(r.error)}. Verifica que la API Key sea válida.`;
    showToast('⚠️ Error de conexión con Gemini API');
  }
}

// ------------------------------------------------------------------ escanear un plano completo
const SCAN_PROMPT = `Actúa como un Ingeniero Eléctrico Senior especialista en NEC y diseño BIM de instalaciones residenciales.
Analiza con precisión milimétrica esta imagen de un plano arquitectónico/eléctrico (el plano puede tener simbología eléctrica SIN ductos dibujados, o ser un croquis).
IMPORTANTE SOBRE LAS COORDENADAS:
Todas las coordenadas (x_pct, y_pct, x1_pct, y1_pct, x2_pct, y2_pct) DEBEN ser porcentajes exactos de 0.0 a 100.0 medidos respecto al ANCHO TOTAL (0=borde izquierdo de la imagen completa, 100=borde derecho) y ALTO TOTAL (0=borde superior, 100=borde inferior).
NO resumas ni trunques las listas: incluye TODAS las habitaciones, TODOS los muros, TODAS las luminarias, TODOS los apagadores y TODOS los tomacorrientes.

Extrae en formato JSON estricto:
{
  "titulo_plano": "string con el título leído en el plano o nombre descriptivo",
  "dimensiones_reales": {
    "ancho_construccion_m": float (leído de las cotas horizontales totales del plano, ej. 7.0),
    "largo_construccion_m": float (leído de las cotas verticales totales del plano, ej. 13.0),
    "altura_muros_m": 2.80
  },
  "bbox_dibujo_pct": {
    "xmin_pct": float, "ymin_pct": float, "xmax_pct": float, "ymax_pct": float
  },
  "habitaciones": [
    { "id": "H1", "nombre": "Nombre del cuarto", "cx_pct": float, "cy_pct": float }
  ],
  "muros": [
    { "x1_pct": float, "y1_pct": float, "x2_pct": float, "y2_pct": float }
  ],
  "puertas": [
    { "x_pct": float, "y_pct": float, "rot_deg": float, "width_m": 0.9 }
  ],
  "ventanas": [
    { "x_pct": float, "y_pct": float, "rot_deg": float, "width_m": 1.2 }
  ],
  "tablero_sep": { "x_pct": float, "y_pct": float, "habitacion": "string" },
  "luminarias": [
    { "id": "L1", "tipo": "luminaria_techo" | "ventilador" | "luminaria_exterior", "etiqueta": "a", "x_pct": float, "y_pct": float, "habitacion": "string", "watts": 100 }
  ],
  "interruptores": [
    { "id": "S1", "etiqueta": "S" | "Sa" | "Sb" | "Sc" | "S3", "x_pct": float, "y_pct": float, "habitacion": "string", "controla_luminaria_id": "L1" }
  ],
  "tomacorrientes": [
    { "id": "T1", "tipo": "toma_120v" | "toma_gfci" | "toma_240v_estufa" | "toma_240v_secadora", "x_pct": float, "y_pct": float, "habitacion": "string", "watts": 180 }
  ]
}
Responde ÚNICAMENTE con el objeto JSON válido.`;

/** El plano escaneado queda como proyecto propio (su trabajo se guarda aparte, con la imagen). */
async function registerScannedProject(vision: VisionPlan, modelUsed: string, realW: number, realL: number, wallH: number): Promise<void> {
  const s = project();
  const time = new Date().toLocaleTimeString('es-SV', { hour: '2-digit', minute: '2-digit' });
  const title = vision.titulo_plano || `Plano Escaneado Gemini AI (${time})`;
  const id = 'proj_gemini_' + Date.now();
  addProject({
    id,
    category: 'architectural',
    name: title,
    shortName: shortName(title),
    desc: `Plano interpretado automáticamente con ${modelUsed}: ${s.archWalls.length} muros, ${s.junctionNodes.length} Cajas Octogonales en árbol lógico MST, ${s.circuits.length} circuitos NEC y lazos de control.`,
    badge: `✨ Gemini AI (${modelUsed.replace('gemini-', '')})`,
    badgeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
    thumbIcon: '✨',
    viewportTarget: '2d_custom_gemini',
    date: 'Escaneado hoy: ' + time,
    specs: `${realW.toFixed(1)}m × ${realL.toFixed(1)}m • ${s.junctionNodes.length} Cajas • ${s.circuits.length} Circuitos`,
    isDefault: false,
    // La imagen del plano se guarda con el trabajo (IndexedDB), no en la lista: así no se llena la memoria
    customVisionData: vision,
    customW: realW,
    customH: realL,
    customWallH: wallH,
  });
  setActiveProjectId(id);
  renderProjectsManagerUI();
  try {
    await saveSnapshot(true);
  } catch {
    /* sin IndexedDB */
  }
}

/** Imagen a analizar: la recién pegada / soltada, o el calco actual. */
function activeImage(): string | null {
  const pasted = lastPastedImage()?.dataUrl;
  if (pasted) return pasted;
  const src = blueprintImage().src;
  return src && src.startsWith('data:image') ? src : null;
}

export async function scanBlueprintWithGeminiAI(): Promise<void> {
  const image = activeImage();
  await saveBeforeLeaving();
  closeBlueprintScannerModal();
  closeSmartPasteModal();
  switchViewportMode('2d');

  // El ejemplo Casa 7×13 incluido en la app ya está leído: no hace falta consultar a la IA
  if (image && image === appAssets().planoCasa7x13) {
    openGeminiProgressModal(image, 'Analizando Plano y Diseñando Instalación Eléctrica Virtual...');
    await wait(450);
    updateGeminiProgressState(45, 'gemini-3.8-flash', 2, 'Detectando 9 habitaciones, 15 muros, 11 luminarias, 11 apagadores ($a/$c/$) y 13 tomacorrientes...');
    await wait(550);
    updateGeminiProgressState(80, 'gemini-3.8-flash', 3, 'Construyendo árbol lógico MST de 9 Cajas Octogonales (J-1..J-9) y ductos curvos...');
    await wait(450);
    updateGeminiProgressState(100, 'gemini-3.8-flash', 4, '¡Instalación eléctrica virtual completada con éxito!');
    loadCasa7x13PresetPlan();
    await wait(350);
    closeGeminiProgressModal();
    return;
  }
  if (!image) {
    showToast('⚠️ Primero pega (Ctrl+V) o sube una imagen de plano para analizarla.');
    return;
  }
  if (!getGeminiApiKey()) {
    openGeminiSettingsModal();
    showToast('🔑 Para leer tu plano con IA pega tu API Key de Gemini (se guarda solo en este navegador).');
    return;
  }

  openGeminiProgressModal(image, 'Analizando Plano y Diseñando Instalación Eléctrica Virtual...');
  const compressed = await compressImageForGemini(image);
  if (!compressed?.base64) {
    closeGeminiProgressModal();
    showToast('⚠️ No se pudo leer la imagen del plano. Prueba con otra captura o con el archivo original.');
    return;
  }
  updateGeminiProgressState(32, GEMINI_MODELS_CASCADE[0], 2, 'Extrayendo muros, cotas, luminarias, apagadores ($) y tomacorrientes con Google AI Studio...');
  const res = await callGeminiVision(compressed.base64, compressed.mimeType, SCAN_PROMPT, (msg, model, step) => updateGeminiProgressState(40 + step * 10, model, 2, msg));
  if (!res.success || typeof res.parsedJson !== 'object' || res.parsedJson === null) {
    closeGeminiProgressModal();
    showToast(`⚠️ La IA no pudo leer el plano: ${res.success ? 'respuesta sin datos' : res.message}. Tu plano quedó como estaba.`, 7000);
    return;
  }
  showModelBadge(res.modelUsed);
  updateGeminiProgressState(82, res.modelUsed, 3, 'Trazando árbol lógico de Cajas Octogonales (J-1..J-N), ductos y lazos de control...');
  await wait(250);

  // Recién ahora la imagen pasa a ser el calco (si la IA fallaba, el plano anterior quedaba intacto)
  blueprintImage().src = image;
  ui.bgImageLoaded = true;
  plan().bgOpacity = 0.84;
  plan().showBgImage = true;
  const vision = res.parsedJson as VisionPlan;
  const dims = vision.dimensiones_reales || vision.dimensiones_estimadas || {};
  const realW = dims.ancho_construccion_m || dims.ancho_m || parseFloat(fieldValue('cal-width-m') ?? '') || 10.0;
  const realL = dims.largo_construccion_m || dims.largo_m || parseFloat(fieldValue('cal-height-m') ?? '') || 12.0;
  const wallH = parseFloat(fieldValue('cal-wall-h') ?? '') || 2.8;
  applyVisionPlan(vision, realW, realL, wallH);
  await registerScannedProject(vision, res.modelUsed, realW, realL, wallH);

  updateGeminiProgressState(100, res.modelUsed, 4, '¡Instalación eléctrica virtual y cálculos NEC completados!');
  await wait(400);
  closeGeminiProgressModal();
  const s = project();
  showToast(`🎉 ¡Instalación Virtual creada con ${res.modelUsed}! ${s.junctionNodes.length} Cajas Octogonales, ${s.circuits.length} Circuitos NEC y ${s.switchControlLoops.length} Apagadores.`);
}

/** Desde el asistente de imagen pegada: leer ese plano con IA. */
export async function applySmartPasteAsFloorPlanWithGemini(): Promise<void> {
  const pasted = lastPastedImage();
  const preview = byId<HTMLImageElement>('scanner-preview-img');
  if (pasted && preview) preview.src = pasted.dataUrl;
  closeSmartPasteModal();
  await scanBlueprintWithGeminiAI();
}

// ------------------------------------------------------------------ leer solo cotas y cuartos
export async function assistBlueprintDimensionsWithGemini(): Promise<boolean> {
  const src = lastPastedImage()?.dataUrl || blueprintImage().src;
  if (!getGeminiApiKey()) {
    openGeminiSettingsModal();
    showToast('🔑 Ingresa tu API Key de Gemini o usa 📏 Calibrar Escala (2 Clics) manualmente.');
    return false;
  }
  if (!src) {
    showToast('⚠️ Primero carga o pega un plano en el Paso 1.');
    return false;
  }
  const compressed = await compressImageForGemini(src);
  if (!compressed?.base64) {
    showToast('⚠️ No se pudo leer la imagen para asistir cotas.');
    return false;
  }
  showToast('🤖 Consultando Copiloto IA solo para leer cotas y cuartos (sin tocar tus símbolos)...');
  const prompt =
    'Lee únicamente las cotas generales (ancho y largo total en metros) y los nombres aproximados de las habitaciones en esta imagen de plano. NO inventes dispositivos eléctricos. Devuelve JSON estricto: { "titulo": "string", "ancho_m": float, "largo_m": float, "habitaciones": [ { "nombre": "string", "x_pct": float, "y_pct": float } ] }';
  const res = await callGeminiVision(compressed.base64, compressed.mimeType, prompt);
  if (!res.success || typeof res.parsedJson !== 'object' || res.parsedJson === null) {
    showToast('⚠️ No se pudieron leer cotas automáticas; usa 📏 Calibrar Escala (2 Clics).');
    return false;
  }
  showModelBadge(res.modelUsed);
  const j = res.parsedJson as { titulo?: string; ancho_m?: number; largo_m?: number; habitaciones?: { nombre?: string; x_pct?: number; y_pct?: number }[] };
  const p = plan();
  if ((j.ancho_m ?? 0) > 1 && (j.largo_m ?? 0) > 1) setWholeSheetDimensions(Number(j.ancho_m), Number(j.largo_m));
  if (Array.isArray(j.habitaciones) && j.habitaciones.length > 0) {
    project().roomLabels = j.habitaciones.map((h) => ({
      text: String(h.nombre || '').toUpperCase(),
      x: ((h.x_pct || 50) / 100 - 0.5) * p.widthM,
      z: ((h.y_pct || 50) / 100 - 0.5) * p.heightM,
    }));
  }
  if (j.titulo) setText('loaded-plan-name', j.titulo);
  syncPlanMetricsInputs();
  resetCanvasView();
  refreshAllCalculations();
  showToast(`🤖 Copiloto leyó plano (${p.widthM.toFixed(1)}m × ${p.heightM.toFixed(1)}m, ${project().roomLabels.length} cuartos) sin borrar tus puntos.`);
  return true;
}

export const copilotoActions = {
  openGeminiSettingsModal: () => openGeminiSettingsModal(),
  closeGeminiSettingsModal: () => closeGeminiSettingsModal(),
  saveGeminiSettingsFromModal: () => saveGeminiSettingsFromModal(),
  testGeminiApiConnection: () => testGeminiApiConnection(),
  toggleGeminiKeyVisibility: () => toggleGeminiKeyVisibility(),
  scanBlueprintWithGeminiAI: () => scanBlueprintWithGeminiAI(),
  applySmartPasteAsFloorPlanWithGemini: () => applySmartPasteAsFloorPlanWithGemini(),
  assistBlueprintDimensionsWithGemini: () => assistBlueprintDimensionsWithGemini(),
} satisfies ActionMap;
