/**
 * Dibujo vectorial (SVG) de una caja de registro 4×4" (octogonal o cuadrada) con sus agujeros
 * interactivos (troqueles / tuberías), conductores reales (#10/#12/#14 AWG) y capuchones 3M Scotchlok.
 */
import { escHtml, setText } from '../dom.ts';
import { project } from '../state.ts';
import type { BoxHolePort, JunctionBoxDetail, PortSide } from './datos.ts';

export type BoxViewMode = 'realistic' | 'neon' | 'nec';

interface PortGeom {
  stubX: number;
  stubY: number;
  stubW: number;
  stubH: number;
  dir: 'v' | 'h' | 'd1' | 'd2';
  entryX: number;
  entryY: number;
  lblX: number;
  lblY: number;
  anchor: 'middle' | 'start' | 'end';
}

const PORT_GEOM: Record<PortSide, PortGeom> = {
  top: { stubX: 207, stubY: 24, stubW: 46, stubH: 50, dir: 'v', entryX: 230, entryY: 78, lblX: 230, lblY: 16, anchor: 'middle' },
  bottom: { stubX: 207, stubY: 326, stubW: 46, stubH: 50, dir: 'v', entryX: 230, entryY: 322, lblX: 230, lblY: 391, anchor: 'middle' },
  left: { stubX: 34, stubY: 177, stubW: 50, stubH: 46, dir: 'h', entryX: 88, entryY: 200, lblX: 58, lblY: 168, anchor: 'middle' },
  right: { stubX: 376, stubY: 177, stubW: 50, stubH: 46, dir: 'h', entryX: 372, entryY: 200, lblX: 402, lblY: 168, anchor: 'middle' },
  topLeft: { stubX: 74, stubY: 64, stubW: 42, stubH: 38, dir: 'd1', entryX: 118, entryY: 108, lblX: 82, lblY: 56, anchor: 'middle' },
  topRight: { stubX: 344, stubY: 64, stubW: 42, stubH: 38, dir: 'd2', entryX: 342, entryY: 108, lblX: 378, lblY: 56, anchor: 'middle' },
  bottomLeft: { stubX: 74, stubY: 298, stubW: 42, stubH: 38, dir: 'd2', entryX: 118, entryY: 292, lblX: 82, lblY: 350, anchor: 'middle' },
  bottomRight: { stubX: 344, stubY: 298, stubW: 42, stubH: 38, dir: 'd1', entryX: 342, entryY: 292, lblX: 378, lblY: 350, anchor: 'middle' },
};

