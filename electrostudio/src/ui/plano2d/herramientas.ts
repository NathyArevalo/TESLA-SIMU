/**
 * Herramientas del plano 2D: seleccionar y arrastrar, calibrar escala, mover el tablero, trazar
 * tubería y lazos de apagadores, cajas de registro, muros, puertas, ventanas, borrador y colocar
 * símbolos del catálogo. Antes: src/legacy/06 (eventos del mouse) y src/legacy/10 (setTool).
 */
import type { Circuit, JunctionNode } from '../../state/schema.ts';
import { refreshAllCalculations, requestRender, scheduleRefresh } from '../app.ts';
import { CATALOG_ITEMS, renderCatalogLists } from '../catalogo.ts';
import { byId, fieldValue, setText } from '../dom.ts';
import type { ActionMap } from '../events.ts';
import { openCurrentJunctionBoxModal } from '../cajas/modal.ts';
import { scaleRealDimensions, syncPlanMetricsInputs } from './medidas.ts';
import { toggleSelectedBreaker } from '../inspector.ts';
import { plan, project, ui, view2D, type AnchorPoint, type Tool, type WorldPoint } from '../state.ts';
import { showToast } from '../toast.ts';
import { rebuild3DArchitecture } from '../vista3d.ts';
import { findConduitSegmentNearPoint, selectConduitSegment, syncConduitSegmentsFromTopology, totalWiresOf } from './ductos.ts';
import { attachCanvas, canvas2d, eventToWorld, resetCanvasView, resize2DCanvas, screenToWorld, zoomCanvas } from './lienzo.ts';

const ALL_TOOLS: readonly Tool[] = ['select', 'calibrate', 'panel', 'switch_loop', 'conduit', 'junction', 'room', 'wall', 'door', 'window', 'eraser'];
const ARCH_TOOLS: readonly Tool[] = ['room', 'wall', 'door', 'window'];

export function setTool(toolName: Tool): void {
  const p = plan();
  ui.activeTool = toolName;
  view2D.drawStart = null;
  p.conduitStartPt = null;
  p.switchStartPt = null;
  if (toolName !== 'calibrate') p.calibrationPts = [];

  for (const t of ALL_TOOLS) {
    const btn = byId(`tool-btn-${t}`);
    if (!btn) continue;
    const isActive = t === toolName;
    btn.className = ARCH_TOOLS.includes(t)
      ? isActive
        ? 'p-1.5 rounded-lg border border-blue-400 bg-blue-600/30 text-[10px] font-bold text-white flex items-center gap-1'
        : 'p-1.5 rounded-lg border border-slate-700 bg-slate-900 text-[10px] font-bold text-slate-200 flex items-center gap-1'
      : isActive
        ? 'p-2 rounded-xl border text-left transition flex items-center gap-2 bg-blue-600/30 border-blue-400 text-white shadow'
        : 'p-2 rounded-xl border border-slate-700 bg-slate-900/90 hover:bg-slate-800 text-left transition flex items-center gap-2 text-slate-200';
  }
  renderCatalogLists();
}

// ------------------------------------------------------------------ calibración de escala en 2 clics
const CAL_HINT = 'Haz clic de esquina A a esquina B e ingresa metros reales';

/**
 * Reescala TODO el plano para que la distancia entre p1 y p2 mida `realMeters`.
 * Devuelve el factor aplicado y las nuevas medidas, o false si los datos no sirven.
 */
