/**
 * Dibujo en vivo del plano 2D: grilla, calco, cotas, muros, cuartos, apagadores, tuberías con sus
 * rayitas, cajas de registro, tablero y salidas (con animación de corriente). Antes: src/legacy/07.
 * Se llama en cada cuadro de animación mientras la vista 2D está abierta.
 */
import type { ConduitSegment } from '../../core/bom/network.ts';
import type { BranchResult } from '../../core/nec/branch.ts';
import { computeCircuitNEC } from '../nec.ts';
import { plan, project, ui, view2D } from '../state.ts';
import { blueprintImage } from './fondo.ts';
import { canvas2d, ctx2d, worldToScreen } from './lienzo.ts';

type Ctx = CanvasRenderingContext2D;
interface Pt {
  x: number;
  y: number;
}

export function render2DFrame(): void {
  const ctx = ctx2d;
  const canvas = canvas2d;
  if (!ctx || !canvas || ui.currentViewport !== '2d') return;
  const p = plan();
  const s = project();
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // 1. Grilla métrica
  const stepPx = view2D.scale;
  ctx.strokeStyle = '#162032';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = view2D.offsetX % stepPx; x < w; x += stepPx) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = view2D.offsetY % stepPx; y < h; y += stepPx) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  // 2. Imagen del plano calibrada a escala real (calco)
  const opacity = p.bgOpacity ?? 0;
  if (ui.bgImageLoaded && opacity > 0.01) {
    const topLeft = worldToScreen(-p.widthM / 2, -p.heightM / 2);
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.drawImage(blueprintImage(), topLeft.x, topLeft.y, p.widthM * view2D.scale, p.heightM * view2D.scale);
    ctx.restore();
  }

  // 3. Cota general de la construcción (metros reales)
  const bb = p.bboxPct && p.bboxPct.xmax_pct > p.bboxPct.xmin_pct ? p.bboxPct : null;
  const cotaXMin = bb ? (bb.xmin_pct / 100 - 0.5) * p.widthM : -p.widthM / 2;
  const cotaXMax = bb ? (bb.xmax_pct / 100 - 0.5) * p.widthM : p.widthM / 2;
  const cotaZMin = bb ? (bb.ymin_pct / 100 - 0.5) * p.heightM : -p.heightM / 2;
  const cotaZMax = bb ? (bb.ymax_pct / 100 - 0.5) * p.heightM : p.heightM / 2;
  const tl = worldToScreen(cotaXMin, cotaZMin);
  const br = worldToScreen(cotaXMax, cotaZMax);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
  ctx.fillStyle = '#38bdf8';
  ctx.lineWidth = 1.4;
  ctx.font = 'bold 10px JetBrains Mono';
  ctx.textAlign = 'center';
  ctx.beginPath();
  ctx.moveTo(tl.x, tl.y - 14);
  ctx.lineTo(br.x, tl.y - 14);
  ctx.stroke();
  const dispW = p.realHouseWidthM || p.widthM;
  const dispH = p.realHouseLengthM || p.heightM;
  ctx.fillText(`◄ Cota Frente Construcción: ${dispW.toFixed(2)} m × Fondo: ${dispH.toFixed(2)} m ►`, (tl.x + br.x) / 2, tl.y - 19);

  // 4. Muros
  for (const wall of s.archWalls) {
    const p1 = worldToScreen(wall.x1, wall.z1);
    const p2 = worldToScreen(wall.x2, wall.z2);
    ctx.lineCap = 'square';
    strokeLine(ctx, p1, p2, 'rgba(71, 85, 105, 0.75)', Math.max(4, view2D.scale * 0.12));
    strokeLine(ctx, p1, p2, 'rgba(148, 163, 184, 0.85)', 1.2);
  }

  // 5. Ventanas y puertas
  for (const win of s.archWindows) {
    const q = worldToScreen(win.x, win.z);
    const lenPx = (win.width || 1.2) * view2D.scale;
    ctx.save();
    ctx.translate(q.x, q.y);
    ctx.rotate(win.rot || 0);
    ctx.fillStyle = 'rgba(2, 132, 199, 0.75)';
    ctx.fillRect(-lenPx / 2, -3, lenPx, 6);
    ctx.strokeStyle = '#bae6fd';
    ctx.strokeRect(-lenPx / 2, -3, lenPx, 6);
    ctx.restore();
  }
  for (const door of s.archDoors) {
    const q = worldToScreen(door.x, door.z);
    const rPx = (door.width || 0.85) * view2D.scale;
    ctx.save();
    ctx.translate(q.x, q.y);
    ctx.rotate(door.rot || 0);
    strokeLine(ctx, { x: -rPx / 2, y: 0 }, { x: -rPx / 2, y: -rPx * 0.8 }, '#f59e0b', 2.0);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
    ctx.lineWidth = 1.1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(-rPx / 2, 0, rPx * 0.8, -Math.PI / 2, 0);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 6. Nombres de los cuartos
  for (const rl of s.roomLabels) {
    const q = worldToScreen(rl.x, rl.z);
    ctx.save();
    ctx.font = '800 9.5px Inter';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(rl.text).width;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.beginPath();
    ctx.roundRect(q.x - tw / 2 - 4, q.y - 9, tw + 8, 13, 3);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(rl.text, q.x, q.y + 1);
    ctx.restore();
  }

  // 7. Lazos de control de apagadores (línea curva punteada hacia su luminaria)
  if (p.showSwitchesLayer) {
    for (const sw of s.switchControlLoops) {
      const ps = worldToScreen(sw.sx, sw.sz);
      const pt = worldToScreen(sw.tx, sw.tz);
      const ctrl = { x: (ps.x + pt.x) / 2 + (ps.y - pt.y) * 0.22, y: (ps.y + pt.y) / 2 + (pt.x - ps.x) * 0.22 };
      ctx.setLineDash([4, 3]);
      strokeCurve(ctx, ps, ctrl, pt, 'rgba(56, 189, 248, 0.90)', 1.6);
      ctx.setLineDash([]);
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(ps.x - 11, ps.y - 7, 22, 14, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7dd3fc';
      ctx.font = 'bold 8px JetBrains Mono';
      ctx.textAlign = 'center';
      ctx.fillText(sw.label, ps.x, ps.y + 3);
    }
  }

  // 8. Tuberías troncales, ramales, tramos manuales y cajas de registro
  const pPanel = worldToScreen(s.panelBoard.x, s.panelBoard.z);
  const segById = new Map((p.conduitSegments || []).map((seg) => [seg.id, seg]));
  if (p.showConduitsLayer) {
    // 8a. Troncales (S.E.P. → J-1 → J-2…) con un arco suave para no pisar los muros
    s.junctionNodes.forEach((jn, jIdx) => {
      const pNode = worldToScreen(jn.x, jn.z);
      const parent = jn.parentNode && jn.parentNode !== 'SEP' ? s.junctionNodes.find((n) => n.id === jn.parentNode) : null;
      const pParent = parent ? worldToScreen(parent.x, parent.z) : pPanel;
      const isSel = jIdx === ui.selectedNodeIdx;
      const ctrl = { x: (pParent.x + pNode.x) / 2 + (pParent.y - pNode.y) * 0.12, y: (pParent.y + pNode.y) / 2 + (pNode.x - pParent.x) * 0.12 };
      strokeCurve(ctx, pParent, ctrl, pNode, 'rgba(15, 23, 42, 0.85)', isSel ? 6.5 : 5.0);
      strokeCurve(ctx, pParent, ctrl, pNode, isSel ? '#fbbf24' : '#f59e0b', isSel ? 4.0 : 2.8);

      const len = Math.hypot(pNode.x - pParent.x, pNode.y - pParent.y);
      const trunkSeg = segById.get(`TRK-${jn.id}`);
      if (p.showTickMarksLayer && trunkSeg && len > 26) {
        drawConduitTickMarks(ctx, pParent, ctrl, pNode, trunkSeg);
      } else if (len > 42) {
        const mid = { x: 0.25 * pParent.x + 0.5 * ctrl.x + 0.25 * pNode.x, y: 0.25 * pParent.y + 0.5 * ctrl.y + 0.25 * pNode.y };
        const tag = `${jn.conduitTrade ?? ''} (${Array.isArray(jn.wires) ? jn.wires.length : 0}g)`;
        ctx.font = 'bold 7.5px JetBrains Mono';
        const tw = ctx.measureText(tag).width;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.6)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(mid.x - tw / 2 - 3, mid.y - 6, tw + 6, 11, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.textAlign = 'center';
        ctx.fillText(tag, mid.x, mid.y + 2.5);
      }
    });

    // 8b. Ramales desde cada caja hacia todas las salidas de cada circuito
    s.circuits.forEach((c, idx) => {
      const eng = computeCircuitNEC(c);
      const devices = [{ x: c.x, z: c.z, nodeId: c.nodeId }, ...(c.subDevices || [])];
      let stroke = '#64748b';
      if (c.tripped || (c.fault && c.fault !== 'none')) stroke = '#ef4444';
      else if (eng.isEnergized) {
        if (c.phase && c.phase.includes('-')) stroke = '#f43f5e';
        else if (c.iconType === 'gfci') stroke = '#fb923c';
        else if (c.iconType === 'lamp' || c.iconType === 'fan') stroke = '#eab308';
        else stroke = '#10b981';
      }
      devices.forEach((dev, dIdx) => {
        const pDev = worldToScreen(dev.x, dev.z);
        const nodeId = (dev.nodeId as string | undefined) || c.nodeId;
        const nodeObj = s.junctionNodes.find((n) => n.id === nodeId) || s.junctionNodes[0];
        const pNode = nodeObj ? worldToScreen(nodeObj.x, nodeObj.z) : pPanel;
        const distPx = Math.hypot(pDev.x - pNode.x, pDev.y - pNode.y);
        if (distPx < 4) return;
        const arch = dIdx % 2 === 0 ? 0.16 : -0.16;
        const ctrl = { x: (pNode.x + pDev.x) / 2 + (pNode.y - pDev.y) * arch, y: (pNode.y + pDev.y) / 2 + (pDev.x - pNode.x) * arch };
        const brSeg = segById.get(`BR-${c.id}-${dIdx}`);
        const isSegSel = !!brSeg && brSeg.id === p.selectedConduitSegId;
        const isCircSel = idx === ui.selectedCircuitIdx;
        strokeCurve(ctx, pNode, ctrl, pDev, isSegSel ? 'rgba(34, 211, 238, 0.9)' : 'rgba(15, 23, 42, 0.75)', isSegSel ? 5.2 : isCircSel ? 4.2 : 3.0);
        strokeCurve(ctx, pNode, ctrl, pDev, isSegSel ? '#22d3ee' : stroke, isCircSel || isSegSel ? 2.6 : 1.7);
        if (p.showTickMarksLayer && brSeg && distPx > 26) drawConduitTickMarks(ctx, pNode, ctrl, pDev, brSeg);
      });
    });

    // 8c. Tuberías trazadas a mano (A → B) con sus rayitas
    for (const seg of p.conduitSegments || []) {
      if (!seg.isManual) continue;
      const p1 = worldToScreen(seg.x1, seg.z1);
      const p2 = worldToScreen(seg.x2, seg.z2);
      const arch = seg.archSign || 0.08;
      const ctrl = { x: (p1.x + p2.x) / 2 + (p1.y - p2.y) * arch, y: (p1.y + p2.y) / 2 + (p2.x - p1.x) * arch };
      const isSel = seg.id === p.selectedConduitSegId;
      strokeCurve(ctx, p1, ctrl, p2, isSel ? 'rgba(34, 211, 238, 0.95)' : 'rgba(15, 23, 42, 0.85)', isSel ? 6.0 : 4.5);
      strokeCurve(ctx, p1, ctrl, p2, isSel ? '#22d3ee' : '#10b981', isSel ? 3.2 : 2.3);
      if (p.showTickMarksLayer && Math.hypot(p2.x - p1.x, p2.y - p1.y) > 20) drawConduitTickMarks(ctx, p1, ctrl, p2, seg);
    }

    // 8d. Cajas de registro (J-1…J-N)
    s.junctionNodes.forEach((jn, jIdx) => {
      const q = worldToScreen(jn.x, jn.z);
      const isSel = jIdx === ui.selectedNodeIdx;
      ctx.save();
      ctx.translate(q.x, q.y);
      if (isSel) {
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = isSel ? '#f59e0b' : '#0f172a';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-9, -9, 18, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isSel ? '#0f172a' : '#fde047';
      ctx.font = '800 8px JetBrains Mono';
      ctx.textAlign = 'center';
      ctx.fillText(jn.id, 0, 3);
      ctx.restore();
    });
  }

  // 9. Tablero principal S.E.P.
  drawPanelboard(ctx, pPanel.x, pPanel.y, s.panelBoard.mainBreakerOn);

  // 10. Salidas de cada circuito (principal + adicionales) con su animación
  s.circuits.forEach((c, idx) => {
    const eng = computeCircuitNEC(c);
    const isSel = idx === ui.selectedCircuitIdx;
    const pDev = worldToScreen(c.x, c.z);
    drawEquipment(ctx, { id: c.id, iconType: c.iconType, tripped: c.tripped }, eng, pDev.x, pDev.y, isSel, (c.deviceLabel as string | undefined) || null, true);
    for (const sd of c.subDevices || []) {
      const pSub = worldToScreen(sd.x, sd.z);
      drawEquipment(ctx, { id: c.id, iconType: sd.iconType || c.iconType, tripped: c.tripped }, eng, pSub.x, pSub.y, isSel, (sd.label as string | undefined) || null, false);
    }
  });

  // 11. Vistas previas: calibración en 2 clics, tubería A → B y lazo de apagador
  drawToolPreviews(ctx);
}

function drawToolPreviews(ctx: Ctx): void {
  const p = plan();
  const mw = view2D.mouseWorld;
  const pMouse = worldToScreen(mw.rawX, mw.rawZ);
  const cal = p.calibrationPts;

  if (ui.activeTool === 'calibrate' && Array.isArray(cal) && cal.length >= 1) {
    const a = cal[0]!;
    const b = cal[1];
    const c1 = worldToScreen(a.x, a.z);
    const c2 = b ? worldToScreen(b.x, b.z) : pMouse;
    const distM = b ? Math.hypot(b.x - a.x, b.z - a.z) : Math.hypot(mw.rawX - a.x, mw.rawZ - a.z);
    ctx.save();
    ctx.setLineDash([6, 4]);
    strokeLine(ctx, c1, c2, '#22d3ee', 2.5);
    ctx.setLineDash([]);
    [c1, c2].forEach((pt, i) => {
      ctx.fillStyle = '#0891b2';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '900 9px Inter';
      ctx.textAlign = 'center';
      ctx.fillText(i === 0 ? 'A' : 'B', pt.x, pt.y + 3);
    });
    distanceBadge(ctx, (c1.x + c2.x) / 2, (c1.y + c2.y) / 2 - 10, `${distM.toFixed(2)}m`, 'rgba(8, 51, 68, 0.92)', '#67e8f9', 56);
    ctx.restore();
  }

  const start = p.conduitStartPt;
  if (ui.activeTool === 'conduit' && start) {
    const s1 = worldToScreen(start.x, start.z);
    const dM = Math.hypot(mw.rawX - start.x, mw.rawZ - start.z);
    ctx.save();
    ctx.setLineDash([6, 4]);
    strokeLine(ctx, s1, pMouse, '#10b981', 2.6);
    ctx.setLineDash([]);
    distanceBadge(ctx, (s1.x + pMouse.x) / 2, (s1.y + pMouse.y) / 2 - 8, `${dM.toFixed(2)}m`, 'rgba(6, 78, 59, 0.92)', '#6ee7b7', 52);
    ctx.restore();
  }

  const sw = p.switchStartPt;
  if (ui.activeTool === 'switch_loop' && sw) {
    ctx.save();
    ctx.setLineDash([4, 3]);
    strokeLine(ctx, worldToScreen(sw.x, sw.z), pMouse, '#38bdf8', 2);
    ctx.setLineDash([]);
    ctx.restore();
  }
}

// ------------------------------------------------------------------ primitivas
function strokeLine(ctx: Ctx, a: Pt, b: Pt, color: string, width: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function strokeCurve(ctx: Ctx, a: Pt, ctrl: Pt, b: Pt, color: string, width: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo(ctrl.x, ctrl.y, b.x, b.y);
  ctx.stroke();
}

function distanceBadge(ctx: Ctx, mx: number, my: number, text: string, bg: string, fg: string, width: number): void {
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(mx - width / 2, my - 9, width, 15, 4);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.font = 'bold 9px JetBrains Mono';
  ctx.textAlign = 'center';
  ctx.fillText(text, mx, my + 2);
}

/**
 * Rayitas normativas de un tramo, en el punto medio de la curva y en orden:
 * fases → retornos → viajeros (raya completa), neutros (media raya), tierra (raya con punto).
 */
function drawConduitTickMarks(ctx: Ctx, p1: Pt, pCtrl: Pt, p2: Pt, seg: ConduitSegment): void {
  const counts: [kind: 'phase' | 'return' | 'traveler' | 'neutral' | 'ground', n: number, color: string][] = [
    ['phase', seg.phases || 0, '#f43f5e'],
    ['return', seg.returns || 0, '#38bdf8'],
    ['traveler', seg.travelers || 0, '#fbbf24'],
    ['neutral', seg.neutrals || 0, '#f8fafc'],
    ['ground', seg.grounds || 0, '#10b981'],
  ];
  const ticks = counts.flatMap(([kind, n, color]) => Array.from({ length: n }, () => ({ kind, color })));
  const totalWires = ticks.length;
  if (totalWires <= 0) return;

  const midX = 0.25 * p1.x + 0.5 * pCtrl.x + 0.25 * p2.x;
  const midY = 0.25 * p1.y + 0.5 * pCtrl.y + 0.25 * p2.y;
  const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
  const isSel = seg.id === plan().selectedConduitSegId;
  const visible = ticks.slice(0, 7);
  const spacing = 4.5;
  const span = (visible.length - 1) * spacing;

  ctx.save();
  ctx.translate(midX, midY);
  ctx.save();
  ctx.rotate(ang);
  ctx.fillStyle = isSel ? 'rgba(8, 51, 68, 0.94)' : 'rgba(15, 23, 42, 0.86)';
  ctx.strokeStyle = isSel ? '#22d3ee' : 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 1;
  const boxW = Math.max(22, span + 14);
  ctx.beginPath();
  ctx.roundRect(-boxW / 2, -8.5, boxW, 17, 4);
  ctx.fill();
  ctx.stroke();

  visible.forEach((tk, i) => {
    const tx = -span / 2 + i * spacing;
    ctx.strokeStyle = tk.color;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    if (tk.kind === 'neutral') {
      // Media raya del neutro (del centro hacia un lado, con pie corto)
      ctx.moveTo(tx - 1.5, 0);
      ctx.lineTo(tx + 2.5, -6.5);
      ctx.lineTo(tx + 4.5, -6.5);
      ctx.stroke();
    } else if (tk.kind === 'ground') {
      ctx.moveTo(tx - 2.5, 5.5);
      ctx.lineTo(tx + 2.5, -5.5);
      ctx.stroke();
      ctx.fillStyle = tk.color;
      ctx.beginPath();
      ctx.arc(tx + 2.5, -5.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.moveTo(tx - 3.0, 6.2);
      ctx.lineTo(tx + 3.0, -6.2);
      ctx.stroke();
    }
  });
  ctx.restore();

  // Número de hilos y calibre(s), debajo de las rayitas
  const badge = `${totalWires}H #${seg.awgLabel || seg.awg || '12'}`;
  ctx.font = 'bold 7px JetBrains Mono';
  const bw = ctx.measureText(badge).width;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.beginPath();
  ctx.roundRect(-bw / 2 - 2.5, 8.5, bw + 5, 9.5, 2.5);
  ctx.fill();
  ctx.fillStyle = isSel ? '#67e8f9' : '#e2e8f0';
  ctx.textAlign = 'center';
  ctx.fillText(badge, 0, 15.5);
  ctx.restore();
}

function drawPanelboard(ctx: Ctx, x: number, y: number, mainOn: boolean): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = mainOn ? '#10b981' : '#ef4444';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(-22, -14, 44, 28, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 9.5px JetBrains Mono';
  ctx.textAlign = 'center';
  ctx.fillText('S.E.P.', 0, 3);
  ctx.restore();
}

interface EquipmentLike {
  id: string;
  iconType?: string;
  tripped: boolean;
}

function glow(ctx: Ctx, inner: number, outer: number, rgba: string): void {
  const grad = ctx.createRadialGradient(0, 0, inner, 0, 0, outer);
  grad.addColorStop(0, rgba);
  grad.addColorStop(1, rgba.replace(/[\d.]+\)$/, '0)'));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, outer, 0, Math.PI * 2);
  ctx.fill();
}

function drawEquipment(ctx: Ctx, c: EquipmentLike, eng: BranchResult, x: number, y: number, isSelected: boolean, customTag: string | null, showCurrentBadge: boolean): void {
  const on = eng.isEnergized;
  ctx.save();
  ctx.translate(x, y);
  if (isSelected) {
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (c.iconType === 'fan') {
    if (on) glow(ctx, 3, 26, 'rgba(253, 224, 71, 0.5)');
    ctx.save();
    ctx.fillStyle = on ? 'rgba(253, 224, 71, 0.85)' : '#475569';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.2;
    for (let b = 0; b < 4; b++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.ellipse(11, 0, 8, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    label(ctx, 'V', 0, 2.5, '#0f172a', 'bold 7.5px JetBrains Mono');
  } else if (c.iconType === 'lamp') {
    if (on) glow(ctx, 2, 22, 'rgba(250, 204, 21, 0.70)');
    ctx.fillStyle = on ? '#fef08a' : '#334155';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Las 4 patitas del símbolo de luminaria
    ctx.strokeStyle = on ? '#facc15' : '#64748b';
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.lineTo(11, 0);
    ctx.moveTo(0, -11);
    ctx.lineTo(0, 11);
    ctx.stroke();
    if (customTag) label(ctx, customTag, 0, 2.5, '#0f172a', '900 7.5px JetBrains Mono');
  } else if (c.iconType === 'outlet120' || c.iconType === 'gfci') {
    const isGfci = c.iconType === 'gfci';
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = on ? (isGfci ? '#fb923c' : '#10b981') : '#64748b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-2.5, -7.5);
    ctx.lineTo(-2.5, 7.5);
    ctx.moveTo(2.5, -7.5);
    ctx.lineTo(2.5, 7.5);
    ctx.stroke();
    if (isGfci) label(ctx, 'GFCI', 0, -11, '#fb923c', 'bold 7px JetBrains Mono');
  } else {
    // Salida especial 240 V (estufa, secadora, calentador)
    ctx.fillStyle = '#1f1224';
    ctx.strokeStyle = on ? '#f43f5e' : '#64748b';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    label(ctx, '240V', 0, 2.5, '#fda4af', 'bold 7px JetBrains Mono');
  }

  if (showCurrentBadge) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.beginPath();
    ctx.roundRect(-22, 10, 44, 11, 3);
    ctx.fill();
    label(ctx, `${c.id} ${(eng.activeCurrent || 0).toFixed(1)}A`, 0, 18, c.tripped ? '#ef4444' : on ? '#34d399' : '#94a3b8', 'bold 7.5px JetBrains Mono');
  } else {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.beginPath();
    ctx.roundRect(-12, 10, 24, 10, 2);
    ctx.fill();
    label(ctx, c.id, 0, 17.5, '#cbd5e1', 'bold 7px JetBrains Mono');
  }
  ctx.restore();
}

function label(ctx: Ctx, text: string, x: number, y: number, color: string, font: string): void {
  ctx.fillStyle = color;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.fillText(text, x, y);
}
