/**
 * Ventana "Cajas de registro, nudos, capuchones y agujeros": pestañas dinámicas de las cajas del
 * proyecto, dibujo interactivo de la caja 4×4", listado de cables por agujero/tubería y tarjetas de
 * empalmes con indicación exacta de capuchón 3M Scotchlok Rojo (18–10 AWG) o Amarillo (18–12 AWG).
 */
import { byId, escHtml, setHtml, setText } from '../dom.ts';
import type { ActionMap } from '../events.ts';
import { selectConduitSegment } from '../plano2d/ductos.ts';
import { project, ui } from '../state.ts';
import { showToast } from '../toast.ts';
import { activeDetailedBox, activeDetailedBoxes, type BoxHolePort, type JunctionBoxDetail, type PortSide } from './datos.ts';
import { renderOctagonalBoxSVG, type BoxViewMode } from './dibujo.ts';

const view = { boxId: 'CR-1', mode: 'realistic' as BoxViewMode, animate: true, selectedPortId: 'hole-1' };

const TAB_ON =
  'px-3.5 py-2 rounded-xl border border-fuchsia-400 bg-fuchsia-600 text-white shadow-lg shadow-fuchsia-600/40 shrink-0 font-bold transition text-center leading-tight scale-105';
const TAB_OFF =
  'px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 shrink-0 font-bold transition text-center leading-tight';

const SIDE_NAMES_ES: Record<PortSide, string> = {
  top: 'Superior',
  bottom: 'Inferior',
  left: 'Izquierdo',
  right: 'Derecho',
  topLeft: 'Sup. Izquierdo',
  topRight: 'Sup. Derecho',
  bottomLeft: 'Inf. Izquierdo',
  bottomRight: 'Inf. Derecho',
};

function redraw(box: JunctionBoxDetail = activeDetailedBox(view.boxId)): void {
  renderOctagonalBoxSVG(box, view.mode, view.animate, view.selectedPortId);
}

