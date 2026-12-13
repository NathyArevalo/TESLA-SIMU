/**
 * Guardado del trabajo de cada plano en el navegador (IndexedDB, sin el límite de 5 MB de localStorage):
 * autoguardado cada 4 s, guardar ahora, exportar / importar a archivo .json y restaurar el último trabajo
 * al abrir la app. Antes: src/legacy/18.
 *
 * Modo servidor (editor abierto desde ElectroStudio web, con window.ES_SERVER): el mismo autoguardado,
 * pero el proyecto se abre y se guarda en el servidor (ver ./servidor.ts) en vez de IndexedDB.
 */
import { SYSTEM_CONFIGS } from '../../core/nec/tables.ts';
import type { ProjectSnapshot } from '../../state/schema.ts';
import { captureSnapshot as buildSnapshot, parseProjectFile, parseSnapshot, snapshotSignature, stateFromSnapshot } from '../../state/snapshot.ts';
import { store } from '../../state/store.ts';
import { refreshAllCalculations, switchViewportMode } from '../app.ts';
import { lastBom, syncStoreButtons } from '../bom/materiales.ts';
import { downloadFile, fieldValue, setFieldValue, setText } from '../dom.ts';
import type { ActionMap } from '../events.ts';
import { blueprintImage } from '../plano2d/fondo.ts';
import { resetCanvasView, resize2DCanvas } from '../plano2d/lienzo.ts';
import { clearFloorPlanForNewDesign, setWholeSheetDimensions, syncPlanMetricsInputs } from '../plano2d/medidas.ts';
import { syncQuoteInputs } from '../presupuesto.ts';
import { plan, project, ui, VIEWPORTS, type Viewport } from '../state.ts';
import { showToast } from '../toast.ts';
import { rebuild3DArchitecture } from '../vista3d.ts';
import { openProject, renderProjectsManagerUI } from './gestor.ts';
import { activeProjectId, addProject, findProject, isPlanProject, setActiveProjectId, shortName } from './lista.ts';
import {
  applyServerChrome,
  blockSaving,
  initServerCompanySync,
  loadFromServer,
  saveToServer,
  serverBlocked,
  serverConfig,
  serverSaveInFlight,
  urlToDataUrl,
  withServerBackground,
  type ServerConfig,
} from './servidor.ts';

const ACTIVE_KEY = 'es_active_project';

// ------------------------------------------------------------------ IndexedDB
const DB_NAME = 'electrostudio_pro';
const STORE = 'snapshots';
let dbPromise: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('este navegador no permite guardar proyectos (IndexedDB)'));
      return;
    }
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbPromise;
}

async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
  });
}

export const snapGet = (id: string): Promise<unknown> => idb('readonly', (s) => s.get(id)).catch(() => null);
export const snapPut = (id: string, value: unknown): Promise<unknown> => idb('readwrite', (s) => s.put(value, id));
export const snapDel = (id: string): Promise<unknown> => idb('readwrite', (s) => s.delete(id)).catch(() => undefined);

function rememberActive(id: string): void {
  try {
    localStorage.setItem(ACTIVE_KEY, id);
  } catch {
    /* sin almacenamiento */
  }
}

// ------------------------------------------------------------------ captura y restauración
/** Foto completa del proyecto abierto (plano, circuitos, BOM editado, presupuesto, calco). */
export function captureSnapshot(): ProjectSnapshot {
  const img = blueprintImage();
  const server = serverConfig();
  return buildSnapshot(store.state, {
    projectId: server ? String(server.projectId) : activeProjectId(),
    projectName: server ? server.projectName : findProject(activeProjectId())?.name || 'Proyecto ElectroStudio',
    viewport: ui.currentViewport,
    balanceo: { panel: fieldValue('balanceo-panel-select'), fd: fieldValue('balanceo-fd-input'), temp: fieldValue('balanceo-temp-select') },
    background: { loaded: ui.bgImageLoaded, src: ui.bgImageLoaded ? img.src : null },
  });
}

/** Valida un proyecto guardado (IndexedDB o archivo). Si está dañado, avisa y devuelve null. */
export function readSnapshot(raw: unknown): ProjectSnapshot | null {
  const r = parseSnapshot(raw);
  if (!r.ok) {
    console.warn('Proyecto guardado inválido:', r.error);
    showToast('⚠️ Proyecto dañado o incompatible: ' + r.error);
    return null;
  }
  return r.snapshot;
}

