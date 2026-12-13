/**
 * Aplica al proyecto la instalación diseñada a partir de la simbología de un plano
 * (src/core/diseno/desde-plano.ts): medidas, muros, cuartos, tablero, cajas, apagadores y circuitos.
 */
import { designFromVisionPlan, type PlanDesign, type VisionPlan } from '../../core/diseno/desde-plano.ts';
import { refreshAllCalculations } from '../app.ts';
import { syncDetailedBoxesWithPlan } from '../cajas/datos.ts';
import { renderBoxTabs } from '../cajas/modal.ts';
import { setFieldValue, setText } from '../dom.ts';
import { plan, project, ui } from '../state.ts';
import { rebuild3DArchitecture } from '../vista3d.ts';
import { resetCanvasView } from './lienzo.ts';

/** Diseña e instala en el plano activo. Medidas reales (m) opcionales: si faltan, las del escáner. */
export function applyVisionPlan(vision: VisionPlan, realW?: number, realL?: number, wallH?: number): PlanDesign {
  const p = plan();
  const s = project();
  const d = designFromVisionPlan(vision, realW, realL, wallH, p.wallHeightM);

  p.bboxPct = d.bboxPct ?? undefined;
  p.realHouseWidthM = d.realW;
  p.realHouseLengthM = d.realL;
  p.widthM = d.sheetW;
  p.heightM = d.sheetH;
  p.wallHeightM = d.wallH;
  p.aspectRatio = d.sheetW / d.sheetH;
  setFieldValue('cal-width-m', d.realW.toFixed(2));
  setFieldValue('cal-height-m', d.realL.toFixed(2));
  setText('plan-dimensions-badge', `${d.realW.toFixed(1)}m × ${d.realL.toFixed(1)}m • H: ${d.wallH.toFixed(2)}m`);
  if (d.title) setText('loaded-plan-name', d.title);

  s.archWalls = d.archWalls;
  s.archDoors = d.archDoors;
  s.archWindows = d.archWindows;
  s.roomLabels = d.roomLabels;
  s.panelBoard = d.panelBoard;
  s.junctionNodes = d.junctionNodes;
  s.switchControlLoops = d.switchControlLoops;
  s.circuits = d.circuits;
  ui.selectedNodeIdx = 0;
  ui.selectedCircuitIdx = 0;

  // El detalle de cajas (CR-1…CR-9) pasa a describir las cajas de este plano
  syncDetailedBoxesWithPlan(d.junctionNodes);
  renderBoxTabs();

  rebuild3DArchitecture();
  refreshAllCalculations();
  resetCanvasView();
  return d;
}
