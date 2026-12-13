/**
 * Guardar / abrir proyectos: convierte el estado vivo en un "snapshot" (foto serializable)
 * y viceversa, validando todo lo que entra con el esquema de Zod.
 */
import { z } from 'zod';
import {
  ProjectSnapshotSchema,
  SNAPSHOT_FORMAT,
  SNAPSHOT_VERSION,
  type ProjectSnapshot,
  type StoreView,
} from './schema.ts';
import { createInitialState, type ProjectState } from './store.ts';

/** Datos que no viven en el store (aún son del código legado o del DOM). */
export interface SnapshotMeta {
  projectId: string | null;
  projectName: string;
  viewport: string;
  balanceo: { panel: string | null; fd: string | null; temp: string | null };
  background: { loaded: boolean; src: string | null };
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value ?? null)) as T;

/** Foto del proyecto lista para IndexedDB o para un archivo .json. */
export function captureSnapshot(state: ProjectState, meta: SnapshotMeta): ProjectSnapshot {
  const planConfig = clone(state.planConfig);
  // Estado transitorio de las herramientas de dibujo: no se guarda
  planConfig.calibrationPts = [];
  planConfig.conduitStartPt = null;
  planConfig.switchStartPt = null;

  return {
    format: SNAPSHOT_FORMAT,
    version: SNAPSHOT_VERSION,
    savedAt: new Date().toISOString(),
    projectId: meta.projectId,
    projectName: meta.projectName,
    systemKey: state.currentSystemKey,
    viewport: meta.viewport,
    planConfig,
    panelBoard: clone(state.panelBoard),
    archWalls: clone(state.archWalls),
    archDoors: clone(state.archDoors),
    archWindows: clone(state.archWindows),
    roomLabels: clone(state.roomLabels),
    junctionNodes: clone(state.junctionNodes),
    circuits: clone(state.circuits),
    switchControlLoops: clone(state.switchControlLoops),
    bomQtyOverrides: clone(state.bomQtyOverrides),
    bomCustomItems: clone(state.bomCustomItems),
    storeView: state.currentHardwareStoreView,
    balanceo: { ...meta.balanceo },
    bg: { loaded: meta.background.loaded, src: meta.background.loaded ? meta.background.src : null },
  };
}

export type ParseResult = { ok: true; snapshot: ProjectSnapshot } | { ok: false; error: string };

/**
 * Migra formatos viejos al actual. Hoy solo existe la versión 1; cuando cambie el formato,
 * aquí se agrega un paso por versión (1 → 2, 2 → 3…) para que los archivos antiguos sigan abriendo.
 */
export function migrateSnapshot(raw: unknown): unknown {
  if (raw && typeof raw === 'object' && !('version' in raw)) {
    return { ...(raw as Record<string, unknown>), version: 1 };
  }
  return raw;
}

const TYPE_ES: Record<string, string> = {
  number: 'un número',
  nan: 'un valor no numérico',
  string: 'un texto',
  boolean: 'sí/no (true/false)',
  array: 'una lista',
  object: 'un objeto',
  null: 'vacío (null)',
  undefined: 'nada',
};

/** Mensajes de validación en español (Zod los trae en inglés). */
const errorMapEs: z.ZodErrorMap = (issue, ctx) => {
  switch (issue.code) {
    case z.ZodIssueCode.invalid_type:
      if (issue.received === 'undefined') return { message: 'Falta este dato' };
      return { message: `Se esperaba ${TYPE_ES[issue.expected] ?? issue.expected} y llegó ${TYPE_ES[issue.received] ?? issue.received}` };
    case z.ZodIssueCode.invalid_literal:
      return { message: 'Formato de archivo no reconocido' };
    case z.ZodIssueCode.too_big:
      return { message: 'El archivo es de una versión más nueva de ElectroStudio' };
    case z.ZodIssueCode.invalid_enum_value:
      return { message: `Valor no válido; opciones: ${issue.options.join(', ')}` };
    default:
      return { message: ctx.defaultError };
  }
};

/** "circuits.0.watts" → "circuits #1 › watts" (posiciones contadas desde 1, como las ve el usuario). */
function formatPath(path: (string | number)[]): string {
  return path.map((p) => (typeof p === 'number' ? `#${p + 1}` : p)).join(' › ').replace(/ › #/g, ' #');
}

/** Valida un snapshot (de IndexedDB o de un archivo). Devuelve un mensaje claro si algo está mal. */
export function parseSnapshot(raw: unknown): ParseResult {
  const result = ProjectSnapshotSchema.safeParse(migrateSnapshot(raw), { errorMap: errorMapEs });
  if (result.success) return { ok: true, snapshot: result.data };
  const issue = result.error.issues[0];
  const where = issue.path.length ? ` (en ${formatPath(issue.path)})` : '';
  return { ok: false, error: `${issue.message}${where}` };
}

/** Lee el texto de un archivo .json exportado por ElectroStudio. */
export function parseProjectFile(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'El archivo no es un JSON válido' };
  }
  if (!raw || typeof raw !== 'object' || (raw as { format?: unknown }).format !== SNAPSHOT_FORMAT) {
    return { ok: false, error: 'El archivo no es un proyecto de ElectroStudio' };
  }
  return parseSnapshot(raw);
}

/** Construye el estado completo a partir de un snapshot ya validado (sin arrastrar datos del proyecto anterior). */
export function stateFromSnapshot(snap: ProjectSnapshot): ProjectState {
  const base = createInitialState();
  return {
    currentSystemKey: snap.systemKey,
    planConfig: { ...base.planConfig, ...clone(snap.planConfig), calibrationPts: [], conduitStartPt: null, switchStartPt: null },
    panelBoard: clone(snap.panelBoard),
    archWalls: clone(snap.archWalls),
    archDoors: clone(snap.archDoors),
    archWindows: clone(snap.archWindows),
    roomLabels: clone(snap.roomLabels),
    junctionNodes: clone(snap.junctionNodes),
    circuits: clone(snap.circuits),
    switchControlLoops: clone(snap.switchControlLoops),
    currentHardwareStoreView: (snap.storeView ?? base.currentHardwareStoreView) as StoreView,
    bomQtyOverrides: clone(snap.bomQtyOverrides),
    bomCustomItems: clone(snap.bomCustomItems),
  };
}

/**
 * Firma para el autoguardado: si no cambió, no se escribe en disco.
 * La imagen de fondo (puede pesar MB) se resume en largo + final del texto.
 */
export function snapshotSignature(snap: ProjectSnapshot): string {
  const { savedAt: _savedAt, viewport: _viewport, bg, ...rest } = snap;
  const src = bg?.src ?? '';
  return JSON.stringify({ ...rest, bg: `${src.length}:${src.slice(-48)}` });
}
