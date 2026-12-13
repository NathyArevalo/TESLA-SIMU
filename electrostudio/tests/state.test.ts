import { describe, expect, it } from 'vitest';
import golden from './fixtures/bom-golden.json';
import {
  ProjectStore,
  captureSnapshot,
  createInitialState,
  parseProjectFile,
  parseSnapshot,
  snapshotSignature,
  stateFromSnapshot,
  type SnapshotMeta,
} from '../src/state/index.ts';

const meta: SnapshotMeta = {
  projectId: 'proj_1',
  projectName: 'Casa de prueba',
  viewport: '2d',
  balanceo: { panel: 'TLM1212C', fd: '70', temp: '0.94' },
  background: { loaded: true, src: 'data:image/png;base64,AAAA' },
};

function stateWithCircuits() {
  const s = createInitialState();
  s.circuits = structuredClone(golden.scenarios[0].input.circuits) as typeof s.circuits;
  s.junctionNodes = [{ id: 'J-1', x: 1, z: 2 }];
  s.switchControlLoops = [{ label: 'S3', sx: 0, sz: 0, tx: 1, tz: 1 }];
  s.planConfig.quote = { clientName: 'Juan Pérez', laborLight: 14 };
  return s;
}

describe('Guardar y abrir proyectos', () => {
  it('ida y vuelta: capturar → JSON → validar → estado igual al original', () => {
    const state = stateWithCircuits();
    const snap = captureSnapshot(state, meta);
    const parsed = parseProjectFile(JSON.stringify(snap));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const restored = stateFromSnapshot(parsed.snapshot);
    expect(restored.circuits).toEqual(state.circuits);
    expect(restored.junctionNodes).toEqual(state.junctionNodes);
    expect(restored.planConfig.quote).toEqual({ clientName: 'Juan Pérez', laborLight: 14 });
    expect(parsed.snapshot.bg?.src).toBe(meta.background.src);
  });

  it('no guarda el estado temporal de las herramientas de dibujo', () => {
    const state = stateWithCircuits();
    state.planConfig.calibrationPts = [{ x: 1, z: 1 }];
    state.planConfig.conduitStartPt = { x: 1, z: 1 };
    const snap = captureSnapshot(state, meta);
    expect(snap.planConfig.calibrationPts).toEqual([]);
    expect(snap.planConfig.conduitStartPt).toBeNull();
  });

  it('rechaza archivos que no son proyectos de ElectroStudio', () => {
    expect(parseProjectFile('esto no es json').ok).toBe(false);
    const ajeno = parseProjectFile(JSON.stringify({ hola: 'mundo' }));
    expect(ajeno.ok).toBe(false);
    if (!ajeno.ok) expect(ajeno.error).toContain('no es un proyecto');
  });

  it('explica qué campo está mal', () => {
    const snap = captureSnapshot(stateWithCircuits(), meta) as Record<string, unknown>;
    const roto = { ...snap, circuits: [{ id: 'C-1', watts: 'mucho', x: 0, z: 0 }] };
    const r = parseSnapshot(roto);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe('Se esperaba un número y llegó un valor no numérico (en circuits #1 › watts)');
  });

  it('avisa si el archivo es de una versión más nueva', () => {
    const snap = { ...captureSnapshot(stateWithCircuits(), meta), version: 99 };
    const r = parseSnapshot(snap);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('versión más nueva');
  });

  it('convierte números escritos como texto ("1500" → 1500)', () => {
    const snap = captureSnapshot(stateWithCircuits(), meta);
    const conTexto = JSON.parse(JSON.stringify(snap));
    conTexto.circuits[0].watts = '1500';
    const r = parseSnapshot(conTexto);
    expect(r.ok && r.snapshot.circuits[0].watts).toBe(1500);
  });

  it('acepta archivos antiguos sin número de versión', () => {
    const snap = JSON.parse(JSON.stringify(captureSnapshot(stateWithCircuits(), meta)));
    delete snap.version;
    expect(parseSnapshot(snap).ok).toBe(true);
  });

  it('conserva campos extra que agrega el código legado', () => {
    const state = stateWithCircuits();
    state.planConfig.bboxPct = { x: 0.1, y: 0.2 };
    const r = parseSnapshot(JSON.parse(JSON.stringify(captureSnapshot(state, meta))));
    expect(r.ok && r.snapshot.planConfig.bboxPct).toEqual({ x: 0.1, y: 0.2 });
  });

  it('al abrir un proyecto no arrastra datos del anterior', () => {
    const viejo = stateWithCircuits();
    viejo.planConfig.bboxPct = { x: 0.5 };
    const nuevo = createInitialState();
    const r = parseSnapshot(JSON.parse(JSON.stringify(captureSnapshot(nuevo, meta))));
    if (!r.ok) throw new Error(r.error);
    expect(stateFromSnapshot(r.snapshot).planConfig.bboxPct).toBeUndefined();
  });

  it('la firma del autoguardado ignora la hora de guardado', () => {
    const state = stateWithCircuits();
    const a = captureSnapshot(state, meta);
    const b = { ...captureSnapshot(state, meta), savedAt: '2030-01-01T00:00:00.000Z' };
    expect(snapshotSignature(a)).toBe(snapshotSignature(b));
    state.circuits[0].watts += 100;
    expect(snapshotSignature(captureSnapshot(state, meta))).not.toBe(snapshotSignature(a));
  });
});

describe('Store del proyecto', () => {
  it('reasignar una parte del estado avisa a los suscriptores', () => {
    const store = new ProjectStore();
    const changes: string[] = [];
    store.subscribe((k) => changes.push(k));
    store.set('currentSystemKey', '120/208-3');
    expect(store.state.currentSystemKey).toBe('120/208-3');
    expect(changes).toEqual(['currentSystemKey']);
  });

  it('reemplazar todo el estado avisa a los suscriptores', () => {
    const store = new ProjectStore();
    let count = 0;
    store.subscribe(() => count++);
    store.replace(createInitialState());
    expect(count).toBeGreaterThan(5);
  });
});
