/**
 * Hoja de obra por caja de registro: lo que el instalador necesita frente a cada caja.
 *   - Qué caja va (octagonal o cuadrada) según el volumen de conductores (NEC 314.16).
 *   - De dónde llega la tubería, a qué cajas sigue y las bajadas a cada salida y apagador, con su
 *     diámetro, largo y conductores.
 *   - Qué circuitos se conectan ahí y cuáles solo pasan.
 *   - Los empalmes sugeridos (conductores por empalme) y cuántos conectores llevar.
 *
 * Sale de la misma red de tuberías que el plano y el presupuesto (src/core/bom/network.ts).
 */
import { BOM_RULES, junctionBoxFill } from '../bom/bom.ts';
import type { BoxCircuitInfo, ConduitSegment, WireRole, WireRun } from '../bom/network.ts';

export interface SheetBox {
  id: string;
  name?: string;
  roomName?: unknown;
  parentNode?: string | null;
  x: number;
  z: number;
}

export interface SheetDevice {
  x: number;
  z: number;
  iconType?: string;
  name?: string;
}

export interface SheetCircuit extends SheetDevice {
  id: string;
  name: string;
  subDevices?: readonly SheetDevice[];
}

export interface ConductorLine {
  count: number;
  awg: string;
  role: WireRole;
  /** Nombre del color o función: negro, rojo, blanco, verde, retorno, viajero */
  color: string;
  /** Circuito al que pertenece (la tierra es común a la tubería) */
  circuitId?: string;
}

export interface SheetRun {
  id: string;
  /** Hacia dónde va (o de dónde viene) */
  label: string;
  trade: string;
  /** Largo en planta + bajadas (m), sin margen de desperdicio */
  lengthM: number;
  conductors: ConductorLine[];
}

export interface SheetDrop extends SheetRun {
  circuitId: string;
  device: string;
}

export interface SheetSwitch extends SheetRun {
  switchLabel: string;
  circuitId: string | null;
}

export interface SheetSplice {
  circuitId: string | null;
  role: 'fase' | 'neutro' | 'tierra' | 'retorno';
  /** Color del conductor (fase negra / roja…) */
  color: string;
  /** Composición, p. ej. "1×#10 + 3×#12" */
  detail: string;
  conductors: number;
  /** Mismo calibre de punta a punta: se puede pasar corrido, sin empalmar */
  optional: boolean;
  connectors: number;
}

export interface SheetCircuitLine {
  id: string;
  name: string;
  /** Salidas que se conectan en esta caja */
  taps: number;
  continuesTo: string[];
  passThrough: boolean;
}

export interface BoxWorkSheet {
  id: string;
  room: string;
  /** De dónde se alimenta: "Tablero S.E.P." o "Caja J-2" */
  from: string;
  box: { type: 'octagonal' | 'square'; label: string; capacityIn3: number; usedIn3: number; overfull: boolean };
  incoming: SheetRun | null;
  outgoing: SheetRun[];
  drops: SheetDrop[];
  switches: SheetSwitch[];
  circuits: SheetCircuitLine[];
  splices: SheetSplice[];
  connectors: number;
  notes: string[];
}

export interface WorkSheetInput {
  network: { segments: readonly ConduitSegment[]; nodeConductors: ReadonlyMap<string, readonly WireRun[]>; boxes: ReadonlyMap<string, readonly BoxCircuitInfo[]> };
  nodes: readonly SheetBox[];
  circuits: readonly SheetCircuit[];
}

const DEVICE_NAMES: Record<string, string> = {
  lamp: 'Luminaria',
  fan: 'Ventilador de techo',
  outlet120: 'Toma 120 V',
  gfci: 'Toma GFCI',
  outlet240: 'Salida 240 V',
  heater: 'Calentador 240 V',
  motor: 'Motor',
};
const isCeiling = (t?: string) => t === 'lamp' || t === 'fan';
const colorOf = (w: WireRun): string =>
  w.role === 'phase' ? (w.color === 'red' ? 'rojo' : 'negro') : w.role === 'neutral' ? 'blanco' : w.role === 'ground' ? 'verde' : w.role === 'return' ? 'retorno' : 'viajero';

const ROLE_ORDER: Record<WireRole, number> = { phase: 0, neutral: 1, return: 2, traveler: 3, ground: 4 };

/** Agrupa conductores iguales (circuito, función, color y calibre), en el orden fase → neutro → retorno → tierra. */
export function conductorLines(runs: readonly WireRun[]): ConductorLine[] {
  const lines: ConductorLine[] = [];
  for (const w of runs) {
    const color = colorOf(w);
    const line = lines.find((l) => l.circuitId === w.circuitId && l.role === w.role && l.color === color && l.awg === w.awg);
    if (line) line.count += w.count;
    else lines.push({ count: w.count, awg: w.awg, role: w.role, color, ...(w.circuitId ? { circuitId: w.circuitId } : {}) });
  }
  return lines.sort((a, b) => (a.circuitId ? 0 : 1) - (b.circuitId ? 0 : 1) || ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);
}

