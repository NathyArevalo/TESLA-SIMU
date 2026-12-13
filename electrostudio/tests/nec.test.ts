import { describe, expect, it } from 'vitest';
import {
  SYSTEM_CONFIGS,
  TABLE_310_16,
  ambientFactor90From75,
  sizeBranchCircuit,
  sizeFeeder,
  voltageDropPercent,
  groundForBreaker,
  type BranchCircuit,
  type BranchContext,
} from '../src/core/index.ts';

const sys = SYSTEM_CONFIGS['120/240-2'];

/** Circuito colocado a pocos metros del tablero (caída de tensión despreciable). */
function circuit(partial: Partial<BranchCircuit>): BranchCircuit {
  return { x: 1, z: 0, mountY: 0.4, phase: 'A', watts: 1000, pf: 1, continuous: false, ...partial };
}

function ctx(partial: Partial<BranchContext> = {}): BranchContext {
  return {
    system: sys,
    panel: { x: 0, z: 0 },
    plan: { wallHeightM: 2.8, panelHeightM: 1.65, outletHeightM: 0.4 },
    ambientFactor75: 0.94,
    energized: true,
    ...partial,
  };
}

describe('Tablas NEC', () => {
  it('310.16: ampacidades de cobre a 75 °C', () => {
    const amp75 = Object.fromEntries(TABLE_310_16.map((r) => [r.awg, r.amp75]));
    expect(amp75).toMatchObject({ '14': 20, '12': 25, '10': 35, '8': 50, '6': 65, '4': 85, '2': 115, '1/0': 150 });
  });

  it('240.4(D): protección máxima de conductores pequeños', () => {
    const max = Object.fromEntries(TABLE_310_16.map((r) => [r.awg, r.maxBreaker]));
    expect(max['14']).toBe(15);
    expect(max['12']).toBe(20);
    expect(max['10']).toBe(30);
  });

  it('310.15(B)(1): factor de 90 °C equivalente al rango elegido', () => {
    expect(ambientFactor90From75(1.0)).toBe(1.0);
    expect(ambientFactor90From75(0.94)).toBe(0.96); // 31–35 °C
    expect(ambientFactor90From75(0.88)).toBe(0.91); // 36–40 °C
    expect(ambientFactor90From75(Number.NaN)).toBe(1.0);
  });

  it('250.122: tierra del equipo según el breaker', () => {
    expect(groundForBreaker(20)).toBe('10');
    expect(groundForBreaker(60)).toBe('10');
    expect(groundForBreaker(100)).toBe('8');
    expect(groundForBreaker(125)).toBe('6');
  });
});

describe('Circuitos ramales', () => {
  it('tomas GFCI de cocina/baño: mínimo #12 y 20 A (210.11(C))', () => {
    const r = sizeBranchCircuit(circuit({ iconType: 'gfci', watts: 1000, pf: 0.92 }), ctx());
    expect(r.currentDesign).toBeCloseTo(9.06, 2);
    expect(r.finalAwg).toBe('12');
    expect(r.breakerAmps).toBe(20);
  });

  it('iluminación ligera: #14 y 15 A', () => {
    const r = sizeBranchCircuit(circuit({ iconType: 'lamp', watts: 600, pf: 0.95, continuous: true }), ctx());
    expect(r.finalAwg).toBe('14');
    expect(r.breakerAmps).toBe(15);
    expect(r.poles).toBe(1);
  });

  it('calentador 4500 W a 240 V (carga continua ×1.25): #10, 2P 30 A', () => {
    const r = sizeBranchCircuit(circuit({ phase: 'A-B', watts: 4500, pf: 1, continuous: true, iconType: 'heater' }), ctx());
    expect(r.opVoltage).toBe(240);
    expect(r.currentNominal).toBeCloseTo(18.75, 2);
    expect(r.currentDesign).toBeCloseTo(23.44, 2);
    expect(r.finalAwg).toBe('10');
    expect(r.breakerAmps).toBe(30);
    expect(r.poles).toBe(2);
  });

  it('estufa 6500 W a 240 V continua: #8, 2P 40 A', () => {
    const r = sizeBranchCircuit(circuit({ phase: 'A-B', watts: 6500, pf: 0.99, continuous: true }), ctx());
    expect(r.currentDesign).toBeCloseTo(34.2, 1);
    expect(r.finalAwg).toBe('8');
    expect(r.breakerAmps).toBe(40);
  });

  it('aumenta el calibre si la caída de tensión supera 3 %', () => {
    // 15 A a ~50 m: #12 → 7.9 %, #10 → 5.0 %, #8 → 3.19 %, #6 → 2.0 % ✓
    const lejos = circuit({ x: 45, watts: 1800, pf: 1 });
    const r = sizeBranchCircuit(lejos, ctx());
    expect(r.lengthM).toBeCloseTo(50.05, 2);
    expect(r.upgradedForVD).toBe(true);
    expect(r.finalAwg).toBe('6');
    expect(r.vdPercent).toBeLessThanOrEqual(3);
  });

  it('un circuito apagado no consume corriente en la simulación', () => {
    const r = sizeBranchCircuit(circuit({ watts: 1200 }), ctx({ energized: false }));
    expect(r.activeCurrent).toBe(0);
    expect(r.currentNominal).toBeCloseTo(10, 5);
  });

  it('la falla de cortocircuito simula 1480 A', () => {
    const r = sizeBranchCircuit(circuit({ fault: 'short' }), ctx());
    expect(r.currentNominal).toBe(1480);
  });

  it('relleno de tubería ≤ 40 %', () => {
    const r = sizeBranchCircuit(circuit({ phase: 'A-B', watts: 6500, pf: 0.99, continuous: true }), ctx());
    expect(r.fillPct).toBeLessThanOrEqual(40);
  });
});

describe('Caída de tensión', () => {
  it('monofásico: 2·I·R·L / V', () => {
    // 10 A, 30 m, #12 (6.34 Ω/km), 120 V → 2·10·0.03·6.34/120 = 3.17 %
    expect(voltageDropPercent(10, 30, 6.34, 120, 1)).toBeCloseTo(3.17, 2);
  });
  it('trifásico usa √3', () => {
    expect(voltageDropPercent(10, 30, 6.34, 208, 3)).toBeCloseTo((Math.sqrt(3) * 10 * 0.03 * 6.34 * 100) / 208, 6);
  });
});

describe('Acometida / alimentador', () => {
  it('ejemplo oficial casa 7×13 (13,460 VA, FD 70 %) a 30 °C → #8, main 50 A', () => {
    const r = sizeFeeder({ iMax: 56.5, iMin: 55.67, totalVA: 13460, demandPct: 70, ambientFactor75: 1, system: sys });
    expect(r.dmVA).toBeCloseTo(9422, 0);
    expect(r.iAlim).toBeCloseTo(39.55, 2);
    expect(r.feederAwg).toBe('8');
    expect(r.mainBreaker).toBe(50);
    expect(r.gndAwg).toBe('10');
    expect(r.conduitSize).toBe('3/4"');
  });

  it('el mismo caso a 31–35 °C exige #6 (50 A × 0.94 = 47 A < 49.4 A)', () => {
    const r = sizeFeeder({ iMax: 56.5, iMin: 55.67, totalVA: 13460, demandPct: 70, ambientFactor75: 0.94, system: sys });
    expect(r.feederAwg).toBe('6');
  });

  it('desbalance de fases %D', () => {
    const r = sizeFeeder({ iMax: 50, iMin: 45, totalVA: 10000, demandPct: 100, ambientFactor75: 1, system: sys });
    expect(r.percentD).toBeCloseTo(10, 6);
  });
});
