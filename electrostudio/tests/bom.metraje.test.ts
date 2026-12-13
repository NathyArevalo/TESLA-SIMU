/**
 * Metraje del BOM calculado a mano sobre un plano mínimo:
 *
 *   S.E.P. (0,0) ──troncal──► J-1 (4,0) ──ramal──► luminaria C-1 (4,3) ──bajada──► apagador S (2,3)
 *
 * Alturas: cielo 2.80 m, tablero 1.65 m (subida 1.15 m), apagador 1.20 m (bajada 1.60 m).
 * Sin margen de desperdicio ni acometida, para que las cuentas se puedan seguir con calculadora.
 *
 * Práctica de obra: todo circuito llega del tablero a la caja de registro en #10 (también el de luces);
 * de la caja bajan #14 a la luminaria y al apagador, y #12 a las tomas.
 */
import { describe, expect, it } from 'vitest';
import { SYSTEM_CONFIGS, computeBom, type BomCircuit, type BomInput } from '../src/core/index.ts';

const lamp: BomCircuit = { id: 'C-1', name: 'Luz sala', iconType: 'lamp', phase: 'A', watts: 300, pf: 1, continuous: true, x: 4, z: 3, mountY: 2.75, nodeId: 'J-1' };

function input(extra: Partial<BomInput> = {}): BomInput {
  return {
    circuits: [lamp],
    nodes: [{ id: 'J-1', x: 4, z: 0, parentNode: 'SEP', conduitTrade: '3/4"' }],
    switchLoops: [{ label: 'S', sx: 2, sz: 3, tx: 4, tz: 3 }],
    conduitSegments: [],
    wireMarginPct: 0,
    branchContext: {
      system: SYSTEM_CONFIGS['120/240-2'],
      panel: { x: 0, z: 0 },
      plan: { wallHeightM: 2.8, panelHeightM: 1.65, outletHeightM: 0.4, switchHeightM: 1.2 },
      ambientFactor75: 0.94,
    },
    panelKey: 'TLM1212C',
    demandPct: 70,
    feederAmbientFactor75: 0.94,
    serviceLengthM: 0,
    storeView: 'freund',
    ...extra,
  };
}

const qty = (r: ReturnType<typeof computeBom>, id: string) => r.categories.flatMap((c) => c.items).find((it) => it.id === id)?.qty ?? 0;

// Tramos:  troncal 4 m × 1.03 = 4.12 + 1.15 = 5.27 m · ramal 3 × 1.04 = 3.12 + 0.15 = 3.27 m · bajada 2 × 1.05 = 2.10 + 1.60 = 3.70 m
const TRONCAL = 5.27, RAMAL = 3.27, BAJADA = 3.7;

