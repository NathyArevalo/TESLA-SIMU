/**
 * Vista realista, etiquetada e interactiva de la Caja Térmica (Centro de Carga S.E.P.) y
 * controles de criterios de instalación eléctrica (práctica de obra El Salvador vs NEC).
 *
 * Modos de vista de la caja térmica:
 *   - 'cover'    → Frente metálico puesto (dead-front) con dados térmicos reales 1P/2P/3P,
 *                  palancas ON/OFF/TRIP, tapones ciegos en reservas y etiquetas rotuladas.
 *   - 'interior' → Caja abierta sin tapa: barras colectoras A/B(/C), zapatas directas (sin Main)
 *                  o dado térmico Main, barra de neutros, barra de tierra y peinado de cables.
 */
import { installedConductors, type GroundMode } from '../core/bom/network.ts';
import { sizeFeeder } from '../core/nec/feeder.ts';
import { computePanelSchedule, type ScheduleCircuitRow, type ScheduleRow } from '../core/nec/panel.ts';
import { PANEL_SPECS, STD_MAIN_BREAKERS } from '../core/nec/tables.ts';
import type { Circuit, InstallRules } from '../state/schema.ts';
import { userSettings } from '../state/settings.ts';
import { refreshAllCalculations } from './app.ts';
import { demandPct, effectivePanelResolution } from './balanceo.ts';
import { byId, escHtml, openPrintWindow, printButtonHtml, setFieldValue, setText } from './dom.ts';
import type { ActionMap } from './events.ts';
import { activeInstallRules, activeNetworkRules, ambientFactor75, computeCircuitNEC, currentSystem } from './nec.ts';
import { activeProjectName } from './proyectos/lista.ts';
import { plan, project, selectedCircuit, ui } from './state.ts';
import { showToast } from './toast.ts';

export type PanelVisualMode = 'cover' | 'interior';

let visualMode: PanelVisualMode = 'cover';

export function currentPanelVisualMode(): PanelVisualMode {
  return visualMode;
}

const GROUND_LABELS: Record<GroundMode, string> = {
  sv_12: 'Tierra #12 en tomas 120V; #10+ en ≥30A (El Salvador)',
  nec_upsize: 'Subir tierra igual a troncal #10 (NEC 250.122B)',
  all_12: 'Tierra #12 en toda la red (#10+ donde el breaker es de 30 A o más)',
  all_10: 'Troncal con tierra #10 AWG y bajadas en #12',
};

function circuitAccent(c: Circuit, poles: number): { badgeBg: string; badgeTxt: string; wireHex: string; tag: string } {
  if (poles >= 2) return { badgeBg: '#be123c', badgeTxt: '#ffe4e6', wireHex: '#dc2626', tag: '240V' };
  if (c.iconType === 'gfci') return { badgeBg: '#c2410c', badgeTxt: '#ffedd5', wireHex: c.phase === 'B' ? '#dc2626' : '#1e293b', tag: 'GFCI' };
  if (c.iconType === 'lamp' || c.iconType === 'fan') {
    return { badgeBg: '#a16207', badgeTxt: '#fef9c3', wireHex: c.phase === 'B' ? '#dc2626' : '#1e293b', tag: 'LUZ' };
  }
  return { badgeBg: '#0369a1', badgeTxt: '#e0f2fe', wireHex: c.phase === 'B' ? '#dc2626' : '#1e293b', tag: 'TOMA' };
}

