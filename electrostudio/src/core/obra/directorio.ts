/**
 * Directorio de circuitos para la puerta del tablero (NEC 408.4(A)): cada espacio con su circuito y
 * para qué sirve —con detalle suficiente para distinguirlo de los demás—, su breaker y su conductor;
 * los espacios libres quedan marcados como reserva.
 *
 * Usa la misma asignación de espacios que el cuadro de balanceo (src/core/nec/panel.ts): impares a la
 * izquierda, pares a la derecha, y los breakers de 2 o 3 polos en espacios consecutivos del mismo lado.
 */
import type { BranchResult } from '../nec/branch.ts';
import type { ScheduleCircuit, ScheduleRow } from '../nec/panel.ts';

export interface DirectoryCircuit extends ScheduleCircuit {
  id: string;
  name?: string;
  iconType?: string;
  nodeId?: string;
  subDevices?: readonly { nodeId?: unknown }[];
}

/** Caja de registro (para decir dónde está cada circuito). */
export interface DirectoryBox {
  id: string;
  roomName?: unknown;
}

export interface DirectoryCell {
  /** Número de espacio del tablero (1, 2, 3…) */
  space: number;
  /** circuit: primer polo de un circuito · continuation: polo siguiente de un breaker de 2/3 polos · spare: libre */
  kind: 'circuit' | 'continuation' | 'spare';
  circuitId?: string;
  description: string;
  /** Cajas de registro (y cuartos) de las que salen sus salidas */
  where?: string;
  outlets?: number;
  /** p. ej. "1P × 20 A" */
  breaker?: string;
  /** Conductor instalado, p. ej. "#10/#12" */
  conductor?: string;
  /** Barra(s) del tablero: A, B, A-B… */
  bus?: string;
  /** Marcas visibles: GFCI, 240 V */
  tags: string[];
}

export interface CircuitDirectory {
  /** Renglones del tablero: espacio impar a la izquierda, par a la derecha */
  rows: { left: DirectoryCell; right: DirectoryCell }[];
  circuits: number;
  spares: number;
}

export function buildCircuitDirectory<C extends DirectoryCircuit>(input: {
  rows: readonly ScheduleRow<C>[];
  panelSpaces: number;
  boxes: readonly DirectoryBox[];
  conductorLabel: (c: C, eng: BranchResult) => string;
}): CircuitDirectory {
  const bySpace = new Map<number, ScheduleRow<C>>();
  for (const r of input.rows) for (const s of r.spaces) bySpace.set(s, r);
  const maxSpace = Math.max(input.panelSpaces, ...bySpace.keys());
  const totalSpaces = maxSpace % 2 === 0 ? maxSpace : maxSpace + 1;
  const roomOf = new Map(input.boxes.map((b) => [b.id, typeof b.roomName === 'string' ? b.roomName : '']));

  const cell = (space: number): DirectoryCell => {
    const r = bySpace.get(space);
    if (!r || r.type === 'reserva') return { space, kind: 'spare', description: 'RESERVA (espacio libre)', tags: [] };
    const { c, eng } = r;
    if (r.spaces[0] !== space) {
      return { space, kind: 'continuation', circuitId: c.id, description: `${c.id} — polo ${r.spaces.indexOf(space) + 1} de ${eng.poles}`, tags: [] };
    }
    const nodeIds = [...new Set([c.nodeId, ...(c.subDevices ?? []).map((d) => (typeof d.nodeId === 'string' ? d.nodeId : c.nodeId))])].filter(
      (id): id is string => !!id,
    );
    const name = (c.name ?? '').toLowerCase();
    const where = nodeIds
      .map((id) => {
        const room = roomOf.get(id);
        return room && !name.includes(room.toLowerCase()) ? `${id} (${room})` : id;
      })
      .join(', ');
    const tags: string[] = [];
    if (c.iconType === 'gfci') tags.push('GFCI');
    if (eng.poles >= 2) tags.push(`${eng.opVoltage} V`);
    return {
      space,
      kind: 'circuit',
      circuitId: c.id,
      description: c.name || c.id,
      where: where || undefined,
      outlets: 1 + (c.subDevices?.length ?? 0),
      breaker: `${eng.poles}P × ${eng.breakerAmps} A`,
      conductor: input.conductorLabel(c, eng),
      bus: c.phase,
      tags,
    };
  };

  const rows: CircuitDirectory['rows'] = [];
  for (let k = 0; k < totalSpaces / 2; k++) rows.push({ left: cell(2 * k + 1), right: cell(2 * k + 2) });
  const all = rows.flatMap((r) => [r.left, r.right]);
  return { rows, circuits: all.filter((x) => x.kind === 'circuit').length, spares: all.filter((x) => x.kind === 'spare').length };
}
