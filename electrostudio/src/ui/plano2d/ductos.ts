/**
 * Red de tuberías del plano (Pasos 3 y 4): tramos troncales, ramales y bajadas a apagadores con
 * sus rayitas de conductores. Antes: src/legacy/06 (sincronización, ruta sugerida, inspector) y
 * src/legacy/10 (lista del Paso 4).
 *
 * El cálculo de la red vive en src/core/bom/network.ts: lo que se ve en el plano es exactamente
 * lo que se presupuesta en el BOM.
 */
import { buildConduitNetwork, type ConduitNetwork, type ConduitSegment, type ManualSegmentInput, type WireCounts } from '../../core/bom/network.ts';
import { sizeBranchCircuit } from '../../core/nec/branch.ts';
import { conductorLines, type ConductorLine } from '../../core/obra/hoja-cajas.ts';
import type { Circuit, JunctionNode } from '../../state/schema.ts';
import { refreshAllCalculations } from '../app.ts';
import type { ActionMap } from '../events.ts';
import { byId, escHtml, setHtml, setText } from '../dom.ts';
import { activeNetworkRules, designContext } from '../nec.ts';
import { plan, project, ui } from '../state.ts';
import { showToast } from '../toast.ts';
import { rebuild3DElectrical } from '../vista3d.ts';

type WireField = keyof WireCounts;
const WIRE_FIELDS: readonly WireField[] = ['phases', 'returns', 'travelers', 'neutrals', 'grounds'];

export function totalWiresOf(seg: Partial<WireCounts>): number {
  return WIRE_FIELDS.reduce((s, f) => s + (seg[f] || 0), 0);
}

/** Red completa del plano actual: tramos, conductores por caja y qué circuitos se conectan en cada caja. */
export function currentNetwork(): ConduitNetwork {
  const p = plan();
  const s = project();
  if (!Array.isArray(p.conduitSegments)) p.conduitSegments = [];
  if (!p.segmentWireOverrides) p.segmentWireOverrides = {};
  const ctx = designContext();
  return buildConduitNetwork({
    panel: s.panelBoard,
    nodes: s.junctionNodes || [],
    circuits: s.circuits || [],
    switchLoops: s.switchControlLoops || [],
    plan: p,
    // La red se dimensiona sin las fallas de la simulación
    size: (c) => sizeBranchCircuit({ ...c, fault: 'none' }, ctx),
    // Los tramos manuales se conservan tal cual (el núcleo los acepta con campos extra)
    manualSegments: p.conduitSegments.filter((seg) => seg && seg.isManual) as unknown as ManualSegmentInput[],
    overrides: p.segmentWireOverrides,
    rules: activeNetworkRules(),
  });
}

/** Recalcula todos los tramos automáticos a partir de cajas, salidas y apagadores (los manuales se conservan). */
export function syncConduitSegmentsFromTopology(): ConduitSegment[] {
  const segments = currentNetwork().segments;
  plan().conduitSegments = segments;
  return segments;
}

export function selectedSegment(): ConduitSegment | undefined {
  const p = plan();
  return (p.conduitSegments || []).find((seg) => seg.id === p.selectedConduitSegId);
}

// ------------------------------------------------------------------ ruta sugerida (Paso 3)
interface ClusterPoint {
  cIdx: number;
  x: number;
  z: number;
  c: Circuit;
}

/**
 * Agrupa las salidas colocadas por zonas (~3.6 m), crea una caja de registro por zona y las
 * conecta al tablero con un árbol de expansión mínima (Prim desde el S.E.P.).
 */