/** Reemplaza TODO el estado con el proyecto guardado (sin arrastrar datos del anterior). */
export function applySnapshot(s: ProjectSnapshot): void {
  store.replace(stateFromSnapshot(s));
  const st = project();
  if (!SYSTEM_CONFIGS[st.currentSystemKey]) st.currentSystemKey = '120/240-2';
  setFieldValue('system-voltage-select', st.currentSystemKey);
  if (s.balanceo) {
    if (s.balanceo.panel) setFieldValue('balanceo-panel-select', s.balanceo.panel);
    if (s.balanceo.fd) setFieldValue('balanceo-fd-input', s.balanceo.fd);
    if (s.balanceo.temp) setFieldValue('balanceo-temp-select', s.balanceo.temp);
  }
  if (s.bg?.loaded && s.bg.src) {
    blueprintImage().src = s.bg.src;
    ui.bgImageLoaded = true;
  } else {
    ui.bgImageLoaded = false;
  }
  ui.selectedNodeIdx = st.junctionNodes.length ? 0 : -1;
  ui.selectedCircuitIdx = st.circuits.length ? 0 : -1;
  syncStoreButtons();
  syncPlanMetricsInputs();
  rebuild3DArchitecture();
  refreshAllCalculations();
  syncQuoteInputs();
  setTimeout(() => {
    resize2DCanvas();
    resetCanvasView();
  }, 80);
}

// ------------------------------------------------------------------ autoguardado
const saving = { ready: false, lastSig: '' };

/** El autoguardado empieza cuando la app terminó de arrancar (y restauró el último trabajo). */
export function markSavingReady(): void {
  saving.ready = true;
}

export function isSavingReady(): boolean {
  return saving.ready;
}

/** Firma del estado actual, para no volver a guardar si nada cambió. */
export function rememberCurrentSignature(): void {
  saving.lastSig = snapshotSignature(captureSnapshot());
}

export function forgetSignature(): void {
  saving.lastSig = '';
}

