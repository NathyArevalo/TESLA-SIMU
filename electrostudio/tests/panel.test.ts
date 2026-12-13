import { describe, expect, it } from 'vitest';
import { SYSTEM_CONFIGS, busesOf, computePanelSchedule, sizeBranchCircuit, type BranchCircuit } from '../src/core/index.ts';

const near = (x: number) => ({ x, z: 0, mountY: 0.4, pf: 1, continuous: false });
const ctx = (systemKey: string) => ({
  system: SYSTEM_CONFIGS[systemKey],
  panel: { x: 0, z: 0 },
  plan: { wallHeightM: 2.8 },
  ambientFactor75: 1,
  energized: false,
});
function schedule(circuits: BranchCircuit[], systemKey = '120/240-2', panelSpaces = 12) {
  const c = ctx(systemKey);
  return computePanelSchedule(circuits, { panelSpaces, system: c.system, size: (x) => sizeBranchCircuit(x, c) });
}

describe('Cuadro de balanceo', () => {
  it('120/240 V: los espacios 1-2 van en la barra A y 3-4 en la B', () => {
    const s = schedule([
      { ...near(1), phase: 'A', watts: 1200 },
      { ...near(1), phase: 'B', watts: 1200 },
    ]);
    const circuitRows = s.rows.filter((r) => r.type === 'circuit');
    expect(circuitRows.map((r) => r.spaces)).toEqual([[1], [3]]);
    expect(s.iBusA).toBeCloseTo(10, 9);
    expect(s.iBusB).toBeCloseTo(10, 9);
    expect(s.unbalancePct).toBeCloseTo(0, 9);
  });

  it('un breaker de 2 polos ocupa dos renglones consecutivos del mismo lado (A y B)', () => {
    const s = schedule([{ ...near(1), phase: 'A-B', watts: 4800 }]);
    const row = s.rows.find((r) => r.type === 'circuit');
    expect(row?.spaces).toEqual([1, 3]);
    expect(s.iBusA).toBeCloseTo(20, 9); // 4800 / 240
    expect(s.iBusB).toBeCloseTo(20, 9);
  });

  it('completa con espacios de reserva hasta la capacidad del tablero', () => {
    const s = schedule([{ ...near(1), phase: 'A', watts: 600 }], '120/240-2', 12);
    expect(s.rows).toHaveLength(12);
    expect(s.rows.filter((r) => r.type === 'reserva')).toHaveLength(11);
  });

  it('trifásico: una carga 240 V en B-C suma corriente en B y C (no en A)', () => {
    const s = schedule([{ ...near(1), phase: 'B-C', watts: 2080 }], '120/208-3');
    expect(s.iBusA).toBe(0);
    expect(s.iBusB).toBeCloseTo(10, 9); // 2080 / 208
    expect(s.iBusC).toBeCloseTo(10, 9);
    expect(s.wB).toBeCloseTo(1040, 9);
    expect(s.wC).toBeCloseTo(1040, 9);
  });

  it('trifásico: un 2P en A-C se instala empezando en el renglón C', () => {
    const s = schedule([{ ...near(1), phase: 'A-C', watts: 2080 }], '120/208-3');
    const row = s.rows.find((r) => r.type === 'circuit');
    // renglones: 1-2 → A, 3-4 → B, 5-6 → C, 7-8 → A
    expect(row?.spaces).toEqual([5, 7]);
  });

  it('trifásico: desbalance medido como desviación máxima respecto al promedio', () => {
    const s = schedule(
      [
        { ...near(1), phase: 'A', watts: 1200 },
        { ...near(1), phase: 'B', watts: 1200 },
        { ...near(1), phase: 'C', watts: 600 },
      ],
      '120/208-3',
    );
    // corrientes 10, 10, 5 → promedio 8.33 → desviación máx 3.33 → 40 %
    expect(s.unbalancePct).toBeCloseTo(40, 6);
  });

  it('reconoce las fases de cada circuito', () => {
    expect(busesOf('A')).toEqual(['A']);
    expect(busesOf('A-B-C')).toEqual(['A', 'B', 'C']);
    expect(busesOf('X')).toEqual(['A']);
  });
});