export function suggestConduitRoutingForPlacedSymbols(): boolean {
  const s = project();
  if (!Array.isArray(s.circuits) || s.circuits.length === 0) {
    showToast('⚠️ Primero coloca símbolos eléctricos (luminarias, tomas o equipos) en el Paso 2.');
    return false;
  }

  const clusterRadius = 3.6;
  const clusters: { pts: ClusterPoint[] }[] = [];
  const centroid = (pts: readonly { x: number; z: number }[]) => ({
    x: pts.reduce((a, q) => a + q.x, 0) / pts.length,
    z: pts.reduce((a, q) => a + q.z, 0) / pts.length,
  });
  s.circuits.forEach((c, idx) => {
    let assigned = clusters.find((cl) => {
      const m = centroid(cl.pts);
      return Math.hypot(c.x - m.x, c.z - m.z) <= clusterRadius;
    });
    if (!assigned) {
      assigned = { pts: [] };
      clusters.push(assigned);
    }
    assigned.pts.push({ cIdx: idx, x: c.x, z: c.z, c });
  });

  const isLight = (t?: string) => t === 'lamp' || t === 'fan';
  const newNodes: (JunctionNode & { distFromSEP: number; parentNode: string })[] = clusters.map((cl, i) => {
    const m = centroid(cl.pts);
    const lights = cl.pts.filter((q) => isLight(q.c.iconType));
    // La caja se ubica sobre las luminarias (en losa); si no hay, en el centro de la zona
    const anchor = lights.length > 0 ? centroid(lights) : m;
    const jId = `J-${i + 1}`;
    cl.pts.forEach((q) => {
      q.c.nodeId = jId;
    });

    const rules = activeNetworkRules();
    const trkAwg = rules.trunkMinAwg ?? '10';
    const wires: { color: string; name: string; role: string }[] = [];
    const hasLight = cl.pts.some((q) => isLight(q.c.iconType));
    const has120 = cl.pts.some((q) => q.c.iconType === 'outlet120' || q.c.iconType === 'gfci');
    const has240 = cl.pts.some((q) => q.c.iconType === 'outlet240' || q.c.iconType === 'heater' || (q.c.phase || '').includes('-'));
    if (has120) wires.push({ color: '#38bdf8', name: `1× #${trkAwg} AWG (Negro)`, role: 'Fase Troncal Tomacorrientes 120V' });
    if (hasLight) {
      wires.push({ color: '#facc15', name: `1× #${trkAwg} AWG (Rojo)`, role: 'Fase Troncal Alumbrado' });
      wires.push({ color: '#60a5fa', name: '1× #14 AWG (Azul)', role: 'Retorno Controlado a Luminaria' });
    }
    if (has240) wires.push({ color: '#f43f5e', name: '2× #10 AWG (Negro/Rojo)', role: 'Fases L1-L2 Carga 240V' });
    wires.push({ color: '#e2e8f0', name: `${hasLight && has120 ? 2 : 1}× #${trkAwg} AWG (Blanco)`, role: 'Neutros Independientes' });
    wires.push({ color: '#10b981', name: '1× #12 AWG (Verde)', role: 'Tierra Física (GND)' });

    const totalGroupW = cl.pts.reduce((a, q) => a + (q.c.watts || 0), 0);
    return {
      id: jId,
      name: `Caja Registro Zona ${i + 1} (${cl.pts.map((q) => q.c.id).join(', ')})`,
      x: parseFloat(anchor.x.toFixed(2)),
      z: parseFloat(anchor.z.toFixed(2)),
      parentNode: 'SEP',
      conduitTrade: wires.length >= 5 || totalGroupW > 3000 ? '3/4"' : '1/2"',
      distFromSEP: 0,
      branchesDesc: `Agrupación lógica automática para ${cl.pts.length} punto(s): ${cl.pts.map((q) => q.c.name).join(' + ')}.`,
      wires,
    };
  });

  // Árbol de expansión mínima (Prim) desde el S.E.P.
  const connected: { id: string; x: number; z: number; distFromSEP: number }[] = [
    { id: 'SEP', x: s.panelBoard.x, z: s.panelBoard.z, distFromSEP: 0 },
  ];
  const remaining = [...newNodes];
  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestParent = connected[0]!;
    let bestDist = Infinity;
    remaining.forEach((cand, rIdx) => {
      for (const conn of connected) {
        const d = Math.hypot(cand.x - conn.x, cand.z - conn.z);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = rIdx;
          bestParent = conn;
        }
      }
    });
    const chosen = remaining.splice(bestIdx, 1)[0]!;
    chosen.parentNode = bestParent.id;
    chosen.distFromSEP = parseFloat(((bestParent.distFromSEP || 0) + bestDist).toFixed(1));
    connected.push(chosen);
  }

  s.junctionNodes = newNodes;
  ui.selectedNodeIdx = 0;
  plan().showConduitsLayer = true;
  syncConduitSegmentsFromTopology();
  rebuild3DElectrical();
  refreshAllCalculations();
  showToast(
    `🪄 ¡Ruta lógica generada! ${s.junctionNodes.length} Cajas Octogonales en árbol MST y ${plan().conduitSegments.length} tramos con rayitas ////.`,
  );
  return true;
}

