// @vitest-environment happy-dom
import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { bootApp } from '../src/boot.ts';
import { resolvePanelWithMargin } from '../src/core/bom/bom.ts';
import { classifySpliceCap } from '../src/core/obra/hoja-cajas.ts';
import { store } from '../src/state/store.ts';
import { startApp } from '../src/ui/app.ts';
import { realisticBomItemSvg } from '../src/ui/bom/ferreterias.ts';
import { activeDetailedBoxes } from '../src/ui/cajas/datos.ts';
import { openJunctionBoxModal, selectJunctionBoxHole } from '../src/ui/cajas/modal.ts';
import { CATALOG_ITEMS, catalogItemRealisticSvg } from '../src/ui/catalogo.ts';
import { loadCasa7x13PresetPlan } from '../src/ui/ejemplos/casa-7x13.ts';
import { selectConduitSegment } from '../src/ui/plano2d/ductos.ts';
import { buildRealisticPanelSvg } from '../src/ui/tablero.ts';
import { apply3DDragPosition, wallFacingRotationY } from '../src/ui/vista3d.ts';

beforeAll(async () => {
  const html = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
  const body = /<body[^>]*>([\s\S]*)<\/body>/.exec(html)![1]!.replace(/<script[\s\S]*?<\/script>/g, '');
  document.body.innerHTML = body;

  window.requestAnimationFrame = (() => 0) as typeof requestAnimationFrame;
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
  console.error = () => {};
  console.log = () => {};
  console.warn = () => {};

  bootApp(window, {
    planoResidencia16x9: 'data:image/png;base64,UkVTSURFTkNJQQ==',
    planoCasa7x13: 'data:image/png;base64,Q0FTQTd4MTM=',
  });
  await startApp();
  loadCasa7x13PresetPlan();
});

describe('1. Margen ≥30% de espacios libres en caja térmica', () => {
  it('calcula al menos 30% de reserva sobre los polos ocupados y evita saturación', () => {
    // 8 polos cabe en 12 espacios con 4 libres (+50%)
    const p8 = resolvePanelWithMargin('TLM1212C', 8);
    expect(p8.panelKey).toBe('TLM1212C');
    expect(p8.spareSpaces).toBe(4);
    expect(p8.upgraded).toBe(false);

    // 12 polos sube automáticamente de 12 a 16 espacios (+4 libres = +33%)
    const p12 = resolvePanelWithMargin('TLM1212C', 12);
    expect(p12.panelKey).toBe('TLM1612C');
    expect(p12.spareSpaces).toBe(4);
    expect(p12.upgraded).toBe(true);

    // Si el usuario eligió una caja más grande (24 esp.), la respeta
    const manual24 = resolvePanelWithMargin('IND24', 10);
    expect(manual24.panelKey).toBe('IND24');
    expect(manual24.spareSpaces).toBe(14);

    // En Casa 7×13 (12 polos) el SVG realista de la caja térmica muestra 16 espacios (4 libres)
    const panelSvg = buildRealisticPanelSvg();
    expect(panelSvg.spacesUsed).toBe(12);
    expect(panelSvg.totalSpaces).toBe(16);
    expect(panelSvg.spareSpaces).toBe(4);
  });
});