describe('Metraje desde la red de tuberías (cálculo a mano)', () => {
  const r = computeBom(input());

  it('del tablero a la caja de registro el circuito de luces va en #10: fase negra (barra A) y neutro blanco', () => {
    expect(qty(r, 'w10_n')).toBe(Math.ceil(TRONCAL)); // 5.27 → 6
    expect(qty(r, 'w10_b')).toBe(Math.ceil(TRONCAL));
  });

  it('#14 rojo: fase del ramal a la luminaria + alimentación y retorno del apagador', () => {
    expect(qty(r, 'w14_r')).toBe(Math.ceil(RAMAL + 2 * BAJADA)); // 10.67 → 11
  });

  it('#14 blanco: solo el neutro del ramal a la luminaria (al apagador no baja neutro)', () => {
    expect(qty(r, 'w14_b')).toBe(Math.ceil(RAMAL)); // 3.27 → 4
  });

  it('sin tierra a la luminaria ni al apagador (práctica de obra: tierra solo a tomas)', () => {
    expect(qty(r, 'w12_v')).toBe(0);
    expect(qty(r, 'w10_v')).toBe(0);
  });

  it('sin viajeros si no hay apagadores de 3 vías (antes: 40 m fijos)', () => {
    expect(qty(r, 'w14_a')).toBe(0);
  });

  it('sin cantidades fantasma de #12 rojo ni tubería de 1"', () => {
    expect(qty(r, 'w12_r')).toBe(0);
    expect(qty(r, 'tec_1')).toBe(0);
  });

  it('tubería por diámetro: troncal 3/4" (la dibujada); ramal y bajada 1/2"', () => {
    expect(qty(r, 'tec_34')).toBe(Math.ceil(TRONCAL)); // 6
    expect(qty(r, 'tec_12')).toBe(Math.ceil(RAMAL + BAJADA)); // 7
    expect(r.totalConduitMeters).toBeCloseTo(TRONCAL + RAMAL + BAJADA, 9);
  });

  it('conectores: dos por tramo; abrazaderas cada 1.5 m con 2 tornillos', () => {
    expect(qty(r, 'con_34')).toBe(2);
    expect(qty(r, 'con_12')).toBe(4);
    expect(qty(r, 'abraz_12')).toBe(Math.ceil(7 / 1.5));
    expect(qty(r, 'abraz_34')).toBe(Math.ceil(6 / 1.5));
    expect(qty(r, 'torn_p8')).toBe((Math.ceil(7 / 1.5) + Math.ceil(6 / 1.5)) * 2);
  });

  it('cajas: registro octogonal con tapa + caja de la luminaria (sin tapa) + chalupa del apagador', () => {
    // conductores en la caja: fase + neutro que llegan en #10 (2 × 2.5 in³) y fase + neutro que bajan en #14 (2 × 2.0 in³)
    expect(r.junctionBoxes).toEqual([{ nodeId: 'J-1', volumeIn3: 9, type: 'octagonal', overfull: false }]);
    expect(qty(r, 'box_oct')).toBe(2);
    expect(qty(r, 'tapa_oct')).toBe(1);
    expect(qty(r, 'box_rec')).toBe(1);
    expect(qty(r, 'sw_1v')).toBe(1);
    expect(qty(r, 'placa_m1')).toBe(1);
  });

  it('el margen de desperdicio se aplica al cable, no a la tubería', () => {
    const conMargen = computeBom(input({ wireMarginPct: 15 }));
    expect(qty(conMargen, 'w14_b')).toBe(Math.ceil(RAMAL * 1.15)); // 3.76 → 4
    expect(qty(conMargen, 'w10_b')).toBe(Math.ceil(TRONCAL * 1.15)); // 6.06 → 7
    expect(qty(conMargen, 'tec_12')).toBe(qty(r, 'tec_12'));
  });
});

describe('Tomacorrientes con la práctica de obra (cálculo a mano)', () => {
  // Circuito de tomas en la misma caja J-1; la toma está en (4, -3), a 0.40 m del piso.
  // Bajada: 3 × 1.04 = 3.12 m en losa + (2.80 − 0.40) = 2.40 m de bajada → 5.52 m
  const BAJADA_TOMA = 5.52;
  const tomas: BomCircuit = { id: 'C-2', name: 'Tomas sala', iconType: 'outlet120', phase: 'A', watts: 1200, pf: 0.9, continuous: false, x: 4, z: -3, mountY: 0.4, nodeId: 'J-1' };
  const r = computeBom(input({ circuits: [lamp, tomas] }));

  it('lo que llega a la caja de registro va en #10 (fases y neutros), y la tierra de tomas va en #12 (práctica El Salvador)', () => {
    expect(qty(r, 'w10_n')).toBe(Math.ceil(2 * TRONCAL)); // 10.54 → 11
    expect(qty(r, 'w10_b')).toBe(Math.ceil(2 * TRONCAL));
    expect(qty(r, 'w10_v')).toBe(0); // la tierra de tomas 120V no se engrosa a #10 en criterio El Salvador
  });

  it('la toma baja de la caja con 3 × #12: negro, blanco y verde (y la tierra #12 suma troncal + bajada)', () => {
    expect(qty(r, 'w12_n')).toBe(Math.ceil(BAJADA_TOMA)); // 6
    expect(qty(r, 'w12_b')).toBe(Math.ceil(BAJADA_TOMA));
    expect(qty(r, 'w12_v')).toBe(Math.ceil(TRONCAL + BAJADA_TOMA)); // 5.27 + 5.52 = 10.79 → 11
    expect(qty(r, 'w12_r')).toBe(0);
  });

  it('caja de registro: 4 × #10 que llegan + 2 × #14 a la luz + 2 × #12 a la toma + tierra #12 (2.25 in³) = 20.75 in³ → cuadrada 4×4', () => {
    expect(r.junctionBoxes[0].volumeIn3).toBeCloseTo(4 * 2.5 + 2 * 2 + 2 * 2.25 + 2.25, 9);
    expect(r.junctionBoxes[0].type).toBe('square');
  });
});