/** Construye el SVG realista de la caja térmica (tapa frontal etiquetada o interior cableado). */
export function buildRealisticPanelSvg(opts?: { mode?: PanelVisualMode; forPrint?: boolean }): {
  svg: string;
  panelKey: string;
  hasMain: boolean;
  mainAmps: number;
  spacesUsed: number;
  totalSpaces: number;
  spareSpaces: number;
  sparePctActual: number;
  panelUpgraded: boolean;
  feederAwg: string;
  gndAwg: string;
  conduitSize: string;
} {
  const mode = opts?.mode ?? visualMode;
  const s = project();
  const cfg = currentSystem();
  const is3Phase = cfg.phases === 3;
  const resolved = effectivePanelResolution();
  const panelKey = resolved.panelKey;
  const spec = PANEL_SPECS[panelKey] ?? PANEL_SPECS.TLM1212C!;
  const rules = activeNetworkRules();

  const schedule = computePanelSchedule(s.circuits, {
    panelSpaces: spec.spaces,
    system: cfg,
    size: computeCircuitNEC,
  });
  const buses = is3Phase ? [schedule.iBusA, schedule.iBusB, schedule.iBusC] : [schedule.iBusA, schedule.iBusB];
  const feeder = sizeFeeder({
    iMax: Math.max(...buses, 0.01),
    iMin: Math.min(...buses),
    totalVA: schedule.totalVA,
    demandPct: demandPct(),
    ambientFactor75: ambientFactor75(),
    system: cfg,
  });

  const hasMain = !!s.panelBoard.hasMainBreaker;
  const overrideAmps = s.panelBoard.mainBreakerAmps;
  const mainAmps = overrideAmps && overrideAmps > 0 ? Math.round(overrideAmps) : feeder.mainBreaker;
  const mainOn = s.panelBoard.mainBreakerOn !== false;

  // Mapa por espacio físico (1..totalSpaces), impares a la izquierda y pares a la derecha
  const bySpace = new Map<number, ScheduleRow<Circuit>>();
  for (const r of schedule.rows) {
    for (const sp of r.spaces) bySpace.set(sp, r);
  }
  const maxSpace = Math.max(spec.spaces, ...bySpace.keys(), 4);
  const totalSpaces = maxSpace % 2 === 0 ? maxSpace : maxSpace + 1;
  const numRows = totalSpaces / 2;

  const slotH = 44;
  const topHeaderH = 168;
  const bottomFooterH = 74;
  const svgW = 900;
  const svgH = topHeaderH + numRows * slotH + bottomFooterH;

  // Geometría del gabinete metálico central y etiquetas laterales
  const boxX = 250;
  const boxW = 400;
  const boxY = 18;
  const boxH = svgH - 36;
  const centerX = boxX + boxW / 2; // 450

  // Posiciones de dados térmicos (izquierda impares, derecha pares)
  const brkW = 98;
  const leftBrkX = centerX - 6 - brkW; // 346
  const rightBrkX = centerX + 6; // 456
  const rowsStartY = topHeaderH;

  let svg = `<svg viewBox="0 0 ${svgW} ${svgH}" class="w-full max-w-[900px] mx-auto block select-none" xmlns="http://www.w3.org/2000/svg" font-family="Inter, Arial, sans-serif">
  <defs>
    <linearGradient id="es-metal-cabinet" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#cbd5e1"/>
      <stop offset="48%" stop-color="#94a3b8"/>
      <stop offset="100%" stop-color="#64748b"/>
    </linearGradient>
    <linearGradient id="es-metal-cover" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#dde5ee"/>
      <stop offset="50%" stop-color="#cbd5e1"/>
      <stop offset="100%" stop-color="#aebbc9"/>
    </linearGradient>
    <linearGradient id="es-interior-pan" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1e293b"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
    <linearGradient id="es-breaker-body" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#334155"/>
      <stop offset="20%" stop-color="#1e293b"/>
      <stop offset="85%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#020617"/>
    </linearGradient>
    <linearGradient id="es-copper-bus" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#d97706"/>
      <stop offset="50%" stop-color="#fbbf24"/>
      <stop offset="100%" stop-color="#b45309"/>
    </linearGradient>
    <linearGradient id="es-tin-bus" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#94a3b8"/>
      <stop offset="50%" stop-color="#f1f5f9"/>
      <stop offset="100%" stop-color="#64748b"/>
    </linearGradient>
    <filter id="es-drop-shadow" x="-8%" y="-8%" width="116%" height="116%">
      <feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#020617" flood-opacity="0.45"/>
    </filter>
  </defs>`;

  // Fondo general
  svg += `<rect x="0" y="0" width="${svgW}" height="${svgH}" rx="16" fill="${opts?.forPrint ? '#f8fafc' : '#070c18'}"/>`;

  // Tuberías superiores entrando al gabinete (visibles siempre arriba del gabinete)
  svg += `
  <g>
    <!-- Tubería central de acometida -->
    <rect x="${centerX - 18}" y="0" width="36" height="22" fill="#475569" stroke="#1e293b" stroke-width="1.5"/>
    <rect x="${centerX - 23}" y="14" width="46" height="7" rx="2" fill="#94a3b8" stroke="#334155" stroke-width="1"/>
    <text x="${centerX}" y="11" text-anchor="middle" font-size="7.5" font-weight="900" fill="#f8fafc" font-family="JetBrains Mono, monospace">${escHtml(feeder.conduitSize)} ACOM.</text>
    <!-- Tuberías ramales izquierda y derecha -->
    <rect x="${boxX + 48}" y="2" width="22" height="19" fill="#d97706" stroke="#78350f" stroke-width="1.2"/>
    <rect x="${boxX + 44}" y="15" width="30" height="6" rx="1.5" fill="#94a3b8" stroke="#334155"/>
    <rect x="${boxX + 92}" y="2" width="18" height="19" fill="#d97706" stroke="#78350f" stroke-width="1.2"/>
    <rect x="${boxX + 89}" y="15" width="24" height="6" rx="1.5" fill="#94a3b8" stroke="#334155"/>
    <rect x="${boxX + boxW - 70}" y="2" width="22" height="19" fill="#d97706" stroke="#78350f" stroke-width="1.2"/>
    <rect x="${boxX + boxW - 74}" y="15" width="30" height="6" rx="1.5" fill="#94a3b8" stroke="#334155"/>
    <rect x="${boxX + boxW - 110}" y="2" width="18" height="19" fill="#d97706" stroke="#78350f" stroke-width="1.2"/>
    <rect x="${boxX + boxW - 113}" y="15" width="24" height="6" rx="1.5" fill="#94a3b8" stroke="#334155"/>
  </g>`;

  // Marco exterior del gabinete metálico NEMA 1
  svg += `
  <rect x="${boxX}" y="${boxY}" width="${boxW}" height="${boxH}" rx="12" fill="url(#es-metal-cabinet)" stroke="#334155" stroke-width="2.5" filter="url(#es-drop-shadow)"/>
  <rect x="${boxX + 8}" y="${boxY + 8}" width="${boxW - 16}" height="${boxH - 16}" rx="8" fill="${mode === 'cover' ? 'url(#es-metal-cover)' : 'url(#es-interior-pan)'}" stroke="#475569" stroke-width="1.5"/>`;

  if (mode === 'cover') {
    // Tornillos Phillips en las 4 esquinas del frente muerto
    for (const [sx, sy] of [
      [boxX + 20, boxY + 20],
      [boxX + boxW - 20, boxY + 20],
      [boxX + 20, boxY + boxH - 20],
      [boxX + boxW - 20, boxY + boxH - 20],
    ]) {
      svg += `
      <circle cx="${sx}" cy="${sy}" r="5.5" fill="#e2e8f0" stroke="#475569" stroke-width="1.2"/>
      <line x1="${sx - 3}" y1="${sy}" x2="${sx + 3}" y2="${sy}" stroke="#334155" stroke-width="1.2"/>
      <line x1="${sx}" y1="${sy - 3}" x2="${sx}" y2="${sy + 3}" stroke="#334155" stroke-width="1.2"/>`;
    }

    // Placa superior de identificación del fabricante
    svg += `
    <rect x="${centerX - 148}" y="${boxY + 15}" width="296" height="32" rx="5" fill="#0f172a" stroke="#334155" stroke-width="1.2"/>
    <text x="${centerX}" y="${boxY + 29}" text-anchor="middle" font-size="10" font-weight="900" fill="#f8fafc" letter-spacing="0.6">${escHtml(spec.name.toUpperCase())} • NEMA 1</text>
    <text x="${centerX}" y="${boxY + 41}" text-anchor="middle" font-size="8" font-weight="700" fill="#38bdf8" font-family="JetBrains Mono, monospace">${escHtml(cfg.label)} • Barras ${spec.mainAmp}A Máx.</text>`;
  } else {
    // MODO INTERIOR ABIERTO: canales laterales, barra de neutros, barra de tierra y barras colectoras
    const panTop = boxY + 14;
    const busTop = boxY + 128;
    const busBottom = rowsStartY + numRows * slotH + 8;

    // Barra de Neutros (izquierda, aislada) y Barra de Tierra Física (derecha, aterrizada al chasis)
    const neuX = boxX + 26;
    const gndX = boxX + boxW - 34;
    svg += `
    <!-- Barra de Neutros (Blanco) -->
    <rect x="${neuX - 4}" y="${busTop - 16}" width="16" height="${Math.max(120, numRows * 26)}" rx="3" fill="#020617" stroke="#475569" stroke-width="1"/>
    <rect x="${neuX}" y="${busTop - 10}" width="8" height="${Math.max(108, numRows * 26 - 12)}" rx="1.5" fill="url(#es-tin-bus)"/>
    <text x="${neuX + 4}" y="${busTop - 21}" text-anchor="middle" font-size="7" font-weight="900" fill="#e2e8f0">NEUTRO (N)</text>
    <!-- Barra de Tierra Física (Verde) -->
    <rect x="${gndX}" y="${busTop - 10}" width="8" height="${Math.max(108, numRows * 26 - 12)}" rx="1.5" fill="url(#es-copper-bus)" stroke="#10b981" stroke-width="0.8"/>
    <text x="${gndX + 4}" y="${busTop - 21}" text-anchor="middle" font-size="7" font-weight="900" fill="#34d399">TIERRA (GND)</text>`;

    for (let k = 0; k < Math.min(12, numRows * 2); k++) {
      const ty = busTop + k * 16;
      if (ty > busBottom - 10) break;
      svg += `<circle cx="${neuX + 4}" cy="${ty}" r="2.2" fill="#cbd5e1" stroke="#334155" stroke-width="0.7"/>`;
      svg += `<circle cx="${gndX + 4}" cy="${ty}" r="2.2" fill="#fde68a" stroke="#78350f" stroke-width="0.7"/>`;
      if (k < s.circuits.length) {
        // Cola blanca al neutro y cola verde a la barra de tierra
        svg += `<path d="M ${neuX + 4} ${ty} L ${neuX - 10} ${ty} L ${neuX - 10} ${panTop + 8}" fill="none" stroke="#f8fafc" stroke-width="1.5" stroke-opacity="0.75"/>`;
        svg += `<path d="M ${gndX + 4} ${ty} L ${gndX + 12} ${ty} L ${gndX + 12} ${panTop + 8}" fill="none" stroke="#10b981" stroke-width="1.5" stroke-opacity="0.8"/>`;
      }
    }
    // Conductor #6 AWG verde al electrodo Copperweld abajo
    svg += `
    <path d="M ${gndX + 4} ${busTop + 4} L ${gndX + 4} ${boxY + boxH - 12}" fill="none" stroke="#10b981" stroke-width="3" stroke-dasharray="5,2"/>
    <text x="${gndX - 4}" y="${boxY + boxH - 16}" text-anchor="end" font-size="7.5" font-weight="800" fill="#34d399" font-family="JetBrains Mono, monospace">↘ #6 AWG a Varilla 5/8"</text>`;

    // Barras colectoras centrales A y B (y C en trifásico)
    const busAX = is3Phase ? centerX - 18 : centerX - 11;
    const busBX = is3Phase ? centerX : centerX + 11;
    const busCX = centerX + 18;
    svg += `
    <rect x="${centerX - 38}" y="${busTop - 6}" width="76" height="${busBottom - busTop + 10}" rx="4" fill="#020617" stroke="#334155" stroke-width="1"/>
    <rect x="${busAX - 3.5}" y="${busTop}" width="7" height="${busBottom - busTop}" rx="1.5" fill="url(#es-tin-bus)"/>
    <rect x="${busBX - 3.5}" y="${busTop}" width="7" height="${busBottom - busTop}" rx="1.5" fill="url(#es-copper-bus)"/>
    ${is3Phase ? `<rect x="${busCX - 3.5}" y="${busTop}" width="7" height="${busBottom - busTop}" rx="1.5" fill="#60a5fa"/>` : ''}`;

    // Lengüetas horizontales (stabs) por cada renglón
    for (let r = 0; r < numRows; r++) {
      const cy = rowsStartY + r * slotH + slotH / 2;
      const phaseIdx = r % (is3Phase ? 3 : 2);
      const fromX = phaseIdx === 0 ? busAX : phaseIdx === 1 ? busBX : busCX;
      const col = phaseIdx === 0 ? '#cbd5e1' : phaseIdx === 1 ? '#fbbf24' : '#60a5fa';
      svg += `<line x1="${leftBrkX + brkW - 6}" y1="${cy}" x2="${rightBrkX + 6}" y2="${cy}" stroke="${col}" stroke-width="3.2"/>`;
      svg += `<circle cx="${fromX}" cy="${cy}" r="3.5" fill="${col}" stroke="#0f172a" stroke-width="1"/>`;
    }

    // Cables de acometida bajando desde el tubo central superior hacia Zapatas o Main Breaker
    svg += `
    <path d="M ${centerX - 8} ${boxY + 6} L ${centerX - 8} ${boxY + 66}" fill="none" stroke="#020617" stroke-width="5.5"/>
    <path d="M ${centerX - 8} ${boxY + 6} L ${centerX - 8} ${boxY + 66}" fill="none" stroke="#475569" stroke-width="1.5"/>
    <path d="M ${centerX + 8} ${boxY + 6} L ${centerX + 8} ${boxY + 66}" fill="none" stroke="#dc2626" stroke-width="5.5"/>
    <path d="M ${centerX} ${boxY + 6} C ${centerX - 40} ${boxY + 34}, ${neuX + 4} ${boxY + 38}, ${neuX + 4} ${busTop - 6}" fill="none" stroke="#f8fafc" stroke-width="4.5"/>`;
  }

  // ========================================================================
  // COMPARTIMENTO SUPERIOR: DADO TÉRMICO MAIN vs ZAPATAS DIRECTAS (SIN MAIN)
  // ========================================================================
  const mainY = boxY + 56;
  if (hasMain) {
    const mainStateCol = mainOn ? '#10b981' : '#ef4444';
    const handleX = mainOn ? centerX - 14 : centerX + 14;
    svg += `
    <g class="cursor-pointer" data-action="toggleMainBreaker">
      <title>Dado Térmico Principal (${cfg.phases === 3 ? '3P' : '2P'} × ${mainAmps}A) — Clic para ${mainOn ? 'abrir (OFF)' : 'cerrar (ON)'}</title>
      <rect x="${centerX - 84}" y="${mainY}" width="168" height="66" rx="7" fill="url(#es-breaker-body)" stroke="${mainStateCol}" stroke-width="2.2" filter="url(#es-drop-shadow)"/>
      <!-- Bornes superiores de acometida -->
      <circle cx="${centerX - 24}" cy="${mainY + 11}" r="4.5" fill="#cbd5e1" stroke="#475569" stroke-width="1.2"/>
      <circle cx="${centerX + 24}" cy="${mainY + 11}" r="4.5" fill="#cbd5e1" stroke="#475569" stroke-width="1.2"/>
      <!-- Etiqueta MAIN y estado -->
      <text x="${centerX - 72}" y="${mainY + 26}" font-size="8.5" font-weight="900" fill="#f8fafc">MAIN</text>
      <text x="${centerX - 72}" y="${mainY + 38}" font-size="8" font-weight="800" fill="#fbbf24" font-family="JetBrains Mono, monospace">${cfg.phases === 3 ? '3P' : '2P'}×${mainAmps}A</text>
      <text x="${centerX - 72}" y="${mainY + 51}" font-size="7" font-weight="700" fill="#94a3b8">#${escHtml(feeder.feederAwg)} AWG</text>
      <!-- Cavidad y palanca doble con barra común -->
      <rect x="${centerX - 28}" y="${mainY + 18}" width="64" height="38" rx="4" fill="#020617" stroke="#334155" stroke-width="1"/>
      <rect x="${handleX - 10}" y="${mainY + 21}" width="26" height="32" rx="3" fill="${mainOn ? '#1e293b' : '#475569'}" stroke="#94a3b8" stroke-width="1.2"/>
      <rect x="${handleX - 6}" y="${mainY + 24}" width="18" height="26" rx="2" fill="${mainStateCol}"/>
      <text x="${handleX + 3}" y="${mainY + 40}" text-anchor="middle" font-size="9.5" font-weight="900" fill="#ffffff" font-family="JetBrains Mono, monospace">${mainAmps}</text>
      <text x="${centerX + 58}" y="${mainY + 39}" text-anchor="middle" font-size="9" font-weight="900" fill="${mainStateCol}" font-family="JetBrains Mono, monospace">${mainOn ? 'I / ON' : 'O / OFF'}</text>
    </g>`;
  } else if (mode === 'cover') {
    // Tapa ciega original de fábrica cuando NO lleva dado térmico Main (Zapatas directas)
    svg += `
    <g>
      <rect x="${centerX - 134}" y="${mainY + 2}" width="268" height="58" rx="6" fill="#cbd5e1" stroke="#64748b" stroke-width="1.5" stroke-dasharray="5,3"/>
      <rect x="${centerX - 126}" y="${mainY + 8}" width="252" height="46" rx="4" fill="#1e293b" stroke="#475569" stroke-width="1"/>
      <text x="${centerX}" y="${mainY + 26}" text-anchor="middle" font-size="9.5" font-weight="900" fill="#fbbf24">🔩 CENTRO DE CARGA MAIN LUGS (SIN DADO MAIN)</text>
      <text x="${centerX}" y="${mainY + 40}" text-anchor="middle" font-size="8" font-weight="700" fill="#cbd5e1" font-family="JetBrains Mono, monospace">Zapatas Directas ${spec.mainAmp}A • Acometida #${escHtml(feeder.feederAwg)} + T#${escHtml(feeder.gndAwg)}</text>
      <text x="${centerX}" y="${mainY + 50}" text-anchor="middle" font-size="7" fill="#94a3b8">Práctica residencial El Salvador (activa «Con Dado Main» arriba si la obra lo requiere)</text>
    </g>`;
  } else {
    // Interior abierto sin Main: Zapatas Principales de aluminio estañado L1 y L2 con tornillos Allen
    svg += `
    <g>
      <rect x="${centerX - 52}" y="${mainY + 6}" width="104" height="54" rx="5" fill="#0f172a" stroke="#64748b" stroke-width="1.4"/>
      <!-- Zapata L1 -->
      <rect x="${centerX - 30}" y="${mainY + 12}" width="20" height="30" rx="3" fill="url(#es-tin-bus)" stroke="#334155"/>
      <circle cx="${centerX - 20}" cy="${mainY + 27}" r="5.5" fill="#475569" stroke="#0f172a" stroke-width="1.2"/>
      <!-- Zapata L2 -->
      <rect x="${centerX + 10}" y="${mainY + 12}" width="20" height="30" rx="3" fill="url(#es-copper-bus)" stroke="#78350f"/>
      <circle cx="${centerX + 20}" cy="${mainY + 27}" r="5.5" fill="#78350f" stroke="#0f172a" stroke-width="1.2"/>
      <text x="${centerX}" y="${mainY + 53}" text-anchor="middle" font-size="7.5" font-weight="900" fill="#fde68a" font-family="JetBrains Mono, monospace">ZAPATAS L1/L2 (#${escHtml(feeder.feederAwg)} AWG)</text>
    </g>`;
  }

  // Ventana central troquelada del frente muerto (en modo cover)
  if (mode === 'cover') {
    svg += `<rect x="${leftBrkX - 4}" y="${rowsStartY - 4}" width="${brkW * 2 + 20}" height="${numRows * slotH + 8}" rx="4" fill="#090d16" stroke="#475569" stroke-width="1.8"/>`;
    // Riel central divisorio entre columnas izquierda y derecha
    svg += `<rect x="${centerX - 5}" y="${rowsStartY - 2}" width="10" height="${numRows * slotH + 4}" fill="#1e293b"/>`;
  }

  // ========================================================================
  // DADOS TÉRMICOS ENCHUFABLES (1P, 2P, 3P), RESERVAS Y ETIQUETAS LATERALES
  // ========================================================================
  const renderedSpaces = new Set<number>();

  const drawSideSlot = (space: number, side: 'left' | 'right') => {
    const rowIdx = Math.floor((space - 1) / 2);
    const y = rowsStartY + rowIdx * slotH;
    const bx = side === 'left' ? leftBrkX : rightBrkX;
    const numX = side === 'left' ? leftBrkX - 15 : rightBrkX + brkW + 15;

    // Numeración troquelada de cada espacio en el metal
    svg += `<text x="${numX}" y="${y + slotH / 2 + 3.5}" text-anchor="middle" font-size="9.5" font-weight="900" fill="${mode === 'cover' ? '#1e293b' : '#94a3b8'}" font-family="JetBrains Mono, monospace">${space}</text>`;

    if (renderedSpaces.has(space)) return;

    const r = bySpace.get(space);
    if (!r || r.type === 'reserva') {
      renderedSpaces.add(space);
      // Espacio de reserva / tapón ciego troquelado
      if (mode === 'cover') {
        svg += `
        <g>
          <rect x="${bx + 1}" y="${y + 2}" width="${brkW - 2}" height="${slotH - 4}" rx="3" fill="#94a3b8" stroke="#475569" stroke-width="1.2" stroke-dasharray="4,2"/>
          <line x1="${bx + 10}" y1="${y + slotH / 2}" x2="${bx + brkW - 10}" y2="${y + slotH / 2}" stroke="#64748b" stroke-width="1" stroke-dasharray="2,2"/>
          <text x="${bx + brkW / 2}" y="${y + slotH / 2 - 3}" text-anchor="middle" font-size="7.5" font-weight="800" fill="#1e293b">TAPÓN CIEGO</text>
          <text x="${bx + brkW / 2}" y="${y + slotH / 2 + 9}" text-anchor="middle" font-size="7" font-weight="700" fill="#334155">RESERVA ${space}</text>
        </g>`;
      } else {
        svg += `
        <rect x="${bx + 4}" y="${y + 5}" width="${brkW - 8}" height="${slotH - 10}" rx="3" fill="#0f172a" fill-opacity="0.55" stroke="#334155" stroke-dasharray="3,3"/>
        <text x="${bx + brkW / 2}" y="${y + slotH / 2 + 3}" text-anchor="middle" font-size="7.5" font-weight="700" fill="#64748b">LIBRE (${space})</text>`;
      }
      // Etiqueta exterior discreta de reserva
      const lblW = 228;
      const lblX = side === 'left' ? 10 : svgW - lblW - 10;
      svg += `
      <rect x="${lblX}" y="${y + 6}" width="${lblW}" height="${slotH - 12}" rx="5" fill="${opts?.forPrint ? '#f1f5f9' : '#0f172a'}" stroke="#334155" stroke-width="1" stroke-dasharray="3,2"/>
      <text x="${lblX + 12}" y="${y + slotH / 2 + 3}" font-size="9" font-style="italic" fill="#64748b">Espacio ${space} — Reserva disponible</text>`;
      return;
    }

    // Circuito activo (1P, 2P o 3P en espacios consecutivos del mismo lado: space, space+2...)
    const cRow = r as ScheduleCircuitRow<Circuit>;
    const { idx, c, eng } = cRow;
    const poles = Math.max(1, Math.min(3, eng.poles || 1));
    for (let p = 0; p < poles; p++) renderedSpaces.add(space + p * 2);

    const totalH = poles * slotH - 4;
    const isSelected = idx === ui.selectedCircuitIdx;
    const isOn = !!c.breakerOn && !c.tripped;
    const isTripped = !!c.tripped;
    const cond = installedConductors(c, eng, rules);
    const acc = circuitAccent(c, poles);

    // Cable saliendo del borne del dado térmico (en modo interior abierto)
    if (mode === 'interior') {
      const lugX = side === 'left' ? bx + 10 : bx + brkW - 10;
      const gutterX = side === 'left' ? boxX + 54 + (rowIdx % 3) * 5 : boxX + boxW - 54 - (rowIdx % 3) * 5;
      for (let p = 0; p < poles; p++) {
        const wy = y + p * slotH + slotH / 2;
        const wColor = poles >= 2 ? (p === 1 ? '#dc2626' : '#020617') : c.phase === 'B' ? '#dc2626' : c.phase === 'C' ? '#2563eb' : '#020617';
        const outline = wColor === '#020617' ? '#94a3b8' : wColor;
        svg += `<path d="M ${lugX} ${wy} L ${gutterX} ${wy} L ${gutterX} ${boxY + 14}" fill="none" stroke="${outline}" stroke-width="${cond.trunk === '8' || cond.trunk === '6' ? 3.4 : 2.5}" stroke-linejoin="round"/>`;
      }
      // Cintillo amarillo identificador del cable
      const tagX = side === 'left' ? boxX + 42 : boxX + boxW - 76;
      svg += `
      <rect x="${tagX}" y="${y + 8}" width="34" height="12" rx="2" fill="#facc15" stroke="#713f12" stroke-width="0.7"/>
      <text x="${tagX + 17}" y="${y + 16.5}" text-anchor="middle" font-size="6.8" font-weight="900" fill="#0f172a" font-family="JetBrains Mono, monospace">${escHtml(c.id)}</text>`;
    }

    // Cuerpo moldeado realista del Dado Térmico (THQL / QO)
    const bodyStroke = isTripped ? '#ef4444' : isSelected ? '#38bdf8' : '#475569';
    svg += `
    <g class="cursor-pointer" data-action="toggleCircuitBreakerByIdx" data-arg="${idx}">
      <title>${escHtml(c.id)}: ${escHtml(c.name)} (${poles}P × ${eng.breakerAmps}A • Cable ${escHtml(cond.label)}${cond.groundLabel ? ` + T${cond.groundLabel}` : ''}) — Clic para accionar</title>
      <rect x="${bx + 1}" y="${y + 2}" width="${brkW - 2}" height="${totalH}" rx="4" fill="url(#es-breaker-body)" stroke="${bodyStroke}" stroke-width="${isSelected ? 2.2 : 1.3}"/>
      <!-- Bisel interno del dado -->
      <rect x="${bx + 5}" y="${y + 5}" width="${brkW - 10}" height="${totalH - 6}" rx="2.5" fill="none" stroke="#334155" stroke-width="0.8"/>`;

    // Tornillo borne exterior (visible sobre todo en modo interior, sutil en tapa)
    const screwX = side === 'left' ? bx + 11 : bx + brkW - 11;
    for (let p = 0; p < poles; p++) {
      const py = y + p * slotH + slotH / 2;
      if (mode === 'interior') {
        svg += `<circle cx="${screwX}" cy="${py}" r="4.2" fill="#cbd5e1" stroke="#475569" stroke-width="1"/>`;
        svg += `<line x1="${screwX - 2.5}" y1="${py}" x2="${screwX + 2.5}" y2="${py}" stroke="#1e293b" stroke-width="1"/>`;
      }
      // Sello grabado del modelo en el cuerpo del dado
      const txtX = side === 'left' ? bx + 28 : bx + brkW - 28;
      svg += `<text x="${txtX}" y="${py - 4}" text-anchor="middle" font-size="6.8" font-weight="800" fill="#94a3b8" font-family="JetBrains Mono, monospace">THQL</text>`;
      svg += `<text x="${txtX}" y="${py + 6}" text-anchor="middle" font-size="6.5" font-weight="700" fill="${poles >= 2 ? '#fda4af' : '#64748b'}" font-family="JetBrains Mono, monospace">${poles}P•10kA</text>`;
    }

    // Cavidad de la palanca y posición realista: hacia el CENTRO = ON, hacia AFUERA = OFF, al medio = TRIP
    const wellW = 44;
    const wellX = side === 'left' ? bx + brkW - wellW - 6 : bx + 6;
    svg += `<rect x="${wellX}" y="${y + 7}" width="${wellW}" height="${totalH - 10}" rx="3" fill="#020617" stroke="#1e293b" stroke-width="1"/>`;

    // Ventana Visi-Trip (naranja/roja brillante cuando se dispara por falla)
    if (isTripped) {
      const tripX = side === 'left' ? wellX - 8 : wellX + wellW + 2;
      svg += `<rect x="${tripX}" y="${y + totalH / 2 - 5}" width="6" height="14" rx="1.5" fill="#f97316" stroke="#fef08a" stroke-width="0.8"/>`;
    }

    // Posición horizontal de la palanca dentro de su cavidad
    let leverX: number;
    if (isTripped) {
      leverX = wellX + (wellW - 20) / 2;
    } else if (isOn) {
      // ON apunta hacia el centro del tablero (hacia las barras colectoras)
      leverX = side === 'left' ? wellX + wellW - 22 : wellX + 2;
    } else {
      // OFF apunta hacia afuera
      leverX = side === 'left' ? wellX + 2 : wellX + wellW - 22;
    }

    const leverCol = isTripped ? '#dc2626' : isOn ? '#1e293b' : '#475569';
    const tipCol = isTripped ? '#ef4444' : isOn ? '#059669' : '#64748b';

    // Palancas individuales + barra puente común (handle tie) si es 2P o 3P
    for (let p = 0; p < poles; p++) {
      const ly = y + p * slotH + 10;
      svg += `
      <rect x="${leverX}" y="${ly}" width="20" height="${slotH - 20}" rx="2.5" fill="${leverCol}" stroke="#cbd5e1" stroke-width="1"/>
      <rect x="${leverX + 2}" y="${ly + 2}" width="16" height="${slotH - 24}" rx="1.5" fill="${tipCol}"/>
      <text x="${leverX + 10}" y="${ly + (slotH - 20) / 2 + 3.5}" text-anchor="middle" font-size="9.5" font-weight="900" fill="#ffffff" font-family="JetBrains Mono, monospace">${eng.breakerAmps}</text>`;
    }
    if (poles >= 2) {
      // Barra de disparo común uniendo físicamente los polos
      svg += `<rect x="${leverX + 3}" y="${y + 12}" width="14" height="${totalH - 20}" rx="2" fill="${tipCol}" fill-opacity="0.92" stroke="#e2e8f0" stroke-width="1"/>`;
      svg += `<text x="${leverX + 10}" y="${y + totalH / 2 + 3.5}" text-anchor="middle" font-size="10" font-weight="900" fill="#ffffff" font-family="JetBrains Mono, monospace">${eng.breakerAmps}</text>`;
      svg += `<text x="${leverX + 10}" y="${y + totalH / 2 + 14}" text-anchor="middle" font-size="6.5" font-weight="900" fill="#fef08a">240V</text>`;
    }

    // Indicador ON / OFF grabado junto a la palanca
    const stText = isTripped ? 'TRIP' : isOn ? 'ON' : 'OFF';
    const stCol = isTripped ? '#f87171' : isOn ? '#34d399' : '#94a3b8';
    const stX = side === 'left' ? wellX + 9 : wellX + wellW - 9;
    if (isOn) {
      svg += `<text x="${stX}" y="${y + totalH / 2 + 3}" text-anchor="middle" font-size="6.8" font-weight="900" fill="${stCol}">ON</text>`;
    } else {
      const offX = side === 'left' ? wellX + wellW - 10 : wellX + 10;
      svg += `<text x="${offX}" y="${y + totalH / 2 + 3}" text-anchor="middle" font-size="6.8" font-weight="900" fill="${stCol}">${stText}</text>`;
    }
    svg += `</g>`;

    // ====================================================================
    // ETIQUETA ADHESIVA ROTULADA DEL CIRCUITO (A IZQUIERDA O DERECHA)
    // ====================================================================
    const lblW = 232;
    const lblX = side === 'left' ? 8 : svgW - lblW - 8;
    const lblH = totalH - 2;
    const lineEnd = side === 'left' ? leftBrkX - 24 : rightBrkX + brkW + 24;
    const lineStart = side === 'left' ? lblX + lblW : lblX;
    const midY = y + 2 + lblH / 2;

    svg += `
    <line x1="${lineStart}" y1="${midY}" x2="${lineEnd}" y2="${midY}" stroke="${isSelected ? '#38bdf8' : '#475569'}" stroke-width="1.3" stroke-dasharray="3,2"/>
    <g class="cursor-pointer" data-action="selectCircuit" data-arg="${idx}">
      <rect x="${lblX}" y="${y + 3}" width="${lblW}" height="${lblH}" rx="6" fill="#fffef7" stroke="${isSelected ? '#0284c7' : '#94a3b8'}" stroke-width="${isSelected ? 2.4 : 1.2}" filter="url(#es-drop-shadow)"/>
      <!-- Franja lateral de color por tipo de carga -->
      <rect x="${lblX}" y="${y + 3}" width="44" height="${lblH}" rx="5" fill="${acc.badgeBg}"/>
      <text x="${lblX + 22}" y="${midY - 3}" text-anchor="middle" font-size="10" font-weight="900" fill="#ffffff" font-family="JetBrains Mono, monospace">${escHtml(c.id)}</text>
      <text x="${lblX + 22}" y="${midY + 9}" text-anchor="middle" font-size="7" font-weight="900" fill="${acc.badgeTxt}">${acc.tag}</text>
      <!-- Descripción rotulada como en etiqueta real -->
      <text x="${lblX + 51}" y="${y + 17}" font-size="9.5" font-weight="900" fill="#0f172a">${escHtml((c.name || c.id).slice(0, 25))}</text>
      <text x="${lblX + 51}" y="${y + 30}" font-size="8" font-weight="700" fill="#334155" font-family="JetBrains Mono, monospace">${poles}P×${eng.breakerAmps}A • ${escHtml(cond.label)}${cond.groundLabel ? ` + T${escHtml(cond.groundLabel)}` : ''} • F:${escHtml(c.phase)}</text>
      ${
        poles >= 2
          ? `<text x="${lblX + 51}" y="${y + 44}" font-size="8" font-weight="700" fill="#be123c" font-family="JetBrains Mono, monospace">Espacios ${escHtml(cRow.spaceLabel)} • ${c.watts}W (${eng.activeCurrent.toFixed(1)}A) ${c.nodeId ? `• ${escHtml(c.nodeId)}` : ''}</text>`
          : ''
      }
    </g>`;
  };

  for (let r = 0; r < numRows; r++) {
    drawSideSlot(r * 2 + 1, 'left');
    drawSideSlot(r * 2 + 2, 'right');
  }

  // Pie de la caja térmica (certificación UL / NEC y resumen de barras)
  const footY = rowsStartY + numRows * slotH + 14;
  svg += `
  <rect x="${centerX - 165}" y="${footY}" width="330" height="32" rx="5" fill="#0f172a" stroke="#334155" stroke-width="1"/>
  <text x="${centerX}" y="${footY + 13}" text-anchor="middle" font-size="8.5" font-weight="800" fill="#e2e8f0" font-family="JetBrains Mono, monospace">
    Barra A: ${schedule.iBusA.toFixed(1)}A  |  Barra B: ${schedule.iBusB.toFixed(1)}A${is3Phase ? `  |  Barra C: ${schedule.iBusC.toFixed(1)}A` : ''}  |  Desb: ${feeder.percentD.toFixed(1)}%
  </text>
  <text x="${centerX}" y="${footY + 25}" text-anchor="middle" font-size="7.5" font-weight="700" fill="#34d399">
    ${escHtml(GROUND_LABELS[activeInstallRules().groundMode])}
  </text>
  </svg>`;

  return {
    svg,
    panelKey,
    hasMain,
    mainAmps,
    spacesUsed: schedule.spacesUsed,
    totalSpaces,
    spareSpaces: Math.max(0, totalSpaces - schedule.spacesUsed),
    sparePctActual: resolved.sparePctActual,
    panelUpgraded: resolved.upgraded,
    feederAwg: feeder.feederAwg,
    gndAwg: feeder.gndAwg,
    conduitSize: feeder.conduitSize,
  };
}

