import { describe, expect, it } from 'vitest';
import golden from './fixtures/bom-golden.json';
import {
  SYSTEM_CONFIGS,
  buildConduitNetwork,
  conduitFill,
  egcForBreaker,
  installedConductors,
  parseSwitchLabel,
  sizeBranchCircuit,
  type NetworkCircuit,
  type NetworkInput,
} from '../src/core/index.ts';

const sys = SYSTEM_CONFIGS['120/240-2'];
const plan = { wallHeightM: 2.8, panelHeightM: 1.65, outletHeightM: 0.4, switchHeightM: 1.2 };
const sizeCtx = { system: sys, panel: { x: 0, z: 0 }, plan, ambientFactor75: 0.94, energized: false };

function net(partial: Partial<NetworkInput>) {
  return buildConduitNetwork({
    panel: { x: 0, z: 0 },
    nodes: [],
    circuits: [],
    switchLoops: [],
    plan,
    size: (c: NetworkCircuit) => sizeBranchCircuit(c as never, sizeCtx),
    ...partial,
  });
}

const lamp = (id: string, x: number, z: number, nodeId: string): NetworkCircuit & Record<string, unknown> => ({
  id, iconType: 'lamp', phase: 'A', watts: 300, pf: 1, continuous: true, x, z, nodeId, mountY: 2.75,
});
// 1800 W / (120 V × 0.9) = 16.7 A → no alcanza el #14 (15 A) → #12 con breaker de 20 A
const outlets = (id: string, x: number, z: number, nodeId: string, phase = 'A'): NetworkCircuit & Record<string, unknown> => ({
  id, iconType: 'outlet120', phase, watts: 1800, pf: 0.9, continuous: false, x, z, nodeId, mountY: 0.4,
});
const seg = (n: ReturnType<typeof net>, id: string) => n.segments.find((s) => s.id === id)!;

describe('Red de tuberías: dibuja los mismos tramos que la versión anterior', () => {
  it.each(golden.scenarios.map((s) => [s.name, s] as const))('%s', (_n, s) => {
    const i = s.input;
    const ctx = { system: SYSTEM_CONFIGS[i.systemKey], panel: i.panel, plan: i.plan, ambientFactor75: 0.94, energized: false };
    const n = buildConduitNetwork({
      panel: i.panel,
      nodes: i.nodes,
      circuits: i.circuits as unknown as NetworkCircuit[],
      switchLoops: i.switchLoops,
      plan: i.plan,
      size: (c) => sizeBranchCircuit(c as never, ctx),
    });
    const geometry = n.segments.map((g) => ({
      id: g.id, kind: g.kind, fromId: g.fromId, toId: g.toId, x1: g.x1, z1: g.z1, x2: g.x2, z2: g.z2,
      archSign: g.archSign, length2D: g.length2D, dropsM: g.dropsM,
    }));
    expect(geometry).toEqual(s.expected.segmentsGeometry);
  });
});