export function calibrateScaleFromTwoPoints(
  p1: { x?: number; z?: number },
  p2: { x?: number; z?: number },
  realMeters: number | string,
): false | { factor: number; widthM: number; heightM: number } {
  const measured = Math.hypot((p2.x || 0) - (p1.x || 0), (p2.z || 0) - (p1.z || 0));
  const targetM = parseFloat(String(realMeters));
  if (!isFinite(measured) || measured < 0.05 || !isFinite(targetM) || targetM <= 0) return false;
  const factor = targetM / measured;
  const R = (v: number) => parseFloat((v * factor).toFixed(3));
  const p = plan();
  const s = project();

  p.widthM = Math.max(2, parseFloat((p.widthM * factor).toFixed(2)));
  p.heightM = Math.max(2, parseFloat((p.heightM * factor).toFixed(2)));
  p.aspectRatio = p.widthM / Math.max(1, p.heightM);
  scaleRealDimensions(factor, factor);
  s.panelBoard.x = R(s.panelBoard.x);
  s.panelBoard.z = R(s.panelBoard.z);
  s.archWalls.forEach((w) => {
    w.x1 = R(w.x1);
    w.z1 = R(w.z1);
    w.x2 = R(w.x2);
    w.z2 = R(w.z2);
  });
  [...s.archDoors, ...s.archWindows, ...s.roomLabels, ...s.junctionNodes].forEach((o) => {
    o.x = R(o.x);
    o.z = R(o.z);
  });
  s.circuits.forEach((c) => {
    c.x = R(c.x);
    c.z = R(c.z);
    c.subDevices?.forEach((sd) => {
      sd.x = R(sd.x);
      sd.z = R(sd.z);
    });
  });
  s.switchControlLoops.forEach((sw) => {
    sw.sx = R(sw.sx);
    sw.sz = R(sw.sz);
    sw.tx = R(sw.tx);
    sw.tz = R(sw.tz);
  });
  for (const seg of p.conduitSegments || []) {
    if (!seg.isManual) continue;
    seg.x1 = R(seg.x1);
    seg.z1 = R(seg.z1);
    seg.x2 = R(seg.x2);
    seg.z2 = R(seg.z2);
    seg.length2D = parseFloat(Math.hypot(seg.x2 - seg.x1, seg.z2 - seg.z1).toFixed(2));
  }
  p.calibrationPts = [];
  byId('cal-2pt-bar')?.classList.add('hidden');
  setText('cal-2pt-status', CAL_HINT);

  syncPlanMetricsInputs();
  syncConduitSegmentsFromTopology();
  rebuild3DArchitecture();
  resetCanvasView();
  refreshAllCalculations();
  return { factor, widthM: p.widthM, heightM: p.heightM };
}

export function confirmTwoPointCalibration(): void {
  const pts = plan().calibrationPts || [];
  if (pts.length < 2) return;
  const res = calibrateScaleFromTwoPoints(pts[0]!, pts[1]!, parseFloat(fieldValue('cal-2pt-real-m') ?? ''));
  if (!res) {
    showToast('⚠️ Ingresa una medida válida en metros (> 0)');
    return;
  }
  setTool('select');
  showToast(`📏 Escala calibrada (${res.widthM.toFixed(2)}m × ${res.heightM.toFixed(2)}m). ¡Metrajes actualizados!`);
}

export function cancelTwoPointCalibration(): void {
  plan().calibrationPts = [];
  byId('cal-2pt-bar')?.classList.add('hidden');
  setText('cal-2pt-status', CAL_HINT);
  setTool('select');
}

function onCalibrateClick(pt: WorldPoint): void {
  const p = plan();
  if (!Array.isArray(p.calibrationPts)) p.calibrationPts = [];
  p.calibrationPts.push({ x: pt.rawX, z: pt.rawZ });
  const bar = byId('cal-2pt-bar');
  if (p.calibrationPts.length === 1) {
    setText('cal-2pt-status', 'Punto A marcado. Ahora haz clic en el Punto B de la cota...');
    showToast('📏 Punto A marcado. Haz clic en el Punto B (final de la cota conocida).');
    return;
  }
  if (p.calibrationPts.length > 2) {
    // Un tercer clic empieza una medición nueva desde ese punto
    p.calibrationPts = [p.calibrationPts[p.calibrationPts.length - 1]!];
    bar?.classList.add('hidden');
    return;
  }
  const [a, b] = p.calibrationPts as [{ x: number; z: number }, { x: number; z: number }];
  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  setText('cal-2pt-measured', `${dist.toFixed(2)} m`);
  const input = byId<HTMLInputElement>('cal-2pt-real-m');
  if (input) {
    input.value = dist.toFixed(2);
    setTimeout(() => input.focus(), 50);
  }
  bar?.classList.remove('hidden');
  setText('cal-2pt-status', `Medido ${dist.toFixed(2)}m → ingresa metros reales abajo y pulsa Aplicar`);
  showToast(`📏 A→B = ${dist.toFixed(2)}m en lienzo. Ingresa los metros reales en el panel izquierdo.`);
}