// ------------------------------------------------------------------ edición de un tramo (Paso 4)
export function selectConduitSegment(segId: string): void {
  plan().selectedConduitSegId = segId;
  updateSegmentInspectorUI();
  renderStep4ConduitList();
  rebuild3DElectrical();
}

/** Suma o resta conductores de un tipo en el tramo seleccionado ('reset' vuelve al cálculo automático). */
export function adjustSelectedSegmentWire(field: WireField | 'reset', delta: number): void {
  const p = plan();
  const seg = selectedSegment();
  if (!seg) return;
  if (!p.segmentWireOverrides) p.segmentWireOverrides = {};
  if (field === 'reset') {
    delete p.segmentWireOverrides[seg.id];
    if (!seg.isManual) syncConduitSegmentsFromTopology();
  } else {
    const cur = p.segmentWireOverrides[seg.id] ?? {
      phases: seg.phases || 0,
      returns: seg.returns || 0,
      travelers: seg.travelers || 0,
      neutrals: seg.neutrals || 0,
      grounds: seg.grounds || 0,
    };
    cur[field] = Math.max(0, (cur[field] || 0) + delta);
    p.segmentWireOverrides[seg.id] = cur;
    seg[field] = cur[field];
    seg.totalWires = totalWiresOf(seg);
  }
  refreshAllCalculations();
}

const SEG_COLOR_DOT: Record<string, string> = {
  negro: '#38bdf8',
  rojo: '#ef4444',
  blanco: '#f8fafc',
  verde: '#10b981',
  retorno: '#60a5fa',
  viajero: '#fbbf24',
};

const SEG_ROLE_ES: Record<string, string> = {
  phase: 'Fase viva',
  neutral: 'Neutro',
  ground: 'Tierra física',
  return: 'Retorno apagador',
  traveler: 'Viajero 3-Way',
};

function segColorEs(l: ConductorLine): string {
  if (l.color === 'negro') return 'Negro';
  if (l.color === 'rojo') return 'Rojo';
  if (l.color === 'blanco') return 'Blanco';
  if (l.color === 'verde') return 'Verde';
  if (l.color === 'retorno') return 'Azul/Rojo';
  if (l.color === 'viajero') return 'Amarillo';
  return l.color;
}

function segmentGaugesLabel(seg: ConduitSegment): string {
  const awgs = [...new Set((seg.wires ?? []).map((w) => `#${w.awg}`))];
  return awgs.length > 0 ? awgs.join('/') : `#${seg.awg || '12'}`;
}