/** Guarda el proyecto abierto si es un plano y cambió algo (o siempre, con force). */
export async function saveSnapshot(force: boolean): Promise<boolean> {
  const server = serverConfig();
  if (server) return saveSnapshotToServer(server, force);
  const p = findProject(activeProjectId());
  if (!isPlanProject(p)) return false;
  const s = captureSnapshot();
  const sig = snapshotSignature(s);
  if (!force && sig === saving.lastSig) return false;
  await snapPut(p.id, s);
  saving.lastSig = sig;
  rememberActive(p.id);
  p.lastSavedAt = s.savedAt;
  setText('es-save-status', 'Guardado ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  return true;
}

/**
 * Modo servidor: guarda en el servidor si cambió algo (o siempre, con force). Devuelve false si no hizo
 * falta o si ya no se puede guardar (otra persona guardó, sesión vencida); lanza si no hubo conexión.
 */
async function saveSnapshotToServer(server: ServerConfig, force: boolean): Promise<boolean> {
  if (serverBlocked()) return false;
  // El autoguardado no se encola detrás de un guardado en curso: lo intenta el siguiente
  if (!force && serverSaveInFlight()) return false;
  const s = captureSnapshot();
  const sig = snapshotSignature(s);
  if (!force && sig === saving.lastSig) return false;
  const bom = lastBom();
  const outcome = await saveToServer(server, s, { materialsTotal: bom?.totalMix || bom?.grandTotal || 0 });
  if (outcome !== 'saved') return false;
  saving.lastSig = sig;
  setText('es-save-status', 'Guardado ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  return true;
}

/** Guarda antes de cambiar de proyecto (si la app ya arrancó); los errores no detienen el cambio. */
export async function saveBeforeLeaving(): Promise<void> {
  if (!saving.ready) return;
  try {
    await saveSnapshot(false);
  } catch {
    /* sin IndexedDB: se sigue sin guardar */
  }
}

let autosaveStarted = false;
export function startAutosave(): void {
  if (autosaveStarted) return;
  autosaveStarted = true;
  setInterval(() => {
    if (saving.ready) saveSnapshot(false).catch((e: unknown) => console.warn('Autoguardado:', e));
  }, 4000);
  document.addEventListener('visibilitychange', () => {
    if (saving.ready && document.hidden) saveSnapshot(false).catch(() => {});
  });
}

export async function saveProjectNow(): Promise<void> {
  if (serverConfig()) {
    if (serverBlocked()) {
      showToast('⚠️ Este proyecto ya no se guarda desde esta pestaña: mira el aviso de arriba');
      return;
    }
    try {
      if (await saveSnapshot(true)) showToast('💾 Proyecto guardado en el servidor');
    } catch (e) {
      showToast('⚠️ No se pudo guardar: ' + (e instanceof Error ? e.message : String(e)));
    }
    return;
  }
  const p = findProject(activeProjectId());
  if (!isPlanProject(p)) {
    showToast('ℹ️ Este elemento es de consulta; abre o crea un plano para guardar trabajo');
    return;
  }
  try {
    await saveSnapshot(true);
    showToast(`💾 Proyecto guardado: ${p.shortName || p.name}`);
  } catch (e) {
    showToast('⚠️ No se pudo guardar: ' + (e instanceof Error ? e.message : String(e)));
  }
}

// ------------------------------------------------------------------ archivo .json (respaldo o para otra PC)
export async function exportProjectFile(): Promise<void> {
  const s = captureSnapshot();
  let note = '';
  if (s.bg?.loaded && s.bg.src && !s.bg.src.startsWith('data:')) {
    // Modo servidor: la imagen del plano se carga desde el servidor; el archivo la lleva incrustada
    try {
      s.bg = { loaded: true, src: await urlToDataUrl(s.bg.src) };
    } catch {
      s.bg = { loaded: false, src: null };
      note = ' (sin la imagen del plano: no se pudo descargar)';
    }
  }
  const name = (s.projectName || 'proyecto').replace(/[^\w\-áéíóúñÁÉÍÓÚÑ ]+/g, '').trim().replace(/\s+/g, '_').slice(0, 60) || 'proyecto';
  downloadFile(`${name}.electrostudio.json`, JSON.stringify(s), 'application/json');
  showToast(`📤 Proyecto exportado (.json)${note}. Guárdalo como respaldo o ábrelo en otra PC.`);
}

export async function importProjectFile(input: HTMLInputElement): Promise<void> {
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const parsed = parseProjectFile(await file.text());
  if (!parsed.ok) {
    showToast('⚠️ ' + parsed.error);
    return;
  }
  const s = parsed.snapshot;
  const server = serverConfig();
  if (server) {
    // En el servidor cada proyecto se crea desde la lista; aquí el archivo reemplaza este proyecto
    if (!window.confirm(`¿Reemplazar todo el contenido de «${server.projectName}» con el archivo ${file.name}?`)) return;
    s.projectName = server.projectName;
    switchViewportMode('2d');
    applySnapshot(s);
    try {
      await saveSnapshot(true);
    } catch {
      /* se reintenta en el autoguardado */
    }
    showToast(`📥 ${file.name} cargado en este proyecto`);
    return;
  }
  const newId = 'proj_' + Date.now();
  const name = s.projectName || file.name.replace(/\.electrostudio\.json$|\.json$/i, '');
  addProject({
    id: newId,
    category: 'architectural',
    name,
    shortName: shortName(name),
    desc: `Importado desde archivo: ${file.name}`,
    badge: 'Importado',
    badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    thumbIcon: '📥',
    viewportTarget: '2d',
    date: 'Importado: ' + new Date().toLocaleDateString(),
    specs: `${s.circuits.length} circuitos`,
    isDefault: false,
  });
  s.projectId = newId;
  try {
    await snapPut(newId, s);
  } catch {
    /* sin IndexedDB: se abre igual, sin quedar guardado */
  }
  await openProject(newId, { snapshot: s });
}

// ------------------------------------------------------------------ arranque
/** Al abrir la app: vuelve al último plano en que se trabajó (si quedó guardado). */
export async function restoreLastProject(): Promise<void> {
  const server = serverConfig();
  if (server) return restoreFromServer(server);
  try {
    let id: string | null = null;
    try {
      id = localStorage.getItem(ACTIVE_KEY);
    } catch {
      id = null;
    }
    const p = findProject(id);
    const raw = isPlanProject(p) ? await snapGet(p.id) : null;
    const snap = raw ? readSnapshot(raw) : null;
    if (p && snap) {
      setActiveProjectId(p.id);
      renderProjectsManagerUI();
      applySnapshot(snap);
      rememberCurrentSignature();
      setText('es-save-status', 'Restaurado');
      setTimeout(() => showToast(`💾 Se restauró tu último trabajo: ${p.shortName || p.name}`), 400);
    } else {
      syncQuoteInputs();
    }
  } catch (e) {
    console.warn('No se pudo restaurar el proyecto guardado', e);
    syncQuoteInputs();
  }
  markSavingReady();
}

// ------------------------------------------------------------------ modo servidor: abrir
/**
 * Abre el proyecto del servidor; si todavía no tiene trabajo guardado (recién creado), arranca un plano
 * en blanco con sus medidas y lo guarda. Si no se puede abrir, NO se activa el guardado: así nunca se
 * guarda el plano de ejemplo encima del proyecto de la empresa.
 */
async function restoreFromServer(server: ServerConfig): Promise<void> {
  initServerCompanySync(server);
  applyServerChrome(server, () => saveSnapshot(false));
  let opened: Awaited<ReturnType<typeof loadFromServer>>;
  try {
    opened = await loadFromServer(server);
  } catch (e) {
    console.warn('No se pudo abrir el proyecto del servidor', e);
    blockSaving('load', null, e instanceof Error ? e.message : undefined);
    syncQuoteInputs();
    return;
  }

  if (opened.snapshot) {
    const snap = readSnapshot(withServerBackground(opened.snapshot, opened.backgroundUrl));
    if (!snap) {
      blockSaving('load', null, 'el trabajo guardado está dañado o es de otra versión');
      syncQuoteInputs();
      return;
    }
    snap.projectName = server.projectName;
    switchViewportMode(VIEWPORTS.includes(snap.viewport as Viewport) ? (snap.viewport as Viewport) : '2d');
    applySnapshot(snap);
    setText('loaded-plan-name', server.projectName);
    rememberCurrentSignature();
    setText('es-save-status', 'Abierto');
    if (snap.bg?.loaded) {
      // Al terminar de cargar, la imagen recalcula la proporción del plano (plano2d/fondo.ts). Eso no es un
      // cambio del usuario: sin esto, solo abrir el proyecto lo guardaría (y en otra pestaña abierta daría
      // un choque de versiones sin que nadie haya tocado nada).
      const atOpen = saving.lastSig;
      const aspectAtOpen = plan().aspectRatio;
      blueprintImage().addEventListener(
        'load',
        () => {
          if (saving.lastSig !== atOpen) return;
          // Solo si lo único distinto es la proporción (nunca absorber un cambio del usuario)
          const now = captureSnapshot();
          const asOpened = { ...now, planConfig: { ...now.planConfig, aspectRatio: aspectAtOpen } } as ProjectSnapshot;
          if (snapshotSignature(asOpened) === atOpen) rememberCurrentSignature();
        },
        { once: true },
      );
    }
  } else {
    startBlankServerProject(server);
  }
  markSavingReady();
  installUnsavedChangesWarning();
  if (!opened.snapshot) {
    try {
      await saveSnapshot(true);
    } catch {
      /* sin conexión: se reintenta en el autoguardado */
    }
  }
}

/** Proyecto recién creado en el servidor: plano en blanco con sus medidas, su cliente y su dirección. */
function startBlankServerProject(server: ServerConfig): void {
  switchViewportMode('2d');
  ui.bgImageLoaded = false;
  const w = Number(server.widthM) >= 2 ? Number(server.widthM) : 10;
  const h = Number(server.heightM) >= 2 ? Number(server.heightM) : 10;
  setWholeSheetDimensions(w, h);
  clearFloorPlanForNewDesign();
  const s = project();
  s.bomQtyOverrides = {};
  s.bomCustomItems = [];
  const p = plan();
  if (server.initialProfile === 'con_main') {
    s.panelBoard.hasMainBreaker = true;
  } else if (server.initialProfile === 'nec_estricto') {
    s.panelBoard.hasMainBreaker = true;
    p.installRules = { trunkMinAwg: '10', outletDropAwg: '12', lightingDropAwg: '14', groundMode: 'nec_upsize', groundToLighting: true, groundToSwitches: true };
  } else if (server.initialProfile === 'liviano_12') {
    s.panelBoard.hasMainBreaker = false;
    p.installRules = { trunkMinAwg: '12', outletDropAwg: '12', lightingDropAwg: '14', groundMode: 'sv_12', groundToLighting: false, groundToSwitches: false };
  }
  const q = { ...(p.quote ?? {}), clientName: server.clientName ?? '', address: server.address ?? '' } as Record<string, unknown>;
  delete q.number;
  p.quote = q as typeof p.quote;
  setText('loaded-plan-name', server.projectName);
  syncPlanMetricsInputs();
  rebuild3DArchitecture();
  refreshAllCalculations();
  syncQuoteInputs();
  setTimeout(() => {
    resize2DCanvas();
    resetCanvasView();
  }, 80);
  showToast(`📐 Proyecto nuevo listo: ${server.projectName}. Pega o sube el plano en el Paso 1.`);
}

/** Si quedan cambios sin guardar en el servidor, el navegador pregunta antes de cerrar la pestaña. */
let unloadWarningInstalled = false;
function installUnsavedChangesWarning(): void {
  if (unloadWarningInstalled) return;
  unloadWarningInstalled = true;
  window.addEventListener('beforeunload', (e) => {
    if (!saving.ready || !serverConfig()) return;
    if (snapshotSignature(captureSnapshot()) === saving.lastSig) return;
    saveSnapshot(false).catch(() => undefined);
    e.preventDefault();
    e.returnValue = '';
  });
}

export const guardadoActions = {
  saveProjectNow: () => saveProjectNow(),
  exportProjectFile: () => exportProjectFile(),
  importProjectFile: ({ el }) => importProjectFile(el as HTMLInputElement),
} satisfies ActionMap;

export { rememberActive };