// ------------------------------------------------------------------ tubería A → B y lazos de apagadores
/** Engancha el punto al tablero, a una caja o a una salida cercana (0.65 m); si no, punto libre. */
function snapToElectricalAnchor(pt: WorldPoint): AnchorPoint {
  const thresh = 0.65;
  const p = plan();
  const s = project();
  const near = (x: number, z: number) => Math.hypot(pt.rawX - x, pt.rawZ - z) < thresh;
  if (near(s.panelBoard.x, s.panelBoard.z)) {
    return { x: s.panelBoard.x, z: s.panelBoard.z, id: 'SEP', label: 'S.E.P.', kind: 'sep', mountY: p.panelHeightM || 1.65 };
  }
  const jn = s.junctionNodes.find((n) => near(n.x, n.z));
  if (jn) return { x: jn.x, z: jn.z, id: jn.id, label: jn.id, kind: 'junction', mountY: p.wallHeightM || 2.8 };
  const c = s.circuits.find((cc) => near(cc.x, cc.z));
  if (c) {
    return { x: c.x, z: c.z, id: c.id, label: c.id, kind: c.iconType ?? 'outlet120', mountY: c.mountY || p.outletHeightM || 0.4, circuitId: c.id };
  }
  const tag = `${pt.x.toFixed(1)},${pt.z.toFixed(1)}`;
  return { x: pt.x, z: pt.z, id: `P(${tag})`, label: `Pt(${tag})`, kind: 'free', mountY: p.wallHeightM || 2.8 };
}

function onConduitClick(pt: WorldPoint): void {
  const p = plan();
  const snapped = snapToElectricalAnchor(pt);
  const start = p.conduitStartPt;
  if (!start) {
    p.conduitStartPt = snapped;
    showToast(`〰️ Origen tubería: ${snapped.label}. Haz clic en el punto destino...`);
    return;
  }
  if (Math.hypot(snapped.x - start.x, snapped.z - start.z) < 0.15) {
    p.conduitStartPt = null;
    return;
  }
  const isLight = snapped.kind === 'lamp' || snapped.kind === 'fan' || start.kind === 'lamp';
  const is240 = snapped.kind === 'outlet240' || snapped.kind === 'heater';
  const ceiling = p.wallHeightM || 2.8;
  const fromH = start.mountY || ceiling;
  const toH = snapped.mountY || p.outletHeightM || 0.4;
  const drops = (start.kind === 'junction' ? 0 : Math.abs(ceiling - fromH)) + (snapped.kind === 'junction' ? 0 : Math.abs(ceiling - toH));
  const segId = `MAN-${Date.now().toString().slice(-4)}`;
  const counts = { phases: is240 ? 2 : 1, returns: isLight ? 1 : 0, travelers: 0, neutrals: 1, grounds: 1 };
  const awg = is240 ? '10' : isLight ? '14' : '12';
  const newSeg = {
    id: segId,
    kind: 'manual',
    isManual: true,
    fromId: start.id,
    toId: snapped.id,
    fromLabel: start.label,
    toLabel: snapped.label,
    circuitId: snapped.circuitId || start.circuitId || null,
    x1: start.x,
    z1: start.z,
    x2: snapped.x,
    z2: snapped.z,
    archSign: 0.08,
    length2D: parseFloat(Math.hypot(snapped.x - start.x, snapped.z - start.z).toFixed(2)),
    dropsM: parseFloat(drops.toFixed(2)),
    ...counts,
    totalWires: totalWiresOf(counts),
    awg,
    awgLabel: awg,
    conduitTrade: start.kind === 'sep' || is240 ? '3/4"' : '1/2"',
    // La red completa (relleno, conductores por calibre) se recalcula al sincronizar
    requiredTrade: '1/2"',
    fillPct: 0,
    wires: [],
    overridden: false,
  };
  if (!Array.isArray(p.conduitSegments)) p.conduitSegments = [];
  p.conduitSegments.push(newSeg);
  p.selectedConduitSegId = segId;
  p.conduitStartPt = null;
  refreshAllCalculations();
  showToast(`〰️ Tubería ${start.label} → ${snapped.label} (${newSeg.length2D.toFixed(2)}m, ${newSeg.totalWires} hilos)`);
}

