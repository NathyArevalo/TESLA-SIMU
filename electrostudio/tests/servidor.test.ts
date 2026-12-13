// @vitest-environment happy-dom
/**
 * Modo servidor: el editor abierto desde ElectroStudio web (Laravel) con window.ES_SERVER.
 *
 * Arranca la app COMPLETA (index.html + TypeScript) en un DOM simulado, con un servidor falso que
 * responde como Laravel (src: electrostudio-web, ProjectDataController): abrir, guardar con versión
 * (409 si otra persona guardó), imagen de fondo aparte, sesión vencida y sin conexión.
 */
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { bootApp } from '../src/boot.ts';
import { store } from '../src/state/store.ts';
import { startApp } from '../src/ui/app.ts';
import { loadCasa7x13PresetPlan } from '../src/ui/ejemplos/casa-7x13.ts';
import { blueprintImage } from '../src/ui/plano2d/fondo.ts';
import { setWireMarginPct } from '../src/ui/plano2d/medidas.ts';
import { captureSnapshot, exportProjectFile, restoreLastProject, saveProjectNow, saveSnapshot } from '../src/ui/proyectos/guardado.ts';
import {
  dataUrlToBlob,
  imageKey,
  resetServerState,
  serverBlocked,
  serverConfig,
  serverVersion,
  snapshotForServer,
  withServerBackground,
  type ServerConfig,
} from '../src/ui/proyectos/servidor.ts';
import { plan } from '../src/ui/state.ts';
import type { ProjectSnapshot } from '../src/state/schema.ts';

const CFG: ServerConfig = {
  projectId: 7,
  projectName: 'Casa López',
  clientName: 'Familia López',
  address: 'Santa Tecla',
  widthM: 8,
  heightM: 12,
  loadUrl: '/api/proyectos/7',
  saveUrl: '/api/proyectos/7',
  backgroundUploadUrl: '/api/proyectos/7/fondo',
  backUrl: '/proyectos',
  csrfToken: 'token-de-prueba',
  userName: 'Ana',
  companyName: 'Instalaciones Pérez',
};
const BG_URL = '/api/proyectos/7/fondo?v=abc123';
const PNG_BYTES = [137, 80, 78, 71, 13, 10, 26, 10]; // firma PNG

interface Recorded {
  method: string;
  url: string;
  headers: Record<string, string>;
  json?: { version: number; snapshot: ProjectSnapshot; summary: { materialsTotal: number } };
  bytes?: number[];
  contentType?: string;
}

/** Servidor falso: se comporta como ProjectDataController de Laravel. */
const fake = {
  version: 0,
  snapshot: null as unknown,
  backgroundUrl: null as string | null,
  loadStatus: 200,
  sessionExpired: false,
  /** Quién guardó la última vez (lo que Laravel manda en el 409) */
  updatedBy: 'Luis Gómez',
  offline: false,
  requests: [] as Recorded[],
  saves(): Recorded[] {
    return this.requests.filter((r) => r.method === 'PUT' && r.url === CFG.saveUrl);
  },
  uploads(): Recorded[] {
    return this.requests.filter((r) => r.method === 'PUT' && r.url === CFG.backgroundUploadUrl);
  },
};

const last = <T,>(list: T[]): T => list[list.length - 1]!;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const tick = () => new Promise((r) => setTimeout(r, 3));

async function fakeFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  if (fake.offline) throw new TypeError('Failed to fetch');
  // El navegador resuelve las direcciones relativas (p. ej. la imagen del plano): se compara la ruta
  const u = new URL(String(input), 'http://localhost');
  const url = u.pathname + u.search;
  const method = (init.method ?? 'GET').toUpperCase();
  const rec: Recorded = { method, url, headers: { ...(init.headers as Record<string, string>) } };
  if (typeof init.body === 'string') rec.json = JSON.parse(init.body);
  else if (init.body instanceof Blob) {
    rec.bytes = [...new Uint8Array(await init.body.arrayBuffer())];
    rec.contentType = init.body.type;
  }
  fake.requests.push(rec);
  await tick(); // como la red: la respuesta llega después
  if (fake.sessionExpired) return json({ message: 'CSRF token mismatch.' }, 419);

  if (method === 'GET' && url === CFG.loadUrl) {
    if (fake.loadStatus !== 200) return json({ message: 'Error del servidor' }, fake.loadStatus);
    return json({ id: 7, name: CFG.projectName, version: fake.version, snapshot: fake.snapshot, backgroundUrl: fake.backgroundUrl });
  }
  if (method === 'GET' && url === BG_URL) return new Response(new Blob([new Uint8Array(PNG_BYTES)], { type: 'image/png' }));
  if (method === 'PUT' && url === CFG.saveUrl) {
    if (rec.json!.version !== fake.version) return json({ message: 'Otra persona guardó este proyecto.', version: fake.version, updatedBy: fake.updatedBy }, 409);
    fake.version += 1;
    fake.snapshot = rec.json!.snapshot;
    return json({ version: fake.version, savedAt: '2026-11-29T12:00:00Z' });
  }
  if (method === 'PUT' && url === CFG.backgroundUploadUrl) {
    if (rec.contentType === 'image/svg+xml') return json({ message: 'La imagen del plano debe ser PNG, JPG, WEBP o GIF.' }, 422);
    fake.backgroundUrl = BG_URL;
    return json({ backgroundUrl: BG_URL });
  }
  return json({ message: 'No encontrado' }, 404);
}