/** Tarjeta "Tramo seleccionado" del Paso 4 / Inspector derecho: muestra los cables exactos que salen por el ducto. */
export function updateSegmentInspectorUI(): void {
  const card = byId('conduit-seg-inspector-card');
  if (!card) return;
  const seg = selectedSegment();
  if (!seg) {
    card.classList.add('hidden');
    return;
  }
  card.classList.remove('hidden');
  const mult = 1 + (plan().wireMarginPct ?? 15) / 100;
  const totalWires = totalWiresOf(seg);
  const gaugesLbl = segmentGaugesLabel(seg);
  setText('seg-insp-title', `${seg.fromLabel || seg.fromId} → ${seg.toLabel || seg.toId}`);
  setText('seg-insp-trade', `${seg.conduitTrade || '1/2"'} (${totalWires}H ${gaugesLbl})`);
  setText('seg-insp-length2d', `${(seg.length2D || 0).toFixed(2)} m`);
  setText('seg-insp-drops', `${(seg.dropsM || 0).toFixed(2)} m`);
  setText('seg-insp-total-m', `${(((seg.length2D || 0) + (seg.dropsM || 0)) * mult).toFixed(2)} m`);

  const cNames = new Map(project().circuits.map((c) => [c.id, c.name || c.id]));
  const detailedLines = conductorLines(seg.wires ?? []);
  const hasManualOverride = !!plan().segmentWireOverrides?.[seg.id];

  let html = '';
  if (detailedLines.length > 0 && !hasManualOverride) {
    html =
      `<div class="text-[9px] font-bold text-emerald-300 uppercase tracking-wide pb-0.5">📋 ${totalWires} cable(s) en esta tubería:</div>` +
      detailedLines
        .map((l) => {
          const dot = SEG_COLOR_DOT[l.color] ?? '#94a3b8';
          const cTag = l.circuitId ? `${l.circuitId} (${cNames.get(l.circuitId) ?? l.circuitId})` : 'GND común';
          return `
        <div class="flex items-center justify-between bg-slate-950/90 px-2 py-1 rounded-lg border border-slate-800 gap-1.5">
            <div class="flex items-center gap-1.5 min-w-0">
                <span class="w-2.5 h-2.5 rounded-full shrink-0 border border-slate-600" style="background:${dot}"></span>
                <div class="min-w-0">
                    <div class="font-bold text-slate-100 mono truncate">${l.count}× #${escHtml(l.awg)} AWG ${escHtml(segColorEs(l))}</div>
                    <div class="text-[9px] text-slate-400 truncate">${escHtml(SEG_ROLE_ES[l.role] ?? l.role)} • ${escHtml(cTag)}</div>
                </div>
            </div>
            <span class="mono text-[9px] px-1 py-0.5 rounded bg-slate-900 text-cyan-300 font-bold shrink-0">#${escHtml(l.awg)}</span>
        </div>`;
        })
        .join('');
  } else {
    const rows = [
      { lbl: 'Fases (L1/L2)', n: seg.phases || 0, c: '#f43f5e', tick: '╱' },
      { lbl: 'Retornos (Sw)', n: seg.returns || 0, c: '#38bdf8', tick: '╱' },
      { lbl: 'Viajeros (S3)', n: seg.travelers || 0, c: '#fbbf24', tick: '╱╱' },
      { lbl: 'Neutros (N)', n: seg.neutrals || 0, c: '#e2e8f0', tick: '╲' },
      { lbl: 'Tierra (GND)', n: seg.grounds || 0, c: '#10b981', tick: '●' },
    ].filter((r) => r.n > 0);
    html =
      rows
        .map(
          (r) => `
        <div class="flex items-center justify-between bg-slate-950/80 px-2 py-1 rounded-lg border border-slate-800">
            <div class="flex items-center gap-1.5">
                <span class="w-2.5 h-2.5 rounded-full inline-block" style="background:${r.c}"></span>
                <span class="font-bold text-slate-200">${r.n}× #${escHtml(seg.awg || '12')} ${r.lbl}</span>
            </div>
            <span class="mono text-[9px] text-slate-400">${r.tick.repeat(Math.min(4, r.n))}</span>
        </div>`,
        )
        .join('') || '<div class="text-slate-500 italic">0 conductores en tramo</div>';
  }
  setHtml('seg-insp-wires-breakdown', html);
}

const KIND_BADGE: Record<string, string> = {
  trunk: '<span class="px-1 py-0.2 rounded bg-amber-500/20 text-amber-300 font-black text-[8px]">TRONCAL</span>',
  branch: '<span class="px-1 py-0.2 rounded bg-sky-500/20 text-sky-300 font-black text-[8px]">RAMAL</span>',
  switch: '<span class="px-1 py-0.2 rounded bg-purple-500/20 text-purple-300 font-black text-[8px]">APAG</span>',
  manual: '<span class="px-1 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-black text-[8px]">MANUAL</span>',
};