function onSwitchLoopClick(pt: WorldPoint): void {
  const p = plan();
  const s = project();
  if (!p.switchStartPt) {
    p.switchStartPt = { x: pt.x, z: pt.z };
    showToast('〰️ Punto de apagador S marcado. Haz clic sobre la luminaria que controla...');
    return;
  }
  const start = p.switchStartPt;
  let target: Circuit | null = null;
  let minD = Infinity;
  for (const c of s.circuits) {
    const d = Math.hypot(pt.rawX - c.x, pt.rawZ - c.z);
    if (d < minD) {
      minD = d;
      target = c;
    }
  }
  const hit = target && minD < 2.0 ? target : null;
  s.switchControlLoops.push({ label: 'S', sx: start.x, sz: start.z, tx: hit ? hit.x : pt.x, tz: hit ? hit.z : pt.z });
  p.switchStartPt = null;
  p.showSwitchesLayer = true;
  syncConduitSegmentsFromTopology();
  refreshAllCalculations();
  showToast('〰️ Lazo de apagador S conectado (Fase + Retorno)');
}

// ------------------------------------------------------------------ seleccionar y arrastrar
function onSelectClick(pt: WorldPoint & { sx: number; sy: number }): void {
  const s = project();
  // 1. Caja de registro
  const jIdx = s.junctionNodes.findIndex((jn) => Math.hypot(pt.rawX - jn.x, pt.rawZ - jn.z) < 0.55);
  if (jIdx !== -1) {
    const jn = s.junctionNodes[jIdx]!;
    ui.selectedNodeIdx = jIdx;
    view2D.isDraggingNode = true;
    view2D.dragTarget = { type: 'junction', idx: jIdx };
    refreshAllCalculations();
    const groups = Array.isArray(jn.wires) ? jn.wires.length : 0;
    showToast(`🟡 Inspeccionando ${jn.id}: ${jn.name ?? ''} (${groups} grupos de conductores)`);
    return;
  }
  // 2. Salida de un circuito (principal o adicional)
  const selectNodeOf = (nodeId: string | undefined) => {
    const assoc = s.junctionNodes.findIndex((j) => j.id === nodeId);
    if (assoc !== -1) ui.selectedNodeIdx = assoc;
  };
  for (let i = s.circuits.length - 1; i >= 0; i--) {
    const c = s.circuits[i]!;
    if (Math.hypot(pt.rawX - c.x, pt.rawZ - c.z) < 0.48) {
      ui.selectedCircuitIdx = i;
      selectNodeOf(c.nodeId);
      view2D.isDraggingNode = true;
      view2D.dragTarget = { type: 'circuit', idx: i };
      refreshAllCalculations();
      return;
    }
    const subs = c.subDevices ?? [];
    for (let k = subs.length - 1; k >= 0; k--) {
      const sd = subs[k]!;
      if (Math.hypot(pt.rawX - sd.x, pt.rawZ - sd.z) < 0.48) {
        ui.selectedCircuitIdx = i;
        selectNodeOf((sd.nodeId as string | undefined) || c.nodeId);
        view2D.isDraggingNode = true;
        view2D.dragTarget = { type: 'subDevice', cIdx: i, sIdx: k };
        refreshAllCalculations();
        return;
      }
    }
  }
  // 3. Tablero S.E.P.
  if (Math.hypot(pt.rawX - s.panelBoard.x, pt.rawZ - s.panelBoard.z) < 0.7) {
    view2D.isDraggingNode = true;
    view2D.dragTarget = { type: 'panel' };
    return;
  }
  // 4. Tramo de tubería: inspeccionar sus hilos y rayitas
  const hitSeg = findConduitSegmentNearPoint(pt.rawX, pt.rawZ);
  if (hitSeg) {
    selectConduitSegment(hitSeg.id);
    showToast(`🧵 Tramo ${hitSeg.fromLabel} → ${hitSeg.toLabel}: ${hitSeg.totalWires} hilos (${hitSeg.conduitTrade})`);
    return;
  }
  // 5. Fondo: desplazar el plano
  startPan(pt.sx, pt.sy);
}

function startPan(sx: number, sy: number): void {
  view2D.isPanning = true;
  view2D.panStartX = sx - view2D.offsetX;
  view2D.panStartY = sy - view2D.offsetY;
}