describe('Reglas del BOM nuevo', () => {
  it('apagador de 3 vías: común + 2 viajeros amarillos en su bajada', () => {
    const r = computeBom(input({ switchLoops: [{ label: 'S3', sx: 2, sz: 3, tx: 4, tz: 3 }] }));
    expect(qty(r, 'w14_a')).toBe(Math.ceil(2 * BAJADA));
    expect(qty(r, 'sw_3v')).toBe(1);
  });

  it('caja con tres apagadores ("S S SF"): 3 mecanismos y placa de 3 módulos', () => {
    const r = computeBom(input({ switchLoops: [{ label: 'S S SF', sx: 2, sz: 3, tx: 4, tz: 3 }] }));
    expect(qty(r, 'sw_1v')).toBe(3);
    expect(qty(r, 'placa_m3')).toBe(1);
    expect(qty(r, 'chasis_m')).toBe(1);
  });

  it('salidas adicionales del circuito: cada una suma su ramal', () => {
    const conDos = computeBom(input({ circuits: [{ ...lamp, subDevices: [{ iconType: 'lamp', x: 4, z: -3 }] }] }));
    // segundo ramal: 3 × 1.04 + 0.15 = 3.27 m más de fase y de neutro en #14
    expect(qty(conDos, 'w14_b')).toBe(Math.ceil(2 * RAMAL)); // 6.54 → 7
    expect(qty(conDos, 'box_oct')).toBe(3);
  });

  it('sin apagadores dibujados: los estima, presupuesta su bajada y avisa', () => {
    const r = computeBom(input({ switchLoops: [] }));
    expect(r.breakdown.switchesEstimated).toBe(true);
    expect(qty(r, 'sw_1v')).toBeGreaterThan(0);
    expect(qty(r, 'w14_a')).toBeGreaterThan(0); // viajeros de los 3 vías estimados
    expect(r.warnings.join(' ')).toContain('ningún apagador dibujado');
  });

  it('sin luminarias ni apagadores no se inventan apagadores', () => {
    const tomas: BomCircuit = { id: 'C-2', iconType: 'outlet120', phase: 'A', watts: 1200, pf: 0.9, continuous: false, x: 4, z: 3, nodeId: 'J-1' };
    const r = computeBom(input({ circuits: [tomas], switchLoops: [] }));
    expect(r.counts.switches).toBe(0);
    expect(r.warnings).toEqual([]);
  });

  it('caja de registro con muchos conductores: cuadrada 4×4 y aviso si ni esa alcanza (NEC 314.16)', () => {
    const muchos: BomCircuit[] = Array.from({ length: 9 }, (_, k) => ({
      id: `C-${k}`, iconType: 'outlet120', phase: k % 2 ? 'B' : 'A', watts: 1800, pf: 0.9, continuous: false, x: 8, z: k, nodeId: 'J-1',
    }));
    const r = computeBom(input({ circuits: muchos, switchLoops: [] }));
    expect(r.junctionBoxes[0].type).toBe('square');
    expect(r.junctionBoxes[0].overfull).toBe(true);
    expect(qty(r, 'box_sq')).toBe(1);
    expect(r.warnings.join(' ')).toContain('NEC 314.16');
  });

  it('acometida: su tubería según el alimentador, cabeza de servicio y un conector YPC por conductor', () => {
    const r = computeBom(input({ serviceLengthM: 10 }));
    expect(r.breakdown.conduitByTrade[r.feeder.conduitSize]).toBeGreaterThanOrEqual(10);
    expect(qty(r, 'cuerpo_t1')).toBe(1);
    expect(qty(r, 'ypc_con')).toBe(3); // 2 fases + neutro
  });

  it('las rayitas editadas en el plano cambian el presupuesto', () => {
    const base = computeBom(input());
    const editado = computeBom(input({ segmentOverrides: { 'BR-C-1-0': { neutrals: 2 } } }));
    expect(qty(editado, 'w14_b')).toBe(Math.ceil(2 * RAMAL)); // dos neutros en el ramal
    expect(editado.grandTotal).toBeGreaterThan(base.grandTotal);
  });
});
