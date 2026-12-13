/**
 * Modo servidor: el editor abierto desde ElectroStudio web (Laravel, carpeta electrostudio-web).
 *
 * La página del servidor trae `window.ES_SERVER` con el proyecto y a dónde cargarlo y guardarlo.
 * Con eso el trabajo se guarda en la base de datos de la empresa en vez del navegador (IndexedDB):
 *
 *   - Abrir:   GET  loadUrl              → { version, snapshot | null, backgroundUrl | null }
 *   - Guardar: PUT  saveUrl              ← { version, snapshot (sin la imagen), summary }
 *              El servidor responde 409 si otra persona guardó mientras tanto: no se pisa su trabajo.
 *   - Imagen:  PUT  backgroundUploadUrl  ← los bytes de la imagen del plano, solo cuando cambia.
 *
 * Sin `window.ES_SERVER` (la versión de doble clic) nada de esto se usa.
 *
 * Este módulo solo habla con el servidor y arma los avisos; abrir y guardar el proyecto en la
 * pantalla lo hace src/ui/proyectos/guardado.ts.
 */
import { priceBook } from '../../state/prices.ts';
import type { ProjectSnapshot } from '../../state/schema.ts';
import { userSettings } from '../../state/settings.ts';
import { escHtml } from '../dom.ts';
import { showToast } from '../toast.ts';

/** Lo que inyecta Laravel (EditorController) en la página del editor. */
export interface ServerConfig {
  projectId: number | string;
  projectName: string;
  clientName?: string | null;
  address?: string | null;
  widthM: number;
  heightM: number;
  loadUrl: string;
  saveUrl: string;
  backgroundUploadUrl: string;
  backUrl: string;
  csrfToken: string;
  userName?: string | null;
  companyName?: string | null;
  /** Precios, tarifas y criterios compartidos por la empresa en Laravel (opcionales) */
  companyPrices?: Record<string, unknown> | null;
  companySettings?: Record<string, unknown> | null;
  companySavePricesUrl?: string | null;
  companySaveSettingsUrl?: string | null;
  nextQuoteNumberUrl?: string | null;
  initialProfile?: string | null;
}

declare global {
  interface Window {
    /** Presente solo cuando el editor se abre desde ElectroStudio web (ver EditorController en Laravel). */
    ES_SERVER?: ServerConfig;
  }
}

/** Configuración del servidor, o null en la versión de doble clic (o si viene incompleta). */
export function serverConfig(): ServerConfig | null {
  const c = typeof window === 'undefined' ? undefined : window.ES_SERVER;
  if (!c || typeof c !== 'object') return null;
  const urls = [c.loadUrl, c.saveUrl, c.backgroundUploadUrl, c.backUrl, c.csrfToken];
  return urls.every((u) => typeof u === 'string' && u !== '') ? c : null;
}

/** Proyecto tal como lo entrega el servidor al abrir. */
export interface RemoteProject {
  version: number;
  snapshot: unknown;
  backgroundUrl: string | null;
}

/** Por qué no se puede seguir guardando (hasta recargar la página). */
export type BlockReason = 'load' | 'conflict' | 'session';

/** 'saved', o por qué ya no se puede guardar. */
export type SaveOutcome = 'saved' | BlockReason;

const remote = {
  /** Versión que el editor tiene abierta (el servidor la sube en 1 con cada guardado) */
  version: 0,
  /** Clave de la última imagen de fondo subida (para no volver a subirla) */
  bgKey: '',
  blocked: null as BlockReason | null,
  inflight: null as Promise<SaveOutcome> | null,
  /** El último intento de guardar falló por red o por el servidor (se reintenta solo) */
  failing: false,
};

/** Solo para las pruebas: volver al estado inicial. */
export function resetServerState(): void {
  remote.version = 0;
  remote.bgKey = '';
  remote.blocked = null;
  remote.inflight = null;
  remote.failing = false;
  priceBook.onSync(null);
  userSettings.onSync(null);
  document.getElementById('es-server-banner')?.remove();
}

/**
 * Conecta los precios propios, tarifas y criterios por defecto de la empresa en Laravel:
 * al abrir el editor carga los de la base de datos y, cuando cambian, los sincroniza en segundo plano.
 */