/** Siguiente identificador libre de caja de registro (J-1, J-2…), sin repetir aunque se hayan borrado cajas. */
export function nextJunctionId(): string {
  const nums = project()
    .junctionNodes.map((n) => parseInt(String(n.id).replace(/^\D+/, ''), 10))
    .filter(Number.isFinite);
  return `J-${(nums.length ? Math.max(...nums) : 0) + 1}`;
}

function addJunctionAt(pt: WorldPoint): void {
  const s = project();
  const newId = nextJunctionId();
  const parent = s.junctionNodes[ui.selectedNodeIdx];
  s.junctionNodes.push({
    id: newId,
    name: `Caja de Registro ${newId} (4×4" Octogonal)`,
    x: pt.x,
    z: pt.z,
    parentNode: parent ? parent.id : 'SEP',
    conduitTrade: '3/4"',
    distFromSEP: parseFloat(Math.hypot(pt.x - s.panelBoard.x, pt.z - s.panelBoard.z).toFixed(1)),
    branchesDesc: 'Caja de registro agregada en losa para derivación de circuitos y bajantes.',
    wires: [
      { color: '#38bdf8', name: '1× #12 AWG (Negro)', role: 'Fase Alimentadora Tomacorrientes' },
      { color: '#facc15', name: '1× #14 AWG (Rojo)', role: 'Fase Iluminación + Retorno S' },
      { color: '#e2e8f0', name: '2× #12/#14 AWG (Blanco)', role: 'Neutros Independientes' },
      { color: '#10b981', name: '1× #12 AWG (Verde)', role: 'Tierra Física (GND)' },
    ],
  });
  ui.selectedNodeIdx = s.junctionNodes.length - 1;
  syncConduitSegmentsFromTopology();
  refreshAllCalculations();
  showToast(`🟡 Caja de Registro ${newId} instalada en (${pt.x}m, ${pt.z}m)`);
}

function finishWallOrRoom(endX: number, endZ: number): void {
  const start = view2D.drawStart;
  if (!start) return;
  const walls = project().archWalls;
  if (ui.activeTool === 'wall') {
    walls.push({ x1: start.x, z1: start.z, x2: endX, z2: endZ });
    showToast('🧱 Muro trazado');
  } else if (ui.activeTool === 'room') {
    const x1 = Math.min(start.x, endX);
    const x2 = Math.max(start.x, endX);
    const z1 = Math.min(start.z, endZ);
    const z2 = Math.max(start.z, endZ);
    walls.push({ x1, z1, x2, z2: z1 }, { x1: x2, z1, x2, z2 }, { x1: x2, z1: z2, x2: x1, z2 }, { x1, z1: z2, x2: x1, z2: z1 });
    showToast(`⬛ Cuarto de ${(x2 - x1).toFixed(1)}m × ${(z2 - z1).toFixed(1)}m creado`);
  }
  view2D.drawStart = null;
  rebuild3DArchitecture();
}

/** Índice del ÚLTIMO elemento que cumple la condición (lo dibujado encima), o -1. */
function lastIndexWhere<T>(arr: readonly T[], pred: (item: T) => boolean): number {
  for (let i = arr.length - 1; i >= 0; i--) if (pred(arr[i]!)) return i;
  return -1;
}

