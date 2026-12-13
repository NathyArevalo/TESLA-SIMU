/**
 * Documentos para la obra (imprimir o guardar en PDF):
 *   - Directorio de circuitos para la puerta del tablero (NEC 408.4).
 *   - Hoja de obra por caja de registro: tuberías, conductores, empalmes y tamaño de caja.
 * Los cálculos están en src/core/obra (con pruebas en tests/obra.test.ts).
 */
import { installedConductors, type ConduitNetwork } from '../core/bom/network.ts';
import { PANEL_SPECS } from '../core/nec/tables.ts';
import { buildCircuitDirectory, type DirectoryCell } from '../core/obra/directorio.ts';
import {
  buildBoxWorkSheets,
  classifySpliceCap,
  type BoxWorkSheet,
  type ConductorLine,
  type SheetRun,
} from '../core/obra/hoja-cajas.ts';
import { calculateDetailedBOM } from './bom/materiales.ts';
import { escHtml, openPrintWindow, printButtonHtml } from './dom.ts';
import type { ActionMap } from './events.ts';
import { activeNetworkRules, currentSystem } from './nec.ts';
import { currentNetwork } from './plano2d/ductos.ts';
import { getQuote } from './presupuesto.ts';
import { activeProjectName } from './proyectos/lista.ts';
import { project } from './state.ts';
import { showToast } from './toast.ts';

const today = () => new Date().toLocaleDateString('es-SV');
const BASE_CSS = `
 body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:18px;font-size:11px}
 h1{font-size:17px;margin:0} h2{font-size:13px;margin:0}
 table{width:100%;border-collapse:collapse} th,td{border:1px solid #94a3b8;padding:4px 6px;vertical-align:top}
 th{background:#0f172a;color:#fff;text-align:left;font-size:10px}
 .muted{color:#475569} .mono{font-family:Consolas,monospace} .c{text-align:center} .r{text-align:right}
 .tag{display:inline-block;padding:0 4px;border-radius:3px;font-size:9px;font-weight:bold;margin-left:4px}
 .gfci{background:#fed7aa;color:#9a3412} .v240{background:#fecdd3;color:#9f1239} .ok{color:#047857} .warn{color:#b91c1c;font-weight:bold}
 @media print{.no-print{display:none} body{margin:8mm}}`;

// ------------------------------------------------------------------ directorio del tablero
/** Celdas de un espacio: número, descripción y breaker (del lado derecho van en espejo, como en el tablero). */
function directoryCellHtml(cell: DirectoryCell, side: 'left' | 'right'): string {
  const num = `<td class="c mono" style="width:26px;font-weight:900;background:#e2e8f0">${cell.space}</td>`;
  let desc: string;
  let breaker = '<td></td>';
  if (cell.kind === 'spare') {
    desc = '<td class="muted" style="font-style:italic">Reserva (espacio libre)</td>';
  } else if (cell.kind === 'continuation') {
    desc = `<td class="muted">↑ ${escHtml(cell.description)}</td>`;
  } else {
    const tags = cell.tags.map((t) => `<span class="tag ${t === 'GFCI' ? 'gfci' : 'v240'}">${escHtml(t)}</span>`).join('');
    const detail = [cell.where, cell.outlets ? `${cell.outlets} salida(s)` : '', cell.conductor ? `cable ${cell.conductor}` : ''].filter(Boolean).join(' • ');
    desc = `<td><b>${escHtml(cell.circuitId)}</b> ${escHtml(cell.description)}${tags}<div class="muted" style="font-size:9px">${escHtml(detail)}</div></td>`;
    breaker = `<td class="c mono" style="white-space:nowrap;font-weight:bold">${escHtml(cell.breaker)}</td>`;
  }
  return (side === 'left' ? [num, desc, breaker] : [breaker, desc, num]).join('');
}

