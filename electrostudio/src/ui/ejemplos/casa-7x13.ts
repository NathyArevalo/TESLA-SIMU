/**
 * Ejemplo de arranque "Casa 7×13 m": plano eléctrico sin ductos (luminarias, apagadores, tomas y tablero)
 * del que la app diseña la instalación completa (cajas, tuberías, circuitos).
 * Antes: src/legacy/17 (CASA_7X13_VISION_JSON y loadCasa7x13PresetPlan).
 */
import type { VisionPlan } from '../../core/diseno/desde-plano.ts';
import { appAssets } from '../assets.ts';
import { byId, setFieldValue, setText } from '../dom.ts';
import { applyVisionPlan } from '../plano2d/desde-plano.ts';
import { syncConduitSegmentsFromTopology } from '../plano2d/ductos.ts';
import { blueprintImage } from '../plano2d/fondo.ts';
import { resetCanvasView, resize2DCanvas } from '../plano2d/lienzo.ts';
import { syncPlanMetricsInputs } from '../plano2d/medidas.ts';
import { renderProjectsManagerUI } from '../proyectos/gestor.ts';
import { setActiveProjectId } from '../proyectos/lista.ts';
import { plan, ui } from '../state.ts';
import { showToast } from '../toast.ts';
import { highlightPresetButton } from './botones.ts';

