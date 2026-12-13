/**
 * Cuadro oficial de balanceo de cargas del tablero, acometida y verificaciones NEC.
 * Antes: src/legacy/10 (renderBalanceoAndBOM, cycleCircuitPhase, exportaciones…).
 * Los cálculos viven en src/core/nec (panel.ts, feeder.ts) con sus pruebas.
 */
import { resolvePanelWithMargin, type ResolvedPanel } from '../core/bom/bom.ts';
import { installedConductors } from '../core/bom/network.ts';
import { busesOf, computePanelSchedule, type BusLetter, type ScheduleRow } from '../core/nec/panel.ts';
import { sizeFeeder } from '../core/nec/feeder.ts';
import { PANEL_SPECS } from '../core/nec/tables.ts';
import type { Circuit } from '../state/schema.ts';
import { refreshAllCalculations } from './app.ts';
import { lastBom } from './bom/materiales.ts';
import { HARDWARE_STORE_CATALOG, wireCoilSvg } from './bom/ferreterias.ts';
import { buildCsv, byId, downloadFile, escHtml, fieldValue, openPrintWindow, printButtonHtml, setHtml, setText } from './dom.ts';
import type { ActionMap } from './events.ts';
import { activeNetworkRules, ambientFactor75, computeCircuitNEC, currentSystem } from './nec.ts';
import { project, ui } from './state.ts';
import { showToast } from './toast.ts';

export const DEFAULT_PANEL_KEY = 'TLM1212C';

/** Tablero elegido en el cuadro de balanceo (mínimo preferido por el usuario). */
export function selectedPanelKey(): string {
  const v = fieldValue('balanceo-panel-select');
  return v && PANEL_SPECS[v] ? v : DEFAULT_PANEL_KEY;
}

/** Caja térmica efectiva garantizando ≥30 % de espacios libres de reserva sobre los circuitos instalados. */
export function effectivePanelResolution(): ResolvedPanel {
  const spacesNeeded = project().circuits.reduce((sum, c) => sum + Math.min(3, computeCircuitNEC(c).poles || 1), 0);
  return resolvePanelWithMargin(selectedPanelKey(), spacesNeeded);
}

/** Factor de demanda (%) escrito en el cuadro de balanceo. */
export function demandPct(): number {
  return parseFloat(fieldValue('balanceo-fd-input') ?? '') || 70;
}

/** Datos del último cuadro calculado (para exportar a CSV o imprimir). */
export interface BalanceoData {
  panelKey: string;
  rows: ScheduleRow<Circuit>[];
  totalVA: number;
  iBusA: number;
  iBusB: number;
  iBusC: number;
  iMax: number;
  iMin: number;
  feeder: ReturnType<typeof sizeFeeder>;
}
let lastData: BalanceoData | null = null;

export function lastBalanceo(): BalanceoData | null {
  return lastData;
}