const roundM = (v: number) => Math.round(v * 10) / 10;
const toRun = (seg: ConduitSegment, label: string): SheetRun => ({
  id: seg.id,
  label,
  trade: seg.conduitTrade,
  lengthM: roundM((seg.length2D || 0) + (seg.dropsM || 0)),
  conductors: conductorLines(seg.wires),
});

/** "1×#10 + 3×#12" a partir de los calibres que se unen en un empalme. */
function spliceDetail(awgs: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const a of awgs) counts.set(a, (counts.get(a) ?? 0) + 1);
  return [...counts.entries()].map(([a, n]) => `${n}×#${a}`).join(' + ');
}

/** Un conector hasta 4 conductores; más, en grupos unidos con una cola (pigtail). */
const connectorsFor = (n: number) => (n <= 4 ? 1 : Math.ceil((n - 1) / 3));

export type CapuchonKind = 'red' | 'yellow' | 'pass';

export interface CapuchonInfo {
  kind: CapuchonKind;
  /** Etiqueta completa con modelo y rango de calibres */
  label: string;
  /** Etiqueta compacta para tablas e insignias */
  shortLabel: string;
  /** Referencia de códigos Freund / Vidrí */
  skuHint: string;
}

/**
 * Determina el capuchón aislante (wire nut) exacto para un nudo según los calibres y cantidad de hilos:
 * - Conductor corrido (`optional`): no se corta ni requiere capuchón.
 * - Con cualquier conductor #10/#8/#6 AWG, o ≥4 conductores, o ≥3 conductores #12 AWG →
 *   Capuchón 3M Scotchlok Rojo (18–10 AWG).
 * - Empalmes livianos de 2–3 conductores #14 AWG (o 2×#12 AWG) →
 *   Capuchón 3M Scotchlok Amarillo (18–12 AWG).
 */