/** Borra lo que esté bajo el punto: salida, apagador, caja, tramo manual o muro (en ese orden). */
function eraseElementAt(wx: number, wz: number): void {
  const s = project();
  const p = plan();
  const done = (msg: string) => {
    syncConduitSegmentsFromTopology();
    refreshAllCalculations();
    showToast(msg);
  };
  const cIdx = lastIndexWhere(s.circuits, (c) => Math.hypot(wx - c.x, wz - c.z) < 0.6);
  if (cIdx !== -1) {
    s.circuits.splice(cIdx, 1);
    ui.selectedCircuitIdx = Math.max(0, s.circuits.length - 1);
    return done('🗑️ Símbolo eliminado');
  }
  const swIdx = lastIndexWhere(s.switchControlLoops, (sw) => Math.hypot(wx - sw.sx, wz - sw.sz) < 0.55);
  if (swIdx !== -1) {
    s.switchControlLoops.splice(swIdx, 1);
    return done('🗑️ Apagador eliminado');
  }
  const jIdx = lastIndexWhere(s.junctionNodes, (jn) => Math.hypot(wx - jn.x, wz - jn.z) < 0.55);
  if (jIdx !== -1) {
    s.junctionNodes.splice(jIdx, 1);
    ui.selectedNodeIdx = s.junctionNodes.length ? 0 : -1;
    return done('🗑️ Caja de Registro eliminada');
  }
  const hitSeg = findConduitSegmentNearPoint(wx, wz);
  if (hitSeg && hitSeg.isManual) {
    p.conduitSegments = (p.conduitSegments || []).filter((seg) => seg.id !== hitSeg.id);
    if (p.selectedConduitSegId === hitSeg.id) p.selectedConduitSegId = null;
    refreshAllCalculations();
    showToast('🗑️ Tramo de tubería manual eliminado');
    return;
  }
  const wIdx = lastIndexWhere(s.archWalls, (w) => {
    const dx = w.x2 - w.x1;
    const dz = w.z2 - w.z1;
    const l2 = dx * dx + dz * dz;
    if (l2 === 0) return false;
    const t = Math.max(0, Math.min(1, ((wx - w.x1) * dx + (wz - w.z1) * dz) / l2));
    return Math.hypot(wx - (w.x1 + t * dx), wz - (w.z1 + t * dz)) < 0.4;
  });
  if (wIdx !== -1) {
    s.archWalls.splice(wIdx, 1);
    rebuild3DArchitecture();
    showToast('🗑️ Muro eliminado');
  }
}

// ------------------------------------------------------------------ colocar símbolos del catálogo
function nearestNode(wx: number, wz: number, includePanel: boolean): { id: string; dist: number; node: JunctionNode | null } {
  const s = project();
  let best = { id: 'SEP', dist: includePanel ? Math.hypot(wx - s.panelBoard.x, wz - s.panelBoard.z) : Infinity, node: null as JunctionNode | null };
  for (const jn of s.junctionNodes) {
    const d = Math.hypot(wx - jn.x, wz - jn.z);
    if (d < best.dist) best = { id: jn.id, dist: d, node: jn };
  }
  return best;
}

export function placeCatalogItemAt(catIdx: number, wx: number, wz: number): void {
  const item = CATALOG_ITEMS[catIdx];
  if (!item) return;
  const s = project();
  const p = plan();
  const refresh = () => {
    syncConduitSegmentsFromTopology();
    refreshAllCalculations();
  };

  // Apagador: crea su lazo hacia la luminaria más cercana
  if (item.category === 'switch' || item.iconType.startsWith('sw')) {
    let target: Circuit | null = null;
    let minD = Infinity;
    for (const c of s.circuits) {
      if (c.iconType !== 'lamp' && c.iconType !== 'fan') continue;
      const d = Math.hypot(wx - c.x, wz - c.z);
      if (d < minD) {
        minD = d;
        target = c;
      }
    }
    const name = item.name.toLowerCase();
    const label = name.includes('3') || name.includes('escalera') ? 'S3' : name.includes('doble') ? 'SS' : 'S';
    s.switchControlLoops.push({ label, sx: wx, sz: wz, tx: target ? target.x : wx + 1.5, tz: target ? target.z : wz - 1.5 });
    p.showSwitchesLayer = true;
    refresh();
    showToast(`〰️ Apagador ${label} instalado${target ? ` controlando ${target.id}` : ''}`);
    return;
  }

  // Cajas, tableros y medidor NO son cargas (antes se creaban como circuitos fantasma de 180 W)
  if (item.iconType === 'junction') {
    const parent = nearestNode(wx, wz, true);
    const newId = nextJunctionId();
    s.junctionNodes.push({
      id: newId,
      name: `${item.name} ${newId}`,
      x: wx,
      z: wz,
      parentNode: parent.id,
      conduitTrade: '3/4"',
      distFromSEP: parseFloat(((parent.node?.distFromSEP || 0) + parent.dist).toFixed(1)),
      branchesDesc: 'Caja colocada desde el catálogo; conectada a la caja o tablero más cercano.',
      wires: [],
    });
    ui.selectedNodeIdx = s.junctionNodes.length - 1;
    refresh();
    showToast(`📦 ${newId} agregada como caja de registro → conectada a ${parent.id === 'SEP' ? 'S.E.P.' : parent.id}`);
    return;
  }
  if (item.id === 'panel_sep') {
    s.panelBoard.x = wx;
    s.panelBoard.z = wz;
    refresh();
    showToast(`🛡️ Tablero S.E.P. reubicado en (${wx.toFixed(1)}m, ${wz.toFixed(1)}m)`);
    return;
  }
  if (item.iconType === 'panel' || item.iconType === 'meter') {
    showToast(
      item.iconType === 'meter'
        ? 'ℹ️ El medidor no es un circuito: la acometida se presupuesta con el "Largo de acometida" del presupuesto.'
        : 'ℹ️ Los subtableros todavía no se modelan: agrega sus circuitos como circuitos del tablero principal.',
    );
    return;
  }

  // Carga: nuevo circuito conectado a la caja de registro más cercana (o al S.E.P. si aún no hay cajas)
  const isLight = item.iconType === 'lamp' || item.iconType === 'fan';
  const mountY = isLight ? (p.wallHeightM || 2.8) - 0.05 : item.iconType === 'gfci' ? 1.15 : p.outletHeightM || 0.4;
  const node = nearestNode(wx, wz, false);
  const newCto: Circuit = {
    id: `C-${s.circuits.length + 1}`,
    name: item.name,
    iconType: item.iconType || 'outlet120',
    watts: item.watts || 180,
    voltage: item.voltage,
    phase: item.phases === 2 ? 'A-B' : 'A',
    pf: item.pf || 0.9,
    continuous: !!item.continuous,
    mountY,
    color: item.color || '#38bdf8',
    x: wx,
    z: wz,
    nodeId: node.id,
    breakerOn: true,
    tripped: false,
    fault: 'none',
    awgOverride: 'AUTO',
  };
  s.circuits.push(newCto);
  ui.selectedCircuitIdx = s.circuits.length - 1;
  refresh();
  showToast(`✅ Colocado ${newCto.id} (${item.name}) → conectado a ${node.id}`);
}