export function initServerCompanySync(cfg: ServerConfig): void {
  if (cfg.companyPrices !== undefined) {
    priceBook.hydrateFromServer(cfg.companyPrices);
  }
  if (cfg.companySettings !== undefined) {
    userSettings.hydrateFromServer(cfg.companySettings);
  }
  if (cfg.companySavePricesUrl) {
    const url = cfg.companySavePricesUrl;
    priceBook.onSync((prices) => {
      void request(url, {
        method: 'PUT',
        headers: headers(cfg, 'application/json'),
        body: JSON.stringify({ prices }),
      }).catch(() => undefined);
    });
  }
  if (cfg.companySaveSettingsUrl) {
    const url = cfg.companySaveSettingsUrl;
    userSettings.onSync((s) => {
      void request(url, {
        method: 'PUT',
        headers: headers(cfg, 'application/json'),
        body: JSON.stringify({
          quoteDefaults: s.quoteDefaults,
          installDefaults: s.installDefaults ?? {},
          ...(s.quoteCounter ? { quoteCounter: s.quoteCounter } : {}),
        }),
      }).catch(() => undefined);
    });
  }
}

/** Pide al servidor el siguiente correlativo único de cotización de la empresa (o null si no está configurado). */
export async function requestServerQuoteNumber(): Promise<string | null> {
  const cfg = serverConfig();
  if (!cfg?.nextQuoteNumberUrl) return null;
  try {
    const res = await request(cfg.nextQuoteNumberUrl, { method: 'POST', headers: headers(cfg, 'application/json'), body: '{}' });
    if (!res.ok) return null;
    const data = (await res.json()) as { number?: unknown };
    return typeof data.number === 'string' && data.number ? data.number : null;
  } catch {
    return null;
  }
}

export function serverVersion(): number {
  return remote.version;
}

export function serverBlocked(): BlockReason | null {
  return remote.blocked;
}

export function serverSaveInFlight(): boolean {
  return remote.inflight !== null;
}

/** Error del servidor con su código HTTP (0 = sin conexión). */
export class ServerError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ServerError';
    this.status = status;
  }
}

function headers(cfg: ServerConfig, contentType?: string): Record<string, string> {
  return {
    Accept: 'application/json',
    'X-CSRF-TOKEN': cfg.csrfToken,
    'X-Requested-With': 'XMLHttpRequest',
    ...(contentType ? { 'Content-Type': contentType } : {}),
  };
}

async function request(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { credentials: 'same-origin', cache: 'no-store', ...init });
  } catch (e) {
    throw new ServerError(0, 'Sin conexión con el servidor' + (e instanceof Error && e.message ? ` (${e.message})` : ''));
  }
}

async function messageOf(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { message?: unknown };
    if (typeof data.message === 'string' && data.message) return data.message;
  } catch {
    /* respuesta sin JSON */
  }
  return `El servidor respondió ${res.status}`;
}

/** La sesión venció (401) o el permiso del formulario (CSRF) ya no vale (419). */
const isSessionError = (status: number) => status === 401 || status === 419;

// ------------------------------------------------------------------ abrir
export async function loadFromServer(cfg: ServerConfig): Promise<RemoteProject> {
  const res = await request(cfg.loadUrl, { method: 'GET', headers: headers(cfg) });
  if (!res.ok) throw new ServerError(res.status, await messageOf(res));
  const data = (await res.json()) as { version?: unknown; snapshot?: unknown; backgroundUrl?: unknown };
  remote.version = typeof data.version === 'number' && Number.isInteger(data.version) ? data.version : 0;
  remote.bgKey = '';
  return {
    version: remote.version,
    snapshot: data.snapshot ?? null,
    backgroundUrl: typeof data.backgroundUrl === 'string' && data.backgroundUrl ? data.backgroundUrl : null,
  };
}

/**
 * Ajusta la imagen de fondo del snapshot guardado: el servidor la guarda aparte, así que el editor
 * la carga desde su dirección (y si no hay imagen guardada, queda sin fondo).
 */
export function withServerBackground(snapshot: unknown, backgroundUrl: string | null): unknown {
  if (!snapshot || typeof snapshot !== 'object') return snapshot;
  const s = snapshot as { bg?: { loaded?: unknown; src?: unknown } };
  if (!s.bg || typeof s.bg !== 'object') return snapshot;
  const loaded = s.bg.loaded === true && backgroundUrl !== null;
  return { ...s, bg: { loaded, src: loaded ? backgroundUrl : null } };
}

/** Descarga una imagen del servidor como "data:…" (para exportar el proyecto con la imagen incrustada). */
export async function urlToDataUrl(url: string): Promise<string> {
  const res = await request(url, { method: 'GET' });
  if (!res.ok) throw new ServerError(res.status, await messageOf(res));
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('no se pudo leer la imagen'));
    reader.readAsDataURL(blob);
  });
}