export function classifySpliceCap(
  s: Pick<SheetSplice, 'detail' | 'conductors' | 'optional' | 'connectors'>,
): CapuchonInfo {
  if (s.optional || s.connectors <= 0) {
    return {
      kind: 'pass',
      label: 'Conductor corrido sin cortar (0 capuchones)',
      shortLabel: 'Corrido (sin capuchón)',
      skuHint: 'Sin corte',
    };
  }
  const hasHeavyAwg = /#(10|8|6|4|2)\b/.test(s.detail);
  const count12 = [...s.detail.matchAll(/(\d+)×#12\b/g)].reduce((acc, m) => acc + Number(m[1] || 0), 0);
  const useRed = hasHeavyAwg || s.conductors >= 4 || count12 >= 3;
  const qtyPrefix = `${s.connectors}× `;
  const pigtail = s.connectors > 1 ? ' + cola pigtail' : '';
  if (useRed) {
    return {
      kind: 'red',
      label: `${qtyPrefix}Capuchón 3M Scotchlok Rojo (18–10 AWG)${pigtail}`,
      shortLabel: `${qtyPrefix}3M Scotchlok Rojo`,
      skuHint: 'Freund 49934537 / Vidrí 22549',
    };
  }
  return {
    kind: 'yellow',
    label: `${qtyPrefix}Capuchón 3M Scotchlok Amarillo (18–12 AWG)${pigtail}`,
    shortLabel: `${qtyPrefix}3M Scotchlok Amarillo`,
    skuHint: 'Freund 49540237 / Vidrí 22548',
  };
}

export function buildBoxWorkSheets(input: WorkSheetInput): BoxWorkSheet[] {
  const { network, nodes, circuits } = input;
  const segById = new Map(network.segments.map((s) => [s.id, s]));
  const circuitById = new Map(circuits.map((c) => [c.id, c]));
  const devicesOf = (c: SheetCircuit): SheetDevice[] => [c, ...(c.subDevices ?? [])];

  // Caja de la que sale cada salida (circuito + índice de salida)
  const boxOfDevice = new Map<string, string>();
  for (const [boxId, infos] of network.boxes) for (const info of infos) for (const i of info.taps) boxOfDevice.set(`${info.circuitId}#${i}`, boxId);

  // Bajadas a apagadores: salen de la luminaria que controlan (o de la caja más cercana)
  const switchesByBox = new Map<string, SheetSwitch[]>();
  for (const seg of network.segments) {
    if (seg.kind !== 'switch') continue;
    let owner: { boxId: string; circuitId: string | null } | null = null;
    let best = 0.6;
    for (const c of circuits) {
      const devs = devicesOf(c);
      for (let i = 0; i < devs.length; i++) {
        const d = devs[i]!;
        if (!isCeiling(d.iconType || c.iconType)) continue;
        const dist = Math.hypot(d.x - seg.x1, d.z - seg.z1);
        const boxId = boxOfDevice.get(`${c.id}#${i}`);
        if (boxId && dist < best) {
          best = dist;
          owner = { boxId, circuitId: c.id };
        }
      }
    }
    if (!owner) {
      let bestBox: SheetBox | null = null;
      let bestD = Infinity;
      for (const n of nodes) {
        const dist = Math.hypot(n.x - seg.x1, n.z - seg.z1);
        if (dist < bestD) {
          bestD = dist;
          bestBox = n;
        }
      }
      if (bestBox) owner = { boxId: bestBox.id, circuitId: null };
    }
    if (!owner) continue;
    const { boxId, circuitId } = owner;
    const list = switchesByBox.get(boxId) ?? [];
    list.push({ ...toRun(seg, seg.toLabel), switchLabel: seg.toId, circuitId });
    switchesByBox.set(boxId, list);
  }

  return nodes.map((n): BoxWorkSheet => {
    const usedIn3 = Math.round(junctionBoxFill(network.nodeConductors.get(n.id) ?? []) * 100) / 100;
    const square = usedIn3 > BOM_RULES.octagonalBoxIn3;
    const box = {
      type: square ? ('square' as const) : ('octagonal' as const),
      label: square ? 'Cuadrada 4" × 4" × 2-1/8"' : 'Octagonal 4" × 1-1/2"',
      capacityIn3: square ? BOM_RULES.squareBoxIn3 : BOM_RULES.octagonalBoxIn3,
      usedIn3,
      overfull: usedIn3 > BOM_RULES.squareBoxIn3,
    };
    const room = (typeof n.roomName === 'string' && n.roomName) || (n.name ?? '').replace(/^Caja (Octogonal|Registro|de Registro)\s*/i, '').replace(/\s*\(.*\)$/, '') || n.id;
    const from = !n.parentNode || n.parentNode === 'SEP' ? 'Tablero S.E.P.' : `Caja ${n.parentNode}`;

    const inSeg = segById.get(`TRK-${n.id}`) ?? null;
    const children = nodes.filter((m) => m.parentNode === n.id);
    const outSegs = children.map((m) => segById.get(`TRK-${m.id}`)).filter((s): s is ConduitSegment => !!s);
    const dropSegs = network.segments.filter((s) => s.kind === 'branch' && s.fromId === n.id);
    const switches = switchesByBox.get(n.id) ?? [];

    const drops: SheetDrop[] = dropSegs.map((s) => {
      const c = circuitById.get(s.circuitId ?? '');
      const idx = Number(s.id.split('-').pop());
      const dev = c ? devicesOf(c)[idx] : undefined;
      const type = dev?.iconType || c?.iconType;
      const device = (idx > 0 && dev?.name) || DEVICE_NAMES[type ?? ''] || 'Salida';
      return { ...toRun(s, s.toLabel), circuitId: s.circuitId ?? '', device };
    });

    // ---------------------------------------------------------------- empalmes
    const splices: SheetSplice[] = [];
    const notes: string[] = [];
    const groundAwgs: string[] = [];
    const addGrounds = (runs: readonly WireRun[]) => runs.filter((w) => w.role === 'ground').forEach((w) => groundAwgs.push(...Array<string>(w.count).fill(w.awg)));
    if (inSeg) addGrounds(inSeg.wires);
    outSegs.forEach((s) => addGrounds(s.wires));
    dropSegs.forEach((s) => addGrounds(s.wires));

    const infos = network.boxes.get(n.id) ?? [];
    const circuitLines: SheetCircuitLine[] = infos.map((info) => ({
      id: info.circuitId,
      name: circuitById.get(info.circuitId)?.name ?? info.circuitId,
      taps: info.taps.length,
      continuesTo: [...info.continuesTo],
      passThrough: info.taps.length === 0,
    }));

    for (const info of infos) {
      if (info.taps.length === 0) continue;
      const c = circuitById.get(info.circuitId);
      const mine = (runs: readonly WireRun[]) => runs.filter((w) => w.circuitId === info.circuitId && (w.role === 'phase' || w.role === 'neutral'));
      const incoming = inSeg ? mine(inSeg.wires) : [];
      const onward = info.continuesTo.flatMap((child) => mine(segById.get(`TRK-${child}`)?.wires ?? []));
      const myDrops = dropSegs.filter((s) => s.circuitId === info.circuitId);
      const dropRuns = myDrops.flatMap((s) => mine(s.wires));
      // Salidas pegadas a la caja (sin tramo de tubería): llevan lo mismo que llega
      const atBox = info.taps.length - myDrops.length;
      const template = incoming.length ? incoming : dropRuns;
      const lighting = isCeiling(c?.iconType);
      const mySwitches = switches.filter((sw) => sw.circuitId === info.circuitId);

      // Fases y neutro. En un circuito de un polo la fase se une toda aunque cambie de color (llega roja
      // por la barra B y baja negra a las tomas); en 2 o 3 polos se une cada color con su color.
      const poles = template.filter((w) => w.role === 'phase').reduce((a, w) => a + w.count, 0);
      const keyOf = (w: WireRun) => (w.role === 'phase' && poles > 1 ? `phase|${colorOf(w)}` : w.role);
      for (const key of [...new Set(template.map(keyOf))]) {
        const sample = template.find((w) => keyOf(w) === key)!;
        const match = (w: WireRun) => keyOf(w) === key;
        const awgs: string[] = [];
        const push = (runs: readonly WireRun[]) => runs.filter(match).forEach((w) => awgs.push(...Array<string>(w.count).fill(w.awg)));
        if (incoming.length) push(incoming);
        else awgs.push(sample.awg); // llega igual aunque el tramo sea muy corto para dibujarlo
        push(onward);
        if (lighting && sample.role === 'phase' && mySwitches.length > 0) {
          // En el alumbrado la fase va a los apagadores (el retorno sube a la luminaria)
          awgs.push(...mySwitches.map((sw) => sw.conductors[0]?.awg ?? sample.awg));
        } else {
          push(dropRuns);
          for (let k = 0; k < atBox; k++) awgs.push(sample.awg);
        }
        if (awgs.length < 2) continue;
        const optional = awgs.length === 2 && awgs[0] === awgs[1] && info.continuesTo.length === 0 && info.taps.length === 1 && !(lighting && mySwitches.length > 0);
        splices.push({
          circuitId: info.circuitId,
          role: sample.role === 'neutral' ? 'neutro' : 'fase',
          color: colorOf(sample),
          detail: spliceDetail(awgs),
          conductors: awgs.length,
          optional,
          connectors: optional ? 0 : connectorsFor(awgs.length),
        });
      }

      // Retornos: cada retorno del apagador se une al conductor de su luminaria
      const returns = mySwitches.reduce((s, sw) => s + sw.conductors.filter((l) => l.role === 'return').reduce((a, l) => a + l.count, 0), 0);
      if (lighting && returns > 0) {
        const awg = mySwitches[0]?.conductors[0]?.awg ?? '14';
        splices.push({ circuitId: info.circuitId, role: 'retorno', color: 'retorno', detail: `${returns} empalme(s) de 2×#${awg}`, conductors: 2, optional: false, connectors: returns });
      }
    }

    if (groundAwgs.length >= 2) {
      splices.push({ circuitId: null, role: 'tierra', color: 'verde', detail: spliceDetail(groundAwgs), conductors: groundAwgs.length, optional: false, connectors: connectorsFor(groundAwgs.length) });
      notes.push('Tierra: si la caja es metálica, une también una cola verde al tornillo de tierra de la caja (NEC 250.148).');
    }
    if (box.overfull) {
      notes.push(`⚠️ Los conductores ocupan ${usedIn3.toFixed(1)} in³ y no caben ni en una caja cuadrada 4×4×2-1/8" (${BOM_RULES.squareBoxIn3} in³): usa una caja más profunda o reparte circuitos en otra caja (NEC 314.16).`);
    } else if (square) {
      notes.push(`Caja cuadrada: ${usedIn3.toFixed(1)} in³ de conductores no caben en la octagonal de ${BOM_RULES.octagonalBoxIn3} in³ (NEC 314.16).`);
    }
    if (splices.some((s) => s.conductors > 4)) notes.push('Empalmes de más de 4 conductores: usa un conector grande o divide el empalme con una cola (pigtail).');
    if (splices.some((s) => s.optional)) notes.push('"Corrido": el conductor puede pasar por la caja sin cortarse (menos empalmes, menos fallas).');
    if (splices.some((s) => s.role === 'retorno')) notes.push('Alumbrado: la fase baja al apagador y el retorno sube a la luminaria; el neutro va directo a la luminaria.');

    return {
      id: n.id,
      room,
      from,
      box,
      incoming: inSeg ? toRun(inSeg, from) : null,
      outgoing: outSegs.map((s) => toRun(s, s.toLabel)),
      drops,
      switches,
      circuits: circuitLines,
      splices,
      connectors: splices.reduce((s, x) => s + x.connectors, 0),
      notes,
    };
  });
}
