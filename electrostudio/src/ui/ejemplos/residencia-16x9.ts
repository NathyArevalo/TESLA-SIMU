/**
 * Ejemplo "Residencia unifamiliar 16×9 m": muros, puertas, cuartos, 8 cajas de registro, 12 circuitos
 * y los lazos de apagadores del plano de referencia (escalados a las medidas actuales del plano).
 * Antes: src/legacy/03 (buildExactReferenceFloorPlan) y src/legacy/17 (loadResidencia16x9PresetPlan).
 */
import { refreshAllCalculations } from '../app.ts';
import { appAssets } from '../assets.ts';
import { restoreOriginalBoxes } from '../cajas/datos.ts';
import { renderBoxTabs } from '../cajas/modal.ts';
import { byId } from '../dom.ts';
import { syncConduitSegmentsFromTopology } from '../plano2d/ductos.ts';
import { blueprintImage } from '../plano2d/fondo.ts';
import { resetCanvasView, resize2DCanvas } from '../plano2d/lienzo.ts';
import { syncPlanMetricsInputs } from '../plano2d/medidas.ts';
import { renderProjectsManagerUI } from '../proyectos/gestor.ts';
import { setActiveProjectId } from '../proyectos/lista.ts';
import { plan, project, ui } from '../state.ts';
import { showToast } from '../toast.ts';
import { rebuild3DArchitecture } from '../vista3d.ts';
import { highlightPresetButton } from './botones.ts';