/** Sincroniza todos los selectores y casillas de Criterios de Obra y Dado Main en la pantalla. */
export function syncInstallCriteriaControls(): void {
  const r = activeInstallRules();
  const pb = project().panelBoard;
  const resolved = effectivePanelResolution();

  setFieldValue('criteria-trunk-awg', r.trunkMinAwg);
  setFieldValue('criteria-outlet-awg', r.outletDropAwg);
  setFieldValue('criteria-light-awg', r.lightingDropAwg);
  setFieldValue('criteria-ground-mode', r.groundMode);

  const gLight = byId<HTMLInputElement>('criteria-gnd-lighting');
  if (gLight) gLight.checked = !!r.groundToLighting;
  const gSw = byId<HTMLInputElement>('criteria-gnd-switches');
  if (gSw) gSw.checked = !!r.groundToSwitches;

  // Espejos en la vista de Caja Térmica (muestra la caja real con margen ≥30%)
  setFieldValue('tablero-panel-select', resolved.panelKey);
  setFieldValue('tablero-ground-mode', r.groundMode);
  setFieldValue('tablero-trunk-awg', r.trunkMinAwg);

  const hasMain = !!pb.hasMainBreaker;
  for (const id of ['chk-balanceo-has-main', 'chk-tablero-has-main', 'chk-criteria-has-main']) {
    const el = byId<HTMLInputElement>(id);
    if (el) el.checked = hasMain;
  }
  const mainVal = pb.mainBreakerAmps && pb.mainBreakerAmps > 0 ? String(pb.mainBreakerAmps) : 'auto';
  setFieldValue('balanceo-main-amps-select', mainVal);
  setFieldValue('tablero-main-amps-select', mainVal);
  byId('balanceo-main-amps-wrap')?.classList.toggle('hidden', !hasMain);
  byId('tablero-main-amps-wrap')?.classList.toggle('hidden', !hasMain);

  for (const m of ['cover', 'interior'] as const) {
    const btn = byId(`btn-tablero-mode-${m}`);
    if (btn) {
      btn.className =
        m === visualMode
          ? 'px-3 py-1.5 rounded-xl text-xs font-black bg-blue-600 text-white shadow transition'
          : 'px-3 py-1.5 rounded-xl text-xs font-bold text-slate-300 hover:text-white hover:bg-slate-800 transition';
    }
  }
}

