/**
 * Instalación eléctrica a partir de la simbología de un plano (luminarias, apagadores, tomas,
 * tablero, cuartos y muros), tal como la entrega el escáner con IA o el plano de ejemplo Casa 7×13.
 *
 * Diseña la instalación "de campo" típica residencial:
 *   - Una caja de registro octogonal 4×4" por cuarto (junto a su luminaria), numeradas J-1, J-2…
 *     desde la más cercana al tablero, conectadas en árbol (pasillo / sala como columna troncal).
 *   - Circuitos de iluminación de hasta 4 luminarias y de tomas 120 V de hasta 4 tomas.
 *   - Un circuito dedicado por cada toma GFCI (NEC 210.11) y por cada equipo de 240 V.
 *   - El lazo de cada apagador hacia la luminaria que controla.
 *
 * Es una función pura (no toca la pantalla): src/ui la aplica al proyecto.
 * Antes: applyGeminiVisionFloorPlan en src/legacy/17.
 */

// ------------------------------------------------------------------ lo que entrega el escáner (todo opcional)
export interface VisionDims {
  ancho_construccion_m?: number;
  largo_construccion_m?: number;
  ancho_m?: number;
  largo_m?: number;
  altura_muros_m?: number;
}
export interface PctBox {
  xmin_pct: number;
  ymin_pct: number;
  xmax_pct: number;
  ymax_pct: number;
}
export interface VisionRoom {
  id?: string;
  nombre?: string;
  cx_pct?: number;
  cy_pct?: number;
  xmin_pct?: number;
  xmax_pct?: number;
  ymin_pct?: number;
  ymax_pct?: number;
  bbox_relativo?: { xmin: number; xmax: number; ymin: number; ymax: number };
}
export interface VisionWall {
  x1_pct?: number;
  y1_pct?: number;
  x2_pct?: number;
  y2_pct?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
}
export interface VisionOpening {
  x_pct?: number;
  y_pct?: number;
  rot_deg?: number;
  width_m?: number;
}
export interface VisionLight {
  id?: string;
  tipo?: string;
  etiqueta?: string;
  x_pct: number;
  y_pct: number;
  habitacion?: string;
  watts?: number;
}
export interface VisionSwitch {
  id?: string;
  etiqueta?: string;
  x_pct: number;
  y_pct: number;
  habitacion?: string;
  controla_luminaria_id?: string;
}
export interface VisionOutlet {
  id?: string;
  tipo?: string;
  x_pct: number;
  y_pct: number;
  habitacion?: string;
  watts?: number;
}
/** Formato viejo: una sola lista de símbolos. */
export interface VisionSymbol {
  tipo?: string;
  x_pct?: number;
  y_pct?: number;
  x?: number;
  y?: number;
  habitacion?: string;
}
export interface VisionPlan {
  titulo_plano?: string;
  dimensiones_reales?: VisionDims;
  dimensiones_estimadas?: VisionDims;
  bbox_dibujo_pct?: PctBox | null;
  habitaciones?: VisionRoom[];
  muros?: VisionWall[];
  puertas?: VisionOpening[];
  ventanas?: VisionOpening[];
  tablero_sep?: { x_pct?: number; y_pct?: number; habitacion?: string };
  luminarias?: VisionLight[];
  interruptores?: VisionSwitch[];
  tomacorrientes?: VisionOutlet[];
  simbolos_electricos?: VisionSymbol[];
  elementos_electricos?: VisionSymbol[];
}

// ------------------------------------------------------------------ resultado
export type DesignWireGroup = { color: string; name: string; role: string };
export type DesignNode = {
  id: string;
  roomName: string;
  name: string;
  x: number;
  z: number;
  parentNode: string;
  conduitTrade: string;
  distFromSEP: number;
  branchesDesc: string;
  wires: DesignWireGroup[];
};
export type DesignSubDevice = {
  id: string;
  name: string;
  iconType: string;
  label?: string;
  watts: number;
  x: number;
  z: number;
  nodeId: string;
  mountY: number;
};
export type DesignCircuit = {
  id: string;
  name: string;
  iconType: string;
  deviceLabel?: string;
  watts: number;
  phase: string;
  pf: number;
  continuous: boolean;
  mountY: number;
  color: string;
  x: number;
  z: number;
  nodeId: string;
  breakerOn: boolean;
  tripped: boolean;
  fault: string;
  awgOverride: string;
  subDevices: DesignSubDevice[];
};
export type DesignRoom = { id: string; roomName: string; text: string; x: number; z: number; cx_pct: number; cy_pct: number };