/** Lo que se "descarga" (exportar .json). */
let lastDownload: Blob | null = null;

beforeAll(async () => {
  const html = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
  document.body.innerHTML = /<body[^>]*>([\s\S]*)<\/body>/.exec(html)![1]!.replace(/<script[\s\S]*?<\/script>/g, '');

  window.requestAnimationFrame = (() => 0) as typeof requestAnimationFrame;
  window.confirm = () => true;
  window.alert = () => {};
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
  HTMLAnchorElement.prototype.click = function () {};
  URL.createObjectURL = ((b: Blob) => {
    lastDownload = b;
    return 'blob:prueba';
  }) as typeof URL.createObjectURL;
  URL.revokeObjectURL = () => {};
  globalThis.fetch = fakeFetch as typeof fetch;
  console.log = () => {};
  console.warn = () => {};

  window.ES_SERVER = CFG;
  bootApp(window, { planoResidencia16x9: 'data:image/png;base64,UkVTSURFTkNJQQ==', planoCasa7x13: 'data:image/png;base64,Q0FTQTd4MTM=' });
  // Sin el autoguardado cada 4 s: en las pruebas se guarda a mano, en el momento exacto
  const interval = vi.spyOn(globalThis, 'setInterval').mockImplementation((() => 0) as never);
  await startApp();
  interval.mockRestore();
});

afterEach(() => {
  fake.offline = false;
  fake.sessionExpired = false;
  fake.loadStatus = 200;
});

/** Vuelve a abrir el proyecto del servidor (como recargar la página). */
async function reopen(snapshot: unknown, version: number, backgroundUrl: string | null = null): Promise<void> {
  resetServerState();
  fake.snapshot = snapshot;
  fake.version = version;
  fake.backgroundUrl = backgroundUrl;
  await restoreLastProject();
}

describe('proyecto nuevo en el servidor', () => {
  it('arranca en blanco con las medidas, el cliente y la dirección del proyecto, y se guarda de inmediato', () => {
    expect(store.state.circuits).toEqual([]);
    expect(store.state.junctionNodes).toEqual([]);
    expect([plan().widthM, plan().heightM]).toEqual([8, 12]);
    const q = plan().quote as { clientName?: string; address?: string };
    expect([q.clientName, q.address]).toEqual(['Familia López', 'Santa Tecla']);

    const [first, ...rest] = fake.saves();
    expect(rest).toEqual([]);
    expect(first!.json!.version).toBe(0);
    expect(first!.json!.snapshot.projectName).toBe('Casa López');
    expect(first!.json!.snapshot.projectId).toBe('7');
    expect(first!.headers['X-CSRF-TOKEN']).toBe('token-de-prueba');
    expect(first!.headers.Accept).toBe('application/json');
    expect(serverVersion()).toBe(1);
  });

  it('la pantalla muestra "← Mis proyectos" y esconde lo que maneja proyectos del navegador', () => {
    const back = document.querySelector<HTMLAnchorElement>('#es-server-project a')!;
    expect(back.getAttribute('href')).toBe('/proyectos');
    expect(document.getElementById('es-server-project')!.textContent).toContain('Casa López');
    expect(document.getElementById('project-quick-select')!.parentElement!.classList.contains('hidden')).toBe(true);
    expect(document.querySelector('[data-action="openFilePicker"][data-arg="es-import-input"]')!.classList.contains('hidden')).toBe(true);
    expect(document.getElementById('btn-preset-casa7x13')!.closest('.rounded-xl')!.classList.contains('hidden')).toBe(true);
  });
});

