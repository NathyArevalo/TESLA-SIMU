/**
 * Diagrama unifilar interactivo del tablero (clic en un breaker = abrir / cerrar).
 * Antes: src/legacy/10.
 */
import { installedConductors } from '../core/bom/network.ts';
import { lastBom } from './bom/materiales.ts';
import { byId, downloadFile, escHtml } from './dom.ts';
import type { ActionMap } from './events.ts';
import { activeNetworkRules, computeCircuitNEC, currentSystem } from './nec.ts';
import { project, ui } from './state.ts';
import { showToast } from './toast.ts';

export function renderInteractiveUnifilar(): void {
  const svg = byId('interactive-unifilar-svg');
  if (!svg) return;
  const s = project();
  const cfg = currentSystem();
  const rules = activeNetworkRules();
  const totalW = s.circuits.reduce((sum, c) => sum + c.watts, 0);
  const width = Math.max(960, 110 + Math.max(1, s.circuits.length) * 115);
  svg.setAttribute('viewBox', `0 0 ${width} 440`);
  const mainOn = s.panelBoard.mainBreakerOn;
  const hasMain = !!s.panelBoard.hasMainBreaker;
  const mainAmps = s.panelBoard.mainBreakerAmps || lastBom()?.effectiveMainBreaker || 60;
  const busColor = mainOn ? '#10b981' : '#475569';
  const mainColor = mainOn ? '#10b981' : '#ef4444';

  const mainSymbol = hasMain
    ? `
        <rect x="4" y="68" width="42" height="36" rx="5" fill="#1e293b" stroke="${mainColor}" stroke-width="2.5"/>
        <text x="25" y="84" text-anchor="middle" fill="${mainColor}" font-size="8.5" font-family="JetBrains Mono" font-weight="bold">${mainOn ? 'ON' : 'OFF'}</text>
        <text x="25" y="96" text-anchor="middle" fill="#fbbf24" font-size="7.5" font-family="JetBrains Mono" font-weight="bold">${mainAmps}A</text>`
    : `
        <rect x="-4" y="70" width="58" height="32" rx="5" fill="#0f172a" stroke="#f59e0b" stroke-width="1.8" stroke-dasharray="3,2"/>
        <text x="25" y="84" text-anchor="middle" fill="#fbbf24" font-size="7.2" font-family="JetBrains Mono" font-weight="bold">ZAPATAS</text>
        <text x="25" y="95" text-anchor="middle" fill="#94a3b8" font-size="6.8" font-family="JetBrains Mono">SIN MAIN</text>`;

  let html = `
    <rect x="0" y="0" width="${width}" height="440" fill="#070b14" rx="12"/>
    <g transform="translate(55, 16)" class="cursor-pointer" data-action="toggleMainBreaker">
        <circle cx="25" cy="18" r="14" fill="#0f172a" stroke="#38bdf8" stroke-width="2.5"/>
        <text x="25" y="22" text-anchor="middle" fill="#38bdf8" font-size="9" font-family="JetBrains Mono" font-weight="bold">RED</text>
        <text x="50" y="16" fill="#f8fafc" font-size="11" font-family="Inter" font-weight="bold">Tablero S.E.P. • ${escHtml(cfg.label)} • ${hasMain ? `Main ${mainAmps}A` : 'Zapatas Directas (Sin Main)'}</text>
        <text x="50" y="30" fill="#94a3b8" font-size="9.5" font-family="JetBrains Mono">Potencia Instalada Plano: ${(totalW / 1000).toFixed(2)} kW (${s.circuits.length} Circuitos)</text>
        <line x1="25" y1="32" x2="25" y2="68" stroke="${busColor}" stroke-width="3"/>
        ${mainSymbol}
        <line x1="25" y1="104" x2="25" y2="145" stroke="${busColor}" stroke-width="3"/>
    </g>
    <g transform="translate(35, 145)">
        <rect x="0" y="0" width="${width - 70}" height="8" rx="3" fill="${busColor}"/>
        <line x1="0" y1="16" x2="${width - 70}" y2="16" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="6,3"/>
        <line x1="0" y1="28" x2="${width - 70}" y2="28" stroke="#10b981" stroke-width="2" stroke-dasharray="3,3"/>
    </g>`;

  s.circuits.forEach((c, idx) => {
    const eng = computeCircuitNEC(c);
    const cx = 55 + idx * 112;
    const col = c.tripped ? '#ef4444' : eng.isEnergized ? '#10b981' : '#64748b';
    const cond = installedConductors(c, eng, rules);
    html += `
    <g transform="translate(${cx}, 153)">
        <line x1="20" y1="0" x2="20" y2="32" stroke="${col}" stroke-width="2"/>
        <g class="cursor-pointer" data-action="toggleCircuitBreakerByIdx" data-arg="${idx}">
            <rect x="3" y="32" width="34" height="34" rx="4" fill="#0f172a" stroke="${col}" stroke-width="2"/>
            <text x="20" y="48" text-anchor="middle" fill="${col}" font-size="8" font-family="JetBrains Mono" font-weight="bold">${c.tripped ? 'TRIP' : c.breakerOn ? 'ON' : 'OFF'}</text>
            <text x="20" y="60" text-anchor="middle" fill="#f8fafc" font-size="7.5" font-family="JetBrains Mono">${eng.poles}P×${eng.breakerAmps}A</text>
        </g>
        <line x1="20" y1="66" x2="20" y2="132" stroke="${col}" stroke-width="1.8"/>
        <text x="26" y="98" fill="#38bdf8" font-size="8" font-family="JetBrains Mono" font-weight="bold">${escHtml(cond.label)}${cond.groundLabel ? ` +T${escHtml(cond.groundLabel)}` : ''}</text>
        <text x="26" y="110" fill="#fbbf24" font-size="7.5" font-family="JetBrains Mono">${escHtml(c.nodeId ?? '')}</text>
        <g class="cursor-pointer" data-action="selectCircuit" data-arg="${idx}" transform="translate(20, 156)">
            <circle cx="0" cy="0" r="20" fill="#1e293b" stroke="${idx === ui.selectedCircuitIdx ? '#3b82f6' : col}" stroke-width="2"/>
            <text x="0" y="-2" text-anchor="middle" fill="#ffffff" font-size="8.5" font-family="JetBrains Mono" font-weight="bold">${escHtml(c.id)}</text>
            <text x="0" y="9" text-anchor="middle" fill="${col}" font-size="7.5" font-family="JetBrains Mono">${eng.activeCurrent.toFixed(1)}A</text>
            <text x="0" y="33" text-anchor="middle" fill="#e2e8f0" font-size="7.5" font-family="Inter" font-weight="bold">${escHtml(c.name.slice(0, 14))}</text>
            <text x="0" y="44" text-anchor="middle" fill="#94a3b8" font-size="7.5" font-family="JetBrains Mono">${c.watts}W [${escHtml(c.phase)}]</text>
        </g>
    </g>`;
  });
  svg.innerHTML = html;
}

export function downloadUnifilarSVG(): void {
  const svg = byId('interactive-unifilar-svg');
  if (!svg) return;
  // El SVG exportado no lleva los atributos data-* de la interfaz
  const clone = svg.cloneNode(true) as Element;
  clone.querySelectorAll('[data-action]').forEach((el) => {
    el.removeAttribute('data-action');
    el.removeAttribute('data-arg');
  });
  downloadFile(`Unifilar_SEP_${project().currentSystemKey.replace('/', '-')}.svg`, clone.outerHTML, 'image/svg+xml;charset=utf-8');
  showToast('📥 Diagrama Unifilar descargado (.SVG)');
}

export const unifilarActions = {
  downloadUnifilarSVG: () => downloadUnifilarSVG(),
} satisfies ActionMap;