export interface PlanDesign {
  title?: string;
  /** Medidas reales de la construcción (m) */
  realW: number;
  realL: number;
  wallH: number;
  /** Medidas de toda la hoja (la construcción ocupa solo el recuadro bboxPct) */
  sheetW: number;
  sheetH: number;
  bboxPct: PctBox | null;
  panelBoard: { x: number; z: number; mainBreakerOn: boolean; hasMainBreaker: boolean; mainBreakerAmps?: number | null; label: string };
  archWalls: { x1: number; z1: number; x2: number; z2: number }[];
  archDoors: { x: number; z: number; rot: number; width: number }[];
  archWindows: { x: number; z: number; rot: number; width: number }[];
  roomLabels: DesignRoom[];
  junctionNodes: DesignNode[];
  switchControlLoops: { label: string; sx: number; sz: number; tx: number; tz: number }[];
  circuits: DesignCircuit[];
  counts: { lights: number; switches: number; outlets: number };
}

type DevicePoint = { id: string; x: number; z: number; habitacion: string; nodeId?: string };
type NormLight = DevicePoint & { tipo: 'fan' | 'lamp'; label: string; watts: number };
type NormSwitch = { id: string; label: string; x: number; z: number; habitacion: string; targetLightId: string | null };
type NormOutlet = DevicePoint & { tipoRaw: string; iconType: string; watts: number };

const ONE_DECIMAL = (v: number) => parseFloat(v.toFixed(1));
const TWO_DECIMALS = (v: number) => parseFloat(v.toFixed(2));

/**
 * @param fallbackWallH altura actual del plano, si ni el usuario ni el escáner la dan
 */