// ------------------------------------------------------------------ guardar
/** Clave corta de una imagen (largo + final), igual que la firma del snapshot. */
export function imageKey(src: string): string {
  return `${src.length}:${src.slice(-48)}`;
}

/** "data:image/png;base64,…" → Blob con sus bytes (sin pasar por fetch). */
export function dataUrlToBlob(dataUrl: string): Blob {
  const comma = dataUrl.indexOf(',');
  const header = dataUrl.slice(5, comma); // sin "data:"
  const mime = header.split(';')[0] || 'application/octet-stream';
  const body = dataUrl.slice(comma + 1);
  if (!/;base64$/i.test(header)) return new Blob([decodeURIComponent(body)], { type: mime });
  const bin = atob(body);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

/** Sube la imagen del plano si es nueva. Un formato que el servidor no acepta se avisa una sola vez. */
async function uploadBackgroundIfChanged(cfg: ServerConfig, snapshot: ProjectSnapshot): Promise<SaveOutcome | null> {
  const src = snapshot.bg?.src;
  if (!snapshot.bg?.loaded || !src || !src.startsWith('data:')) return null;
  const key = imageKey(src);
  if (key === remote.bgKey) return null;
  const blob = dataUrlToBlob(src);
  const res = await request(cfg.backgroundUploadUrl, { method: 'PUT', headers: headers(cfg, blob.type || 'application/octet-stream'), body: blob });
  if (isSessionError(res.status)) return 'session';
  if (res.status === 422 || res.status === 413) {
    remote.bgKey = key; // no reintentar la misma imagen
    showToast(`⚠️ La imagen del plano no se guardó en el servidor: ${await messageOf(res)}`, 8000);
    return null;
  }
  if (!res.ok) throw new ServerError(res.status, await messageOf(res));
  remote.bgKey = key;
  return null;
}

/** Lo que va al servidor: el snapshot sin la imagen (la imagen va por su propia ruta). */
export function snapshotForServer(snapshot: ProjectSnapshot): ProjectSnapshot {
  return snapshot.bg ? { ...snapshot, bg: { loaded: snapshot.bg.loaded, src: null } } : snapshot;
}

async function doSave(cfg: ServerConfig, snapshot: ProjectSnapshot, summary: { materialsTotal: number }): Promise<SaveOutcome> {
  const bg = await uploadBackgroundIfChanged(cfg, snapshot);
  if (bg === 'session') return blockSaving('session');
  const res = await request(cfg.saveUrl, {
    method: 'PUT',
    headers: headers(cfg, 'application/json'),
    body: JSON.stringify({ version: remote.version, snapshot: snapshotForServer(snapshot), summary }),
  });
  if (res.status === 409) {
    const data = (await res.json().catch(() => ({}))) as { updatedBy?: unknown };
    return blockSaving('conflict', typeof data.updatedBy === 'string' ? data.updatedBy : null);
  }
  if (isSessionError(res.status)) return blockSaving('session');
  if (!res.ok) throw new ServerError(res.status, await messageOf(res));
  const data = (await res.json()) as { version?: unknown };
  remote.version = typeof data.version === 'number' ? data.version : remote.version + 1;
  return 'saved';
}

/**
 * Guarda en el servidor. Los guardados van de uno en uno (si no, el segundo llevaría la misma versión
 * que el primero y el servidor lo tomaría como un choque con otra persona).
 * Lanza ServerError si no hay conexión o el servidor falla (se reintenta en el siguiente autoguardado).
 */
export function saveToServer(cfg: ServerConfig, snapshot: ProjectSnapshot, summary: { materialsTotal: number }): Promise<SaveOutcome> {
  const previous = remote.inflight;
  const run = async (): Promise<SaveOutcome> => {
    if (previous) await previous.catch(() => undefined);
    if (remote.blocked) return remote.blocked;
    try {
      const outcome = await doSave(cfg, snapshot, summary);
      if (outcome === 'saved' && remote.failing) {
        remote.failing = false;
        showToast('✅ Conexión recuperada: el proyecto quedó guardado en el servidor');
      }
      return outcome;
    } catch (e) {
      if (!remote.failing) {
        remote.failing = true;
        showToast(`⚠️ No se pudo guardar en el servidor (${e instanceof Error ? e.message : String(e)}). Se vuelve a intentar solo.`, 8000);
      }
      throw e;
    }
  };
  const p = run();
  remote.inflight = p;
  const clear = () => {
    if (remote.inflight === p) remote.inflight = null;
  };
  p.then(clear, clear);
  return p;
}

// ------------------------------------------------------------------ avisos
const BLOCK_TEXT: Record<BlockReason, (who: string | null) => string> = {
  load: () => 'No se pudo abrir el proyecto desde el servidor. No se guardará nada hasta que recargues la página.',
  conflict: (who) =>
    (who && who === serverConfig()?.userName
      ? 'Guardaste este proyecto desde otra pestaña o computadora mientras esta seguía abierta. Para no pisar ese trabajo, ya no se guardan los cambios de esta pestaña'
      : `${who || 'Otra persona'} guardó este proyecto mientras lo tenías abierto. Para no pisar su trabajo, ya no se guardan tus cambios`) +
    ': exporta una copia si la necesitas y recarga para ver la última versión.',
  session: () => 'Tu sesión venció. Exporta una copia si hiciste cambios y vuelve a entrar.',
};

/** Deja de guardar y muestra el aviso fijo arriba de la pantalla. */
export function blockSaving<R extends BlockReason>(reason: R, who: string | null = null, detail?: string): R {
  remote.blocked = reason;
  showServerBanner(BLOCK_TEXT[reason](who) + (detail ? ` (${detail})` : ''));
  return reason;
}

function showServerBanner(message: string): void {
  const cfg = serverConfig();
  document.getElementById('es-server-banner')?.remove();
  const bar = document.createElement('div');
  bar.id = 'es-server-banner';
  bar.setAttribute('role', 'alert');
  bar.className =
    'fixed top-2 left-1/2 -translate-x-1/2 z-[60] w-[min(95vw,900px)] bg-rose-950/95 border border-rose-500/70 text-rose-100 rounded-2xl shadow-2xl px-4 py-3 flex flex-wrap items-center gap-2 text-xs';
  const reload = escHtml(typeof location === 'undefined' ? '' : location.href);
  bar.innerHTML = `
    <span class="text-base">⚠️</span>
    <span class="flex-1 min-w-[240px] font-semibold leading-snug">${escHtml(message)}</span>
    <button data-action="exportProjectFile" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-bold">📤 Exportar copia</button>
    <a href="${reload}" class="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold">🔄 Recargar</a>
    ${cfg ? `<a href="${escHtml(cfg.backUrl)}" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-bold">← Mis proyectos</a>` : ''}`;
  document.body.appendChild(bar);
}

/**
 * Pantalla del editor en modo servidor: fuera lo que maneja proyectos del navegador (selector, gestor,
 * Abrir .json y planos de ejemplo, que reemplazarían este proyecto) y, a cambio, "← Mis proyectos"
 * y el nombre del proyecto. `beforeLeave` guarda lo pendiente antes de volver a la lista.
 */
export function applyServerChrome(cfg: ServerConfig, beforeLeave?: () => Promise<unknown>): void {
  const hide = (el: Element | null | undefined) => el?.classList.add('hidden');
  hide(document.getElementById('project-quick-select')?.parentElement);
  hide(document.querySelector('[data-action="openFilePicker"][data-arg="es-import-input"]'));
  hide(document.getElementById('btn-preset-casa7x13')?.closest('.rounded-xl'));

  if (document.getElementById('es-server-project')) return;
  const box = document.createElement('div');
  box.id = 'es-server-project';
  box.className = 'flex items-center gap-1.5 min-w-0';
  box.innerHTML = `
    <a href="${escHtml(cfg.backUrl)}" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold whitespace-nowrap" title="Volver a la lista de proyectos (el trabajo se guarda solo)">← Mis proyectos</a>
    <span class="text-xs font-black text-white truncate max-w-[260px]" title="${escHtml(cfg.projectName)}">📁 ${escHtml(cfg.projectName)}</span>
    ${cfg.companyName ? `<span class="hidden lg:inline text-[10px] text-slate-400 truncate max-w-[160px]">${escHtml(cfg.companyName)}</span>` : ''}`;
  const title = document.querySelector('header h1');
  if (title?.parentElement) title.parentElement.insertBefore(box, title.nextSibling);
  else document.body.prepend(box);

  const back = box.querySelector('a');
  if (back && beforeLeave) {
    back.addEventListener('click', (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return; // abrir en otra pestaña: normal
      e.preventDefault();
      void beforeLeave()
        .catch(() => undefined)
        .then(() => window.location.assign(cfg.backUrl));
    });
  }
}