describe('Red de tuberías: conductores por tramo', () => {
  it('una troncal lleva también los circuitos de las cajas siguientes', () => {
    const n = net({
      nodes: [
        { id: 'J-1', x: 4, z: 0, parentNode: 'SEP' },
        { id: 'J-2', x: 8, z: 0, parentNode: 'J-1' },
      ],
      circuits: [lamp('C-1', 4, 2, 'J-1'), outlets('C-2', 8, 2, 'J-2')],
    });
    const t1 = seg(n, 'TRK-J-1');
    const t2 = seg(n, 'TRK-J-2');
    expect(t1.phases).toBe(2); // C-1 y C-2
    expect(t1.neutrals).toBe(2);
    expect(t2.phases).toBe(1); // solo C-2
    expect(t1.awgLabel).toBe('10'); // luces y tomas llegan a las cajas en #10
    expect(seg(n, 'BR-C-1-0').awg).toBe('14'); // la luminaria baja en #14
  });

  it('práctica de obra: el circuito de luces también llega a la caja en #10; luminaria y apagador bajan en #14', () => {
    const n = net({
      nodes: [{ id: 'J-1', x: 4, z: 0 }],
      circuits: [lamp('C-1', 4, 3, 'J-1')],
      switchLoops: [{ label: 'S', sx: 2, sz: 3, tx: 4, tz: 3 }],
    });
    expect(seg(n, 'TRK-J-1').wires.map((w) => w.role + '#' + w.awg).sort()).toEqual(['neutral#10', 'phase#10']);
    expect(seg(n, 'BR-C-1-0').wires.map((w) => w.role + '#' + w.awg).sort()).toEqual(['neutral#14', 'phase#14']);
    expect(seg(n, 'SW-1').wires.every((w) => w.awg === '14')).toBe(true);
  });

  it('circuito de 240 V más grande: troncal y bajada con su calibre calculado (más grueso que #10)', () => {
    // 9600 W / 240 V = 40 A continuos → 50 A × 1.25… el cálculo NEC pide más que #10
    const estufa = { id: 'C-9', iconType: 'outlet240', phase: 'A-B', watts: 9600, pf: 1, continuous: true, x: 4, z: 3, nodeId: 'J-1' };
    const n = net({ nodes: [{ id: 'J-1', x: 4, z: 0 }], circuits: [estufa] });
    const calc = sizeBranchCircuit(estufa as never, sizeCtx).finalAwg;
    expect(['8', '6', '4']).toContain(calc);
    expect(seg(n, 'TRK-J-1').wires.find((w) => w.role === 'phase')?.awg).toBe(calc);
    expect(seg(n, 'BR-C-9-0').wires.find((w) => w.role === 'phase')?.awg).toBe(calc);
  });

  it('equipo de 240 V y 20 A: llega en #10; en criterio El Salvador (sv_12) lleva tierra #12, y en NEC 250.122(B) sube a #10', () => {
    const ac = { id: 'C-8', iconType: 'outlet240', phase: 'A-B', watts: 3500, pf: 0.92, continuous: true, x: 4, z: 3, nodeId: 'J-1' };
    const eng = sizeBranchCircuit(ac as never, sizeCtx);
    expect([eng.finalAwg, eng.breakerAmps]).toEqual(['12', 20]);
    const tSv = seg(net({ nodes: [{ id: 'J-1', x: 4, z: 0 }], circuits: [ac] }), 'TRK-J-1');
    expect(tSv.wires.filter((w) => w.role === 'phase').map((w) => w.awg)).toEqual(['10', '10']);
    expect(tSv.wires.find((w) => w.role === 'ground')?.awg).toBe('12');

    const tNec = seg(net({ nodes: [{ id: 'J-1', x: 4, z: 0 }], circuits: [ac], rules: { groundMode: 'nec_upsize' } }), 'TRK-J-1');
    expect(tNec.wires.find((w) => w.role === 'ground')?.awg).toBe('10');
  });

  it('una sola tierra por tubería (NEC 250.122(C)): #12 en tomas 20 A (El Salvador), o #10 si pasa un circuito ≥30 A', () => {
    const n = net({
      nodes: [{ id: 'J-1', x: 4, z: 0, parentNode: 'SEP' }],
      circuits: [lamp('C-1', 4, 2, 'J-1'), outlets('C-2', 5, 2, 'J-1'), { ...outlets('C-3', 6, 2, 'J-1'), iconType: 'gfci' }],
    });
    const t = seg(n, 'TRK-J-1');
    expect(t.grounds).toBe(1);
    expect(t.wires.find((w) => w.role === 'ground')?.awg).toBe('12'); // práctica El Salvador: tomas 120V llevan tierra #12
  });

  it('práctica El Salvador: fases y neutro llegan a la caja en #10, tierra en #12, y cada toma baja con 3 × #12', () => {
    const n = net({ nodes: [{ id: 'J-1', x: 4, z: 0 }], circuits: [outlets('C-2', 4, 3, 'J-1')] });
    const t = seg(n, 'TRK-J-1');
    expect(t.wires.map((w) => w.role + '#' + w.awg).sort()).toEqual(['ground#12', 'neutral#10', 'phase#10']);
    const drop = seg(n, 'BR-C-2-0');
    expect(drop.wires.map((w) => w.role + '#' + w.awg + (w.color ? ':' + w.color : '')).sort()).toEqual([
      'ground#12',
      'neutral#12',
      'phase#12:black',
    ]);
    expect(drop.dropsM).toBeCloseTo(2.8 - 0.4, 9); // bajada del cielo a la toma
  });

  it('toma con breaker de 30 A: la bajada no puede ser #12 (NEC 240.4(D))', () => {
    const big = { ...outlets('C-5', 4, 3, 'J-1'), watts: 3000, pf: 1 }; // 25 A → breaker 30 A, #10
    const n = net({ nodes: [{ id: 'J-1', x: 4, z: 0 }], circuits: [big] });
    expect(seg(n, 'BR-C-5-0').awg).toBe('10');
  });

  it('ramal a luminaria: fase + neutro, sin tierra (el retorno va por la bajada al apagador)', () => {
    const n = net({ nodes: [{ id: 'J-1', x: 4, z: 0 }], circuits: [lamp('C-1', 4, 3, 'J-1')] });
    const b = seg(n, 'BR-C-1-0');
    expect([b.phases, b.returns, b.neutrals, b.grounds]).toEqual([1, 0, 1, 0]);
    expect(seg(n, 'TRK-J-1').grounds).toBe(0); // tubería solo de alumbrado: sin tierra
  });

  it('las reglas de obra se pueden cambiar: tierra también a luminarias y apagadores', () => {
    const n = net({
      nodes: [{ id: 'J-1', x: 4, z: 0 }],
      circuits: [lamp('C-1', 4, 3, 'J-1')],
      switchLoops: [{ label: 'S', sx: 2, sz: 3, tx: 4, tz: 3 }],
      rules: { groundToLighting: true, groundToSwitches: true },
    });
    expect(seg(n, 'BR-C-1-0').grounds).toBe(1);
    expect(seg(n, 'SW-1').grounds).toBe(1);
  });

  it('calentador 240 V: dos fases y tierra, sin neutro', () => {
    const heater = { id: 'C-9', iconType: 'heater', phase: 'A-B', watts: 4500, pf: 1, continuous: true, x: 4, z: 3, nodeId: 'J-1' };
    const n = net({ nodes: [{ id: 'J-1', x: 4, z: 0 }], circuits: [heater] });
    const b = seg(n, 'BR-C-9-0');
    expect([b.phases, b.neutrals, b.grounds]).toEqual([2, 0, 1]);
    expect(b.wires.filter((w) => w.role === 'phase').map((w) => w.color)).toEqual(['black', 'red']);
  });

  it('en la troncal la fase B va en rojo; la bajada a la toma siempre en negro', () => {
    const n = net({ nodes: [{ id: 'J-1', x: 4, z: 0 }], circuits: [outlets('C-2', 4, 3, 'J-1', 'B')] });
    expect(seg(n, 'TRK-J-1').wires.find((w) => w.role === 'phase')?.color).toBe('red');
    expect(seg(n, 'BR-C-2-0').wires.find((w) => w.role === 'phase')?.color).toBe('black');
  });

  it('plano sin cajas: el ramal sale del tablero en #10 y suma la subida al cielo', () => {
    const n = net({ circuits: [lamp('C-1', 3, 0, '')] });
    expect(seg(n, 'BR-C-1-0').dropsM).toBeCloseTo(0.15 + 1.15, 9);
    expect(seg(n, 'BR-C-1-0').awg).toBe('10');
  });

  it('la tubería crece si los conductores no caben al 40 % (NEC Cap. 9)', () => {
    const many = Array.from({ length: 10 }, (_, k) => outlets(`C-${k}`, 9, k, 'J-1', k % 2 ? 'B' : 'A'));
    const n = net({ nodes: [{ id: 'J-1', x: 4, z: 0, conduitTrade: '1/2"' }], circuits: many });
    const t = seg(n, 'TRK-J-1');
    expect(t.requiredTrade).not.toBe('1/2"');
    expect(t.conduitTrade).toBe(t.requiredTrade);
    expect(t.fillPct).toBeLessThanOrEqual(40);
  });

  it('las rayitas editadas a mano reemplazan el conteo automático', () => {
    const n = net({
      nodes: [{ id: 'J-1', x: 4, z: 0 }],
      circuits: [lamp('C-1', 4, 3, 'J-1')],
      overrides: { 'BR-C-1-0': { phases: 3 } },
    });
    const b = seg(n, 'BR-C-1-0');
    expect(b.overridden).toBe(true);
    expect(b.phases).toBe(3);
    expect(b.neutrals).toBe(1);
  });

  it('editar una rayita en una troncal mezclada no cambia el calibre de los demás conductores', () => {
    // Sin el mínimo de #10 a las cajas, la troncal lleva #14 (luz) y #12 (tomas) mezclados
    const n = net({
      nodes: [{ id: 'J-1', x: 4, z: 0 }],
      circuits: [lamp('C-1', 4, 2, 'J-1'), outlets('C-2', 5, 2, 'J-1')],
      overrides: { 'TRK-J-1': { phases: 3, returns: 0, travelers: 0, neutrals: 2, grounds: 1 } }, // como guarda el Paso 4
      rules: { trunkMinAwg: null },
    });
    const t = seg(n, 'TRK-J-1');
    expect(t.phases).toBe(3);
    const phaseAwgs = t.wires.filter((w) => w.role === 'phase').flatMap((w) => Array(w.count).fill(w.awg));
    expect(phaseAwgs.sort()).toEqual(['12', '12', '14']); // el #14 de la luz se conserva
  });

  it('quitar una rayita reduce solo ese tipo de conductor', () => {
    const n = net({
      nodes: [{ id: 'J-1', x: 4, z: 0 }],
      circuits: [lamp('C-1', 4, 2, 'J-1'), outlets('C-2', 5, 2, 'J-1')],
      overrides: { 'TRK-J-1': { neutrals: 1 } },
    });
    const t = seg(n, 'TRK-J-1');
    expect([t.phases, t.neutrals, t.grounds]).toEqual([2, 1, 1]);
  });

  it('no se cuelga si las cajas forman un ciclo por error', () => {
    const n = net({
      nodes: [
        { id: 'J-1', x: 4, z: 0, parentNode: 'J-2' },
        { id: 'J-2', x: 8, z: 0, parentNode: 'J-1' },
      ],
      circuits: [lamp('C-1', 4, 2, 'J-1')],
    });
    expect(n.segments.length).toBeGreaterThan(0);
  });
});