/** Directorio para la puerta del tablero. Devuelve el HTML (lo abre listo para imprimir). */
export function printCircuitDirectory(): string {
  const bom = calculateDetailedBOM();
  const spec = PANEL_SPECS[bom.panelKey];
  const rules = activeNetworkRules();
  const dir = buildCircuitDirectory({
    rows: bom.schedule.rows,
    panelSpaces: spec?.spaces ?? 12,
    boxes: project().junctionNodes,
    conductorLabel: (c, eng) => installedConductors(c, eng, rules).label,
  });
  const f = bom.feeder;
  const sys = currentSystem();
  const main = bom.hasMainBreaker ? `${sys.phases === 3 ? '3P' : '2P'} × ${bom.effectiveMainBreaker} A` : 'Zapatas directas (Sin dado Main)';
  const q = getQuote();
  const rows = dir.rows.map((r) => `<tr>${directoryCellHtml(r.left, 'left')}${directoryCellHtml(r.right, 'right')}</tr>`).join('');
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Directorio de circuitos — ${escHtml(activeProjectName())}</title>
<style>${BASE_CSS}
 .sheet{max-width:190mm;border:2px dashed #64748b;padding:10px} .head{display:flex;justify-content:space-between;gap:10px;border-bottom:3px solid #f59e0b;padding-bottom:6px;margin-bottom:8px}
</style></head><body>
${printButtonHtml('🖨️ Imprimir directorio (recortar por la línea y pegar en la puerta del tablero)')}
<div class="sheet">
  <div class="head">
    <div><h1>DIRECTORIO DE CIRCUITOS</h1><div class="muted">${escHtml(activeProjectName())}</div></div>
    <div class="r" style="font-size:10px">
      <div><b>Tablero:</b> ${escHtml(spec?.name ?? bom.panelKey)}${bom.panelUpgraded ? ' (ampliado por espacios)' : ''}</div>
      <div><b>Sistema:</b> ${escHtml(sys.label)}</div>
      <div><b>Principal:</b> ${main} • <b>Acometida:</b> #${escHtml(f.feederAwg)} AWG + tierra #${escHtml(f.gndAwg)} en ${escHtml(f.conduitSize)}</div>
    </div>
  </div>
  <table>
    <tr><th class="c">Esp.</th><th>Circuito — para qué es y dónde está</th><th class="c">Breaker</th><th class="c">Breaker</th><th>Circuito — para qué es y dónde está</th><th class="c">Esp.</th></tr>
    ${rows}
  </table>
  <div class="muted" style="margin-top:6px;font-size:9px">
    ${dir.circuits} circuitos • ${dir.spares} espacios de reserva • Elaboró: ${escHtml(q.companyName || '________________')} • Fecha: ${today()}<br>
    NEC 408.4(A): cada circuito identificado con su uso; actualiza este directorio si se modifica la instalación.
  </div>
</div>
</body></html>`;
  openPrintWindow(html, 'width=1000,height=800');
  showToast('🏷️ Directorio del tablero listo: imprímelo y pégalo en la puerta del tablero');
  return html;
}

// ------------------------------------------------------------------ hoja de obra por caja
const ROLE_NAMES: Record<string, string> = { phase: 'fase', neutral: 'neutro', ground: 'tierra', return: 'retorno', traveler: 'viajero' };

/** "C-4 #10: fase rojo + neutro blanco · tierra #10 verde" — por circuito, para marcar los conductores en obra. */
function conductorsText(lines: readonly ConductorLine[]): string {
  const name = (l: ConductorLine) => {
    const what = l.role === 'phase' ? `fase ${l.color}` : ROLE_NAMES[l.role] === l.color ? l.color : `${ROLE_NAMES[l.role]} ${l.color}`;
    return l.count > 1 ? `${l.count}× ${what}` : what;
  };
  const groups = new Map<string, ConductorLine[]>();
  for (const l of lines) {
    const key = l.circuitId ?? (l.role === 'ground' ? '' : '·');
    groups.set(key, [...(groups.get(key) ?? []), l]);
  }
  return [...groups.entries()]
    .map(([cid, ls]) => {
      const awgs = [...new Set(ls.map((l) => l.awg))];
      if (cid === '') return ls.map((l) => `tierra #${l.awg}${l.count > 1 ? ` ×${l.count}` : ''}`).join(' + ');
      const head = cid === '·' ? '' : `${cid} `;
      return awgs.length === 1
        ? `${head}#${awgs[0]}: ${ls.map(name).join(' + ')}`
        : `${head}${ls.map((l) => `#${l.awg} ${name(l)}`).join(' + ')}`;
    })
    .join(' · ');
}