export function buildReferenceFloorPlan(): void {
  const s = project();
  const p = plan();
  const sx = p.widthM / 16.0;
  const sz = p.heightM / 9.0;
  const X = (v: number) => parseFloat((v * sx).toFixed(2));
  const Z = (v: number) => parseFloat((v * sz).toFixed(2));

  // 1. Tablero Principal S.E.P. (En Lavandería/Garaje arriba a la derecha, igual a la imagen)
  s.panelBoard = { x: X(6.85), z: Z(-1.62), mainBreakerOn: true, hasMainBreaker: false, mainBreakerAmps: null, label: "S.E.P." };

  // 2. Muros Arquitectónicos Exactos de la Imagen
  s.archWalls = [
    // Perímetro Exterior Principal
    { x1: X(-7.65), z1: Z(-4.15), x2: X(7.65),  z2: Z(-4.15) }, // Muro superior completo
    { x1: X(-7.65), z1: Z(-4.15), x2: X(-7.65), z2: Z(3.65) },  // Muro izquierdo completo
    { x1: X(-7.65), z1: Z(3.65),  x2: X(4.45),  z2: Z(3.65) },  // Muro inferior Dorm 2, 3 y Sala
    { x1: X(7.65),  z1: Z(-4.15), x2: X(7.65),  z2: Z(4.05) },  // Muro derecho Garaje/Lavandería
    { x1: X(4.45),  z1: Z(4.05),  x2: X(7.65),  z2: Z(4.05) },  // Portón Garaje inferior

    // Divisiones Dormitorio 1, Closet, 1/2 Baño y Baño
    { x1: X(-7.65), z1: Z(-0.25), x2: X(-4.15), z2: Z(-0.25) }, // Muro bajo Dormitorio 1
    { x1: X(-3.25), z1: Z(-3.10), x2: X(-3.25), z2: Z(-0.25) }, // Closet Dormitorio 1
    { x1: X(-2.55), z1: Z(-4.15), x2: X(-2.55), z2: Z(-0.25) }, // Pared entre Dorm 1 y Baños
    { x1: X(-1.10), z1: Z(-4.15), x2: X(-1.10), z2: Z(-0.25) }, // Pared derecha de Baños
    { x1: X(-2.55), z1: Z(-2.60), x2: X(-1.10), z2: Z(-2.60) }, // División 1/2 Baño y Baño

    // Pasillo Central y Closet PS
    { x1: X(-7.65), z1: Z(0.95),  x2: X(-1.10), z2: Z(0.95) },  // Muro superior de Dormitorio 2 y 3
    { x1: X(-5.85), z1: Z(-0.25), x2: X(-5.85), z2: Z(0.95) },  // Closet PS izquierdo

    // Dormitorio 2 y Dormitorio 3
    { x1: X(-4.45), z1: Z(0.95),  x2: X(-4.45), z2: Z(3.65) },  // División entre Dorm 2 y Dorm 3
    { x1: X(-1.10), z1: Z(0.95),  x2: X(-1.10), z2: Z(3.65) },  // Pared derecha de Dormitorio 3

    // Cocina / Comedor y Sala de Estar
    { x1: X(0.55),  z1: Z(-0.20), x2: X(4.45),  z2: Z(-0.20) }, // Muro divisorio Cocina y Sala de Estar
    { x1: X(4.45),  z1: Z(-1.60), x2: X(4.45),  z2: Z(4.05) },  // Muro entre Sala y Garaje

    // Lavandería (Arriba a la derecha)
    { x1: X(5.35),  z1: Z(-4.15), x2: X(5.35),  z2: Z(-2.35) }, // Pared izquierda Lavandería
    { x1: X(5.55),  z1: Z(-1.85), x2: X(7.65),  z2: Z(-1.85) }  // Pared entre Lavandería y Garaje
  ];

  // 3. Puertas Arquitectónicas
  s.archDoors = [
    { x: X(-3.65), z: Z(-0.25), rot: 0, width: 0.85 },          // Entrada Dormitorio 1
    { x: X(-2.55), z: Z(-3.35), rot: Math.PI / 2, width: 0.75 }, // 1/2 Baño
    { x: X(-1.55), z: Z(-0.25), rot: 0, width: 0.75 },          // Baño
    { x: X(-5.15), z: Z(0.95),  rot: 0, width: 0.85 },          // Dormitorio 2
    { x: X(-3.55), z: Z(0.95),  rot: 0, width: 0.85 },          // Dormitorio 3
    { x: X(-0.45), z: Z(3.65),  rot: 0, width: 0.95 },          // Puerta Principal Sala de Estar
    { x: X(5.05),  z: Z(-1.85), rot: 0, width: 0.90 }           // Paso Cocina a Garaje/Lavandería
  ];

  // 4. Ventanas Perimetrales
  s.archWindows = [
    { x: X(-4.60), z: Z(-4.15), rot: 0, width: 1.5 },
    { x: X(-7.65), z: Z(-2.10), rot: Math.PI / 2, width: 1.4 },
    { x: X(-6.10), z: Z(3.65),  rot: 0, width: 1.4 },
    { x: X(-2.70), z: Z(3.65),  rot: 0, width: 1.4 },
    { x: X(1.20),  z: Z(3.65),  rot: 0, width: 1.6 },
    { x: X(3.10),  z: Z(3.65),  rot: 0, width: 1.6 },
    { x: X(3.30),  z: Z(-4.15), rot: 0, width: 1.3 }
  ];

  // 5. Etiquetas de Habitaciones
  s.roomLabels = [
    { text: "DORMITORIO 1", x: X(-5.5), z: Z(-2.9) },
    { text: "1/2 BAÑO",     x: X(-1.8), z: Z(-3.8) },
    { text: "BAÑO",         x: X(-1.8), z: Z(-1.9) },
    { text: "PASILLO",      x: X(-2.4), z: Z(0.45) },
    { text: "DORMITORIO 2", x: X(-6.2), z: Z(2.9) },
    { text: "DORMITORIO 3", x: X(-2.8), z: Z(2.9) },
    { text: "COCINA / COMEDOR", x: X(2.1), z: Z(-1.4) },
    { text: "SALA DE ESTAR", x: X(0.3), z: Z(1.85) },
    { text: "LAVANDERIA",   x: X(6.6), z: Z(-2.2) },
    { text: "GARAJE",       x: X(6.0), z: Z(1.75) }
  ];

  // 6. RED DE CAJAS DE REGISTRO OCTOGONALES EN LOSA (NODOS J-1 a J-8 CON CONTEO DE HILOS POR DUCTO)
  s.junctionNodes = [
    {
      id: "J-1",
      name: "Caja Registro Lavandería (Troncal Principal)",
      x: X(6.60), z: Z(-2.85),
      parentNode: "SEP",
      conduitTrade: '1"',
      distFromSEP: 3.4,
      branchesDesc: "Recibe alimentadores desde el tablero S.E.P. y deriva hacia Secadora 240V (Dryer), Calentador 240V (WH), Lavadora y Luminaria de Lavandería.",
      wires: [
        { color: "#f43f5e", name: "2× #10 AWG (Rojo/Negro)", role: "Fases A-B Secadora (Dryer 240V)" },
        { color: "#ef4444", name: "2× #10 AWG (Rojo/Negro)", role: "Fases A-B Calentador Agua (WH 240V)" },
        { color: "#38bdf8", name: "1× #12 AWG (Negro)", role: "Fase A Circuito Lavadora + GFCI" },
        { color: "#facc15", name: "1× #14 AWG (Rojo)", role: "Fase Iluminación + Retorno S" },
        { color: "#e2e8f0", name: "2× #10/#12 AWG (Blanco)", role: "Neutros de Fuerza y Lavandería" },
        { color: "#10b981", name: "1× #10 AWG (Verde)", role: "Tierra Física General (GND)" }
      ]
    },
    {
      id: "J-2",
      name: "Caja Registro Garaje & Exterior WP",
      x: X(6.05), z: Z(1.15),
      parentNode: "SEP",
      conduitTrade: '3/4"',
      distFromSEP: 5.8,
      branchesDesc: "Alimenta la luminaria central del Garaje, los 2 reflectores exteriores impermeables (WP) del portón y los 3 tomacorrientes GFCI del Garaje.",
      wires: [
        { color: "#fb923c", name: "1× #12 AWG (Negro)", role: "Fase B Tomacorrientes GFCI Garaje" },
        { color: "#facc15", name: "1× #14 AWG (Rojo)", role: "Fase Viva Iluminación Garaje" },
        { color: "#38bdf8", name: "2× #14 AWG (Azul)", role: "Retornos Apagadores S (Interior y WP)" },
        { color: "#e2e8f0", name: "2× #12/#14 AWG (Blanco)", role: "Neutros Independientes (Ctos GFCI e Ilum)" },
        { color: "#10b981", name: "1× #12 AWG (Verde)", role: "Tierra Física de Cajas y Tomas GFCI" }
      ]
    },
    {
      id: "J-3",
      name: "Caja Registro Cocina / Comedor (Fuerza y S3)",
      x: X(3.35), z: Z(-2.15),
      parentNode: "J-1",
      conduitTrade: '1"',
      distFromSEP: 8.5,
      branchesDesc: "Nodo troncal de Cocina: Distribuye a Estufa 240V (Range), 4 Tomas GFCI de mesón/barra, Lavaplatos, Refrigerador, Luz de Isla (R) y Lámpara con apagadores de 3 vías (S3-S3).",
      wires: [
        { color: "#f43f5e", name: "2× #8 AWG (Negro/Rojo)", role: "Fases A-B Estufa Eléctrica (RANGE 240V)" },
        { color: "#fb923c", name: "2× #12 AWG (Negro/Rojo)", role: "Fases Circuitos GFCI Mesón + Lavaplatos" },
        { color: "#fde047", name: "2× #14 AWG (Amarillo)", role: "Puentes Viajeros (Travelers) Escalera S3-S3" },
        { color: "#38bdf8", name: "2× #14 AWG (Azul)", role: "Retornos a Luminaria Cocina y Luz Isla (R)" },
        { color: "#e2e8f0", name: "3× #8/#12/#14 AWG (Blanco)", role: "Neutros Estufa, Pequeños Artefactos e Ilum." },
        { color: "#10b981", name: "1× #10 AWG (Verde)", role: "Tierra Física Principal Cocina" }
      ]
    },
    {
      id: "J-4",
      name: "Caja Registro Sala de Estar (3 Vías S3 + Tomas)",
      x: X(1.65), z: Z(1.85),
      parentNode: "J-3",
      conduitTrade: '3/4"',
      distFromSEP: 12.4,
      branchesDesc: "Conecta la luminaria central de Sala de Estar mediante dos apagadores de 3 vías (S3 en entrada y pasillo), 7 tomas perimetrales y luces exteriores WP de entrada.",
      wires: [
        { color: "#38bdf8", name: "1× #12 AWG (Negro)", role: "Fase A Tomacorrientes Sala de Estar" },
        { color: "#facc15", name: "1× #14 AWG (Rojo)", role: "Fase Viva Iluminación Sala y Exterior WP" },
        { color: "#fde047", name: "2× #14 AWG (Amarillo)", role: "Viajeros (Travelers) Apagadores 3 Vías S3" },
        { color: "#60a5fa", name: "1× #14 AWG (Azul)", role: "Retorno Lámpara Central Sala" },
        { color: "#e2e8f0", name: "2× #12/#14 AWG (Blanco)", role: "Neutros de Tomas e Iluminación" },
        { color: "#10b981", name: "1× #12 AWG (Verde)", role: "Tierra Física (GND)" }
      ]
    },
    {
      id: "J-5",
      name: "Caja Registro Baño y 1/2 Baño (GFCI + Extractor F)",
      x: X(-1.80), z: Z(-1.75),
      parentNode: "J-3",
      conduitTrade: '3/4"',
      distFromSEP: 13.8,
      branchesDesc: "Deriva hacia el Extractor de aire (F), luminarias de ambos baños, apagador doble (SS) y circuito dedicado de tomas GFCI contra humedad.",
      wires: [
        { color: "#fb923c", name: "1× #12 AWG (Rojo)", role: "Fase B Circuito Dedicado GFCI Baños (NEC 210.11)" },
        { color: "#facc15", name: "1× #14 AWG (Negro)", role: "Fase Alimentación Iluminación y Extractor" },
        { color: "#38bdf8", name: "2× #14 AWG (Azul/Morado)", role: "Retornos Independientes Luz Baño + Extractor (F)" },
        { color: "#e2e8f0", name: "2× #12/#14 AWG (Blanco)", role: "Neutros Independientes" },
        { color: "#10b981", name: "1× #12 AWG (Verde)", role: "Tierra Física GFCI" }
      ]
    },
    {
      id: "J-6",
      name: "Caja Registro Pasillo Central (Conmutación S3)",
      x: X(-3.00), z: Z(0.35),
      parentNode: "J-5",
      conduitTrade: '3/4"',
      distFromSEP: 16.2,
      branchesDesc: "Puente troncal hacia el ala izquierda de habitaciones. Controla la lámpara del pasillo desde 2 extremos con interruptores S3, toma de pasillo y luz PS de closet.",
      wires: [
        { color: "#38bdf8", name: "1× #12 AWG (Negro)", role: "Fase Alimentadora Tomas Dormitorios" },
        { color: "#facc15", name: "1× #14 AWG (Rojo)", role: "Fase Viva Iluminación Ala Izquierda" },
        { color: "#fde047", name: "2× #14 AWG (Amarillo)", role: "Puentes Viajeros Escalera Pasillo (S3-S3)" },
        { color: "#e2e8f0", name: "2× #12/#14 AWG (Blanco)", role: "Neutros Alimentadores" },
        { color: "#10b981", name: "1× #12 AWG (Verde)", role: "Conductor de Puesta a Tierra" }
      ]
    },
    {
      id: "J-7",
      name: "Caja Registro Dormitorio 1 (Ventilador F + 6 Tomas)",
      x: X(-5.25), z: Z(-2.15),
      parentNode: "J-6",
      conduitTrade: '3/4"',
      distFromSEP: 19.5,
      branchesDesc: "Caja octogonal central reforzada para el Ventilador de Techo con Luz (F), bajante a triple apagador (S, S, S_F) y anillo de 6 tomacorrientes perimetrales.",
      wires: [
        { color: "#38bdf8", name: "1× #12 AWG (Negro)", role: "Fase A Circuito 6 Tomacorrientes Dorm. 1" },
        { color: "#facc15", name: "1× #14 AWG (Rojo)", role: "Fase Viva a Caja de Apagadores (S-S-SF)" },
        { color: "#60a5fa", name: "1× #14 AWG (Azul)", role: "Retorno Controlado de Luz del Ventilador" },
        { color: "#c084fc", name: "1× #14 AWG (Violeta)", role: "Retorno Controlado de Motor de Ventilador (SF)" },
        { color: "#e2e8f0", name: "2× #12/#14 AWG (Blanco)", role: "Neutros (Tomas + Luminaria/Ventilador)" },
        { color: "#10b981", name: "1× #12 AWG (Verde)", role: "Tierra Física Carcasa de Ventilador y Tomas" }
      ]
    },
    {
      id: "J-8",
      name: "Caja Registro Dormitorios 2 y 3 (Sur-Oeste)",
      x: X(-4.50), z: Z(2.30),
      parentNode: "J-6",
      conduitTrade: '1/2"',
      distFromSEP: 20.8,
      branchesDesc: "Distribuye energía a las luminarias centrales de Dormitorio 2 y Dormitorio 3, sus apagadores simples (S) junto a cada puerta y los 8 tomacorrientes de ambos cuartos.",
      wires: [
        { color: "#38bdf8", name: "1× #12 AWG (Rojo)", role: "Fase B Circuito Tomacorrientes Dorm 2 y 3" },
        { color: "#facc15", name: "1× #14 AWG (Negro)", role: "Fase Iluminación Dormitorios 2 y 3" },
        { color: "#60a5fa", name: "2× #14 AWG (Azul)", role: "Retornos Apagadores S (Dorm 2 y Dorm 3)" },
        { color: "#e2e8f0", name: "2× #12/#14 AWG (Blanco)", role: "Neutros Independientes" },
        { color: "#10b981", name: "1× #12 AWG (Verde)", role: "Tierra Física (GND)" }
      ]
    }
  ];

  // 7. CIRCUITOS Y ELEMENTOS DEL PLANO (LUMINARIAS, FAN, TOMAS, GFCI, 240V)
  s.circuits = [
    { id: "C-1", name: "Ventilador F + Ilum. Dormitorio 1", iconType: "fan", watts: 420, phase: "A", pf: 0.92, continuous: true, mountY: 2.75, color: "#fde047", x: X(-5.25), z: Z(-2.15), nodeId: "J-7", breakerOn: true, tripped: false, fault: "none", awgOverride: "AUTO" },
    { id: "C-2", name: "Anillo 6 Tomas 120V Dormitorio 1", iconType: "outlet120", watts: 1440, phase: "A", pf: 0.90, continuous: false, mountY: 0.40, color: "#38bdf8", x: X(-6.10), z: Z(-3.85), nodeId: "J-7", breakerOn: true, tripped: false, fault: "none", awgOverride: "AUTO" },
    { id: "C-3", name: "Iluminación Dormitorios 2, 3 y Pasillo", iconType: "lamp", watts: 450, phase: "B", pf: 0.95, continuous: true, mountY: 2.75, color: "#facc15", x: X(-6.20), z: Z(2.30), nodeId: "J-8", breakerOn: true, tripped: false, fault: "none", awgOverride: "AUTO" },
    { id: "C-4", name: "Anillo 8 Tomas 120V Dormitorios 2 y 3", iconType: "outlet120", watts: 1800, phase: "B", pf: 0.90, continuous: false, mountY: 0.40, color: "#38bdf8", x: X(-2.65), z: Z(2.30), nodeId: "J-8", breakerOn: true, tripped: false, fault: "none", awgOverride: "AUTO" },
    { id: "C-5", name: "Tomas GFCI Baño, 1/2 Baño y Extractor F", iconType: "gfci", watts: 1500, phase: "A", pf: 0.92, continuous: false, mountY: 1.15, color: "#fb923c", x: X(-1.80), z: Z(-0.75), nodeId: "J-5", breakerOn: true, tripped: false, fault: "none", awgOverride: "AUTO" },
    { id: "C-6", name: "Ilum. Sala de Estar + Cocina (3 Vías S3)", iconType: "lamp", watts: 650, phase: "B", pf: 0.95, continuous: true, mountY: 2.75, color: "#facc15", x: X(1.65), z: Z(1.85), nodeId: "J-4", breakerOn: true, tripped: false, fault: "none", awgOverride: "AUTO" },
    { id: "C-7", name: "Anillo 7 Tomas 120V Sala de Estar + WP", iconType: "outlet120", watts: 1650, phase: "A", pf: 0.90, continuous: false, mountY: 0.40, color: "#38bdf8", x: X(4.15), z: Z(1.85), nodeId: "J-4", breakerOn: true, tripped: false, fault: "none", awgOverride: "AUTO" },
    { id: "C-8", name: "Tomas GFCI Mesón Cocina + Barra + Ref.", iconType: "gfci", watts: 2400, phase: "B", pf: 0.92, continuous: false, mountY: 1.15, color: "#fb923c", x: X(2.45), z: Z(-3.75), nodeId: "J-3", breakerOn: true, tripped: false, fault: "none", awgOverride: "AUTO" },
    { id: "C-9", name: "Estufa Eléctrica (RANGE 240V Cocina)", iconType: "outlet240", watts: 6500, phase: "A-B", pf: 0.99, continuous: true, mountY: 0.65, color: "#f43f5e", x: X(4.95), z: Z(-3.75), nodeId: "J-3", breakerOn: true, tripped: false, fault: "none", awgOverride: "AUTO" },
    { id: "C-10", name: "Calentador de Agua (WH 240V Lavandería)", iconType: "heater", watts: 4500, phase: "A-B", pf: 1.00, continuous: true, mountY: 1.50, color: "#ef4444", x: X(5.80), z: Z(-3.65), nodeId: "J-1", breakerOn: true, tripped: false, fault: "none", awgOverride: "AUTO" },
    { id: "C-11", name: "Secadora Eléctrica (DRYER 240V Lavand.)", iconType: "outlet240", watts: 5000, phase: "A-B", pf: 0.95, continuous: true, mountY: 0.65, color: "#ec4899", x: X(7.25), z: Z(-3.65), nodeId: "J-1", breakerOn: true, tripped: false, fault: "none", awgOverride: "AUTO" },
    { id: "C-12", name: "Garaje GFCI + Lavadora + Luces WP", iconType: "gfci", watts: 1900, phase: "A", pf: 0.90, continuous: false, mountY: 1.10, color: "#fb923c", x: X(6.05), z: Z(1.15), nodeId: "J-2", breakerOn: true, tripped: false, fault: "none", awgOverride: "AUTO" }
  ];

  // 8. Lazos Punteados de Control de Interruptores (S, S3, S_F tal como se ven en la imagen)
  s.switchControlLoops = [
    { label: "S S SF", sx: X(-4.35), sz: Z(-0.40), tx: X(-5.25), tz: Z(-2.15) },
    { label: "S",      sx: X(-2.40), sz: Z(-2.95), tx: X(-1.85), tz: Z(-3.35) },
    { label: "SS",     sx: X(-1.90), sz: Z(-0.40), tx: X(-1.80), tz: Z(-1.75) },
    { label: "S3",     sx: X(-4.55), sz: Z(0.15),  tx: X(-3.00), tz: Z(0.35) },
    { label: "S3",     sx: X(-0.90), sz: Z(0.15),  tx: X(-3.00), tz: Z(0.35) },
    { label: "S",      sx: X(-5.20), sz: Z(1.15),  tx: X(-6.20), tz: Z(2.30) },
    { label: "S",      sx: X(-3.20), sz: Z(1.15),  tx: X(-2.65), tz: Z(2.30) },
    { label: "S3",     sx: X(0.65),  sz: Z(0.15),  tx: X(1.65),  tz: Z(1.85) },
    { label: "S3",     sx: X(0.10),  sz: Z(3.40),  tx: X(1.65),  tz: Z(1.85) },
    { label: "S3 S3",  sx: X(0.65),  sz: Z(-0.40), tx: X(3.35),  tz: Z(-2.15) },
    { label: "S3 S",   sx: X(4.15),  sz: Z(-1.95), tx: X(3.35),  tz: Z(-2.15) },
    { label: "S",      sx: X(5.65),  sz: Z(-1.70), tx: X(6.05),  tz: Z(1.15) }
  ];

  ui.selectedNodeIdx = 6; // Empezar mostrando J-7 (Dormitorio 1) o J-3 (Cocina)
  ui.selectedCircuitIdx = 0;
}

export function loadResidencia16x9PresetPlan(): void {
  setActiveProjectId('plan_residencia_16x9');
  const src = appAssets().planoResidencia16x9;
  blueprintImage().src = src;
  ui.bgImageLoaded = true;
  const preview = byId<HTMLImageElement>('scanner-preview-img');
  if (preview) preview.src = src;

  const p = plan();
  p.widthM = 16.0;
  p.heightM = 9.0;
  p.realHouseWidthM = 16.0;
  p.realHouseLengthM = 9.0;
  p.bboxPct = undefined;
  p.bgOpacity = 0.75;
  p.showBgImage = true;

  // El detalle de cajas vuelve a las 9 cajas originales de este plano
  restoreOriginalBoxes();
  renderBoxTabs();

  buildReferenceFloorPlan();
  syncPlanMetricsInputs();
  syncConduitSegmentsFromTopology();
  rebuild3DArchitecture();
  refreshAllCalculations();
  highlightPresetButton('res16x9');
  renderProjectsManagerUI();
  setTimeout(() => {
    resize2DCanvas();
    resetCanvasView();
  }, 60);
  showToast('🏡 Plano Residencia 16×9m (ELECTRONICAONLINE) cargado');
}
