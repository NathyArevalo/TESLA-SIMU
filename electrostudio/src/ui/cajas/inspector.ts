/**
 * Cajas de registro: lista del Paso 3 y tarjeta de la caja seleccionada (panel derecho).
 * Conectado en tiempo real a la red calculada (`currentNetwork()` y `buildBoxWorkSheets()`),
 * mostrando los calibres reales instalados (#10 AWG en troncales, #12 AWG en tomas, #14 AWG en luces).
 */
import { buildBoxWorkSheets, conductorLines, type ConductorLine } from '../../core/obra/hoja-cajas.ts';
import { refreshAllCalculations } from '../app.ts';
import { byId, escHtml, setHtml, setText } from '../dom.ts';
import type { ActionMap } from '../events.ts';
import { currentNetwork } from '../plano2d/ductos.ts';
import { project, ui } from '../state.ts';
import { showToast } from '../toast.ts';

const COLOR_HEX: Record<string, string> = {
  negro: '#38bdf8',
  rojo: '#ef4444',
  blanco: '#f8fafc',
  verde: '#10b981',
  retorno: '#60a5fa',
  viajero: '#facc15',
};

const ROLE_LABEL: Record<string, string> = {
  phase: 'Fase viva',
  neutral: 'Neutro',
  ground: 'Tierra física (GND)',
  return: 'Retorno controlado',
  traveler: 'Viajero conmutado (3-Way)',
};

function colorNameEs(line: ConductorLine): string {
  if (line.color === 'negro') return 'Negro';
  if (line.color === 'rojo') return 'Rojo';
  if (line.color === 'blanco') return 'Blanco';
  if (line.color === 'verde') return 'Verde';
  if (line.color === 'retorno') return 'Azul/Rojo';
  if (line.color === 'viajero') return 'Amarillo';
  return line.color;
}