const runRow = (kind: string, run: SheetRun) =>
  `<tr><td>${kind}</td><td>${escHtml(run.label)}</td><td class="c mono">${escHtml(run.trade)}</td><td class="r mono">${run.lengthM.toFixed(1)} m</td><td class="mono" style="font-size:10px">${escHtml(conductorsText(run.conductors))}</td></tr>`;

function boxSheetHtml(s: BoxWorkSheet): string {
  const runs = [
    s.incoming ? runRow('⬅ Llega de', s.incoming) : '',
    ...s.outgoing.map((r) => runRow('➡ Sigue a', r)),
    ...s.drops.map((d) => runRow('⬇ Bajada', { ...d, label: `${d.label} — ${d.device}` })),
    ...s.switches.map((w) => runRow('⬇ Apagador', { ...w, label: `${w.switchLabel}${w.circuitId ? ` (${w.circuitId})` : ''}` })),
  ].join('');
  const circuits = s.circuits
    .map((c) => {
      const what = c.passThrough ? 'solo pasa' : `${c.taps} salida(s) aquí`;
      const next = c.continuesTo.length ? ` → sigue a ${c.continuesTo.join(', ')}` : '';
      return `<li><b>${escHtml(c.id)}</b> ${escHtml(c.name)}: ${what}${escHtml(next)}</li>`;
    })
    .join('');
  const splices = s.splices
    .map((x) => {
      const cap = classifySpliceCap(x);
      const capHtml =
        cap.kind === 'pass'
          ? '<span class="ok">corrido</span>'
          : `<b>${escHtml(cap.shortLabel)}</b>`;
      return `<tr><td><b>${escHtml(x.circuitId ?? 'Todos')}</b></td><td>${escHtml(x.role)}${x.role === 'fase' || x.role === 'neutro' || x.role === 'tierra' ? ` (${escHtml(x.color)})` : ''}</td><td class="mono">${escHtml(x.detail)}</td><td class="c">${capHtml}</td></tr>`;
    })
    .join('');
  const boxClass = s.box.overfull ? 'warn' : '';
  return `
<div class="box">
  <div class="bhead">
    <h2>Caja ${escHtml(s.id)} — ${escHtml(s.room)}</h2>
    <div class="${boxClass}">${escHtml(s.box.label)} • ${s.box.usedIn3.toFixed(1)} de ${s.box.capacityIn3} in³${s.box.overfull ? ' ⚠️ NO CABE' : ''}</div>
  </div>
  <div class="muted" style="margin:3px 0">Se alimenta de: <b>${escHtml(s.from)}</b> • Va en losa (cielo)</div>
  <table><tr><th>Tubería</th><th>Hacia / desde</th><th class="c">Tubo</th><th class="r">Largo</th><th>Conductores</th></tr>${runs || '<tr><td colspan="5" class="muted">Sin tuberías dibujadas</td></tr>'}</table>
  <div style="margin-top:4px"><b>Circuitos en esta caja:</b><ul style="margin:2px 0 0 16px;padding:0">${circuits || '<li class="muted">Ninguno</li>'}</ul></div>
  ${splices ? `<table style="margin-top:4px"><tr><th>Circuito</th><th>Empalme</th><th>Conductores que se unen</th><th class="c">Conectores</th></tr>${splices}<tr><td colspan="3" class="r"><b>Conectores para esta caja</b></td><td class="c"><b>${s.connectors}</b></td></tr></table>` : '<div class="muted" style="margin-top:4px">Sin empalmes: los conductores pasan corridos.</div>'}
  ${s.notes.length ? `<div style="margin-top:4px;font-size:10px">${s.notes.map((n) => `<div>${escHtml(n)}</div>`).join('')}</div>` : ''}
  <div class="check">☐ Caja fijada y a nivel &nbsp; ☐ Tubos con conector y contratuerca &nbsp; ☐ Conductores pasados y marcados por circuito &nbsp; ☐ Empalmes hechos y probados &nbsp; ☐ Tierra unida &nbsp; ☐ Tapa colocada</div>
</div>`;
}