export function designFromVisionPlan(
  visionData: VisionPlan,
  userWidthM?: number,
  userHeightM?: number,
  userWallHM?: number,
  fallbackWallH = 2.8,
): PlanDesign {
  const dim = visionData.dimensiones_reales || visionData.dimensiones_estimadas || {};
  const realW = userWidthM || dim.ancho_construccion_m || dim.ancho_m || 7.0;
  const realL = userHeightM || dim.largo_construccion_m || dim.largo_m || 13.0;
  const wallH = userWallHM || dim.altura_muros_m || fallbackWallH || 2.8;

  // La construcción ocupa solo una parte de la imagen: la hoja completa se escala a partir de ese recuadro
  const bbox = visionData.bbox_dibujo_pct || null;
  let sheetW = realW;
  let sheetH = realL;
  let bboxPct: PctBox | null = null;
  if (bbox && bbox.xmax_pct > bbox.xmin_pct + 15 && bbox.ymax_pct > bbox.ymin_pct + 15) {
    sheetW = TWO_DECIMALS(realW / ((bbox.xmax_pct - bbox.xmin_pct) / 100.0));
    sheetH = TWO_DECIMALS(realL / ((bbox.ymax_pct - bbox.ymin_pct) / 100.0));
    bboxPct = bbox;
  }
  const X = (pct: number) => TWO_DECIMALS((pct / 100.0 - 0.5) * sheetW);
  const Z = (pct: number) => TWO_DECIMALS((pct / 100.0 - 0.5) * sheetH);

  // 1. Muros, puertas y ventanas
  const archWalls = (visionData.muros ?? []).map((m) => ({
    x1: X(m.x1_pct ?? m.x1 ?? 20),
    z1: Z(m.y1_pct ?? m.y1 ?? 20),
    x2: X(m.x2_pct ?? m.x2 ?? 80),
    z2: Z(m.y2_pct ?? m.y2 ?? 80),
  }));
  const opening = (o: VisionOpening, defWidth: number) => ({
    x: X(o.x_pct || 50),
    z: Z(o.y_pct || 50),
    rot: ((o.rot_deg || 0) * Math.PI) / 180.0,
    width: o.width_m || defWidth,
  });
  const archDoors = Array.isArray(visionData.puertas) ? visionData.puertas.map((p) => opening(p, 0.85)) : [];
  const archWindows = Array.isArray(visionData.ventanas) ? visionData.ventanas.map((v) => opening(v, 1.2)) : [];

  // 2. Cuartos
  const roomLabels: DesignRoom[] = (visionData.habitaciones ?? []).map((h) => {
    let cx = h.cx_pct ?? 50;
    let cy = h.cy_pct ?? 50;
    if (h.xmin_pct !== undefined && h.xmax_pct !== undefined) {
      cx = (h.xmin_pct + h.xmax_pct) / 2;
      cy = ((h.ymin_pct ?? 0) + (h.ymax_pct ?? 0)) / 2;
    } else if (h.bbox_relativo) {
      cx = (h.bbox_relativo.xmin + h.bbox_relativo.xmax) / 2;
      cy = (h.bbox_relativo.ymin + h.bbox_relativo.ymax) / 2;
    }
    return { id: h.id || h.nombre || '', roomName: h.nombre || 'Habitación', text: (h.nombre || 'ÁREA').toUpperCase(), x: X(cx), z: Z(cy), cx_pct: cx, cy_pct: cy };
  });

  // 3. Simbología: luminarias, apagadores, tomas y tablero
  let sepPct = { x_pct: 66.0, y_pct: 86.8 };
  if (visionData.tablero_sep && visionData.tablero_sep.x_pct !== undefined) {
    sepPct = { x_pct: visionData.tablero_sep.x_pct, y_pct: visionData.tablero_sep.y_pct ?? 50 };
  }
  const isFan = (tipo?: string) => (tipo || '').toLowerCase().includes('ventilador');
  const normLights: NormLight[] = (visionData.luminarias ?? []).map((l, i) => ({
    id: l.id || `L${i + 1}`,
    tipo: isFan(l.tipo) ? 'fan' : 'lamp',
    label: l.etiqueta || `L${i + 1}`,
    x: X(l.x_pct),
    z: Z(l.y_pct),
    habitacion: l.habitacion || 'General',
    watts: l.watts || (isFan(l.tipo) ? 75 : 100),
  }));
  const normSwitches: NormSwitch[] = (visionData.interruptores ?? []).map((s, i) => ({
    id: s.id || `S${i + 1}`,
    label: s.etiqueta || 'S',
    x: X(s.x_pct),
    z: Z(s.y_pct),
    habitacion: s.habitacion || 'General',
    targetLightId: s.controla_luminaria_id || null,
  }));
  const normOutlets: NormOutlet[] = (visionData.tomacorrientes ?? []).map((t, i) => {
    const tp = (t.tipo || '').toLowerCase();
    const room = (t.habitacion || '').toLowerCase();
    let iconType = 'outlet120';
    let watts = t.watts || 180;
    if (tp.includes('240') || tp.includes('estufa') || tp.includes('secadora')) {
      iconType = 'outlet240';
      watts = t.watts || (tp.includes('estufa') ? 8000 : 5000);
    } else if (tp.includes('calentador') || tp.includes('heater')) {
      iconType = 'heater';
      watts = t.watts || 4500;
    } else if (tp.includes('gfci') || room.includes('baño') || room.includes('lavander')) {
      iconType = 'gfci';
      watts = t.watts || 180;
    }
    return { id: t.id || `T${i + 1}`, tipoRaw: tp, iconType, x: X(t.x_pct), z: Z(t.y_pct), habitacion: t.habitacion || 'General', watts };
  });

  // Formato viejo: una sola lista "simbolos_electricos"
  const legacySymbols = visionData.simbolos_electricos || visionData.elementos_electricos || [];
  if (legacySymbols.length > 0 && normLights.length === 0 && normOutlets.length === 0) {
    for (const s of legacySymbols) {
      const tp = (s.tipo || '').toLowerCase();
      const sx = s.x_pct ?? s.x ?? 50;
      const sy = s.y_pct ?? s.y ?? 50;
      if (tp.includes('tablero') || tp.includes('sep') || tp.includes('panel')) {
        sepPct = { x_pct: sx, y_pct: sy };
      } else if (tp.includes('luminaria') || tp.includes('luz') || tp.includes('foco') || tp.includes('ventilador')) {
        const n = normLights.length + 1;
        normLights.push({ id: `L${n}`, tipo: tp.includes('ventilador') ? 'fan' : 'lamp', label: `L${n}`, x: X(sx), z: Z(sy), habitacion: s.habitacion || 'General', watts: tp.includes('ventilador') ? 100 : 80 });
      } else if (tp.includes('interruptor') || tp.includes('apagador') || tp.includes('switch')) {
        normSwitches.push({ id: `S${normSwitches.length + 1}`, label: tp.includes('3') ? 'S3' : 'S', x: X(sx), z: Z(sy), habitacion: s.habitacion || 'General', targetLightId: null });
      } else {
        normOutlets.push({
          id: `T${normOutlets.length + 1}`,
          tipoRaw: tp,
          iconType: tp.includes('240') ? 'outlet240' : tp.includes('gfci') ? 'gfci' : 'outlet120',
          x: X(sx),
          z: Z(sy),
          habitacion: s.habitacion || 'General',
          watts: tp.includes('240') ? 6000 : 180,
        });
      }
    }
  }
  const panelBoard = { x: X(sepPct.x_pct), z: Z(sepPct.y_pct), mainBreakerOn: true, hasMainBreaker: false, mainBreakerAmps: null, label: 'S.E.P.' };

  // 4. Cajas de registro: una por cuarto (junto a su luminaria), numeradas desde la más cercana al tablero
  const candidates: { roomName: string; x: number; z: number; distToSEP: number }[] = [];
  if (roomLabels.length > 0) {
    for (const rl of roomLabels) {
      const mainL = normLights.find((l) => l.habitacion.toLowerCase() === rl.roomName.toLowerCase());
      let bx = rl.x;
      let bz = rl.z + 0.35;
      if (mainL) {
        // 0.36 m hacia el centro para que la caja y la luminaria no se tapen en el plano
        bx = TWO_DECIMALS(mainL.x + (mainL.x < 0 ? 0.36 : -0.36));
        bz = TWO_DECIMALS(mainL.z + 0.28);
      }
      candidates.push({ roomName: rl.roomName, x: bx, z: bz, distToSEP: Math.hypot(bx - panelBoard.x, bz - panelBoard.z) });
    }
  } else {
    normLights.slice(0, 8).forEach((l, idx) => {
      candidates.push({ roomName: l.habitacion || `Zona ${idx + 1}`, x: TWO_DECIMALS(l.x + 0.35), z: TWO_DECIMALS(l.z + 0.25), distToSEP: Math.hypot(l.x - panelBoard.x, l.z - panelBoard.z) });
    });
  }
  candidates.sort((a, b) => a.distToSEP - b.distToSEP);

  const junctionNodes: DesignNode[] = [];
  candidates.forEach((cb, idx) => {
    const jId = `J-${idx + 1}`;
    let parentNode = 'SEP';
    let accumDist = cb.distToSEP;
    if (idx > 0) {
      // Árbol de expansión mínima con preferencia por pasillo / sala como columna troncal
      let bestCost = cb.distToSEP * 1.35; // castigo a tirar otra línea directa al tablero
      for (const prev of junctionNodes) {
        const d = Math.hypot(cb.x - prev.x, cb.z - prev.z);
        const hubBonus = /pasillo|corredor|sala|hall|comedor/i.test(prev.roomName) ? -0.45 : 0;
        const cost = d + 0.16 * prev.distFromSEP + hubBonus;
        if (cost < bestCost) {
          bestCost = cost;
          parentNode = prev.id;
          accumDist = prev.distFromSEP + d;
        }
      }
    }
    junctionNodes.push({
      id: jId,
      roomName: cb.roomName,
      name: `Caja Octogonal ${cb.roomName} (${jId})`,
      x: cb.x,
      z: cb.z,
      parentNode,
      conduitTrade: idx < 3 ? '1"' : '3/4"',
      distFromSEP: ONE_DECIMAL(accumDist),
      branchesDesc: `Caja de registro octogonal 4×4" en losa de ${cb.roomName}. Recibe alimentación troncal desde ${parentNode} y deriva en poliducto hacia luminarias, apagadores y tomacorrientes del sector.`,
      wires: [
        { color: '#38bdf8', name: '1× #12 AWG (Negro)', role: `Fase Viva Tomacorrientes ${cb.roomName}` },
        { color: '#facc15', name: '1× #14 AWG (Rojo)', role: `Fase Viva Iluminación + Apagadores ${cb.roomName}` },
        { color: '#60a5fa', name: '1× #14 AWG (Azul)', role: 'Retorno Controlado a Luminaria de Techo' },
        { color: '#e2e8f0', name: '2× #12/#14 AWG (Blanco)', role: 'Neutros Independientes (Fuerza e Ilum.)' },
        { color: '#10b981', name: '1× #12 AWG (Verde)', role: 'Tierra Física Equipotencial (GND)' },
      ],
    });
  });
  if (junctionNodes.length === 0) {
    junctionNodes.push({ id: 'J-1', roomName: 'General', name: 'Caja Octogonal Principal (J-1)', x: 0, z: 0, parentNode: 'SEP', conduitTrade: '3/4"', distFromSEP: 4.0, branchesDesc: 'Caja octogonal principal.', wires: [] });
  }

  // Cada salida cuelga de la caja de su cuarto (o de la más cercana)
  const nodeFor = (dev: DevicePoint): string => {
    const byRoom = dev.habitacion ? junctionNodes.find((j) => j.roomName.toLowerCase() === dev.habitacion.toLowerCase()) : undefined;
    if (byRoom) return byRoom.id;
    let best = junctionNodes[0]!;
    let bestD = Infinity;
    for (const j of junctionNodes) {
      const d = Math.hypot(dev.x - j.x, dev.z - j.z);
      if (d < bestD) {
        bestD = d;
        best = j;
      }
    }
    return best.id;
  };
  normLights.forEach((l) => (l.nodeId = nodeFor(l)));
  normOutlets.forEach((t) => (t.nodeId = nodeFor(t)));

  // 5. Lazos de apagadores hacia la luminaria que controlan (por id, por cuarto o la más cercana)
  const switchControlLoops: PlanDesign['switchControlLoops'] = [];
  for (const sw of normSwitches) {
    let target: NormLight | undefined;
    if (sw.targetLightId) target = normLights.find((l) => l.id.toLowerCase() === sw.targetLightId!.toLowerCase());
    if (!target && sw.habitacion) target = normLights.find((l) => l.habitacion.toLowerCase() === sw.habitacion.toLowerCase());
    if (!target && normLights.length > 0) {
      let bestD = Infinity;
      for (const l of normLights) {
        const d = Math.hypot(sw.x - l.x, sw.z - l.z);
        if (d < bestD) {
          bestD = d;
          target = l;
        }
      }
    }
    if (target) switchControlLoops.push({ label: sw.label || 'S', sx: sw.x, sz: sw.z, tx: target.x, tz: target.z });
  }

  // 6. Circuitos (fases alternadas A / B)
  const circuits: DesignCircuit[] = [];
  let counter = 1;
  const nextPhase = () => (counter % 2 === 1 ? 'A' : 'B');
  const base = { breakerOn: true, tripped: false, fault: 'none', awgOverride: 'AUTO' };
  const rooms = (group: readonly DevicePoint[]) => [...new Set(group.map((g) => g.habitacion))].join(', ');

  // 6a. Iluminación: hasta 4 luminarias por circuito
  for (let i = 0; i < normLights.length; i += 4) {
    const group = normLights.slice(i, i + 4);
    const first = group[0]!;
    circuits.push({
      id: `C-${counter}`,
      name: `Iluminación ${rooms(group)}`,
      iconType: first.tipo || 'lamp',
      deviceLabel: first.label || 'L',
      watts: group.reduce((acc, g) => acc + (g.watts || 80), 0),
      phase: nextPhase(),
      pf: 0.95,
      continuous: true,
      mountY: wallH - 0.05,
      color: '#facc15',
      x: first.x,
      z: first.z,
      nodeId: first.nodeId!,
      ...base,
      subDevices: group.slice(1).map((g) => ({ id: g.id, name: `Luminaria ${g.habitacion}`, iconType: g.tipo || 'lamp', label: g.label || 'L', watts: g.watts || 80, x: g.x, z: g.z, nodeId: g.nodeId!, mountY: wallH - 0.05 })),
    });
    counter++;
  }

  // 6b. Tomas 120 V generales: hasta 4 por circuito
  const normal = normOutlets.filter((t) => t.iconType === 'outlet120');
  for (let i = 0; i < normal.length; i += 4) {
    const group = normal.slice(i, i + 4);
    const first = group[0]!;
    circuits.push({
      id: `C-${counter}`,
      name: `Tomas 120V ${rooms(group)}`,
      iconType: 'outlet120',
      watts: Math.max(720, group.reduce((acc, g) => acc + (g.watts || 180), 0) * 2),
      phase: nextPhase(),
      pf: 0.9,
      continuous: false,
      mountY: 0.4,
      color: '#10b981',
      x: first.x,
      z: first.z,
      nodeId: first.nodeId!,
      ...base,
      subDevices: group.slice(1).map((g) => ({ id: g.id, name: `Toma 120V ${g.habitacion}`, iconType: 'outlet120', watts: g.watts || 180, x: g.x, z: g.z, nodeId: g.nodeId!, mountY: 0.4 })),
    });
    counter++;
  }

  // 6c. GFCI: circuito dedicado por toma (baños, cocina, lavandería — NEC 210.11)
  for (const gf of normOutlets.filter((t) => t.iconType === 'gfci')) {
    circuits.push({
      id: `C-${counter}`,
      name: `Toma GFCI ${gf.habitacion} (NEC 210.11)`,
      iconType: 'gfci',
      watts: 1500,
      phase: nextPhase(),
      pf: 0.92,
      continuous: false,
      mountY: 1.15,
      color: '#fb923c',
      x: gf.x,
      z: gf.z,
      nodeId: gf.nodeId!,
      ...base,
      subDevices: [],
    });
    counter++;
  }

  // 6d. Equipos de 240 V (estufa, secadora, calentador): circuito bifásico dedicado
  for (const sp of normOutlets.filter((t) => t.iconType === 'outlet240' || t.iconType === 'heater')) {
    const isStove = sp.tipoRaw.includes('estufa') || sp.watts >= 6500;
    const isHeater = sp.iconType === 'heater';
    const name = isStove ? `Estufa Eléctrica 240V (${sp.habitacion})` : isHeater ? `Calentador de Agua 240V (${sp.habitacion})` : `Secadora Eléctrica 240V (${sp.habitacion})`;
    const node = junctionNodes.find((j) => j.id === sp.nodeId);
    if (node) {
      node.conduitTrade = '1"';
      node.wires.unshift({ color: '#f43f5e', name: isStove ? '2× #8 AWG (Negro/Rojo)' : '2× #10 AWG (Negro/Rojo)', role: `Fases A-B ${name}` });
    }
    circuits.push({
      id: `C-${counter}`,
      name,
      iconType: sp.iconType,
      watts: sp.watts || (isStove ? 8000 : 5000),
      phase: 'A-B',
      pf: 0.98,
      continuous: true,
      mountY: 0.65,
      color: '#f43f5e',
      x: sp.x,
      z: sp.z,
      nodeId: sp.nodeId!,
      ...base,
      subDevices: [],
    });
    counter++;
  }

  return {
    title: visionData.titulo_plano,
    realW,
    realL,
    wallH,
    sheetW,
    sheetH,
    bboxPct,
    panelBoard,
    archWalls,
    archDoors,
    archWindows,
    roomLabels,
    junctionNodes,
    switchControlLoops,
    circuits,
    counts: { lights: normLights.length, switches: normSwitches.length, outlets: normOutlets.length },
  };
}