export function renderJunctionNodesInspector(): void {
  const s = project();
  const nodes = s.junctionNodes;
  setText('nodes-count-badge', `${nodes.length} Nodos`);

  const net = currentNetwork();
  const sheets = buildBoxWorkSheets({ network: net, nodes, circuits: s.circuits });
  const sheetById = new Map(sheets.map((sh) => [sh.id, sh]));
  const circuitNameById = new Map(s.circuits.map((c) => [c.id, c.name || c.id]));

  setHtml(
    'junction-nodes-list',
    nodes
      .map((jn, idx) => {
        const isSel = idx === ui.selectedNodeIdx;
        const sh = sheetById.get(jn.id);
        const lines = conductorLines(net.nodeConductors.get(jn.id) ?? []);
        const totalHilos = lines.reduce((acc, l) => acc + l.count, 0);
        const holesCount = (sh?.incoming ? 1 : 0) + (sh?.outgoing.length ?? 0) + (sh?.drops.length ?? 0) + (sh?.switches.length ?? 0);
        const trade = sh?.incoming?.trade || jn.conduitTrade || '3/4"';
        const awgs = [...new Set(lines.map((l) => `#${l.awg}`))].join(' / ') || '#10';
        return `
        <div data-action="selectJunctionNode" data-arg="${idx}" class="p-2.5 rounded-xl border cursor-pointer transition ${isSel ? 'bg-amber-500/20 border-amber-400 text-white' : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'}">
            <div class="flex items-center justify-between gap-1">
                <span class="text-xs font-black text-amber-300 mono truncate">${escHtml(jn.id)} • ${escHtml(sh?.room || (jn.name ?? '').split('(')[0])}</span>
                <span class="text-[10px] mono px-1.5 py-0.5 rounded bg-slate-950 text-emerald-400 shrink-0">${escHtml(trade)}</span>
            </div>
            <div class="text-[10px] text-slate-300 mt-1 flex flex-wrap items-center justify-between gap-1">
                <span><b class="text-cyan-300 mono">${escHtml(awgs)} AWG</b> • ${totalHilos} hilos</span>
                <span class="text-slate-400">${holesCount} agujero(s) • de ${escHtml(jn.parentNode ?? 'SEP')}</span>
            </div>
        </div>`;
      })
      .join(''),
  );

  // Tarjeta de la caja seleccionada (panel derecho)
  const jn = nodes[ui.selectedNodeIdx] ?? nodes[0];
  if (!jn) {
    setText('node-insp-title', 'Sin cajas de registro');
    setText('node-conduit-badge', 'Ducto —');
    setText('node-wire-count', '0 Hilos');
    setText('node-fill-pct', '0.0%');
    setText('node-dist-sep', '— m');
    setHtml('node-wires-breakdown', '<div class="text-[10px] text-slate-500 italic">Coloca cajas en el Paso 3 o usa 🪄 Sugerir ruta.</div>');
    const empty = byId('node-branches-desc');
    if (empty) empty.innerHTML = '';
    return;
  }

  const sh = sheetById.get(jn.id);
  const inTrade = sh?.incoming?.trade || jn.conduitTrade || '3/4"';
  const lines = conductorLines(net.nodeConductors.get(jn.id) ?? []);
  const totalHilos = lines.reduce((acc, l) => acc + l.count, 0);
  const fillPct = sh ? (sh.box.usedIn3 / sh.box.capacityIn3) * 100 : 0;

  setText('node-insp-title', `${jn.id}: ${(sh?.room || jn.name || '').slice(0, 26)}`);
  setText('node-conduit-badge', `Ducto ${inTrade}`);
  setText('node-wire-count', `${totalHilos} Hilos`);
  setText('node-fill-pct', `${fillPct.toFixed(1)}%`);
  setText('node-dist-sep', `${jn.distFromSEP ?? sh?.incoming?.lengthM ?? 0} m`);

  const wiresHtml =
    lines
      .map((l) => {
        const dot = COLOR_HEX[l.color] ?? '#94a3b8';
        const cName = l.circuitId ? `${l.circuitId} (${circuitNameById.get(l.circuitId) ?? l.circuitId})` : 'Común de protección';
        return `
        <div class="flex items-center justify-between bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-800/90">
            <div class="flex items-center gap-2 min-w-0">
                <span class="w-2.5 h-2.5 rounded-full shrink-0 border border-slate-600" style="background:${dot}"></span>
                <div class="min-w-0">
                    <div class="font-bold text-white mono text-[10px] truncate">${l.count}× #${escHtml(l.awg)} AWG (${escHtml(colorNameEs(l))})</div>
                    <div class="text-[9px] text-slate-400 truncate">${escHtml(ROLE_LABEL[l.role] ?? l.role)} • ${escHtml(cName)}</div>
                </div>
            </div>
            <span class="text-[9px] mono font-black px-1.5 py-0.5 rounded ${l.awg === '10' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'bg-slate-800 text-slate-300'} shrink-0">#${escHtml(l.awg)}</span>
        </div>`;
      })
      .join('') || '<div class="text-[10px] text-slate-500 italic">Sin conductores asignados aún en esta caja.</div>';

  setHtml('node-wires-breakdown', wiresHtml);

  const desc = byId('node-branches-desc');
  if (desc) {
    const holesCount = (sh?.incoming ? 1 : 0) + (sh?.outgoing.length ?? 0) + (sh?.drops.length ?? 0) + (sh?.switches.length ?? 0);
    const summaryText = sh
      ? `${escHtml(sh.box.label)} (${sh.box.usedIn3.toFixed(1)}/${sh.box.capacityIn3} in³). Llega de <b>${escHtml(sh.from)}</b> en ${escHtml(inTrade)}, ${holesCount} agujero(s) con tubería y <b>${sh.connectors} capuchón(es)</b>.`
      : escHtml(typeof jn.branchesDesc === 'string' ? jn.branchesDesc : '');
    desc.innerHTML = `
      <div>${summaryText}</div>
      <button type="button" data-action="openCurrentJunctionBoxModal" class="mt-2 w-full py-1.5 px-2 rounded-lg bg-fuchsia-600/25 hover:bg-fuchsia-600/40 border border-fuchsia-500/50 text-fuchsia-200 font-bold text-[10px] flex items-center justify-center gap-1 transition">
        <span>🔗</span><span>Ver Nudos, Capuchones y Agujeros de ${escHtml(jn.id)}</span>
      </button>`;
  }
}

export function selectJunctionNode(idx: number): void {
  const node = project().junctionNodes[idx];
  if (!node) {
    refreshAllCalculations();
    return;
  }
  ui.selectedNodeIdx = idx;
  refreshAllCalculations();
  showToast(`🟡 Caja de Registro ${node.id} seleccionada`);
}

export const cajasActions = {
  selectJunctionNode: ({ arg }) => selectJunctionNode(Number(arg)),
} satisfies ActionMap;