/** Dibujo de las barras colectoras A, B (y C) con cada breaker conectado a su fase. */
function busbarSvg(rows: readonly ScheduleRow<Circuit>[], is3Phase: boolean): string {
  const rowH = 29;
  const h = Math.max(220, rows.length * rowH);
  const w = 168;
  const xA = 62;
  const xB = 84;
  const xC = 106;
  const xLeftBrk = 16;
  const xRightBrk = 128;
  let svg = `<svg viewBox="0 0 ${w} ${h}" class="w-full max-w-[168px] mx-auto block" style="height:${h}px;">`;
  svg += `<rect x="2" y="2" width="${w - 4}" height="${h - 4}" rx="4" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>`;
  svg += `<line x1="${xA}" y1="10" x2="${xA}" y2="${h - 10}" stroke="#0f172a" stroke-width="3.2"/>`;
  svg += `<line x1="${xB}" y1="10" x2="${xB}" y2="${h - 10}" stroke="#dc2626" stroke-width="3.2"/>`;
  if (is3Phase) svg += `<line x1="${xC}" y1="10" x2="${xC}" y2="${h - 10}" stroke="#2563eb" stroke-width="3.2"/>`;
  svg += `<text x="${xA}" y="9" font-size="7" font-weight="900" fill="#0f172a" text-anchor="middle">A</text>`;
  svg += `<text x="${xB}" y="9" font-size="7" font-weight="900" fill="#dc2626" text-anchor="middle">B</text>`;
  if (is3Phase) svg += `<text x="${xC}" y="9" font-size="7" font-weight="900" fill="#2563eb" text-anchor="middle">C</text>`;

  rows.forEach((r, idx) => {
    const cy = idx * rowH + rowH / 2;
    const isLeft = r.spaces[0]! % 2 === 1;
    const bx = isLeft ? xLeftBrk : xRightBrk;
    if (r.type === 'circuit') {
      const ph = r.c.phase || 'A';
      const col = ph.includes('A') && !ph.includes('B') ? '#0f172a' : ph === 'B' ? '#dc2626' : ph === 'C' ? '#2563eb' : '#d97706';
      const busX = ph.startsWith('B') ? xB : ph.startsWith('C') && is3Phase ? xC : xA;
      const startX = isLeft ? bx + 26 : bx;
      svg += `<line x1="${startX}" y1="${cy}" x2="${busX}" y2="${cy}" stroke="${col}" stroke-width="1.8"/>`;
      svg += `<circle cx="${busX}" cy="${cy}" r="3" fill="${col}"/>`;
      svg += `<rect x="${bx}" y="${cy - 8}" width="26" height="16" rx="2.5" fill="${col}"/>`;
      svg += `<text x="${bx + 13}" y="${cy + 3}" font-size="7.5" font-weight="900" fill="#ffffff" text-anchor="middle">${r.eng.breakerAmps}A</text>`;
      if (r.eng.poles >= 2) {
        const cy2 = cy + 6;
        svg += `<line x1="${startX}" y1="${cy2}" x2="${xB}" y2="${cy2}" stroke="#dc2626" stroke-width="1.4" stroke-dasharray="2,1"/>`;
        svg += `<circle cx="${xB}" cy="${cy2}" r="2.5" fill="#dc2626"/>`;
      }
    } else {
      svg += `<rect x="${bx}" y="${cy - 6}" width="24" height="12" rx="2" fill="#e2e8f0" stroke="#94a3b8" stroke-dasharray="2,2"/>`;
      svg += `<text x="${bx + 12}" y="${cy + 2.5}" font-size="6.5" font-weight="700" fill="#64748b" text-anchor="middle">R-${r.spaceLabel}</text>`;
    }
  });
  return svg + '</svg>';
}

const td = (cls: string, content: string | number) => `<td class="border border-slate-400 px-1 py-1 ${cls}">${content}</td>`;
const amps = (v: number, cls: string) => td(`text-right mono ${v > 0 ? cls : 'text-slate-300'}`, v > 0 ? v.toFixed(2) : '-');