export function renderOctagonalBoxSVG(
  box: JunctionBoxDetail,
  mode: BoxViewMode,
  animate: boolean,
  selectedPortId?: string,
): void {
  const svg = document.getElementById('cr-octagonal-box-svg');
  if (!svg) return;

  const cx = 230;
  const cy = 200;
  const isSquare = box.boxStats?.type === 'square';
  const octPath = isSquare
    ? 'M 92 75 L 368 75 L 368 325 L 92 325 Z'
    : 'M 150 75 L 310 75 L 375 140 L 375 260 L 310 325 L 150 325 L 85 260 L 85 140 Z';

  let svgContent = `
    <defs>
      <filter id="glow-nudo" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="3.5" result="blur" />
        <feMerge>
          <feMergeNode in="blur"/>
          <feMergeNode in="SourceGraphic"/>
        </feMerge>
      </filter>
      <linearGradient id="galv-grad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#334155"/>
        <stop offset="35%" stop-color="#1e293b"/>
        <stop offset="70%" stop-color="#475569"/>
        <stop offset="100%" stop-color="#1e293b"/>
      </linearGradient>
      <linearGradient id="rim-grad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#94a3b8"/>
        <stop offset="50%" stop-color="#cbd5e1"/>
        <stop offset="100%" stop-color="#64748b"/>
      </linearGradient>
      <linearGradient id="cap-yellow" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#ca8a04"/>
        <stop offset="30%" stop-color="#facc15"/>
        <stop offset="70%" stop-color="#fef08a"/>
        <stop offset="100%" stop-color="#a16207"/>
      </linearGradient>
      <linearGradient id="cap-red" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#b91c1c"/>
        <stop offset="30%" stop-color="#ef4444"/>
        <stop offset="70%" stop-color="#fca5a5"/>
        <stop offset="100%" stop-color="#991b1b"/>
      </linearGradient>
      <linearGradient id="cap-green" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#047857"/>
        <stop offset="30%" stop-color="#10b981"/>
        <stop offset="70%" stop-color="#6ee7b7"/>
        <stop offset="100%" stop-color="#065f46"/>
      </linearGradient>
    </defs>
  `;

  if (mode === 'realistic' || mode === 'nec') {
    svgContent += `
      <path d="${octPath}" fill="rgba(0,0,0,0.6)" transform="translate(0, 6)" />
      <path d="${octPath}" fill="url(#galv-grad)" stroke="url(#rim-grad)" stroke-width="4.5" stroke-linejoin="round" />
      ${
        isSquare
          ? `<rect x="106" y="90" width="248" height="220" rx="6" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>`
          : `<polygon points="160,90 300,90 360,150 360,250 300,310 160,310 100,250 100,150" fill="#0f172a" stroke="#1e293b" stroke-width="2"/>`
      }
      <!-- Orejas de fijación -->
      <rect x="220" y="73" width="20" height="7" rx="1.5" fill="#94a3b8" stroke="#475569"/>
      <circle cx="230" cy="76.5" r="2" fill="#0f172a"/>
      <rect x="220" y="320" width="20" height="7" rx="1.5" fill="#94a3b8" stroke="#475569"/>
      <circle cx="230" cy="323.5" r="2" fill="#0f172a"/>
      <rect x="${isSquare ? 90 : 83}" y="190" width="7" height="20" rx="1.5" fill="#94a3b8" stroke="#475569"/>
      <rect x="${isSquare ? 363 : 370}" y="190" width="7" height="20" rx="1.5" fill="#94a3b8" stroke="#475569"/>
      <!-- Troqueles (knockouts) disponibles -->
      <circle cx="132" cy="122" r="9.5" fill="none" stroke="#475569" stroke-width="1.6" stroke-dasharray="6,3"/>
      <circle cx="328" cy="122" r="9.5" fill="none" stroke="#475569" stroke-width="1.6" stroke-dasharray="6,3"/>
      <circle cx="132" cy="278" r="9.5" fill="none" stroke="#475569" stroke-width="1.6" stroke-dasharray="6,3"/>
      <circle cx="328" cy="278" r="9.5" fill="none" stroke="#475569" stroke-width="1.6" stroke-dasharray="6,3"/>
      <!-- Tornillo verde de tierra -->
      <g transform="translate(136, 250)">
        <polygon points="0,-7 6,-3.5 6,3.5 0,7 -6,3.5 -6,-3.5" fill="#10b981" stroke="#047857" stroke-width="1.4"/>
        <circle cx="0" cy="0" r="2.5" fill="#059669"/>
        <text x="10" y="3.5" font-size="7.5" font-family="sans-serif" font-weight="900" fill="#10b981">GND</text>
      </g>
    `;
  } else {
    svgContent += `<path d="${octPath}" fill="#0c1322" stroke="#d946ef" stroke-width="3.5" stroke-linejoin="round" />`;
  }

  // Agujeros / Tuberías interactivas alrededor de la caja
  const holes: readonly BoxHolePort[] = box.holes ?? [];
  const drawPort = (h: BoxHolePort) => {
    const g = PORT_GEOM[h.side];
    if (!g) return '';
    const isSel = h.portId === selectedPortId;
    const strokeCol = isSel ? '#22d3ee' : mode === 'realistic' || mode === 'nec' ? '#c2410c' : '#fb923c';
    const strokeW = isSel ? 3 : 1.6;
    const fillCol = h.trade === '1"' ? '#0284c7' : '#ea580c';
    const ribCol = h.trade === '1"' ? '#38bdf8' : '#fb923c';

    let ribs = '';
    if (mode === 'realistic' || mode === 'nec') {
      if (g.dir === 'v') {
        for (let pos = g.stubY + 7; pos < g.stubY + g.stubH - 5; pos += 8) {
          ribs += `<line x1="${g.stubX + 2}" y1="${pos}" x2="${g.stubX + g.stubW - 2}" y2="${pos}" stroke="${ribCol}" stroke-width="2.2"/>`;
        }
      } else {
        for (let pos = g.stubX + 7; pos < g.stubX + g.stubW - 5; pos += 8) {
          ribs += `<line x1="${pos}" y1="${g.stubY + 2}" x2="${pos}" y2="${g.stubY + g.stubH - 2}" stroke="${ribCol}" stroke-width="2.2"/>`;
        }
      }
    }

    // Dibujar los hilos reales saliendo de este agujero hacia el centro/nudos de la caja
    let wiresSvg = '';
    const spread = Math.min(6, h.wires.length);
    h.wires.slice(0, 6).forEach((w, wIdx) => {
      const offset = (wIdx - (spread - 1) / 2) * 5;
      const targetX = cx + offset * 2.2;
      const targetY = cy + (g.entryY < cy ? -18 : g.entryY > cy ? 18 : offset * 2);
      const midX = (g.entryX + targetX) / 2 + offset;
      const midY = (g.entryY + targetY) / 2 - offset;
      const wWidth = w.awg === '10' || w.awg === '8' ? 3.4 : w.awg === '12' ? 2.7 : 2.1;
      if (isSel) {
        wiresSvg += `<path d="M ${g.entryX + offset * 0.5} ${g.entryY + offset * 0.5} Q ${midX} ${midY} ${targetX} ${targetY}" stroke="#22d3ee" stroke-width="${wWidth + 2.4}" stroke-opacity="0.32" fill="none" stroke-linecap="round"/>`;
      }
      wiresSvg += `<path d="M ${g.entryX + offset * 0.5} ${g.entryY + offset * 0.5} Q ${midX} ${midY} ${targetX} ${targetY}" stroke="${w.colorHex}" stroke-width="${wWidth}" fill="none" stroke-linecap="round" ${w.roleLabel.includes('Tierra') ? 'stroke-dasharray="4,3"' : ''}/>`;
    });

    return `
      ${wiresSvg}
      <g class="cursor-pointer" data-action="selectJunctionBoxHole" data-arg="${escHtml(h.portId)}">
        <title>Agujero ${h.holeNumber}: ${escHtml(h.label)} (${escHtml(h.trade)} • ${h.totalWires} cables) — Clic para ver cables</title>
        ${isSel ? `<rect x="${g.stubX - 4}" y="${g.stubY - 4}" width="${g.stubW + 8}" height="${g.stubH + 8}" rx="6" fill="none" stroke="#22d3ee" stroke-width="2" stroke-dasharray="4,2"/>` : ''}
        <rect x="${g.stubX}" y="${g.stubY}" width="${g.stubW}" height="${g.stubH}" rx="4" fill="${fillCol}" stroke="${strokeCol}" stroke-width="${strokeW}"/>
        ${ribs}
        <!-- Contratuerca y conector en el agujero -->
        <circle cx="${g.entryX}" cy="${g.entryY}" r="9" fill="${isSel ? '#0891b2' : '#475569'}" stroke="${isSel ? '#67e8f9' : '#cbd5e1'}" stroke-width="1.5"/>
        <text x="${g.entryX}" y="${g.entryY + 3}" text-anchor="middle" font-size="8" font-weight="900" fill="#ffffff" font-family="monospace">${h.holeNumber}</text>
        <text x="${g.lblX}" y="${g.lblY}" fill="${isSel ? '#67e8f9' : '#facc15'}" font-size="9.5" font-weight="900" font-family="JetBrains Mono, monospace" text-anchor="${g.anchor}">
          ${escHtml(h.shortSvgLabel)}
        </text>
      </g>`;
  };

  holes.slice(0, 8).forEach((h) => {
    svgContent += drawPort(h);
  });

  // Centro de la caja: ventilador, luminaria o centro de derivación
  if (box.centerType === 'fan') {
    svgContent += `
      <g transform="translate(${cx}, ${cy})">
        <line x1="-28" y1="-28" x2="28" y2="28" stroke="#ca8a04" stroke-width="5.5" stroke-linecap="round" />
        <line x1="-28" y1="28" x2="28" y2="-28" stroke="#ca8a04" stroke-width="5.5" stroke-linecap="round" />
        <circle cx="0" cy="0" r="17" fill="#fef08a" stroke="#854d0e" stroke-width="2.2" />
        <circle cx="0" cy="0" r="6" fill="#ffffff" />
        <text x="0" y="29" fill="#facc15" font-size="8.5" font-weight="bold" text-anchor="middle">${escHtml(box.centerLabel)}</text>
      </g>`;
  } else if (box.centerType === 'lamp') {
    svgContent += `
      <g transform="translate(${cx}, ${cy})">
        <circle cx="0" cy="0" r="17" fill="#fef08a" fill-opacity="0.9" stroke="#ca8a04" stroke-width="2.2" />
        <circle cx="0" cy="0" r="7.5" fill="#ffffff" stroke="#ca8a04" stroke-width="1.3" />
        <text x="0" y="28" fill="#facc15" font-size="8.5" font-weight="bold" text-anchor="middle">${escHtml(box.centerLabel)}</text>
      </g>`;
  } else {
    svgContent += `
      <g transform="translate(${cx}, ${cy})">
        <circle cx="0" cy="0" r="13" fill="#1e293b" stroke="#64748b" stroke-width="1.6" stroke-dasharray="3,2"/>
        <text x="0" y="3" fill="#cbd5e1" font-size="7.5" font-weight="900" font-family="monospace" text-anchor="middle">${escHtml(box.planNodeId || box.id)}</text>
      </g>`;
  }

  // Nudos y Capuchones 3M Scotchlok (Rojo 18-10 AWG vs Amarillo 18-12 AWG vs Corrido)
  const isEnergized = project().panelBoard.mainBreakerOn;
  const animPulse = isEnergized && animate ? 'class="fault-flash"' : '';

  box.splices.slice(0, 8).forEach((n) => {
    const isPass = n.capKind === 'pass';
    const isRedCap = n.capKind === 'red' || (!n.capKind && n.color === '#ef4444');
    const capGrad = isRedCap ? 'url(#cap-red)' : 'url(#cap-yellow)';
    const wingStroke = isRedCap ? '#dc2626' : '#ca8a04';
    const topFill = isRedCap ? '#fca5a5' : '#fef08a';
    const capTag = isPass ? 'CORRIDO' : isRedCap ? 'Scotchlok ROJO' : 'Scotchlok AMAR.';
    const capTagCol = isPass ? '#34d399' : isRedCap ? '#fca5a5' : '#fde047';

    if (mode === 'realistic' || mode === 'nec') {
      svgContent += `
        <g class="cursor-pointer group" data-action="highlightSpliceCard" data-arg="${escHtml(n.id)}" ${animPulse}>
          <title>${escHtml(n.name)} — ${escHtml(n.capLabel ?? 'Capuchón 3M Scotchlok')}</title>
          ${
            isPass
              ? `
            <rect x="${n.x - 14}" y="${n.y - 6}" width="28" height="12" rx="5" fill="#0f172a" stroke="${n.color}" stroke-width="1.8"/>
            <line x1="${n.x - 18}" y1="${n.y}" x2="${n.x + 18}" y2="${n.y}" stroke="${n.color}" stroke-width="2.6"/>`
              : `
            <path d="M ${n.x - 4} ${n.y + 15} L ${n.x - 2} ${n.y + 7} L ${n.x} ${n.y + 5}" stroke="#d97706" stroke-width="1.8" fill="none"/>
            <path d="M ${n.x + 4} ${n.y + 15} L ${n.x + 2} ${n.y + 7} L ${n.x} ${n.y + 5}" stroke="#b45309" stroke-width="1.8" fill="none"/>
            <polygon points="${n.x - 7},${n.y - 12} ${n.x + 7},${n.y - 12} ${n.x + 4.5},${n.y + 6} ${n.x - 4.5},${n.y + 6}" fill="${capGrad}" stroke="#0f172a" stroke-width="1.2"/>
            <ellipse cx="${n.x}" cy="${n.y - 12}" rx="7" ry="2.5" fill="${topFill}" stroke="${wingStroke}" stroke-width="0.8"/>
            <path d="M ${n.x - 6} ${n.y - 5} Q ${n.x - 12} ${n.y - 2} ${n.x - 4.5} ${n.y + 4}" stroke="${wingStroke}" stroke-width="1.6" fill="none"/>
            <path d="M ${n.x + 6} ${n.y - 5} Q ${n.x + 12} ${n.y - 2} ${n.x + 4.5} ${n.y + 4}" stroke="${wingStroke}" stroke-width="1.6" fill="none"/>
            <circle cx="${n.x}" cy="${n.y - 2}" r="11" fill="none" stroke="${n.color}" stroke-width="1.4" stroke-dasharray="3,2" opacity="0.85"/>`
          }
          <text x="${n.tx}" y="${n.ty}" fill="${n.color}" font-size="9.5" font-weight="900" font-family="JetBrains Mono, monospace" filter="drop-shadow(0 1px 2px rgba(0,0,0,0.95))">
            ${escHtml(n.labelSVG)}
          </text>
          <text x="${n.tx}" y="${n.ty + 10}" fill="${capTagCol}" font-size="8" font-weight="800" font-family="JetBrains Mono, monospace" filter="drop-shadow(0 1px 2px rgba(0,0,0,0.95))">
            [${capTag}]
          </text>
        </g>`;
    } else {
      svgContent += `
        <g class="cursor-pointer" data-action="highlightSpliceCard" data-arg="${escHtml(n.id)}">
          <circle cx="${n.x}" cy="${n.y}" r="8" fill="${n.color}" filter="url(#glow-nudo)" stroke="#ffffff" stroke-width="2" />
          <text x="${n.tx}" y="${n.ty}" fill="${n.color}" font-size="9.5" font-weight="bold" font-family="JetBrains Mono, monospace">${escHtml(n.labelSVG)}</text>
          <text x="${n.tx}" y="${n.ty + 10}" fill="${capTagCol}" font-size="8" font-weight="bold" font-family="JetBrains Mono, monospace">[${capTag}]</text>
        </g>`;
    }
  });

  svg.innerHTML = svgContent;

  // Actualizar Panel NEC 314.16 con el volumen real calculado
  if (mode === 'nec') {
    const capVol = box.boxStats?.capacityIn3 ?? 15.5;
    const usedVol = box.boxStats?.usedIn3 ?? Math.min(capVol, parseFloat(((box.splices.length * 2 + 1) * 2.25).toFixed(1)));
    const over = box.boxStats?.overfull ?? usedVol > capVol;
    const fillPct = ((usedVol / capVol) * 100).toFixed(1);
    setText('cr-nec-box-type-lbl', box.boxStats?.label ?? 'Octagonal 4×4×1.5"');
    setText('cr-nec-cap-vol', `${capVol.toFixed(1)} in³`);
    setText('cr-nec-used-vol', `${usedVol.toFixed(1)} in³`);
    setText('cr-nec-fill-pct', `${fillPct}%`);
    const badge = document.getElementById('cr-nec-compliance-badge');
    if (badge) {
      badge.textContent = over ? '⚠️ Supera capacidad NEC' : '✔ Conforme NEC 314.16';
      badge.className = over
        ? 'px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 font-bold text-[10px]'
        : 'px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold text-[10px]';
    }
  }
}