describe('Bajadas a apagadores', () => {
  const loopNet = (label: string) =>
    net({ nodes: [{ id: 'J-1', x: 4, z: 0 }], circuits: [lamp('C-1', 4, 3, 'J-1')], switchLoops: [{ label, sx: 2, sz: 3, tx: 4, tz: 3 }] });

  it.each([
    ['S', [1, 1, 0]],
    ['SS', [1, 2, 0]],
    ['S S SF', [1, 3, 0]],
    ['S3', [0, 1, 2]],
    ['S3 S', [1, 1, 2]],
    ['S3 S3', [0, 2, 4]],
  ] as const)('%s → [alimentación, retornos, viajeros] = %j', (label, expected) => {
    const s = seg(loopNet(label), 'SW-1');
    expect([s.phases, s.returns, s.travelers]).toEqual(expected);
    expect(s.grounds).toBe(0); // práctica de obra: sin tierra al apagador (activable con groundToSwitches)
    expect(s.neutrals).toBe(0);
  });

  it('largo de la bajada: horizontal × 1.05 + altura del cielo al apagador', () => {
    const s = seg(loopNet('S'), 'SW-1');
    expect(s.length2D).toBe(2.1);
    expect(s.dropsM).toBe(1.6);
  });

  it('cuenta mecanismos por etiqueta', () => {
    expect(parseSwitchLabel('S S SF')).toEqual({ singles: 3, threeWays: 0, mechanisms: 3 });
    expect(parseSwitchLabel('S3 S')).toEqual({ singles: 1, threeWays: 1, mechanisms: 2 });
    expect(parseSwitchLabel('SS')).toEqual({ singles: 2, threeWays: 0, mechanisms: 2 });
    expect(parseSwitchLabel(undefined)).toEqual({ singles: 1, threeWays: 0, mechanisms: 1 });
  });
});