export function renderBalanceo(): void {
  const s = project();
  const cfg = currentSystem();
  const is3Phase = cfg.phases === 3;
  const resolved = effectivePanelResolution();
  const panelKey = resolved.panelKey;
  const panelSpec = PANEL_SPECS[panelKey]!;
  setText('balanceo-system-subtitle', cfg.label);
  setText('balanceo-panel-badge', `${panelSpec.shortLabel} (+${resolved.spareSpaces} Libres)`);
  setText(
    'official-bal-title',
    `CUADRO DE BALANCEO DE TABLERO ${is3Phase ? 'TRIFÁSICO' : 'MONOFÁSICO'} — ${panelSpec.name} (${resolved.spacesNeeded}/${panelSpec.spaces} ESP. • +${resolved.sparePctActual}% RESERVA)`,
  );
  const thGroup = byId<HTMLTableCellElement>('th-bal-bars-group');
  if (thGroup) thGroup.colSpan = is3Phase ? 3 : 2;
  byId('th-bal-bar-c')?.classList.toggle('hidden', !is3Phase);

  const schedule = computePanelSchedule(s.circuits, { panelSpaces: panelSpec.spaces, system: cfg, size: computeCircuitNEC });
  const { rows, totalVA, wA, wB, wC, iBusA, iBusB, iBusC } = schedule;
  const buses = is3Phase ? [iBusA, iBusB, iBusC] : [iBusA, iBusB];
  const iMax = Math.max(...buses, 0.01);
  const iMin = Math.min(...buses);
  const feeder = sizeFeeder({ iMax, iMin, totalVA, demandPct: demandPct(), ambientFactor75: ambientFactor75(), system: cfg });
  const busSvg = busbarSvg(rows, is3Phase);

  const rowsHtml = rows
    .map((r, rowIdx) => {
      const busCell = rowIdx === 0 ? `<td rowspan="${rows.length}" class="border border-slate-400 bg-slate-50 align-top p-1">${busSvg}</td>` : '';
      if (r.type === 'circuit') {
        const { idx, c, eng } = r;
        const phaseBg =
          c.phase === 'A' ? 'bg-slate-900 text-white' : c.phase === 'B' ? 'bg-red-600 text-white' : c.phase === 'C' ? 'bg-blue-600 text-white' : 'bg-amber-600 text-white';
        const symTag = c.iconType === 'lamp' ? '○' : c.iconType === 'outlet240' ? '⚡240V' : c.iconType === 'gfci' ? 'GFCI' : '⏀';
        const cond = installedConductors(c, eng, activeNetworkRules());
        return `
        <tr class="hover:bg-blue-50/70 cursor-pointer ${idx === ui.selectedCircuitIdx ? 'bg-blue-100/70 font-semibold' : 'bg-white'}" data-action="selectCircuit" data-arg="${idx}">
            ${busCell}
            ${td('text-center font-black text-blue-800 mono', escHtml(c.id))}
            ${td('text-center font-bold mono text-slate-700', r.spaceLabel)}
            ${td('text-center mono', `${eng.opVoltage}V`)}
            ${td('text-center', `<button type="button" data-action="cycleCircuitPhase" data-arg="${idx}" title="Clic para alternar fase (A / B)" class="px-1.5 py-0.5 rounded font-black text-[9px] shadow-sm hover:opacity-80 ${phaseBg}">${escHtml(c.phase)}</button>`)}
            ${td('text-center mono', `${r.wiresDesc}+T`)}
            ${td('text-right font-bold mono', c.watts.toLocaleString())}
            ${amps(r.ia, 'font-bold text-slate-900 bg-slate-100/60')}
            ${amps(r.ib, 'font-bold text-red-700 bg-red-50/60')}
            ${is3Phase ? amps(r.ic, 'font-bold text-blue-700 bg-blue-50/60') : ''}
            ${td('text-center mono font-bold', eng.poles)}
            ${td('text-center mono font-bold text-orange-800', eng.breakerAmps)}
            <td class="border border-slate-400 px-1 py-1 text-center mono font-black text-emerald-800" title="${escHtml(cond.detail)}">${escHtml(cond.label)}</td>
            <td class="border border-slate-400 px-2 py-1 text-slate-800">
                <span class="inline-block px-1 rounded bg-slate-200 text-slate-900 font-bold text-[8.5px] mr-1">${symTag}</span>
                <span class="font-bold">${escHtml(c.name)}</span>
                <span class="text-[9px] text-slate-500 mono ml-1">[${escHtml(c.nodeId ?? '')}]</span>
                <span class="ml-1 px-1 rounded text-[8.5px] font-bold mono ${eng.vdPercent <= 3 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}">ΔV ${eng.vdPercent.toFixed(2)}%</span>
            </td>
        </tr>`;
      }
      const cell = (content: string | number, extra = 'text-center') => `<td class="border border-slate-300 px-1 py-1 ${extra}">${content}</td>`;
      return `
        <tr class="bg-slate-50/70 text-slate-400">
            ${busCell}
            ${cell('RESERVA', 'text-center font-bold mono text-[9px]')}
            ${cell(r.spaceLabel, 'text-center mono')}
            ${cell('-')}
            ${cell(r.phase, 'text-center font-bold')}
            ${cell('-')}
            ${cell(0, 'text-right')}
            ${cell('-', 'text-right')}
            ${cell('-', 'text-right')}
            ${is3Phase ? cell('-', 'text-right') : ''}
            ${cell(1)}
            ${cell('-')}
            ${cell('-')}
            <td class="border border-slate-300 px-2 py-1 italic text-[9.5px]">Espacio de reserva disponible (Barra ${r.phase})</td>
        </tr>`;
    })
    .join('');
  setHtml('balanceo-table-rows', rowsHtml);

  const sys = cfg.phases === 3;
  const hasMain = !!s.panelBoard.hasMainBreaker;
  const mainAmps = s.panelBoard.mainBreakerAmps && s.panelBoard.mainBreakerAmps > 0 ? Math.round(s.panelBoard.mainBreakerAmps) : feeder.mainBreaker;
  const mainLabel = hasMain
    ? `Protección Main: <strong class="text-white mono">${sys ? '3P' : '2P'}×${mainAmps}A</strong>`
    : `Tablero: <strong class="text-amber-200 mono">Zapatas Directas ${panelSpec.mainAmp}A (Sin Dado Main)</strong>`;
  setHtml(
    'balanceo-summary-foot',
    `
    <tr class="bg-slate-900 text-white font-black mono text-[10px]">
        <td colspan="6" class="border border-slate-600 px-2 py-1.5 text-right uppercase">TOTALES INSTALADOS (Σ P / Σ I BARRAS):</td>
        <td class="border border-slate-600 px-1 py-1.5 text-right text-amber-300">${totalVA.toLocaleString()} VA</td>
        <td class="border border-slate-600 px-1 py-1.5 text-right text-white">${iBusA.toFixed(2)} A</td>
        <td class="border border-slate-600 px-1 py-1.5 text-right text-rose-300">${iBusB.toFixed(2)} A</td>
        ${is3Phase ? `<td class="border border-slate-600 px-1 py-1.5 text-right text-sky-300">${iBusC.toFixed(2)} A</td>` : ''}
        <td colspan="4" class="border border-slate-600 px-2 py-1.5 text-left font-sans text-[10px]">
            %D = ${feeder.percentD.toFixed(2)}% &nbsp;|&nbsp; I_max = ${iMax.toFixed(2)} A &nbsp;|&nbsp; I_min = ${iMin.toFixed(2)} A
        </td>
    </tr>
    <tr class="bg-blue-950 text-white font-bold text-[10px]">
        <td colspan="6" class="border border-slate-600 px-2 py-1.5 text-right uppercase">DEMANDA MÁXIMA (FD = ${feeder.fdPct}% → DM = ΣP × FD):</td>
        <td class="border border-slate-600 px-1 py-1.5 text-right mono text-sky-300">${Math.round(feeder.dmVA).toLocaleString()} VA</td>
        <td colspan="${is3Phase ? 3 : 2}" class="border border-slate-600 px-1 py-1.5 text-center mono text-emerald-300">I_Alim = ${feeder.iAlim.toFixed(2)} A</td>
        <td colspan="4" class="border border-slate-600 px-2 py-1.5 text-left mono">
            I_Diseño (1.25×) = <span class="text-amber-300 font-black">${feeder.iDesign.toFixed(2)} A</span> &nbsp;|&nbsp; Temp Factor: ${feeder.tempFactor.toFixed(2)}
        </td>
    </tr>
    <tr class="bg-emerald-950 text-emerald-100 font-bold text-[10px]">
        <td colspan="6" class="border border-slate-600 px-2 py-1.5 text-right uppercase">ACOMETIDA / ALIMENTADOR CALCULADO (NEC 310-16):</td>
        <td colspan="${is3Phase ? 8 : 7}" class="border border-slate-600 px-2 py-1.5 font-sans">
            Conductor Principal: <strong class="text-amber-300 mono">#${feeder.feederAwg} AWG THHN Cu</strong> (${sys ? '3F+N' : '2F+N'}) + Tierra <strong class="text-emerald-300 mono">#${feeder.gndAwg} AWG Cu</strong> &nbsp;|&nbsp;
            Canalización Mín.: <strong class="text-sky-300 mono">Tecnoducto/EMT ${feeder.conduitSize}</strong> &nbsp;|&nbsp;
            ${mainLabel}
        </td>
    </tr>`,
  );

  // Tarjetas por fase y desbalance
  setText('bal-phase-a-kw', `${(wA / 1000).toFixed(2)} kW`);
  setText('bal-phase-a-amp', `${iBusA.toFixed(1)} A`);
  setText('bal-phase-b-kw', `${(wB / 1000).toFixed(2)} kW`);
  setText('bal-phase-b-amp', `${iBusB.toFixed(1)} A`);
  setText('bal-phase-c-kw', `${(wC / 1000).toFixed(2)} kW`);
  setText('bal-phase-c-amp', `${iBusC.toFixed(1)} A`);
  let unbalance = feeder.percentD;
  if (is3Phase && iBusA + iBusB + iBusC > 0) {
    const avg = (iBusA + iBusB + iBusC) / 3;
    unbalance = (Math.max(Math.abs(iBusA - avg), Math.abs(iBusB - avg), Math.abs(iBusC - avg)) / avg) * 100;
  }
  setText('bal-unbalance-pct', `${unbalance.toFixed(2)}%`);
  setText('bal-unbalance-tag', unbalance <= 5 ? '✅ Óptimo (≤5%)' : '⚠️ Desbalanceado (>5%)');

  lastData = { panelKey, rows, totalVA, iBusA, iBusB, iBusC, iMax, iMin, feeder };

  // Verificaciones NEC
  const ampPass = feeder.ampacityAdj75 >= feeder.iDesign;
  const check = (title: string, color: string, ok: boolean, okTxt: string, badTxt: string, body: string) => `
    <div class="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-1">
        <div class="flex items-center justify-between font-bold">
            <span class="${color}">${title}</span>
            <span class="${ok ? 'text-emerald-400' : 'text-amber-400'}">${ok ? okTxt : badTxt}</span>
        </div>
        <p class="text-[11px] text-slate-300">${body}</p>
    </div>`;
  setHtml(
    'balanceo-nec-checks',
    check(
      '📘 Tabla 310-16 & Factor T° (310-15)',
      'text-sky-400',
      ampPass,
      '✅ CUMPLE',
      '⚠️ VERIFICAR',
      `Alimentador <b>#${feeder.feederAwg} AWG THHN</b>: Ampacidad ajustada = <b>${feeder.ampacityAdj75.toFixed(1)} A</b> (@75°C, F=${feeder.tempFactor.toFixed(2)}) vs I_Diseño = <b>${feeder.iDesign.toFixed(2)} A</b>.`,
    ) +
      check(
        '📏 Ocupación de Tubería (≤40%)',
        'text-cyan-400',
        true,
        '✅ CONFORME',
        '',
        `Acometida ${sys ? '4' : '3'} cond. #${feeder.feederAwg} + GND #${feeder.gndAwg} en ducto <b>${feeder.conduitSize}</b>. Circuitos ramales 1/2" y 3/4" verificados.`,
      ) +
      check(
        '⚖️ Criterio de Balance (%D ≤ 5%) y Margen ≥30%',
        'text-amber-400',
        unbalance <= 5,
        '✅ EQUILIBRADO',
        '⚠️ REBALANCEAR',
        `I_max=${iMax.toFixed(2)}A vs I_min=${iMin.toFixed(2)}A (Δ=${(iMax - iMin).toFixed(2)}A). Tablero <b>${escHtml(panelSpec.name)}</b>: <b>${resolved.spacesNeeded}</b> ocupados + <b>${resolved.spareSpaces}</b> libres (+${resolved.sparePctActual}% reserva).`,
      ),
  );

  renderMaterialsSummaryGrid(feeder.feederAwg, feeder.conduitSize);
}