/** Simbología del plano Casa 7×13 en porcentajes de la imagen (formato del escáner con IA). */
export const CASA_7X13_VISION: VisionPlan = {"titulo_plano":"CASA 7x13 PLANO ELÉCTRICO Y DE DISTRIBUCIÓN (SIN MOBILIARIO)","dimensiones_reales":{"ancho_construccion_m":7,"largo_construccion_m":13,"altura_muros_m":2.8},"bbox_dibujo_pct":{"xmin_pct":26,"ymin_pct":11.4,"xmax_pct":65.6,"ymax_pct":87.8},"habitaciones":[{"id":"H1","nombre":"Dormitorio 1","cx_pct":36.8,"cy_pct":23},{"id":"H2","nombre":"Baño 1","cx_pct":33.8,"cy_pct":39.5},{"id":"H3","nombre":"Dormitorio 2","cx_pct":33.8,"cy_pct":53.5},{"id":"H4","nombre":"Baño 2","cx_pct":33.8,"cy_pct":66.8},{"id":"H5","nombre":"Dormitorio Principal","cx_pct":36.8,"cy_pct":79.5},{"id":"H6","nombre":"Pasillo","cx_pct":44.4,"cy_pct":55},{"id":"H7","nombre":"Lavandería","cx_pct":56.5,"cy_pct":16.5},{"id":"H8","nombre":"Sala / Comedor / Cocina","cx_pct":56.5,"cy_pct":42},{"id":"H9","nombre":"Cochera / Jardín","cx_pct":57.3,"cy_pct":75}],"muros":[{"x1_pct":26,"y1_pct":11.4,"x2_pct":47.8,"y2_pct":11.4},{"x1_pct":26,"y1_pct":11.4,"x2_pct":26,"y2_pct":87.8},{"x1_pct":26,"y1_pct":87.8,"x2_pct":47.8,"y2_pct":87.8},{"x1_pct":47.8,"y1_pct":11.4,"x2_pct":47.8,"y2_pct":21},{"x1_pct":47.8,"y1_pct":21,"x2_pct":65.6,"y2_pct":21},{"x1_pct":47.8,"y1_pct":14.5,"x2_pct":65.6,"y2_pct":14.5},{"x1_pct":65.6,"y1_pct":14.5,"x2_pct":65.6,"y2_pct":62.4},{"x1_pct":47.8,"y1_pct":62.4,"x2_pct":65.6,"y2_pct":62.4},{"x1_pct":47.8,"y1_pct":21,"x2_pct":47.8,"y2_pct":72},{"x1_pct":47.8,"y1_pct":72,"x2_pct":47.8,"y2_pct":87.8},{"x1_pct":26,"y1_pct":34.6,"x2_pct":41.5,"y2_pct":34.6},{"x1_pct":26,"y1_pct":44.2,"x2_pct":41.5,"y2_pct":44.2},{"x1_pct":26,"y1_pct":62.4,"x2_pct":41.5,"y2_pct":62.4},{"x1_pct":26,"y1_pct":71.5,"x2_pct":41.5,"y2_pct":71.5},{"x1_pct":41.5,"y1_pct":34.6,"x2_pct":41.5,"y2_pct":71.5}],"puertas":[{"x_pct":44,"y_pct":41.5,"rot_deg":90,"width_m":0.9},{"x_pct":39.5,"y_pct":37.5,"rot_deg":0,"width_m":0.8},{"x_pct":39.5,"y_pct":58,"rot_deg":0,"width_m":0.8},{"x_pct":39.5,"y_pct":68.5,"rot_deg":0,"width_m":0.8},{"x_pct":44,"y_pct":73,"rot_deg":90,"width_m":0.9},{"x_pct":55.5,"y_pct":23.5,"rot_deg":0,"width_m":0.9},{"x_pct":52.5,"y_pct":59.5,"rot_deg":0,"width_m":0.9}],"ventanas":[{"x_pct":36.8,"y_pct":11.4,"rot_deg":0,"width_m":1.2},{"x_pct":26,"y_pct":39.5,"rot_deg":90,"width_m":0.8},{"x_pct":26,"y_pct":53,"rot_deg":90,"width_m":1.2},{"x_pct":26,"y_pct":67,"rot_deg":90,"width_m":0.8},{"x_pct":36.8,"y_pct":87.8,"rot_deg":0,"width_m":1.2},{"x_pct":61.5,"y_pct":62.4,"rot_deg":0,"width_m":1.2}],"tablero_sep":{"x_pct":66,"y_pct":86.8,"habitacion":"Cochera / Jardín"},"luminarias":[{"id":"L1","tipo":"luminaria_techo","etiqueta":"a","x_pct":36.8,"y_pct":23,"habitacion":"Dormitorio 1","watts":100},{"id":"L2","tipo":"luminaria_techo","etiqueta":"b","x_pct":54.8,"y_pct":16,"habitacion":"Lavandería","watts":60},{"id":"L3","tipo":"luminaria_techo","etiqueta":"c","x_pct":33.8,"y_pct":38.3,"habitacion":"Baño 1","watts":60},{"id":"L4","tipo":"luminaria_techo","etiqueta":"d","x_pct":33.8,"y_pct":53,"habitacion":"Dormitorio 2","watts":100},{"id":"L5","tipo":"luminaria_techo","etiqueta":"e","x_pct":36.8,"y_pct":64.8,"habitacion":"Baño 2","watts":60},{"id":"L6","tipo":"luminaria_techo","etiqueta":"f","x_pct":37.8,"y_pct":79,"habitacion":"Dormitorio Principal","watts":100},{"id":"L7","tipo":"luminaria_techo","etiqueta":"g","x_pct":44.4,"y_pct":60,"habitacion":"Pasillo","watts":60},{"id":"L8","tipo":"luminaria_techo","etiqueta":"h","x_pct":55.6,"y_pct":30.5,"habitacion":"Sala / Comedor / Cocina","watts":100},{"id":"L9","tipo":"ventilador","etiqueta":"v","x_pct":58.8,"y_pct":38,"habitacion":"Sala / Comedor / Cocina","watts":75},{"id":"L10","tipo":"luminaria_techo","etiqueta":"i","x_pct":56.8,"y_pct":51.5,"habitacion":"Sala / Comedor / Cocina","watts":100},{"id":"L11","tipo":"luminaria_exterior","etiqueta":"j","x_pct":57.3,"y_pct":75,"habitacion":"Cochera / Jardín","watts":100}],"interruptores":[{"id":"S1","etiqueta":"Sc","x_pct":27.8,"y_pct":15.3,"habitacion":"Dormitorio 1","controla_luminaria_id":"L1"},{"id":"S2","etiqueta":"Sa","x_pct":46.2,"y_pct":33.2,"habitacion":"Dormitorio 1","controla_luminaria_id":"L1"},{"id":"S3","etiqueta":"S","x_pct":49,"y_pct":16,"habitacion":"Lavandería","controla_luminaria_id":"L2"},{"id":"S4","etiqueta":"S","x_pct":39.5,"y_pct":39,"habitacion":"Baño 1","controla_luminaria_id":"L3"},{"id":"S5","etiqueta":"S","x_pct":39.5,"y_pct":58,"habitacion":"Dormitorio 2","controla_luminaria_id":"L4"},{"id":"S6","etiqueta":"S","x_pct":39.5,"y_pct":66,"habitacion":"Baño 2","controla_luminaria_id":"L5"},{"id":"S7","etiqueta":"Sc","x_pct":27.8,"y_pct":73.5,"habitacion":"Dormitorio Principal","controla_luminaria_id":"L6"},{"id":"S8","etiqueta":"Sa","x_pct":45.6,"y_pct":74,"habitacion":"Dormitorio Principal","controla_luminaria_id":"L6"},{"id":"S9","etiqueta":"S","x_pct":48.4,"y_pct":35.8,"habitacion":"Sala / Comedor / Cocina","controla_luminaria_id":"L8"},{"id":"S10","etiqueta":"Sc","x_pct":56.5,"y_pct":60.2,"habitacion":"Sala / Comedor / Cocina","controla_luminaria_id":"L10"},{"id":"S11","etiqueta":"Sc","x_pct":49.3,"y_pct":86.8,"habitacion":"Cochera / Jardín","controla_luminaria_id":"L11"}],"tomacorrientes":[{"id":"T1","tipo":"toma_120v","x_pct":28.1,"y_pct":28.2,"habitacion":"Dormitorio 1","watts":180},{"id":"T2","tipo":"toma_120v","x_pct":44.5,"y_pct":13.8,"habitacion":"Dormitorio 1","watts":180},{"id":"T3","tipo":"toma_240v_secadora","x_pct":60.8,"y_pct":14.5,"habitacion":"Lavandería","watts":5000},{"id":"T4","tipo":"toma_gfci","x_pct":63.5,"y_pct":17.5,"habitacion":"Lavandería","watts":180},{"id":"T5","tipo":"toma_240v_estufa","x_pct":63.2,"y_pct":26.5,"habitacion":"Sala / Comedor / Cocina","watts":8000},{"id":"T6","tipo":"toma_120v","x_pct":49.5,"y_pct":47.5,"habitacion":"Sala / Comedor / Cocina","watts":180},{"id":"T7","tipo":"toma_120v","x_pct":64.3,"y_pct":51.5,"habitacion":"Sala / Comedor / Cocina","watts":180},{"id":"T8","tipo":"toma_120v","x_pct":61.4,"y_pct":63.3,"habitacion":"Sala / Comedor / Cocina","watts":180},{"id":"T9","tipo":"toma_120v","x_pct":28.1,"y_pct":52.3,"habitacion":"Dormitorio 2","watts":180},{"id":"T10","tipo":"toma_120v","x_pct":29.5,"y_pct":61.5,"habitacion":"Dormitorio 2","watts":180},{"id":"T11","tipo":"toma_gfci","x_pct":36.8,"y_pct":64.7,"habitacion":"Baño 2","watts":180},{"id":"T12","tipo":"toma_120v","x_pct":28.1,"y_pct":85,"habitacion":"Dormitorio Principal","watts":180},{"id":"T13","tipo":"toma_120v","x_pct":45.5,"y_pct":84.5,"habitacion":"Dormitorio Principal","watts":180}]};

export function loadCasa7x13PresetPlan(): void {
  setActiveProjectId('plan_casa_7x13_ia');
  const src = appAssets().planoCasa7x13;
  blueprintImage().src = src;
  ui.bgImageLoaded = true;
  const preview = byId<HTMLImageElement>('scanner-preview-img');
  if (preview) preview.src = src;

  const p = plan();
  p.bgOpacity = 0.84;
  p.showBgImage = true;
  p.showConduitsLayer = true;
  p.showSwitchesLayer = true;
  setFieldValue('slider-blueprint-opacity', 84);
  setText('lbl-bg-opacity', '84%');

  applyVisionPlan(CASA_7X13_VISION, 7.0, 13.0, 2.8);
  syncPlanMetricsInputs();
  syncConduitSegmentsFromTopology();
  highlightPresetButton('casa7x13');
  renderProjectsManagerUI();
  setTimeout(() => {
    resize2DCanvas();
    resetCanvasView();
  }, 60);
  showToast('✨ Plano CASA 7×13m cargado con Instalación Eléctrica Virtual Lógica (9 Cajas J-1..J-9, 11 Luces, 11 Apagadores, 13 Tomas)');
}