export function openJunctionBoxModal(boxId?: string): void {
  const modal = byId('junction-boxes-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  renderBoxTabs();
  const target = boxId || project().junctionNodes[ui.selectedNodeIdx]?.id || 'CR-1';
  selectJunctionBoxTab(target);
}

export function closeJunctionBoxModal(): void {
  byId('junction-boxes-modal')?.classList.add('hidden');
}

/** Abre el detalle de la caja de registro actualmente seleccionada en el plano. */
export function openCurrentJunctionBoxModal(): void {
  const current = project().junctionNodes[ui.selectedNodeIdx] ?? project().junctionNodes[0];
  openJunctionBoxModal(current ? current.id : 'CR-1');
}

export function selectJunctionBoxTab(boxId: string): void {
  const boxes = activeDetailedBoxes();
  const box = activeDetailedBox(boxId);
  view.boxId = box.id;
  if (!box.holes?.some((h) => h.portId === view.selectedPortId)) {
    view.selectedPortId = box.holes?.[0]?.portId ?? 'hole-1';
  }

  // Sincronizar nodo seleccionado del plano si existe
  if (box.planNodeId) {
    const nIdx = project().junctionNodes.findIndex((n) => n.id === box.planNodeId);
    if (nIdx >= 0) ui.selectedNodeIdx = nIdx;
  }

  for (const b of boxes) {
    const btn = byId(`cr-tab-${b.id}`);
    if (!btn) continue;
    const on = b.id === box.id;
    btn.className = on ? TAB_ON : TAB_OFF;
    const sub = btn.querySelector('span');
    if (sub) sub.className = on ? 'text-[10px] font-normal text-fuchsia-100' : 'text-[10px] font-normal text-slate-400';
  }

  setText(
    'cr-modal-main-heading',
    `Ubicación de las ${boxes.length} Cajas de Registro (4×4"), Agujeros de Tubería y Capuchones`,
  );
  setText('cr-modal-box-title', box.title);
  setText('cr-modal-box-badge', box.badge);
  setText('cr-modal-location-desc', box.locationDesc.replace('📍 Ubicación y Función en Plano: ', ''));
  setText('cr-modal-splices-count', `${box.splices.length} Nudo(s) / Empalmes`);

  redraw(box);
  renderBoxHolesInspector(box);
  renderSpliceCards(box);
}

/** Selecciona uno de los agujeros / tuberías de la caja activa y lista sus cables exactos. */
export function selectJunctionBoxHole(portId: string): void {
  const box = activeDetailedBox(view.boxId);
  if (box.holes?.some((h) => h.portId === portId)) {
    view.selectedPortId = portId;
  }
  redraw(box);
  renderBoxHolesInspector(box);
}

/** Resalta la tubería seleccionada del agujero directamente en el plano 2D y la maqueta 3D. */
export function focusConduitFromBoxModal(segId: string): void {
  if (!segId) return;
  selectConduitSegment(segId);
  closeJunctionBoxModal();
  showToast(`🔍 Tramo ${segId} seleccionado y resaltado en Plano 2D y Maqueta 3D`);
}

function renderBoxHolesInspector(box: JunctionBoxDetail): void {
  const holes = box.holes ?? [];
  setText('cr-holes-count-badge', `${holes.length} Agujero${holes.length === 1 ? '' : 's'} con Tubería`);
  if (!holes.length) {
    setHtml('cr-holes-selector', '');
    setHtml('cr-selected-hole-wires', '<div class="text-slate-400 italic text-xs">Esta caja aún no tiene tuberías conectadas.</div>');
    return;
  }

  const activeHole: BoxHolePort = holes.find((h) => h.portId === view.selectedPortId) ?? holes[0]!;
  view.selectedPortId = activeHole.portId;

  const chipsHtml = holes
    .map((h) => {
      const on = h.portId === activeHole.portId;
      return `
      <button type="button" data-action="selectJunctionBoxHole" data-arg="${escHtml(h.portId)}"
        class="px-2.5 py-1.5 rounded-xl border text-left transition flex items-center gap-1.5 ${
          on
            ? 'bg-cyan-600/30 border-cyan-400 text-white shadow ring-1 ring-cyan-400/50'
            : 'bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-800 hover:border-slate-600'
        }">
        <span class="w-4 h-4 rounded-full ${on ? 'bg-cyan-400 text-slate-950' : 'bg-slate-800 text-amber-300'} font-black text-[9px] flex items-center justify-center shrink-0">${h.holeNumber}</span>
        <span class="font-bold truncate max-w-[175px]">${escHtml(h.dirBadge)}: ${escHtml(h.trade)}</span>
        <span class="mono text-[9px] px-1 py-0.5 rounded bg-slate-900 text-cyan-300 font-black">${h.totalWires}H</span>
      </button>`;
    })
    .join('');
  setHtml('cr-holes-selector', chipsHtml);

  const wireRows = activeHole.wires
    .map(
      (w) => `
      <div class="flex items-center justify-between bg-slate-900/90 px-2.5 py-1.5 rounded-lg border border-slate-800 gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <span class="w-3 h-3 rounded-full shrink-0 border border-slate-600" style="background:${w.colorHex}"></span>
          <div class="min-w-0">
            <div class="font-bold text-white mono text-[11px] truncate">${w.count}× #${escHtml(w.awg)} AWG (${escHtml(w.colorName)})</div>
            <div class="text-[10px] text-slate-400 truncate">${escHtml(w.roleLabel)} • ${escHtml(w.circuitLabel)}</div>
          </div>
        </div>
        <span class="mono text-[10px] font-black px-1.5 py-0.5 rounded ${
          w.awg === '10' || w.awg === '8' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'bg-slate-800 text-slate-200'
        } shrink-0">#${escHtml(w.awg)} AWG</span>
      </div>`,
    )
    .join('');

  const focusBtn = activeHole.segId
    ? `<button type="button" data-action="focusConduitFromBoxModal" data-arg="${escHtml(activeHole.segId)}" class="px-2 py-1 rounded-lg bg-cyan-600/25 hover:bg-cyan-600/45 border border-cyan-400/50 text-cyan-200 text-[10px] font-bold transition shrink-0">🔍 Ver tramo en 2D / 3D</button>`
    : '';

  setHtml(
    'cr-selected-hole-wires',
    `
    <div class="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-800">
      <div>
        <div class="text-xs font-black text-cyan-300">
          🕳️ Agujero ${activeHole.holeNumber} (${SIDE_NAMES_ES[activeHole.side]}) • ${escHtml(activeHole.label)}
        </div>
        <div class="text-[10px] text-slate-400 mono">
          Tubería Tecnoducto <b class="text-amber-300">${escHtml(activeHole.trade)}</b> • Largo: <b class="text-white">${activeHole.lengthM.toFixed(1)} m</b> • Total: <b class="text-emerald-300">${activeHole.totalWires} cable(s)</b>
        </div>
      </div>
      ${focusBtn}
    </div>
    <div class="space-y-1 max-h-44 overflow-y-auto custom-scroll pr-1 pt-1">
      ${wireRows || '<div class="text-slate-500 italic text-[10px]">0 cables en esta tubería</div>'}
    </div>`,
  );
}

/** Tarjetas de empalmes (columna derecha) con detalle exacto de capuchón 3M Scotchlok. */
function renderSpliceCards(box: JunctionBoxDetail): void {
  setHtml(
    'cr-modal-splices-list',
    box.splices
      .map((n) => {
        const capKind = n.capKind ?? (/rojo|#10|#8/i.test(n.name) ? 'red' : 'yellow');
        const capBadgeCls =
          capKind === 'pass'
            ? 'bg-emerald-950/90 text-emerald-300 border-emerald-500/50'
            : capKind === 'red'
              ? 'bg-rose-950/90 text-rose-200 border-rose-500/60'
              : 'bg-amber-950/90 text-amber-200 border-amber-500/60';
        const capIcon = capKind === 'pass' ? '➖' : capKind === 'red' ? '🔴' : '🟡';
        const capText = n.capLabel ?? (capKind === 'red' ? '1× Capuchón 3M Scotchlok Rojo (18–10 AWG)' : '1× Capuchón 3M Scotchlok Amarillo (18–12 AWG)');
        return `
        <div id="splice-card-${escHtml(n.id)}" class="bg-slate-900/90 hover:bg-slate-800/90 border border-slate-700/80 rounded-xl p-3 space-y-1.5 transition shadow">
            <div class="flex flex-wrap items-center justify-between gap-1.5">
                <span class="font-bold text-white text-xs flex items-center gap-2">
                    <span class="w-3 h-3 rounded-full shrink-0" style="background-color: ${n.color}; box-shadow: 0 0 8px ${n.color};"></span>
                    ${escHtml(n.name)}
                </span>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-1.5 pl-5">
                <span class="text-[10px] mono px-2 py-0.5 rounded-md border font-extrabold ${capBadgeCls}">
                    ${capIcon} ${escHtml(capText)}
                </span>
                ${n.capSkuHint ? `<span class="text-[9px] mono text-slate-400">${escHtml(n.capSkuHint)}</span>` : ''}
            </div>
            <p class="text-[11px] text-slate-300 leading-relaxed pl-5">${escHtml(n.desc)}</p>
        </div>`;
      })
      .join(''),
  );
}

/** Clic en un capuchón del dibujo: resalta su tarjeta. */
export function highlightSpliceCard(nudoId: string): void {
  const el = document.getElementById(`splice-card-${nudoId}`);
  if (!el) return;
  el.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  el.classList.add('border-fuchsia-400', 'bg-fuchsia-950/40');
  setTimeout(() => el.classList.remove('border-fuchsia-400', 'bg-fuchsia-950/40'), 1800);
}

export function setJunctionBoxViewMode(mode: BoxViewMode): void {
  view.mode = mode;
  for (const m of ['realistic', 'neon', 'nec'] as const) {
    const btn = byId(`btn-cr-view-${m}`);
    if (btn) {
      btn.className =
        m === mode
          ? 'px-2.5 py-1 rounded-lg font-bold bg-fuchsia-600 text-white transition shadow'
          : 'px-2.5 py-1 rounded-lg font-bold text-slate-400 hover:text-white transition';
    }
  }
  byId('cr-nec-box-panel')?.classList.toggle('hidden', mode !== 'nec');
  redraw();
}

export function toggleSpliceAnimation(active: boolean): void {
  view.animate = active;
  redraw();
}

/** Pestañas dinámicas de todas las cajas de registro del proyecto activo. */
export function renderBoxTabs(): void {
  const strip = byId('cr-tabs-strip');
  const boxes = activeDetailedBoxes();
  if (strip) {
    strip.innerHTML = boxes
      .map((b) => {
        const room = b.room.length > 15 ? b.room.substring(0, 13) + '..' : b.room;
        const head = b.planNodeId && b.planNodeId !== b.id ? `${b.planNodeId} (${b.id})` : b.id;
        return `<button type="button" data-action="selectJunctionBoxTab" data-arg="${escHtml(b.id)}" id="cr-tab-${escHtml(b.id)}" class="${b.id === view.boxId ? TAB_ON : TAB_OFF}">
          ${escHtml(head)}<br><span class="text-[10px] font-normal ${b.id === view.boxId ? 'text-fuchsia-100' : 'text-slate-400'}">${escHtml(room)}</span>
        </button>`;
      })
      .join('');
    return;
  }
  for (const b of boxes) {
    const btn = byId(`cr-tab-${b.id}`);
    if (!btn) continue;
    const room = b.room.length > 14 ? b.room.substring(0, 12) + '..' : b.room;
    btn.innerHTML = `${escHtml(b.id)}${b.planNodeId ? ` (${escHtml(b.planNodeId)})` : ''}<br><span class="text-[10px] font-normal text-slate-400">${escHtml(room)}</span>`;
  }
}

export const cajasDetalleActions = {
  openJunctionBoxModal: ({ arg }) => openJunctionBoxModal(arg || undefined),
  openCurrentJunctionBoxModal: () => openCurrentJunctionBoxModal(),
  closeJunctionBoxModal: () => closeJunctionBoxModal(),
  selectJunctionBoxTab: ({ arg }) => selectJunctionBoxTab(arg),
  selectJunctionBoxHole: ({ arg }) => selectJunctionBoxHole(arg),
  focusConduitFromBoxModal: ({ arg }) => focusConduitFromBoxModal(arg),
  highlightSpliceCard: ({ arg }) => highlightSpliceCard(arg),
  setJunctionBoxViewMode: ({ arg }) => setJunctionBoxViewMode(arg as BoxViewMode),
  toggleSpliceAnimation: ({ checked }) => toggleSpliceAnimation(checked),
} satisfies ActionMap;