describe('Conductor instalado (cuadro de balanceo, unifilar y directorio)', () => {
  it('tomas "#10/#12" y luces "#10/#14" (del tablero a las cajas / bajada); 240 V con su calibre', () => {
    expect(installedConductors({ iconType: 'outlet120' }, { poles: 1, finalAwg: '14', breakerAmps: 15 }).label).toBe('#10/#12');
    expect(installedConductors({ iconType: 'gfci' }, { poles: 1, finalAwg: '12', breakerAmps: 20 }).label).toBe('#10/#12');
    expect(installedConductors({ iconType: 'lamp' }, { poles: 1, finalAwg: '14', breakerAmps: 15 }).label).toBe('#10/#14');
    expect(installedConductors({ iconType: 'lamp' }, { poles: 1, finalAwg: '14', breakerAmps: 15 }).detail).toBe(
      '#10 AWG del tablero a las cajas de registro · #14 AWG en la bajada a cada luminaria y apagador',
    );
    // luces con breaker de 20 A: la bajada no puede ser #14 (NEC 240.4(D))
    expect(installedConductors({ iconType: 'lamp' }, { poles: 1, finalAwg: '12', breakerAmps: 20 }).label).toBe('#10/#12');
    expect(installedConductors({ iconType: 'outlet240' }, { poles: 2, finalAwg: '10', breakerAmps: 30 }).label).toBe('#10');
    expect(installedConductors({ iconType: 'outlet240' }, { poles: 2, finalAwg: '12', breakerAmps: 20 }).label).toBe('#10/#12');
    expect(installedConductors({ iconType: 'outlet240' }, { poles: 2, finalAwg: '8', breakerAmps: 40 }).label).toBe('#8');
  });

  it('si el cálculo NEC pide más que la práctica, manda el cálculo', () => {
    expect(installedConductors({ iconType: 'outlet120' }, { poles: 1, finalAwg: '8', breakerAmps: 20 }).label).toBe('#8/#12');
  });
});

describe('Utilidades NEC de la red', () => {
  it('tierra de equipos por breaker (Tabla 250.122)', () => {
    expect([15, 20, 30, 60, 100, 200].map(egcForBreaker)).toEqual(['14', '12', '10', '10', '8', '6']);
  });

  it('relleno: 3 conductores #12 caben en 1/2"', () => {
    const f = conduitFill([{ awg: '12', role: 'phase', count: 3 }]);
    expect(f.requiredTrade).toBe('1/2"');
    expect(f.areaMm2).toBeCloseTo(3 * 8.58, 9);
  });
});