/** Hoja de obra de todas las cajas de registro. Devuelve el HTML (lo abre listo para imprimir). */
export function printBoxWorkSheets(network: ConduitNetwork = currentNetwork()): string | null {
  const s = project();
  if (!s.junctionNodes.length) {
    showToast('ℹ️ El plano no tiene cajas de registro: colócalas en el Paso 3 o usa 🪄 Sugerir ductos.');
    return null;
  }
  const sheets = buildBoxWorkSheets({ network, nodes: s.junctionNodes, circuits: s.circuits });
  const totalConnectors = sheets.reduce((a, x) => a + x.connectors, 0);
  const square = sheets.filter((x) => x.box.type === 'square').length;
  const summary = sheets
    .map((x) => `<tr><td><b>${escHtml(x.id)}</b></td><td>${escHtml(x.room)}</td><td>${escHtml(x.box.label)}${x.box.overfull ? ' <span class="warn">⚠️</span>' : ''}</td><td class="c">${x.drops.length + x.switches.length}</td><td class="c">${x.connectors}</td></tr>`)
    .join('');
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Hoja de obra por caja — ${escHtml(activeProjectName())}</title>
<style>${BASE_CSS}
 .box{border:1px solid #334155;border-radius:6px;padding:8px;margin:10px 0;page-break-inside:avoid}
 .bhead{display:flex;justify-content:space-between;align-items:baseline;gap:8px;border-bottom:2px solid #f59e0b;padding-bottom:3px}
 .check{margin-top:6px;font-size:10px;border-top:1px dashed #94a3b8;padding-top:4px}
</style></head><body>
${printButtonHtml('🖨️ Imprimir hoja de obra')}
<h1>HOJA DE OBRA POR CAJA DE REGISTRO</h1>
<div class="muted">${escHtml(activeProjectName())} • ${today()} • Cielo a ${(s.planConfig.wallHeightM || 2.8).toFixed(2)} m</div>
<p style="margin:6px 0;font-size:10px">Colores: <b>fase</b> negro / rojo · <b>neutro</b> blanco · <b>tierra</b> verde · <b>retorno</b> y <b>viajeros</b> del apagador (otro color, nunca blanco ni verde).
Los largos son de plano, sin el margen de desperdicio. Verifica en obra antes de cortar.</p>
<table><tr><th>Caja</th><th>Cuarto</th><th>Tipo de caja (NEC 314.16)</th><th class="c">Bajadas</th><th class="c">Conectores</th></tr>${summary}
<tr><td colspan="4" class="r"><b>Total de conectores (sin reserva)</b></td><td class="c"><b>${totalConnectors}</b></td></tr></table>
${square ? `<p class="muted">${square} caja(s) deben ser cuadradas 4×4" por la cantidad de conductores.</p>` : ''}
${sheets.map(boxSheetHtml).join('')}
</body></html>`;
  openPrintWindow(html, 'width=1000,height=800');
  showToast(`🧰 Hoja de obra lista: ${sheets.length} cajas, ${totalConnectors} conectores`);
  return html;
}

export const obraActions = {
  printCircuitDirectory: () => printCircuitDirectory(),
  printBoxWorkSheets: () => printBoxWorkSheets(),
} satisfies ActionMap;