describe('guardar en el servidor', () => {
  it('el autoguardado solo manda algo cuando cambia, con la versión que sigue y el total de materiales', async () => {
    const before = fake.saves().length;
    expect(await saveSnapshot(false)).toBe(false);
    expect(fake.saves().length).toBe(before);

    loadCasa7x13PresetPlan(); // como si el electricista colocara los elementos
    expect(await saveSnapshot(false)).toBe(true);
    const latest = last(fake.saves());
    expect(latest.json!.version).toBe(1);
    expect(latest.json!.snapshot.circuits.length).toBe(store.state.circuits.length);
    expect(latest.json!.summary.materialsTotal).toBeGreaterThan(0);
    expect(serverVersion()).toBe(2);
  });

  it('la imagen del plano va aparte (bytes reales), una sola vez, y nunca dentro del trabajo', async () => {
    // El plano de ejemplo trae su imagen: se subió en el guardado anterior
    expect(fake.uploads().length).toBe(1);
    expect(fake.uploads()[0]!.contentType).toBe('image/png');
    expect(String.fromCharCode(...fake.uploads()[0]!.bytes!)).toBe('CASA7x13');
    for (const s of fake.saves()) expect(s.json!.snapshot.bg?.src ?? null).toBeNull();
    expect(last(fake.saves()).json!.snapshot.bg).toEqual({ loaded: true, src: null });

    setWireMarginPct(20); // otro cambio: se guarda, pero la imagen no se vuelve a subir
    expect(await saveSnapshot(false)).toBe(true);
    expect(fake.uploads().length).toBe(1);

    blueprintImage().src = 'data:image/png;base64,TlVFVk8='; // imagen nueva
    expect(await saveSnapshot(false)).toBe(true);
    expect(fake.uploads().length).toBe(2);
    expect(String.fromCharCode(...fake.uploads()[1]!.bytes!)).toBe('NUEVO');
  });

  it('una imagen que el servidor no acepta se avisa una vez y el trabajo se guarda igual', async () => {
    const uploads = fake.uploads().length;
    blueprintImage().src = 'data:image/svg+xml;base64,PHN2Zy8+';
    expect(await saveSnapshot(false)).toBe(true);
    expect(fake.uploads().length).toBe(uploads + 1);
    expect(document.getElementById('toast-text')!.textContent).toContain('no se guardó en el servidor');
    setWireMarginPct(22);
    expect(await saveSnapshot(false)).toBe(true);
    expect(fake.uploads().length).toBe(uploads + 1); // no insiste con la misma imagen
    blueprintImage().src = 'data:image/png;base64,TlVFVk8=';
  });

  it('dos guardados al mismo tiempo van en orden (el segundo lleva la versión nueva y no choca)', async () => {
    setWireMarginPct(25);
    const v = serverVersion();
    const [a, b] = await Promise.all([saveSnapshot(true), saveSnapshot(true)]);
    expect([a, b]).toEqual([true, true]);
    expect(fake.saves().slice(-2).map((s) => s.json!.version)).toEqual([v, v + 1]);
    expect(serverBlocked()).toBeNull();
  });

  it('sin conexión avisa, no da por guardado y lo vuelve a intentar en el siguiente autoguardado', async () => {
    fake.offline = true;
    setWireMarginPct(18);
    await expect(saveSnapshot(false)).rejects.toThrow('Sin conexión');
    expect(document.getElementById('toast-text')!.textContent).toContain('No se pudo guardar en el servidor');
    expect(serverBlocked()).toBeNull();
    fake.offline = false;
    expect(await saveSnapshot(false)).toBe(true);
    expect(fake.snapshot).toMatchObject({ planConfig: { wireMarginPct: 18 } });
  });

  it('si otra persona guardó mientras tanto (409): no pisa su trabajo, deja de guardar y avisa', async () => {
    fake.version += 3; // Luis guardó desde otra computadora
    setWireMarginPct(30);
    expect(await saveSnapshot(false)).toBe(false);
    expect(serverBlocked()).toBe('conflict');
    const banner = document.getElementById('es-server-banner')!;
    expect(banner.textContent).toContain('Luis Gómez guardó este proyecto');
    expect(banner.querySelector('[data-action="exportProjectFile"]')).not.toBeNull();

    const count = fake.requests.length;
    expect(await saveSnapshot(true)).toBe(false);
    await saveProjectNow();
    expect(fake.requests.length).toBe(count); // ya no manda nada
  });
});