// ------------------------------------------------------------------ eventos del mouse sobre el plano
function on2DMouseDown(e: MouseEvent): void {
  const pt = eventToWorld(e);
  if (e.button === 1 || e.button === 2 || e.shiftKey) {
    startPan(pt.sx, pt.sy);
    return;
  }
  const s = project();
  switch (ui.activeTool) {
    case 'calibrate':
      return onCalibrateClick(pt);
    case 'panel':
      s.panelBoard.x = pt.x;
      s.panelBoard.z = pt.z;
      syncConduitSegmentsFromTopology();
      refreshAllCalculations();
      showToast(`🛡️ Tablero S.E.P. reubicado en (${pt.x.toFixed(1)}m, ${pt.z.toFixed(1)}m)`);
      return;
    case 'conduit':
      return onConduitClick(pt);
    case 'switch_loop':
      return onSwitchLoopClick(pt);
    case 'select':
      return onSelectClick(pt);
    case 'junction':
      return addJunctionAt(pt);
    case 'wall':
    case 'room':
      if (!view2D.drawStart) view2D.drawStart = { x: pt.x, z: pt.z };
      else finishWallOrRoom(pt.x, pt.z);
      return;
    case 'door':
      s.archDoors.push({ x: pt.x, z: pt.z, rot: 0, width: 0.9 });
      rebuild3DArchitecture();
      showToast('🚪 Puerta agregada al plano');
      return;
    case 'window':
      s.archWindows.push({ x: pt.x, z: pt.z, rot: 0, width: 1.4 });
      rebuild3DArchitecture();
      showToast('🪟 Ventana agregada al plano');
      return;
    case 'eraser':
      return eraseElementAt(pt.rawX, pt.rawZ);
    case 'place_catalog':
      return placeCatalogItemAt(ui.selectedCatalogIdx, pt.x, pt.z);
  }
}

