/**
 * Inspector del circuito seleccionado (panel derecho) y control de breakers en tablero/unifilar.
 * Enfocado en ingeniería de campo y presupuestos NEC (sin simulación de laboratorio ni osciloscopio).
 */
import { installedConductors } from '../core/bom/network.ts';
import { refreshAllCalculations } from './app.ts';
import { byId, setFieldValue, setText } from './dom.ts';
import type { ActionMap } from './events.ts';
import { activeNetworkRules, computeCircuitNEC } from './nec.ts';
import { project, selectedCircuit, ui } from './state.ts';

export function toggleMainBreaker(): void {
  const pb = project().panelBoard;
  pb.mainBreakerOn = !pb.mainBreakerOn;
  refreshAllCalculations();
}

export function toggleSelectedBreaker(): void {
  toggleCircuitBreakerByIdx(ui.selectedCircuitIdx);
}

export function toggleCircuitBreakerByIdx(idx: number): void {
  const c = project().circuits[idx];
  if (!c) return;
  ui.selectedCircuitIdx = idx;
  if (c.tripped) {
    c.tripped = false;
    c.fault = 'none';
    c.breakerOn = true;
  } else {
    c.breakerOn = !c.breakerOn;
  }
  refreshAllCalculations();
}

/** Seleccionar un circuito (desde el unifilar o el cuadro de balanceo) y su caja de registro. */
export function selectCircuit(idx: number): void {
  const s = project();
  ui.selectedCircuitIdx = idx;
  const assoc = s.junctionNodes.findIndex((j) => j.id === s.circuits[idx]?.nodeId);
  if (assoc !== -1) ui.selectedNodeIdx = assoc;
  refreshAllCalculations();
}

export function setSelectedCircuitWatts(watts: number): void {
  const c = project().circuits[ui.selectedCircuitIdx];
  if (!c) return;
  c.watts = watts;
  refreshAllCalculations();
}

export function setSelectedCircuitPhase(phase: string): void {
  const c = project().circuits[ui.selectedCircuitIdx];
  if (!c) return;
  c.phase = phase;
  refreshAllCalculations();
}

/** Tarjeta del circuito seleccionado (panel derecho): carga, fase y conductor NEC. */
export function updateCircuitInspector(): void {
  const c = selectedCircuit();
  if (!c) {
    setText('insp-title', 'Sin circuitos: coloca la simbología en el Paso 2');
    setText('sheet-wire-summary', 'Conductor: —');
    return;
  }
  const eng = computeCircuitNEC(c);
  setText('insp-title', `${c.id}: ${c.name}`);
  const watts = byId<HTMLInputElement>('insp-watts');
  if (watts && document.activeElement !== watts) watts.value = String(c.watts);
  setFieldValue('insp-phase', c.phase);

  const points = (c.subDevices?.length ?? 0) + 1;
  setText('sheet-wire-summary', `Conductor: ${installedConductors(c, eng, activeNetworkRules()).detail} THHN • Ducto ${eng.conduitTrade} (${points} pts)`);
}

export const inspectorActions = {
  toggleMainBreaker: () => toggleMainBreaker(),
  toggleSelectedBreaker: () => toggleSelectedBreaker(),
  toggleCircuitBreakerByIdx: ({ arg }) => toggleCircuitBreakerByIdx(Number(arg)),
  selectCircuit: ({ arg }) => selectCircuit(Number(arg)),
  setSelectedCircuitWatts: ({ value }) => setSelectedCircuitWatts(parseFloat(value) || 100),
  setSelectedCircuitPhase: ({ value }) => setSelectedCircuitPhase(value),
} satisfies ActionMap;