describe('abrir desde el servidor', () => {
  let saved: ProjectSnapshot;

  it('abre el trabajo guardado con su imagen del servidor y no lo vuelve a guardar si no cambió', async () => {
    loadCasa7x13PresetPlan();
    saved = snapshotForServer(captureSnapshot());
    const circuits = saved.circuits.length;
    store.state.circuits = [];

    const count = fake.requests.length;
    await reopen(saved, 9, BG_URL);
    expect(fake.requests.length).toBe(count + 1); // solo el GET
    expect(last(fake.requests)).toMatchObject({ method: 'GET', url: CFG.loadUrl });
    expect(store.state.circuits.length).toBe(circuits);
    expect(blueprintImage().src).toContain(BG_URL);
    expect(serverVersion()).toBe(9);
    expect(serverBlocked()).toBeNull();
    expect(document.getElementById('es-server-banner')).toBeNull();
    expect(await saveSnapshot(false)).toBe(false);
  });

  it('exportar desde el servidor incrusta la imagen en el .json', async () => {
    lastDownload = null;
    await exportProjectFile();
    const file = JSON.parse(await lastDownload!.text()) as ProjectSnapshot;
    expect(file.projectName).toBe('Casa López');
    expect(file.bg?.loaded).toBe(true);
    expect(file.bg?.src).toBe('data:image/png;base64,' + btoa(String.fromCharCode(...PNG_BYTES)));
  });

  it('si no se puede abrir, no guarda NADA encima del proyecto del servidor', async () => {
    fake.loadStatus = 500;
    await reopen(saved, 9, BG_URL);
    expect(serverBlocked()).toBe('load');
    expect(document.getElementById('es-server-banner')!.textContent).toContain('No se pudo abrir el proyecto');
    const count = fake.requests.length;
    setWireMarginPct(33);
    expect(await saveSnapshot(true)).toBe(false);
    expect(await saveSnapshot(false)).toBe(false);
    expect(fake.requests.length).toBe(count);
  });

  it('un trabajo guardado dañado tampoco se pisa', async () => {
    await reopen({ format: 'otra-cosa' }, 4);
    expect(serverBlocked()).toBe('load');
    expect(await saveSnapshot(true)).toBe(false);
  });

  it('al terminar de cargar la imagen cambia la proporción del plano: eso solo no se guarda', async () => {
    await reopen(saved, 30, BG_URL);
    const count = fake.saves().length;
    blueprintImage().dispatchEvent(new Event('load')); // la imagen recalcula plan().aspectRatio
    expect(await saveSnapshot(false)).toBe(false);
    expect(fake.saves().length).toBe(count);

    // pero si el usuario cambió algo antes de que cargara, eso sí se guarda
    await reopen(saved, 31, BG_URL);
    setWireMarginPct(19);
    blueprintImage().dispatchEvent(new Event('load'));
    expect(await saveSnapshot(false)).toBe(true);
    expect(last(fake.saves()).json!.snapshot.planConfig.wireMarginPct).toBe(19);
  });

  it('si fue el mismo usuario desde otra pestaña, el aviso lo dice así', async () => {
    await reopen(saved, 40, BG_URL);
    fake.updatedBy = 'Ana';
    fake.version += 1; // Ana guardó desde otra pestaña
    setWireMarginPct(23);
    expect(await saveSnapshot(false)).toBe(false);
    expect(document.getElementById('es-server-banner')!.textContent).toContain('Guardaste este proyecto desde otra pestaña o computadora');
    fake.updatedBy = 'Luis Gómez';
  });

  it('sesión vencida (419): deja de guardar y pide volver a entrar', async () => {
    await reopen(saved, 12, BG_URL);
    fake.sessionExpired = true;
    setWireMarginPct(26);
    expect(await saveSnapshot(false)).toBe(false);
    expect(serverBlocked()).toBe('session');
    expect(document.getElementById('es-server-banner')!.textContent).toContain('Tu sesión venció');
  });
});

describe('piezas sueltas', () => {
  it('sin window.ES_SERVER (o incompleto) el editor es la versión de doble clic', () => {
    expect(serverConfig()).toBe(CFG);
    window.ES_SERVER = { ...CFG, saveUrl: '' };
    expect(serverConfig()).toBeNull();
    delete window.ES_SERVER;
    expect(serverConfig()).toBeNull();
    window.ES_SERVER = CFG;
  });

  it('imagen de fondo: del servidor solo si estaba cargada y hay archivo', () => {
    expect(withServerBackground({ bg: { loaded: true, src: null } }, BG_URL)).toEqual({ bg: { loaded: true, src: BG_URL } });
    expect(withServerBackground({ bg: { loaded: true, src: null } }, null)).toEqual({ bg: { loaded: false, src: null } });
    expect(withServerBackground({ bg: { loaded: false, src: null } }, BG_URL)).toEqual({ bg: { loaded: false, src: null } });
    expect(withServerBackground({ circuits: [] }, BG_URL)).toEqual({ circuits: [] });
  });

  it('data URL → bytes, y la clave corta de la imagen', async () => {
    const blob = dataUrlToBlob('data:image/png;base64,' + btoa('HOLA'));
    expect(blob.type).toBe('image/png');
    expect(await blob.text()).toBe('HOLA');
    expect(await dataUrlToBlob('data:text/plain,hola%20mundo').text()).toBe('hola mundo');
    const src = 'data:image/png;base64,' + 'A'.repeat(100) + 'FIN';
    expect(imageKey(src)).toBe(`${src.length}:${src.slice(-48)}`);
  });
});