/** Pinta la vista completa de Caja Térmica Realista (#viewport-tablero) y sincroniza controles. */
export function renderRealisticPanelView(): void {
  syncInstallCriteriaControls();
  const container = byId('realistic-panel-svg-wrap');
  if (!container) return;

  const res = buildRealisticPanelSvg();
  container.innerHTML = res.svg;

  setText(
    'tablero-spaces-badge',
    `${res.spacesUsed} ocupados + ${res.spareSpaces} reserva (+${res.sparePctActual}%) • ${res.totalSpaces} Esp.`,
  );
  setText(
    'tablero-main-summary',
    res.hasMain ? `Con Dado Main ${currentSystem().phases === 3 ? '3P' : '2P'}×${res.mainAmps}A` : 'Sin Dado Main (Zapatas Directas)',
  );
  setText('tablero-feeder-summary', `#${res.feederAwg} AWG + T#${res.gndAwg} (${res.conduitSize})`);

  // Tarjeta lateral del dado térmico seleccionado
  const c = selectedCircuit();
  const card = byId('tablero-selected-breaker-card');
  if (!card) return;
  if (!c) {
    card.innerHTML = '<div class="text-xs text-slate-400 italic">No hay circuitos en el plano todavía. Agrega elementos en el Paso 2.</div>';
    return;
  }
  const eng = computeCircuitNEC(c);
  const cond = installedConductors(c, eng, activeNetworkRules());
  const stateBadge = c.tripped
    ? '<span class="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black">🚨 DISPARADO (TRIP)</span>'
    : c.breakerOn
      ? '<span class="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-black">⚡ CERRADO (ON)</span>'
      : '<span class="px-2 py-0.5 rounded bg-slate-700 text-slate-200 text-[10px] font-black">⭕ ABIERTO (OFF)</span>';

  card.innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <span class="text-xs font-black text-sky-300 mono">${escHtml(c.id)} • ${eng.poles}P × ${eng.breakerAmps} A</span>
      ${stateBadge}
    </div>
    <div class="text-xs font-bold text-white">${escHtml(c.name || c.id)}</div>
    <div class="text-[11px] text-slate-300 space-y-1 bg-slate-950/80 p-2.5 rounded-xl border border-slate-800">
      <div><span class="text-slate-400">Fase / Barra:</span> <b class="mono text-amber-300">${escHtml(c.phase)}</b> (${eng.opVoltage} V)</div>
      <div><span class="text-slate-400">Carga / Corriente:</span> <b class="mono text-white">${c.watts} W (${eng.activeCurrent.toFixed(2)} A)</b></div>
      <div><span class="text-slate-400">Conductor activo:</span> <b class="mono text-emerald-300">${escHtml(cond.label)} THHN</b></div>
      <div><span class="text-slate-400">Tierra física:</span> <b class="mono text-emerald-400">${cond.groundLabel ? `${escHtml(cond.groundLabel)} AWG Verde` : 'Sin tierra (alumbrado)'}</b></div>
      <div><span class="text-slate-400">Caja destino:</span> <b class="mono text-sky-300">${escHtml(c.nodeId || 'Directo')}</b></div>
    </div>
    <div class="grid grid-cols-2 gap-1.5 pt-1">
      <button type="button" data-action="toggleSelectedBreaker" class="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-[11px] font-bold border border-slate-700 transition">
        ⚡ Accionar ON / OFF
      </button>
      <button type="button" data-action="cycleCircuitPhase" data-arg="${ui.selectedCircuitIdx}" class="py-1.5 px-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 text-[11px] font-bold border border-amber-500/40 transition">
        ⚖️ Cambiar Fase (${escHtml(c.phase)})
      </button>
    </div>`;
}

// ------------------------------------------------------------------ acciones de criterios y tablero
export function setPanelVisualMode(mode: PanelVisualMode): void {
  visualMode = mode === 'interior' ? 'interior' : 'cover';
  renderRealisticPanelView();
}

export function setHasMainBreaker(enabled: boolean): void {
  project().panelBoard.hasMainBreaker = enabled;
  userSettings.rememberInstallDefaults({ hasMainBreaker: enabled });
  refreshAllCalculations();
  showToast(
    enabled
      ? '🛡️ Dado térmico Main activado (incluido en caja térmica, unifilar y presupuesto)'
      : '🔩 Caja térmica en Zapatas Directas (sin dado Main, práctica habitual en El Salvador)',
  );
}

export function setMainBreakerAmps(value: string): void {
  const n = value === 'auto' ? null : parseInt(value, 10);
  project().panelBoard.mainBreakerAmps = n && STD_MAIN_BREAKERS.includes(n as (typeof STD_MAIN_BREAKERS)[number]) ? n : null;
  refreshAllCalculations();
  showToast(
    project().panelBoard.mainBreakerAmps
      ? `🛡️ Dado térmico Main ajustado a ${project().panelBoard.mainBreakerAmps} A`
      : '🛡️ Dado térmico Main en cálculo automático NEC',
  );
}

export function selectPanelModelFromTablero(panelKey: string): void {
  if (!PANEL_SPECS[panelKey]) return;
  setFieldValue('balanceo-panel-select', panelKey);
  const res = effectivePanelResolution();
  setFieldValue('tablero-panel-select', res.panelKey);
  refreshAllCalculations();
  if (res.upgraded) {
    showToast(
      `🛡️ Con ${res.spacesNeeded} polos instalados + ≥30% de reserva se asigna ${PANEL_SPECS[res.panelKey]!.name} (${res.spareSpaces} espacios libres)`,
    );
  } else {
    showToast(`🛡️ Caja térmica seleccionada: ${PANEL_SPECS[res.panelKey]!.name} (+${res.spareSpaces} espacios libres)`);
  }
}

export function setInstallRuleField(el: HTMLInputElement | HTMLSelectElement): void {
  const field = el.dataset.rule as keyof InstallRules | undefined;
  if (!field) return;
  const rules = activeInstallRules();
  const patch: Partial<InstallRules> = {};
  if (field === 'groundToLighting' || field === 'groundToSwitches') {
    const val = (el as HTMLInputElement).checked;
    rules[field] = val;
    patch[field] = val;
  } else if (field === 'trunkMinAwg') {
    const v = (['10', '12', 'nec'].includes(el.value) ? el.value : '10') as '10' | '12' | 'nec';
    rules.trunkMinAwg = v;
    patch.trunkMinAwg = v;
  } else if (field === 'outletDropAwg') {
    const v = (['12', '10', 'nec'].includes(el.value) ? el.value : '12') as '12' | '10' | 'nec';
    rules.outletDropAwg = v;
    patch.outletDropAwg = v;
  } else if (field === 'lightingDropAwg') {
    const v = (['14', '12', 'nec'].includes(el.value) ? el.value : '14') as '14' | '12' | 'nec';
    rules.lightingDropAwg = v;
    patch.lightingDropAwg = v;
  } else if (field === 'groundMode') {
    const v = (['sv_12', 'nec_upsize', 'all_12', 'all_10'].includes(el.value) ? el.value : 'sv_12') as GroundMode;
    rules.groundMode = v;
    patch.groundMode = v;
  }
  plan().installRules = { ...rules };
  userSettings.rememberInstallDefaults(patch);
  refreshAllCalculations();
  showToast('⚙️ Criterios de conductores y tierra actualizados en plano y presupuesto');
}

export type InstallPreset = 'sv_std' | 'sv_liviano' | 'con_main' | 'nec_strict';

export function applyInstallPreset(preset: InstallPreset): void {
  const pb = project().panelBoard;
  let next: Required<Pick<InstallRules, 'trunkMinAwg' | 'outletDropAwg' | 'lightingDropAwg' | 'groundMode' | 'groundToLighting' | 'groundToSwitches'>>;
  let main = false;
  let label = '';

  if (preset === 'sv_liviano') {
    next = { trunkMinAwg: '12', outletDropAwg: '12', lightingDropAwg: '14', groundMode: 'sv_12', groundToLighting: false, groundToSwitches: false };
    main = false;
    label = '🏡 Residencial Liviano (#12 a cajas, tierra #12, sin dado Main)';
  } else if (preset === 'con_main') {
    next = { trunkMinAwg: '10', outletDropAwg: '12', lightingDropAwg: '14', groundMode: 'sv_12', groundToLighting: false, groundToSwitches: false };
    main = true;
    label = '🏛️ Residencia Grande (troncal #10, tierra #12 en tomas, CON dado térmico Main)';
  } else if (preset === 'nec_strict') {
    next = { trunkMinAwg: '10', outletDropAwg: '12', lightingDropAwg: '14', groundMode: 'nec_upsize', groundToLighting: true, groundToSwitches: true };
    main = true;
    label = '📘 Norma NEC Estricta (tierra en todo + escalada NEC 250.122B + dado Main)';
  } else {
    next = { trunkMinAwg: '10', outletDropAwg: '12', lightingDropAwg: '14', groundMode: 'sv_12', groundToLighting: false, groundToSwitches: false };
    main = false;
    label = '🇸🇻 Estándar El Salvador (#10 a cajas, tierra #12 en tomas, sin dado Main)';
  }

  plan().installRules = { ...next };
  pb.hasMainBreaker = main;
  userSettings.rememberInstallDefaults({ ...next, hasMainBreaker: main });
  refreshAllCalculations();
  showToast(`✅ Perfil aplicado: ${label}`);
}

/** Imprime el esquema visual realista y etiquetado de la caja térmica (tapa + interior opcional). */
export function printPanelBoardVisual(): string {
  const res = buildRealisticPanelSvg({ mode: visualMode, forPrint: true });
  const cleanSvg = res.svg.replace(/\sdata-(action|arg)="[^"]*"/g, '');
  const spec = PANEL_SPECS[res.panelKey] ?? PANEL_SPECS.TLM1212C!;
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Caja Térmica Etiquetada — ${escHtml(activeProjectName())}</title>
  <style>
    body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:16px;font-size:11px}
    .head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #0284c7;padding-bottom:8px;margin-bottom:12px}
    h1{font-size:17px;margin:0} .muted{color:#475569}
    @media print{.no-print{display:none} body{margin:8mm}}
  </style></head><body>
  ${printButtonHtml('🖨️ Imprimir esquema realista de Caja Térmica')}
  <div class="head">
    <div>
      <h1>ESQUEMA REALISTA Y ETIQUETADO DE CAJA TÉRMICA</h1>
      <div class="muted">${escHtml(activeProjectName())} • Vista: ${visualMode === 'interior' ? 'Interior cableado y barras' : 'Frente metálico con etiquetas'}</div>
    </div>
    <div style="text-align:right;font-size:10.5px">
      <div><b>Caja térmica:</b> ${escHtml(spec.name)} (${res.spacesUsed}/${res.totalSpaces} espacios)</div>
      <div><b>Principal:</b> ${res.hasMain ? `Con Dado Térmico Main ${res.mainAmps} A` : 'Zapatas Directas (Sin Dado Main)'}</div>
      <div><b>Acometida:</b> #${escHtml(res.feederAwg)} AWG + Tierra #${escHtml(res.gndAwg)} en ${escHtml(res.conduitSize)}</div>
    </div>
  </div>
  <div>${cleanSvg}</div>
  </body></html>`;
  openPrintWindow(html, 'width=1050,height=860');
  showToast('🖨️ Esquema realista de Caja Térmica listo para imprimir / guardar PDF');
  return html;
}

export const tableroActions = {
  setPanelVisualMode: ({ arg }) => setPanelVisualMode(arg as PanelVisualMode),
  toggleHasMainBreaker: ({ checked }) => setHasMainBreaker(checked),
  setMainBreakerAmps: ({ value }) => setMainBreakerAmps(value),
  selectPanelModelFromTablero: ({ value }) => selectPanelModelFromTablero(value),
  setInstallRuleField: ({ el }) => setInstallRuleField(el as HTMLInputElement | HTMLSelectElement),
  applyInstallPreset: ({ arg }) => applyInstallPreset(arg as InstallPreset),
  printPanelBoardVisual: () => printPanelBoardVisual(),
} satisfies ActionMap;
