/**
 * Documentos de obra: directorio de circuitos del tablero y hoja de obra por caja de registro.
 *
 * Plano de prueba (cuentas a mano en cada caso):
 *   S.E.P. (0,0) ── J-1 (4,0) ── J-2 (8,0)
 *   C-1 alumbrado 120 V (barra A): luminaria en J-1 con su apagador S, y otra luminaria en J-2
 *   C-2 tomas 120 V (barra B): dos tomas que bajan de J-1
 *   C-3 secadora 240 V: pasa por J-1 sin conectarse y baja de J-2
 */
import { describe, expect, it } from 'vitest';
import { buildConduitNetwork, type NetworkCircuit } from '../src/core/bom/network.ts';
import { sizeBranchCircuit } from '../src/core/nec/branch.ts';
import { computePanelSchedule } from '../src/core/nec/panel.ts';
import { SYSTEM_CONFIGS } from '../src/core/nec/tables.ts';
import { buildCircuitDirectory } from '../src/core/obra/directorio.ts';
import { buildBoxWorkSheets, type BoxWorkSheet } from '../src/core/obra/hoja-cajas.ts';

const sys = SYSTEM_CONFIGS['120/240-2']!;
const plan = { wallHeightM: 2.8, panelHeightM: 1.65, outletHeightM: 0.4, switchHeightM: 1.2 };
const ctx = { system: sys, panel: { x: 0, z: 0 }, plan, ambientFactor75: 0.94, energized: false };
const size = (c: NetworkCircuit) => sizeBranchCircuit(c as never, ctx);

const nodes = [
  { id: 'J-1', roomName: 'Sala', parentNode: 'SEP', x: 4, z: 0, conduitTrade: '3/4"' },
  { id: 'J-2', roomName: 'Lavandería', parentNode: 'J-1', x: 8, z: 0, conduitTrade: '3/4"' },
];
const circuits = [
  {
    id: 'C-1', name: 'Iluminación Sala y Lavandería', iconType: 'lamp', phase: 'A', watts: 300, pf: 1, continuous: true,
    x: 4, z: 2, nodeId: 'J-1', mountY: 2.75, subDevices: [{ iconType: 'lamp', x: 8, z: 2, nodeId: 'J-2', mountY: 2.75 }],
  },
  {
    id: 'C-2', name: 'Tomas Sala', iconType: 'outlet120', phase: 'B', watts: 1800, pf: 0.9, continuous: false,
    x: 5, z: -2, nodeId: 'J-1', mountY: 0.4, subDevices: [{ iconType: 'outlet120', x: 6, z: -2, nodeId: 'J-1', mountY: 0.4 }],
  },
  { id: 'C-3', name: 'Secadora 240V', iconType: 'outlet240', phase: 'A-B', watts: 5000, pf: 0.95, continuous: true, x: 8, z: -3, nodeId: 'J-2', mountY: 0.65 },
];
const switchLoops = [{ label: 'S', sx: 3, sz: 3, tx: 4, tz: 2 }];

const network = buildConduitNetwork({ panel: { x: 0, z: 0 }, nodes, circuits, switchLoops, plan, size });
const sheets = buildBoxWorkSheets({ network, nodes, circuits });
const sheet = (id: string) => sheets.find((s) => s.id === id)!;
const splice = (s: BoxWorkSheet, circuitId: string | null, role: string) => s.splices.find((x) => x.circuitId === circuitId && x.role === role);

describe('red de tuberías: qué pasa en cada caja', () => {
  it('cada caja sabe qué salidas se conectan ahí y por qué cajas sigue cada circuito', () => {
    expect(network.boxes.get('J-1')).toEqual([
      { circuitId: 'C-1', taps: [0], continuesTo: ['J-2'] },
      { circuitId: 'C-2', taps: [0, 1], continuesTo: [] },
      { circuitId: 'C-3', taps: [], continuesTo: ['J-2'] },
    ]);
    expect(network.boxes.get('J-2')).toEqual([
      { circuitId: 'C-1', taps: [1], continuesTo: [] },
      { circuitId: 'C-3', taps: [0], continuesTo: [] },
    ]);
  });
});