function on2DMouseMove(e: MouseEvent): void {
  const pt = eventToWorld(e);
  view2D.mouseWorld = pt;
  setText('cursor-coords-badge', `X: ${pt.x.toFixed(2)}m | Y: ${pt.z.toFixed(2)}m`);

  if (view2D.isPanning) {
    view2D.offsetX = pt.sx - view2D.panStartX;
    view2D.offsetY = pt.sy - view2D.panStartY;
    requestRender();
    return;
  }
  const drag = view2D.dragTarget;
  if (!view2D.isDraggingNode || !drag) {
    if (view2D.drawStart || ui.activeTool === 'calibrate' || ui.activeTool === 'conduit' || ui.activeTool === 'switch_loop') {
      requestRender();
    }
    return;
  }
  const s = project();
  if (drag.type === 'circuit') {
    const c = s.circuits[drag.idx];
    if (c) Object.assign(c, { x: pt.x, z: pt.z });
  } else if (drag.type === 'subDevice') {
    const sd = s.circuits[drag.cIdx]?.subDevices?.[drag.sIdx];
    if (sd) Object.assign(sd, { x: pt.x, z: pt.z });
  } else if (drag.type === 'junction') {
    const jn = s.junctionNodes[drag.idx];
    if (jn) Object.assign(jn, { x: pt.x, z: pt.z });
  } else {
    s.panelBoard.x = pt.x;
    s.panelBoard.z = pt.z;
  }
  // Las rayitas siguen al mouse en cada movimiento; tablas, BOM y 3D se recalculan una vez por cuadro
  syncConduitSegmentsFromTopology();
  scheduleRefresh();
}

function on2DMouseUp(): void {
  if (ui.activeTool === 'room' && view2D.drawStart && Math.abs(view2D.mouseWorld.x - view2D.drawStart.x) >= 0.5) {
    finishWallOrRoom(view2D.mouseWorld.x, view2D.mouseWorld.z);
  }
  if (view2D.isDraggingNode) refreshAllCalculations();
  view2D.isPanning = false;
  view2D.isDraggingNode = false;
  view2D.dragTarget = null;
}

function on2DDoubleClick(e: MouseEvent): void {
  const pt = eventToWorld(e);
  const s = project();
  // Caja de registro → detalle de empalmes (modal de cajas)
  const jIdx = s.junctionNodes.findIndex((jn) => Math.hypot(pt.rawX - jn.x, pt.rawZ - jn.z) < 0.65);
  if (jIdx !== -1) {
    ui.selectedNodeIdx = jIdx;
    openCurrentJunctionBoxModal();
    return;
  }
  // Salida de un circuito → abre / cierra su breaker
  const cIdx = s.circuits.findIndex((c) => Math.hypot(pt.rawX - c.x, pt.rawZ - c.z) < 0.6);
  if (cIdx !== -1) {
    ui.selectedCircuitIdx = cIdx;
    toggleSelectedBreaker();
  }
}

/** Soltar un símbolo arrastrado desde el catálogo sobre el plano. */
function onCanvasDrop(e: DragEvent): void {
  e.preventDefault();
  const idx = parseInt(e.dataTransfer?.getData('text/plain') ?? '', 10);
  if (Number.isNaN(idx) || !canvas2d) return;
  const rect = canvas2d.getBoundingClientRect();
  const pt = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
  placeCatalogItemAt(idx, pt.x, pt.z);
}

/** Conecta el canvas del plano: tamaño, mouse, rueda (zoom) y soltar símbolos. */
export function init2DCanvas(): void {
  const el = byId<HTMLCanvasElement>('hmi-2d-canvas');
  if (!el) return;
  attachCanvas(el);
  resize2DCanvas();
  window.addEventListener('resize', resize2DCanvas);
  el.addEventListener('mousedown', on2DMouseDown);
  el.addEventListener('mousemove', on2DMouseMove);
  window.addEventListener('mouseup', on2DMouseUp);
  el.addEventListener('dblclick', on2DDoubleClick);
  el.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoomCanvas(e.deltaY < 0 ? 1.12 : 0.88);
    },
    { passive: false },
  );
  el.addEventListener('dragover', (e) => e.preventDefault());
  el.addEventListener('drop', onCanvasDrop);
}

export const herramientasActions = {
  setTool: ({ arg }) => setTool(arg as Tool),
  confirmTwoPointCalibration: () => confirmTwoPointCalibration(),
  cancelTwoPointCalibration: () => cancelTwoPointCalibration(),
  zoomCanvas: ({ arg }) => zoomCanvas(Number(arg) || 1),
  resetCanvasView: () => resetCanvasView(),
} satisfies ActionMap;