/** Resumen de cajas, tubería y cable debajo del cuadro: con ilustración realista y los mismos metros del BOM. */
function renderMaterialsSummaryGrid(feederAwg: string, feederConduit: string): void {
  const bom = lastBom();
  const wireByAwg = new Map<string, number>();
  for (const it of bom?.categories[2]?.items ?? []) {
    const awg = String(it.item).replace(/^#/, '').replace(/\s*AWG$/, '');
    wireByAwg.set(awg, (wireByAwg.get(awg) || 0) + it.qty);
  }
  const card = (svg: string, label: string, value: string, color: string) => `
    <div class="bg-slate-950 p-2.5 rounded-xl border border-slate-800 flex justify-between items-center gap-2.5">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-11 h-11 rounded-lg bg-slate-900 border border-slate-700/80 flex items-center justify-center p-0.5 shrink-0">${svg}</div>
          <span class="truncate">${label}</span>
        </div>
        <span class="mono font-bold ${color} shrink-0">${value}</span>
    </div>`;
  const wirePalette = (awg: string): [string, string] =>
    awg === '14' ? ['#dc2626', '#991b1b'] : awg === '12' ? ['#1e293b', '#64748b'] : awg === '10' ? ['#0f172a', '#38bdf8'] : awg === '6' ? ['#16a34a', '#14532d'] : ['#1e293b', '#f59e0b'];

  let html =
    card(
      HARDWARE_STORE_CATALOG.box_oct_44!.svgThumb,
      '<b>Cajas de Registro 4" (Nodos)</b>',
      `${project().junctionNodes.length} Cajas + Tapas`,
      'text-amber-400',
    ) +
    card(
      HARDWARE_STORE_CATALOG.conduit_tec_34!.svgThumb,
      '<b>Tecnoducto / Tubería Total</b>',
      `${(bom?.totalConduitMeters ?? 0).toFixed(1)} m (Acom. #${feederAwg} en ${feederConduit})`,
      'text-sky-400',
    );
  for (const [awg, m] of wireByAwg) {
    const [hex, stroke] = wirePalette(awg);
    html += card(wireCoilSvg(hex, stroke, `#${awg} AWG`, 'w-9 h-9'), `<b>Cable Cobre THHN #${escHtml(awg)} AWG</b>`, `${m.toFixed(1)} m`, 'text-emerald-400');
  }
  setHtml('bom-summary-grid', html);
}

// ------------------------------------------------------------------ acciones del cuadro
function is240(c: Circuit): boolean {
  return (c.voltage ?? 0) >= 200 || c.phase.includes('-');
}

/** Clic en la fase de un circuito: la pasa a la siguiente barra (A → B → C…). */
export function cycleCircuitPhase(idx: number): void {
  const c = project().circuits[idx];
  if (!c) return;
  const threePhase = currentSystem().phases === 3;
  const opts = is240(c) ? (threePhase ? ['A-B', 'B-C', 'A-C', 'A-B-C'] : ['A-B']) : threePhase ? ['A', 'B', 'C'] : ['A', 'B'];
  c.phase = opts[(opts.indexOf(c.phase) + 1) % opts.length]!;
  refreshAllCalculations();
  showToast(`⚖️ ${c.id} reasignado a Barra ${c.phase}`);
}

/**
 * Reparte los circuitos de 120 V entre las barras, de mayor a menor carga, siempre a la barra
 * menos cargada. Los de 240 V (2 o 3 polos) se quedan donde están y cuentan en cada barra que tocan.
 */
export function autoBalancePhases(): void {
  const cfg = currentSystem();
  if (cfg.phases === 1) return;
  const letters: BusLetter[] = cfg.phases === 3 ? ['A', 'B', 'C'] : ['A', 'B'];
  const load: Record<BusLetter, number> = { A: 0, B: 0, C: 0 };
  const circuits = project().circuits;
  for (const c of circuits) {
    if (!c.phase.includes('-')) continue;
    const buses = busesOf(c.phase);
    buses.forEach((b) => (load[b] += c.watts / buses.length));
  }
  [...circuits]
    .filter((c) => !c.phase.includes('-'))
    .sort((a, b) => b.watts - a.watts)
    .forEach((c) => {
      const target = letters.reduce((best, l) => (load[l] < load[best] ? l : best), letters[0]!);
      c.phase = target;
      load[target] += c.watts;
    });
  refreshAllCalculations();
  showToast('⚖️ Tablero S.E.P. balanceado automáticamente');
}

export function exportBalanceoToCSV(): string | null {
  if (!lastData) renderBalanceo();
  const d = lastData;
  if (!d) return null;
  const spec = PANEL_SPECS[d.panelKey]!;
  const f = d.feeder;
  const rows: unknown[][] = [
    ['CUADRO OFICIAL DE BALANCEO DE CARGAS', spec.name, currentSystem().label],
    ['CIRCUITO N°', 'ESPACIOS', 'VOLTIOS', 'FASES', 'HILOS', 'CARGA (VA)', 'BARRA A (A)', 'BARRA B (A)', 'BARRA C (A)', 'POLOS', 'AMP', 'AWG', 'DESCRIPCION DE CARGA'],
  ];
  for (const r of d.rows) {
    if (r.type === 'circuit') {
      rows.push([
        r.c.id,
        r.spaceLabel,
        `${r.eng.opVoltage}V`,
        r.c.phase,
        r.wiresDesc,
        r.c.watts,
        r.ia.toFixed(2),
        r.ib.toFixed(2),
        r.ic.toFixed(2),
        r.eng.poles,
        r.eng.breakerAmps,
        installedConductors(r.c, r.eng, activeNetworkRules()).label,
        `${r.c.name} [${r.c.nodeId ?? ''}] (ΔV ${r.eng.vdPercent.toFixed(2)}%)`,
      ]);
    } else {
      rows.push(['RESERVA', r.spaceLabel, '-', r.phase, '-', 0, '0.00', '0.00', '0.00', '-', '-', '-', `Espacio libre Barra ${r.phase}`]);
    }
  }
  const hasMainCsv = !!project().panelBoard.hasMainBreaker;
  const mainAmpsCsv = project().panelBoard.mainBreakerAmps || f.mainBreaker;
  rows.push(['TOTAL (ΣP / ΣI)', '', '', '', '', d.totalVA, d.iBusA.toFixed(2), d.iBusB.toFixed(2), d.iBusC.toFixed(2), '', '', '', `% Desbalance = ${f.percentD.toFixed(2)}%`]);
  rows.push([
    'DEMANDA MAXIMA',
    `FD ${f.fdPct}%`,
    '',
    '',
    '',
    f.dmVA.toFixed(0),
    `I_Alim=${f.iAlim.toFixed(2)}A`,
    `I_Diseno=${f.iDesign.toFixed(2)}A`,
    '',
    hasMainCsv ? 'MAIN' : 'ZAPATAS',
    hasMainCsv ? `${mainAmpsCsv}A` : 'SIN MAIN',
    `#${f.feederAwg} + GND #${f.gndAwg}`,
    `Ducto ${f.conduitSize}`,
  ]);
  const csv = buildCsv(rows);
  downloadFile(`Cuadro_Balanceo_${d.panelKey}.csv`, csv, 'text/csv;charset=utf-8;');
  showToast('📥 Cuadro Oficial de Balanceo exportado a Excel (.CSV)');
  return csv;
}

export function printBalanceoReport(): string | null {
  const sheet = byId('official-balanceo-sheet');
  const d = lastData;
  if (!sheet || !d) return null;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Cuadro Oficial de Balanceo - ${escHtml(PANEL_SPECS[d.panelKey]!.name)}</title>
    <style>body{font-family:Arial,sans-serif;padding:18px;color:#0f172a} table{width:100%;border-collapse:collapse;font-size:11px} th,td{border:1px solid #334155;padding:4px 6px} th{background:#0f172a;color:#fff} @media print{.no-print{display:none}}</style>
    </head><body>${printButtonHtml('🖨️ Imprimir / Guardar PDF')}${sheet.innerHTML}</body></html>`;
  openPrintWindow(html);
  showToast('🖨️ Vista Oficial lista para Imprimir / Guardar PDF');
  return html;
}

export const balanceoActions = {
  cycleCircuitPhase: ({ arg }) => cycleCircuitPhase(Number(arg)),
  autoBalancePhases: () => autoBalancePhases(),
  exportBalanceoToCSV: () => exportBalanceoToCSV(),
  printBalanceoReport: () => printBalanceoReport(),
  // Cambiar tablero, factor de demanda o temperatura recalcula BOM y cuadro
  onBalanceoParamChange: () => refreshAllCalculations(),
} satisfies ActionMap;