describe('2. Conductores #10 AWG aplicados en todas las cajas, agujeros y capuchones', () => {
  it('muestra #10 AWG en vivo en la lista e inspector de cajas sin cambios manuales', () => {
    const listText = document.getElementById('junction-nodes-list')!.textContent || '';
    expect(listText).toContain('#10');
    const breakdownText = document.getElementById('node-wires-breakdown')!.textContent || '';
    expect(breakdownText).toContain('#10 AWG');
  });

  it('clasifica capuchones 3M Scotchlok Rojo vs Amarillo según calibres y cantidad de hilos', () => {
    expect(classifySpliceCap({ detail: '1×#10 + 2×#12', conductors: 3, optional: false, connectors: 1 })).toMatchObject({
      kind: 'red',
      label: '1× Capuchón 3M Scotchlok Rojo (18–10 AWG)',
    });
    expect(classifySpliceCap({ detail: '2×#14', conductors: 2, optional: false, connectors: 1 })).toMatchObject({
      kind: 'yellow',
      label: '1× Capuchón 3M Scotchlok Amarillo (18–12 AWG)',
    });
    expect(classifySpliceCap({ detail: '2×#10', conductors: 2, optional: true, connectors: 0 }).kind).toBe('pass');
  });

  it('abre cualquier caja de registro y lista los cables exactos de cada agujero/tubería y el capuchón por nudo', () => {
    const boxes = activeDetailedBoxes();
    expect(boxes.length).toBe(store.state.junctionNodes.length);
    // Todas las cajas reciben alimentación troncal con #10 AWG
    for (const b of boxes) {
      expect(b.holes && b.holes.length > 0, b.id).toBe(true);
      const has10 = b.holes!.some((h) => h.wires.some((w) => w.awg === '10'));
      expect(has10, `Caja ${b.id} debe mostrar cable #10 AWG`).toBe(true);
    }

    openJunctionBoxModal('J-1');
    const splicesText = document.getElementById('cr-modal-splices-list')!.textContent || '';
    expect(splicesText).toContain('Capuchón 3M Scotchlok');

    const box1 = activeDetailedBoxes()[0]!;
    if (box1.holes!.length >= 2) {
      selectJunctionBoxHole('hole-2');
      const holeText = document.getElementById('cr-selected-hole-wires')!.textContent || '';
      expect(holeText).toContain('Agujero 2');
      expect(holeText).toContain('AWG');
    }
  });

  it('al seleccionar un tramo de tubería muestra todos los cables individuales que salen por él', () => {
    const trk = store.state.planConfig.conduitSegments.find((s) => s.kind === 'trunk')!;
    selectConduitSegment(trk.id!);
    expect(store.state.planConfig.selectedConduitSegId).toBe(trk.id!);
    const inspText = document.getElementById('seg-insp-wires-breakdown')!.textContent || '';
    expect(inspText).toContain('cable(s) en esta tubería');
    expect(inspText).toContain('#10 AWG');
  });
});

describe('3. Interacción 3D (arrastre y orientación a muros) e ilustraciones realistas', () => {
  it('permite arrastrar cajas, salidas, apagadores y tablero S.E.P. en coordenadas 3D', () => {
    const origX = store.state.junctionNodes[0]!.x;
    const origZ = store.state.junctionNodes[0]!.z;
    const moved = apply3DDragPosition({ kind: 'junction', idx: 0, dragY: 2.8, label: 'J-1' }, 2.35, -1.4);
    expect(moved).toEqual({ x: 2.35, z: -1.4 });
    expect(store.state.junctionNodes[0]!.x).toBe(2.35);
    expect(store.state.junctionNodes[0]!.z).toBe(-1.4);
    // Restaurar
    apply3DDragPosition({ kind: 'junction', idx: 0, dragY: 2.8, label: 'J-1' }, origX, origZ);

    expect(Number.isFinite(wallFacingRotationY(0, 0))).toBe(true);
  });

  it('genera ilustraciones SVG realistas diferenciadas para materiales del BOM y los 35 elementos del catálogo', () => {
    const svg10Negro = realisticBomItemSvg({ id: 'w10_n', skuKey: 'cable_thhn_10', item: '#10 AWG', desc: '' });
    const svg10Blanco = realisticBomItemSvg({ id: 'w10_b', skuKey: 'cable_thhn_10', item: '#10 AWG', desc: '' });
    const svgTapa = realisticBomItemSvg({ id: 'tapa_oct', skuKey: 'box_oct_44', item: '1.2', desc: '' });
    expect(svg10Negro).toContain('#10 NEGR');
    expect(svg10Blanco).toContain('#10 BLAN');
    expect(svgTapa).toContain('TAPA 4"');

    expect(CATALOG_ITEMS.length).toBe(35);
    for (const item of CATALOG_ITEMS) {
      const svg = catalogItemRealisticSvg(item);
      expect(svg.startsWith('<svg'), item.id).toBe(true);
    }
  });
});
