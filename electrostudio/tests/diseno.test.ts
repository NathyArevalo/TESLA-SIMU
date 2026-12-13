/**
 * Instalación diseñada a partir de la simbología de un plano (src/core/diseno/desde-plano.ts):
 * cajas por cuarto, árbol de tuberías desde el tablero, agrupación de circuitos y lazos de apagadores.
 */
import { describe, expect, it } from 'vitest';
import { designFromVisionPlan, type VisionPlan } from '../src/core/diseno/desde-plano.ts';
import { CASA_7X13_VISION } from '../src/ui/ejemplos/casa-7x13.ts';

describe('instalación desde la simbología del plano', () => {
  const d = designFromVisionPlan(CASA_7X13_VISION, 7.0, 13.0, 2.8);

  it('Casa 7×13: 15 muros, una caja de registro por cuarto (9) y 10 circuitos', () => {
    expect(d.archWalls).toHaveLength(15);
    expect(d.junctionNodes).toHaveLength(9);
    expect(d.counts).toEqual({ lights: 11, switches: 11, outlets: 13 });
    expect(d.switchControlLoops).toHaveLength(11);
    expect(d.circuits).toHaveLength(10);
  });

  it('la hoja completa se escala desde el recuadro de la construcción (7 m ocupan el 39.6 % del ancho)', () => {
    expect(d.realW).toBe(7);
    expect(d.realL).toBe(13);
    expect(d.sheetW).toBeCloseTo(7 / 0.396, 2);
    expect(d.sheetH).toBeCloseTo(13 / 0.764, 2);
    expect(d.bboxPct).toEqual(CASA_7X13_VISION.bbox_dibujo_pct);
  });

  it('cajas numeradas desde la más cercana al tablero, en árbol (J-1 sale del S.E.P.)', () => {
    const [j1, ...rest] = d.junctionNodes;
    expect(j1!.id).toBe('J-1');
    expect(j1!.parentNode).toBe('SEP');
    const ids = new Set(d.junctionNodes.map((n) => n.id));
    for (const n of rest) expect(n.parentNode === 'SEP' || ids.has(n.parentNode)).toBe(true);
    const dist = (n: { x: number; z: number }) => Math.hypot(n.x - d.panelBoard.x, n.z - d.panelBoard.z);
    expect(dist(j1!)).toBeLessThanOrEqual(Math.min(...rest.map(dist)));
  });

  it('agrupa hasta 4 luminarias o 4 tomas por circuito; GFCI y 240 V van dedicados', () => {
    const byIcon = (icon: string) => d.circuits.filter((c) => c.iconType === icon);
    const lighting = d.circuits.filter((c) => c.iconType === 'lamp' || c.iconType === 'fan');
    expect(lighting.map((c) => 1 + c.subDevices.length)).toEqual([4, 4, 3]);
    expect(byIcon('outlet120').map((c) => 1 + c.subDevices.length)).toEqual([4, 4, 1]);
    expect(byIcon('gfci').every((c) => c.watts === 1500 && c.subDevices.length === 0)).toBe(true);
    const p240 = byIcon('outlet240');
    expect(p240.map((c) => c.phase)).toEqual(['A-B', 'A-B']);
    expect(p240.map((c) => c.watts).sort()).toEqual([5000, 8000]);
  });

  it('los circuitos de 120 V alternan fase A / B para quedar balanceados', () => {
    const phases = d.circuits.filter((c) => c.phase !== 'A-B').map((c) => c.phase);
    phases.forEach((ph, i) => expect(ph).toBe(i % 2 === 0 ? 'A' : 'B'));
  });

  it('cada salida cuelga de la caja de su cuarto', () => {
    const bath = d.junctionNodes.find((n) => n.roomName === 'Baño 2')!;
    const gfciBath = d.circuits.find((c) => c.name === 'Toma GFCI Baño 2 (NEC 210.11)')!;
    expect(gfciBath.nodeId).toBe(bath.id);
  });

  it('ningún punto queda con coordenadas inválidas', () => {
    const pts = [
      ...d.junctionNodes,
      ...d.circuits,
      ...d.circuits.flatMap((c) => c.subDevices),
      ...d.switchControlLoops.flatMap((s) => [{ x: s.sx, z: s.sz }, { x: s.tx, z: s.tz }]),
    ];
    expect(pts.every((p) => Number.isFinite(p.x) && Number.isFinite(p.z))).toBe(true);
  });

  it('plano sin cuartos ni simbología: una caja J-1 de partida y ningún circuito', () => {
    const empty = designFromVisionPlan({}, 10, 8, 2.6);
    expect(empty.junctionNodes.map((n) => n.id)).toEqual(['J-1']);
    expect(empty.circuits).toEqual([]);
    expect(empty.archWalls).toEqual([]);
    expect(empty.wallH).toBe(2.6);
  });

  it('acepta el formato viejo de una sola lista de símbolos', () => {
    const plan: VisionPlan = {
      simbolos_electricos: [
        { tipo: 'tablero', x_pct: 90, y_pct: 90 },
        { tipo: 'luminaria', x_pct: 30, y_pct: 30, habitacion: 'Sala' },
        { tipo: 'apagador 3 vías', x_pct: 20, y_pct: 30, habitacion: 'Sala' },
        { tipo: 'toma 240V', x_pct: 70, y_pct: 40, habitacion: 'Cocina' },
      ],
    };
    const r = designFromVisionPlan(plan, 10, 10, 2.8);
    expect(r.counts).toEqual({ lights: 1, switches: 1, outlets: 1 });
    expect(r.switchControlLoops[0]!.label).toBe('S3');
    expect(r.circuits.map((c) => c.phase)).toEqual(['A', 'A-B']);
  });

  it('resultado completo congelado (si cambia, Vitest muestra la diferencia)', () => {
    expect(d).toMatchSnapshot();
  });
});
