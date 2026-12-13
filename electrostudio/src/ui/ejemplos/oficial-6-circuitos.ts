/**
 * Ejemplo "Casa 7×13 m — 6 circuitos oficiales" del cuadro de balanceo (13,460 VA, tablero GE TLM1212C).
 * Antes: loadCasa7x13Oficial6Cktos en src/legacy/10.
 */
import type { Circuit, JunctionNode } from '../../state/schema.ts';
import { refreshAllCalculations } from '../app.ts';
import { setFieldValue } from '../dom.ts';
import type { ActionMap } from '../events.ts';
import { project } from '../state.ts';
import { showToast } from '../toast.ts';

interface WireGroup {
  name: string;
  role: string;
  color: string;
}

function mkJNode(
  id: string,
  name: string,
  x: number,
  z: number,
  conduitTrade: string,
  parentNode: string,
  distFromSEP: number,
  branchesDesc: string,
  connectedTo: string[],
  wires: WireGroup[],
): JunctionNode {
  return { id, name, x, z, conduitTrade, parentNode, distFromSEP, branchesDesc, connectedTo, wires };
}

export function loadCasa7x13Oficial6Cktos(): void {
  const s = project();
  s.currentSystemKey = '120/240-2';
  // Este ejemplo no dibuja apagadores (el BOM los estima y lo avisa)
  s.switchControlLoops = [];
  s.circuits = [
      { id: "C-1", name: "Iluminación General + Exteriores + Vent.", nodeId: "N3", watts: 1620, voltage: 120, phase: "A", pf: 0.95, continuous: true, mountY: 2.75, color: "#facc15", x: -1.8, z: -2.5, breakerOn: true, tripped: false, fault: "none", awgOverride: "AUTO", subDevices: Array.from({length: 12}, (_, k: number) => ({ name: `Lum ${k+1}`, iconType: "lamp", watts: 18, x: -2.4 + (k % 3) * 2.2, z: -4.2 + Math.floor(k / 3) * 2.4 })) },
      { id: "C-2", name: "Tomacorrientes Dormitorios + Sala + Cochera", nodeId: "N2", watts: 2160, voltage: 120, phase: "A", pf: 0.92, continuous: false, mountY: 0.40, color: "#38bdf8", x: -2.2, z: 1.5, breakerOn: true, tripped: false, fault: "none", awgOverride: "AUTO", subDevices: Array.from({length: 11}, (_, k: number) => ({ name: `Toma ${k+1}`, iconType: "outlet120", watts: 180, x: -2.6 + (k % 3) * 2.1, z: -3.5 + Math.floor(k / 3) * 2.2 })) },
      { id: "C-3", name: "Toma Cocina + Isla Desayunador + Lavatrastos", nodeId: "N4", watts: 2000, voltage: 120, phase: "B", pf: 0.92, continuous: false, mountY: 1.15, color: "#60a5fa", x: 1.8, z: 0.2, breakerOn: true, tripped: false, fault: "none", awgOverride: "AUTO", subDevices: Array.from({length: 3}, (_, k: number) => ({ name: `Toma Cocina ${k+1}`, iconType: "outlet120", watts: 500, x: 1.2 + k * 0.8, z: 0.2 })) },
      { id: "C-4", name: "Baños GFCI + Patio Lavandería + Tanque", nodeId: "N5", watts: 1680, voltage: 120, phase: "B", pf: 0.92, continuous: false, mountY: 1.15, color: "#fb923c", x: 2.1, z: 2.8, breakerOn: true, tripped: false, fault: "none", awgOverride: "AUTO", subDevices: Array.from({length: 3}, (_, k: number) => ({ name: `GFCI ${k+1}`, iconType: "gfci", watts: 420, x: 1.6 + k * 0.6, z: 2.8 })) },
      { id: "C-5", name: "Cocina / Estufa Eléctrica 240V", nodeId: "N6", watts: 4000, voltage: 240, phase: "A-B", pf: 0.99, continuous: true, mountY: 0.45, color: "#f43f5e", x: 2.4, z: -1.8, breakerOn: true, tripped: false, fault: "none", awgOverride: "AUTO", subDevices: [] },
      { id: "C-6", name: "Secadora de Ropa Eléctrica 240V", nodeId: "N7", watts: 2000, voltage: 240, phase: "A-B", pf: 0.95, continuous: true, mountY: 0.45, color: "#ec4899", x: 2.6, z: 4.1, breakerOn: true, tripped: false, fault: "none", awgOverride: "AUTO", subDevices: [] }
  ] satisfies Circuit[];
  s.junctionNodes = [
      mkJNode("N1", "Caja Central Pasillo (Troncal)", 0.0, 0.0, '3/4"', "S.E.P.", 4.5, "Troncal principal hacia Sala, Cocina y Cochera", ["N2", "N3", "N4"], [
          { name: "3× #12 AWG (Negro, Blanco, Verde)", role: "Tomas Sala/Cocina", color: "#ef4444" },
          { name: "3× #14 AWG (Rojo, Blanco, Amarillo)", role: "Iluminación + 3 Vías", color: "#facc15" }
      ]),
      mkJNode("N2", "Caja Sala / Dormitorios", -2.2, 1.5, '1/2"', "N1", 9.0, "Derivación tomas C-2 dormitorios y sala", ["N1"], [
          { name: "3× #12 AWG (Negro, Blanco, Verde)", role: "Circuito C-2 Tomas", color: "#3b82f6" }
      ]),
      mkJNode("N3", "Caja Cochera / Porch", -1.8, -2.5, '1/2"', "N1", 8.2, "Alumbrado C-1 y luminarias exteriores", ["N1"], [
          { name: "3× #14 AWG (Rojo, Blanco, Verde)", role: "Circuito C-1 Luminarias", color: "#facc15" }
      ]),
      mkJNode("N4", "Caja Cocina / Comedor", 1.8, 0.2, '3/4"', "N1", 11.5, "Tomas Cocina C-3 + Derivación Baño y Estufa", ["N1", "N5", "N6"], [
          { name: "3× #12 AWG (Rojo, Blanco, Verde)", role: "Circuito C-3 Cocina", color: "#ef4444" }
      ]),
      mkJNode("N5", "Caja Baños GFCI / Patio", 2.1, 2.8, '1/2"', "N4", 15.0, "Tomas GFCI húmedos C-4 y salida a Secadora", ["N4", "N7"], [
          { name: "3× #12 AWG (Rojo, Blanco, Verde)", role: "Circuito C-4 GFCI", color: "#10b981" }
      ]),
      mkJNode("N6", "Caja Fuerza Estufa 240V", 2.4, -1.8, '3/4"', "N4", 13.5, "Alimentación dedicada Estufa Eléctrica C-5", ["N4"], [
          { name: "4× #10 AWG (Negro, Rojo, Blanco, Verde)", role: "Circuito C-5 240V", color: "#f97316" }
      ]),
      mkJNode("N7", "Caja Lavandería Secadora 240V", 2.6, 4.1, '3/4"', "N5", 17.5, "Alimentación dedicada Secadora C-6 240V", ["N5"], [
          { name: "4× #10 AWG (Negro, Rojo, Blanco, Verde)", role: "Circuito C-6 240V", color: "#f97316" }
      ])
  ];
  setFieldValue('balanceo-panel-select', 'TLM1212C');
  setFieldValue('balanceo-fd-input', '70');
  refreshAllCalculations();
  showToast('📋 Cargados 6 Circuitos Oficiales Casa 7×13m (13,460 VA • GE TLM1212C)');
}

export const ejemplosActions = {
  loadCasa7x13Oficial6Cktos: () => loadCasa7x13Oficial6Cktos(),
} satisfies ActionMap;