/** Lista de tramos del Paso 4. */
export function renderStep4ConduitList(): void {
  const p = plan();
  const segs = Array.isArray(p.conduitSegments) ? p.conduitSegments : [];
  setText('step4-conduits-count', `${segs.length} Tramo${segs.length === 1 ? '' : 's'}`);
  if (!byId('conduit-segments-list')) return;

  const mult = 1 + (p.wireMarginPct ?? 15) / 100;
  const html = segs
    .map((seg) => {
      const isSel = seg.id === p.selectedConduitSegId;
      const lenWithMargin = (((seg.length2D || 0) + (seg.dropsM || 0)) * mult).toFixed(1);
      const gaugesLbl = segmentGaugesLabel(seg);
      const ticks =
        '╱'.repeat(Math.min(5, (seg.phases || 0) + (seg.returns || 0) + (seg.travelers || 0))) +
        '╲'.repeat(Math.min(2, seg.neutrals || 0)) +
        ((seg.grounds || 0) > 0 ? '●' : '');
      const selWiresPreview = isSel
        ? `<div class="pt-1 mt-1 border-t border-cyan-500/30 text-[9px] text-cyan-100 space-y-0.5">
            ${conductorLines(seg.wires ?? [])
              .map((l) => `<div class="flex justify-between mono"><span>• ${l.count}× #${escHtml(l.awg)} ${escHtml(segColorEs(l))} (${escHtml(SEG_ROLE_ES[l.role] ?? l.role)})</span><span class="text-cyan-300 font-bold">${escHtml(l.circuitId ?? 'GND')}</span></div>`)
              .join('')}
           </div>`
        : '';
      return `
        <div data-action="selectConduitSegment" data-arg="${escHtml(seg.id)}" class="p-2 rounded-xl border cursor-pointer transition space-y-1 ${isSel ? 'bg-cyan-950/70 border-cyan-400 ring-1 ring-cyan-400/50 shadow' : 'bg-slate-900/90 border-slate-800 hover:border-slate-600'}">
            <div class="flex items-center justify-between gap-1">
                <div class="flex items-center gap-1 min-w-0">
                    ${KIND_BADGE[seg.kind] || KIND_BADGE.branch}
                    <span class="text-[10px] font-bold text-white truncate">${escHtml(seg.fromLabel || seg.fromId)} → ${escHtml(seg.toLabel || seg.toId)}</span>
                </div>
                <span class="mono text-[9px] text-amber-300 font-black shrink-0">${escHtml(seg.conduitTrade || '1/2"')}</span>
            </div>
            <div class="flex items-center justify-between text-[9px] mono">
                <span class="text-slate-400">2D:${(seg.length2D || 0).toFixed(1)}m + Baj:${(seg.dropsM || 0).toFixed(1)}m = <b class="text-sky-300">${lenWithMargin}m</b></span>
                <span class="text-emerald-300 font-black">${ticks} (${totalWiresOf(seg)}H ${escHtml(gaugesLbl)})</span>
            </div>
            ${selWiresPreview}
        </div>`;
    })
    .join('');
  setHtml(
    'conduit-segments-list',
    html || '<div class="text-[10px] text-slate-500 text-center py-3 italic">No hay ductos aún. Traza tubería o pulsa "Sugerir Ductos" en Paso 3.</div>',
  );
}

// ------------------------------------------------------------------ búsqueda de un tramo bajo el mouse
function distPointToSeg2D(px: number, pz: number, x1: number, z1: number, x2: number, z2: number): number {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const l2 = dx * dx + dz * dz;
  if (l2 < 1e-6) return Math.hypot(px - x1, pz - z1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / l2));
  return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz));
}

/** Tramo más cercano a un punto del plano (a menos de 0.45 m), siguiendo su curva. */
export function findConduitSegmentNearPoint(wx: number, wz: number): ConduitSegment | null {
  let best: ConduitSegment | null = null;
  let bestD = 0.45;
  for (const seg of plan().conduitSegments || []) {
    const midX = (seg.x1 + seg.x2) / 2 + (seg.z1 - seg.z2) * (seg.archSign || 0);
    const midZ = (seg.z1 + seg.z2) / 2 + (seg.x2 - seg.x1) * (seg.archSign || 0);
    const d = Math.min(distPointToSeg2D(wx, wz, seg.x1, seg.z1, midX, midZ), distPointToSeg2D(wx, wz, midX, midZ, seg.x2, seg.z2));
    if (d < bestD) {
      bestD = d;
      best = seg;
    }
  }
  return best;
}

export const ductosActions = {
  suggestConduitRoutingForPlacedSymbols: () => suggestConduitRoutingForPlacedSymbols(),
  selectConduitSegment: ({ arg }) => selectConduitSegment(arg),
  adjustSelectedSegmentWire: ({ arg, el }) => adjustSelectedSegmentWire(arg as WireField | 'reset', Number(el.dataset.delta || 0)),
} satisfies ActionMap;