describe('hoja de obra por caja de registro', () => {
  it('J-1: llega del tablero, sigue a J-2, 3 bajadas a salidas y la del apagador', () => {
    const s = sheet('J-1');
    expect(s.room).toBe('Sala');
    expect(s.from).toBe('Tablero S.E.P.');
    expect(s.incoming?.id).toBe('TRK-J-1');
    expect(s.outgoing.map((r) => r.id)).toEqual(['TRK-J-2']);
    expect(s.drops.map((d) => d.id).sort()).toEqual(['BR-C-1-0', 'BR-C-2-0', 'BR-C-2-1']);
    expect(s.switches.map((w) => [w.switchLabel, w.circuitId])).toEqual([['S', 'C-1']]);
    expect(s.circuits.find((c) => c.id === 'C-3')).toMatchObject({ passThrough: true, continuesTo: ['J-2'] });
  });

  it('J-1: empalmes del alumbrado (fase al apagador, neutro a la luminaria, retorno de 2)', () => {
    const s = sheet('J-1');
    // fase: 1 que llega + 1 que sigue a J-2 (#10) + 1 que baja al apagador (#14)
    expect(splice(s, 'C-1', 'fase')).toMatchObject({ detail: '2×#10 + 1×#14', conductors: 3, connectors: 1, optional: false });
    // neutro: 1 que llega + 1 que sigue (#10) + 1 a la luminaria (#14)
    expect(splice(s, 'C-1', 'neutro')).toMatchObject({ detail: '2×#10 + 1×#14', conductors: 3 });
    expect(splice(s, 'C-1', 'retorno')).toMatchObject({ conductors: 2, connectors: 1 });
  });

  it('J-1: las tomas llegan en #10 y bajan en #12 (la fase roja de la barra B se une con las negras)', () => {
    const s = sheet('J-1');
    expect(splice(s, 'C-2', 'fase')).toMatchObject({ detail: '1×#10 + 2×#12', conductors: 3, connectors: 1 });
    expect(splice(s, 'C-2', 'neutro')).toMatchObject({ detail: '1×#10 + 2×#12', conductors: 3 });
    // la secadora solo pasa: sin empalmes
    expect(s.splices.some((x) => x.circuitId === 'C-3')).toBe(false);
  });

  it('J-1: una sola tierra por tubería; se empalman la que llega, la que sigue y las de las tomas', () => {
    expect(splice(sheet('J-1'), null, 'tierra')).toMatchObject({ detail: '2×#10 + 2×#12', conductors: 4, connectors: 1 });
    expect(sheet('J-1').connectors).toBe(6);
  });

  it('J-1: los conductores no caben en caja octagonal ni cuadrada 4×4×2-1/8 (NEC 314.16) y se avisa', () => {
    const s = sheet('J-1');
    // Llegan: C-1 2×#10 (5.0) + C-2 2×#10 (5.0) + C-3 3×#10 (7.5) + tierra #10 (2.5); bajan: luminaria 2×#14 (4.0) + tomas 4×#12 (9.0)
    expect(s.box.usedIn3).toBeCloseTo(33, 2);
    expect(s.box).toMatchObject({ type: 'square', overfull: true });
    expect(s.notes.some((n) => n.includes('314.16'))).toBe(true);
  });

  it('J-2: la secadora (una sola salida, mismo calibre) puede pasar corrida; la luz se empalma porque llega en #10 y baja en #14', () => {
    const s = sheet('J-2');
    expect(splice(s, 'C-1', 'fase')).toMatchObject({ detail: '1×#10 + 1×#14', conductors: 2, optional: false, connectors: 1 });
    expect(splice(s, 'C-1', 'neutro')).toMatchObject({ detail: '1×#10 + 1×#14', optional: false, connectors: 1 });
    expect(s.splices.filter((x) => x.circuitId === 'C-3').map((x) => [x.color, x.optional])).toEqual([
      ['negro', true],
      ['rojo', true],
      ['blanco', true],
    ]);
    // la tierra sí se empalma (y se une a la caja metálica)
    expect(splice(s, null, 'tierra')).toMatchObject({ detail: '2×#10', connectors: 1 });
    expect(s.connectors).toBe(3); // fase y neutro de la luz + tierra
  });
});

describe('directorio de circuitos del tablero (NEC 408.4)', () => {
  const schedule = computePanelSchedule(circuits, { panelSpaces: 8, system: sys, size });
  const dir = buildCircuitDirectory({ rows: schedule.rows, panelSpaces: 8, boxes: nodes, conductorLabel: (_c, eng) => `#${eng.finalAwg}` });

  it('impares a la izquierda y pares a la derecha; el breaker de 2 polos ocupa dos espacios del mismo lado', () => {
    expect(dir.rows.map((r) => [r.left.space, r.left.circuitId ?? r.left.kind, r.right.space, r.right.circuitId ?? r.right.kind])).toEqual([
      [1, 'C-1', 2, 'C-3'],
      [3, 'C-2', 4, 'C-3'],
      [5, 'spare', 6, 'spare'],
      [7, 'spare', 8, 'spare'],
    ]);
    expect(dir.rows[1]!.right.kind).toBe('continuation');
    expect(dir.circuits).toBe(3);
    expect(dir.spares).toBe(4);
  });

  it('cada circuito dice para qué es, dónde está, su breaker y su conductor', () => {
    expect(dir.rows[0]!.left).toMatchObject({
      description: 'Iluminación Sala y Lavandería',
      // el nombre ya dice los cuartos: solo las cajas
      where: 'J-1, J-2',
      outlets: 2,
      breaker: '1P × 15 A',
      conductor: '#14',
      bus: 'A',
      tags: [],
    });
    // la secadora no dice el cuarto en su nombre: se agrega
    expect(dir.rows[0]!.right).toMatchObject({ where: 'J-2 (Lavandería)', breaker: '2P × 30 A', tags: ['240 V'] });
    expect(dir.rows[2]!.left.description).toBe('RESERVA (espacio libre)');
  });
});
