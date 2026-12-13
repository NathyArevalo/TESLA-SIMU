/**
 * Cajas de registro (4×4" octogonales y cuadradas), agujeros de tubería (troqueles), conductores
 * reales (#10 / #12 / #14 AWG) y capuchones aislantes 3M Scotchlok por cada nudo.
 * Combina las 9 cajas de referencia originales con generación dinámica en vivo desde `currentNetwork()`.
 */
import {
  buildBoxWorkSheets,
  classifySpliceCap,
  conductorLines,
  type CapuchonKind,
  type ConductorLine,
  type SheetRun,
} from '../../core/obra/hoja-cajas.ts';
import { currentNetwork } from '../plano2d/ductos.ts';
import { project } from '../state.ts';

/** Empalme dentro de la caja: posición del capuchón (x, y), su etiqueta (tx, ty) y qué capuchón lleva. */
export interface Splice {
  id: string;
  name: string;
  labelSVG: string;
  color: string;
  x: number;
  y: number;
  tx: number;
  ty: number;
  desc: string;
  capKind?: CapuchonKind;
  capLabel?: string;
  capShort?: string;
  capSkuHint?: string;
  detail?: string;
}

export interface ConduitPort {
  label: string;
  trade: string;
}

export type PortSide = 'top' | 'bottom' | 'left' | 'right' | 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';

export interface HoleWireItem {
  count: number;
  awg: string;
  colorName: string;
  colorHex: string;
  roleLabel: string;
  circuitLabel: string;
}

export interface BoxHolePort {
  portId: string;
  holeNumber: number;
  side: PortSide;
  direction: 'in' | 'out' | 'drop' | 'switch';
  dirBadge: string;
  label: string;
  shortSvgLabel: string;
  trade: string;
  lengthM: number;
  totalWires: number;
  wires: HoleWireItem[];
  segId?: string;
}

export interface JunctionBoxDetail {
  id: string;
  planNodeId?: string;
  tabName: string;
  room: string;
  title: string;
  badge: string;
  locationDesc: string;
  conduits: Partial<Record<PortSide, ConduitPort>>;
  holes?: BoxHolePort[];
  boxStats?: { type: 'octagonal' | 'square'; label: string; capacityIn3: number; usedIn3: number; overfull: boolean };
  /** Qué cuelga de la caja: 'fan', 'lamp', 'none'… */
  centerType: string;
  centerLabel: string;
  splices: Splice[];
}

export const DETAILED_JUNCTION_BOXES: JunctionBoxDetail[] = [
  {
    id: "CR-1",
    tabName: "CR-1 Dormitorio 1",
    room: "Dormitorio 1",
    title: 'CR-1 • CAJA OCTOGONAL 4×4" EN DORMITORIO 1',
    badge: "Ventilador + 6 Tomas • 4 Tecnoductos",
    locationDesc: '📍 Ubicación y Función en Plano: Caja octogonal 4×4" reforzada en losa para Ventilador de Techo con Luz (F). Recibe alimentación desde Pasillo (CR-6), baja hacia la caja 2×4" con 3 interruptores (SS, SF) junto a la puerta, conecta al anillo perimetral de 6 tomacorrientes y alimenta el closet.',
    conduits: {
      top: { label: 'Salida a 6 Tomas (1/2")', trade: '1/2"' },
      bottom: { label: 'Llega de CR-6 Pasillo (3/4")', trade: '3/4"' },
      left: { label: 'Bajante a SS + SF (1/2")', trade: '1/2"' },
      right: { label: 'Salida a Baño 1 / Closet (1/2")', trade: '1/2"' }
    },
    centerType: "fan",
    centerLabel: "Ventilador F",
    splices: [
      { id: "Nudo 1", name: "Nudo 1 (Cola de Rata 4 Hilos - Blanco #14):", labelSVG: "Nudo 1: Neutro #14", color: "#ffffff", x: 190, y: 140, tx: 105, ty: 135, desc: "Neutro de alimentación desde CR-6 + neutro a plafón de luz + neutro a motor de ventilador + derivación a anillo de tomas." },
      { id: "Nudo 2", name: "Nudo 2 (Derivación de 3 Hilos - Negro #12):", labelSVG: "Nudo 2: Fase Tomas #12", color: "#38bdf8", x: 250, y: 260, tx: 255, ty: 275, desc: "Fase viva de fuerza para el circuito de 6 tomacorrientes perimetrales de la habitación." },
      { id: "Nudo 3", name: "Nudo 3 (Derivación de 2 Hilos - Rojo #14):", labelSVG: "Nudo 3: Fase a Switch #14", color: "#ef4444", x: 170, y: 215, tx: 95, ty: 235, desc: "Fase viva de alumbrado que baja a alimentar los interruptores combinados SS y SF." },
      { id: "Nudo 4", name: "Nudo 4 (Retorno Luz - Azul #14):", labelSVG: "Retorno Luz Ventilador", color: "#60a5fa", x: 210, y: 185, tx: 220, ty: 175, desc: "Conecta el retorno del interruptor de pared con la roseta/luz del ventilador." },
      { id: "Nudo 5", name: "Nudo 5 (Retorno Motor - Violeta #14):", labelSVG: "Retorno Motor (SF)", color: "#c084fc", x: 235, y: 175, tx: 245, ty: 165, desc: "Conecta el interruptor de control de velocidad (SF) con el motor del ventilador de techo." },
      { id: "Nudo 6", name: "Nudo 6 (Puesta a Tierra - Verde #14):", labelSVG: "Tierra Física (GND)", color: "#10b981", x: 285, y: 295, tx: 295, ty: 310, desc: "Interconexión de seguridad al tornillo verde de la caja metálica octogonal y chasis del ventilador." }
    ]
  },
  {
    id: "CR-2",
    tabName: "CR-2 Baño 1",
    room: "Baño 1",
    title: 'CR-2 • CAJA OCTOGONAL 4×4" EN 1/2 BAÑO',
    badge: "Iluminación + GFCI • 3 Tecnoductos",
    locationDesc: '📍 Ubicación y Función en Plano: Caja octogonal 4×4" en cielo de 1/2 Baño. Alimenta la luminaria de techo, baja al interruptor simple (S) en el acceso y deriva la fase protegida hacia el tomacorriente GFCI contra humedad junto al lavamanos.',
    conduits: {
      top: { label: 'Llega de CR-6 Pasillo (3/4")', trade: '3/4"' },
      bottom: { label: 'Bajante a Toma GFCI (1/2")', trade: '1/2"' },
      left: { label: 'Bajante a Switch S (1/2")', trade: '1/2"' },
      right: { label: 'Tapa Ciega / Reserva', trade: '1/2"' }
    },
    centerType: "lamp",
    centerLabel: "Roseta 1/2 Baño",
    splices: [
      { id: "Nudo 1", name: "Nudo 1 (Cola de Rata 3 Hilos - Blanco #14):", labelSVG: "Nudo 1: Neutro #14", color: "#ffffff", x: 190, y: 145, tx: 105, ty: 140, desc: "Neutro de llegada + rabillo a roseta + neutro a tomacorriente GFCI." },
      { id: "Nudo 2", name: "Nudo 2 (Fase Dedicada GFCI - Negro #12):", labelSVG: "Nudo 2: Fase GFCI #12", color: "#fb923c", x: 240, y: 265, tx: 250, ty: 280, desc: "Línea directa para tomacorriente de baño según norma NEC 210.11(C)(3)." },
      { id: "Nudo 3", name: "Nudo 3 (Fase Alumbrado - Rojo #14):", labelSVG: "Nudo 3: Fase Switch #14", color: "#ef4444", x: 175, y: 220, tx: 100, ty: 240, desc: "Fase viva que baja al interruptor simple (S)." },
      { id: "Nudo 4", name: "Nudo 4 (Retorno Switch - Azul #14):", labelSVG: "Retorno a Roseta", color: "#38bdf8", x: 215, y: 190, tx: 225, ty: 175, desc: "Retorno controlado del switch S hacia la roseta central." },
      { id: "Nudo 5", name: "Nudo 5 (Tierra Física - Verde #14):", labelSVG: "Tierra GFCI (GND)", color: "#10b981", x: 285, y: 295, tx: 295, ty: 310, desc: "Conductor de protección a tierra conectado a chasis de caja y borne verde GFCI." }
    ]
  },
  {
    id: "CR-3",
    tabName: "CR-3 Dormitorio 2",
    room: "Dormitorio 2",
    title: 'CR-3 • CAJA OCTOGONAL 4×4" EN DORMITORIO 2',
    badge: "Luz Central + 4 Tomas • 4 Tecnoductos",
    locationDesc: '📍 Ubicación y Función en Plano: Caja octogonal 4×4" central en losa de Dormitorio 2 (Sur-Oeste). Recibe alimentación desde CR-6 Pasillo, sostiene la luminaria central, deriva hacia luz de closet con switch de tirón (PS), baja al apagador de puerta (S) y alimenta los 4 tomas de la habitación.',
    conduits: {
      top: { label: 'Llega de CR-6 Pasillo (3/4")', trade: '3/4"' },
      bottom: { label: 'Salida a 4 Tomas (1/2")', trade: '1/2"' },
      left: { label: 'Bajante a Switch S (1/2")', trade: '1/2"' },
      right: { label: 'Salida a Closet PS (1/2")', trade: '1/2"' }
    },
    centerType: "lamp",
    centerLabel: "Lámpara Dorm 2",
    splices: [
      { id: "Nudo 1", name: "Nudo 1 (Cola de Rata 4 Hilos - Blanco #14):", labelSVG: "Nudo 1: Neutro #14", color: "#ffffff", x: 195, y: 140, tx: 110, ty: 135, desc: "Neutro llegada + rabillo a roseta + neutro a closet PS + neutro a circuito tomas." },
      { id: "Nudo 2", name: "Nudo 2 (Derivación 3 Hilos - Rojo #14):", labelSVG: "Nudo 2: Fase Ilum #14", color: "#ef4444", x: 170, y: 225, tx: 95, ty: 245, desc: "Fase viva de alumbrado hacia switch S y hacia roseta de tirón PS de closet." },
      { id: "Nudo 3", name: "Nudo 3 (Derivación 2 Hilos - Negro #12):", labelSVG: "Nudo 3: Fase Tomas #12", color: "#38bdf8", x: 245, y: 265, tx: 250, ty: 280, desc: "Fase viva de fuerza para circuito de tomacorrientes perimetrales." },
      { id: "Nudo 4", name: "Nudo 4 (Retorno Switch - Azul #14):", labelSVG: "Retorno Switch S", color: "#60a5fa", x: 215, y: 190, tx: 225, ty: 175, desc: "Conecta el apagador S con la roseta central." },
      { id: "Nudo 5", name: "Nudo 5 (Tierra Física - Verde #14):", labelSVG: "Tierra Física (GND)", color: "#10b981", x: 285, y: 295, tx: 295, ty: 310, desc: "Puesta a tierra equipotencial conectada a la caja y tomas." }
    ]
  },
  {
    id: "CR-4",
    tabName: "CR-4 Baño 2",
    room: "Baño 2",
    title: 'CR-4 • CAJA OCTOGONAL 4×4" EN BAÑO PRINCIPAL',
    badge: "Extractor (F) + Luz + GFCI • 4 Tecnoductos",
    locationDesc: '📍 Ubicación y Función en Plano: Caja octogonal 4×4" en Baño Completo. Coordina la luminaria sobre lavamanos, extractor de aire mecánico (F), bajante a interruptor doble (SS) y circuito dedicado de tomacorriente GFCI.',
    conduits: {
      top: { label: 'Salida a Extractor F (1/2")', trade: '1/2"' },
      bottom: { label: 'Bajante a Switch SS (1/2")', trade: '1/2"' },
      left: { label: 'Llega de CR-6 Pasillo (3/4")', trade: '3/4"' },
      right: { label: 'Salida a Toma GFCI (1/2")', trade: '1/2"' }
    },
    centerType: "lamp",
    centerLabel: "Roseta Baño",
    splices: [
      { id: "Nudo 1", name: "Nudo 1 (Cola de Rata 4 Hilos - Blanco #14):", labelSVG: "Nudo 1: Neutro #14", color: "#ffffff", x: 195, y: 140, tx: 110, ty: 135, desc: "Neutro alimentador + neutro a roseta + neutro a motor de extractor (F) + neutro a GFCI." },
      { id: "Nudo 2", name: "Nudo 2 (Fase Dedicada GFCI - Negro #12):", labelSVG: "Nudo 2: Fase GFCI #12", color: "#fb923c", x: 245, y: 265, tx: 250, ty: 280, desc: "Fase de fuerza protegida independiente para el contacto GFCI según NEC 210.11." },
      { id: "Nudo 3", name: "Nudo 3 (Fase Alumbrado - Rojo #14):", labelSVG: "Nudo 3: Fase Switch SS", color: "#ef4444", x: 170, y: 225, tx: 95, ty: 245, desc: "Fase viva al borne común del interruptor doble SS." },
      { id: "Nudo 4", name: "Nudo 4 (Retorno Luz - Azul #14):", labelSVG: "Retorno Luz Baño", color: "#38bdf8", x: 215, y: 190, tx: 225, ty: 175, desc: "Retorno del switch 1 hacia la luminaria de espejo/techo." },
      { id: "Nudo 5", name: "Nudo 5 (Retorno Extractor - Violeta #14):", labelSVG: "Retorno Extractor (F)", color: "#c084fc", x: 235, y: 155, tx: 245, ty: 145, desc: "Retorno del switch 2 hacia el motor del extractor de aire (F)." },
      { id: "Nudo 6", name: "Nudo 6 (Tierra Física - Verde #14):", labelSVG: "Tierra GFCI (GND)", color: "#10b981", x: 285, y: 295, tx: 295, ty: 310, desc: "Conexión de seguridad general a tierra a caja metálica y toma." }
    ]
  },
  {
    id: "CR-5",
    tabName: "CR-5 Dorm. Principal",
    room: "Dorm. Principal",
    title: 'CR-5 • CAJA OCTOGONAL 4×4" EN DORMITORIO 3',
    badge: "Luz Central + 4 Tomas • 3 Tecnoductos",
    locationDesc: '📍 Ubicación y Función en Plano: Caja octogonal 4×4" central en losa de Dormitorio 3 (ala sur). Recibe canalización desde CR-6 Pasillo, sostiene la lámpara central, baja al apagador simple (S) junto a la entrada y alimenta 4 tomas de pared.',
    conduits: {
      top: { label: 'Llega de CR-6 Pasillo (3/4")', trade: '3/4"' },
      bottom: { label: 'Salida a 4 Tomas (1/2")', trade: '1/2"' },
      left: { label: 'Tapa Ciega / Reserva', trade: '1/2"' },
      right: { label: 'Bajante a Switch S (1/2")', trade: '1/2"' }
    },
    centerType: "lamp",
    centerLabel: "Lámpara Dorm 3",
    splices: [
      { id: "Nudo 1", name: "Nudo 1 (Cola de Rata 3 Hilos - Blanco #14):", labelSVG: "Nudo 1: Neutro #14", color: "#ffffff", x: 195, y: 145, tx: 110, ty: 140, desc: "Neutro alimentador + rabillo a roseta + neutro a tomas." },
      { id: "Nudo 2", name: "Nudo 2 (Derivación de 2 Hilos - Negro #12):", labelSVG: "Nudo 2: Fase Tomas #12", color: "#38bdf8", x: 245, y: 265, tx: 250, ty: 280, desc: "Fase viva de fuerza para tomacorrientes perimetrales." },
      { id: "Nudo 3", name: "Nudo 3 (Derivación de 2 Hilos - Rojo #14):", labelSVG: "Nudo 3: Fase Switch #14", color: "#ef4444", x: 175, y: 220, tx: 100, ty: 240, desc: "Fase viva hacia interruptor simple (S)." },
      { id: "Nudo 4", name: "Nudo 4 (Retorno de Switch - Azul #14):", labelSVG: "Retorno a Lámpara", color: "#60a5fa", x: 215, y: 190, tx: 225, ty: 175, desc: "Retorno de switch a la lámpara de techo." },
      { id: "Nudo 5", name: "Nudo 5 (Tierra Física - Verde #14):", labelSVG: "Tierra Física (GND)", color: "#10b981", x: 285, y: 295, tx: 295, ty: 310, desc: "Continuidad de conductor de puesta a tierra a caja y contactos." }
    ]
  },
  {
    id: "CR-6",
    tabName: "CR-6 Pasillo (3-Way)",
    room: "Pasillo (3-Way)",
    title: 'CR-6 • CAJA OCTOGONAL 4×4" EN PASILLO (3-WAY)',
    badge: "Conmutada 3-Way Troncal • 4 Tecnoductos",
    locationDesc: '📍 Ubicación y Función en Plano: Caja octogonal 4×4" central en losa del Pasillo. Es el nodo distribuidor troncal hacia toda el ala de dormitorios (CR-1, CR-3, CR-5) y baños (CR-2, CR-4). Controla la iluminación del pasillo mediante 2 conmutadores Three-Way (S3-S3) en ambos extremos.',
    conduits: {
      top: { label: 'Llega de Sala / Cocina CR-8 (3/4")', trade: '3/4"' },
      bottom: { label: 'Bajante a Switch 3-Way #1 (1/2")', trade: '1/2"' },
      left: { label: 'Salida Troncal a Dormitorios (3/4")', trade: '3/4"' },
      right: { label: 'Bajante a Switch 3-Way #2 (1/2")', trade: '1/2"' }
    },
    centerType: "lamp",
    centerLabel: "Roseta Pasillo",
    splices: [
      { id: "Nudo 1", name: "Nudo 1 (Cola de Rata de 3 Hilos - Blanco #14):", labelSVG: "Nudo 1: Neutro #14", color: "#ffffff", x: 190, y: 140, tx: 105, ty: 135, desc: "Neutro troncal de llegada + salida a dormitorios + rabillo a lámpara pasillo." },
      { id: "Nudo 2", name: "Nudo 2 (Paso de Fase Troncal - Negro #12):", labelSVG: "Nudo 2: Fase Troncal #12", color: "#38bdf8", x: 245, y: 265, tx: 250, ty: 280, desc: "Fases vivas de fuerza que continúan hacia los circuitos de tomas de dormitorios." },
      { id: "Nudo 3", name: "Nudo 3 (Fase Alumbrado a Común - Rojo #14):", labelSVG: "Nudo 3: Fase a 3-Way #1", color: "#ef4444", x: 170, y: 220, tx: 95, ty: 240, desc: "Línea viva hacia el borne común del interruptor 3-Way #1." },
      { id: "Nudo 4", name: "Nudo 4 (Par de Viajeros 3-Way - 2× Amarillo #14):", labelSVG: "2 Viajeros Amarillos 3-Way", color: "#facc15", x: 230, y: 130, tx: 170, ty: 118, desc: "Dos conductores amarillos viajeros que unen directamente ambos interruptores 3-Way." },
      { id: "Nudo 5", name: "Nudo 5 (Retorno Conmutado - Amarillo/Azul #14):", labelSVG: "Retorno 3-Way #2", color: "#f59e0b", x: 280, y: 200, tx: 290, ty: 215, desc: "Retorno desde el borne común del 2do conmutador hacia la roseta." },
      { id: "Nudo 6", name: "Nudo 6 (Tierra Troncal - Verde #12):", labelSVG: "Tierra Troncal (GND)", color: "#10b981", x: 285, y: 295, tx: 295, ty: 310, desc: "Continuidad de conductor de puesta a tierra a cajas." }
    ]
  },
  {
    id: "CR-7",
    tabName: "CR-7 Lavandería",
    room: "Lavandería",
    title: 'CR-7 • CAJA OCTOGONAL 4×4" EN LAVANDERÍA (TRONCAL S.E.P.)',
    badge: "Troncal Fuerza 240V + 120V • 4 Tecnoductos",
    locationDesc: '📍 Ubicación y Función en Plano: Caja octogonal 4×4" reforzada de 2-1/8" en losa de Lavandería. Recibe los alimentadores principales directamente del Centro de Carga S.E.P. Distribuye fuerza de 240V a Secadora (Dryer) y Calentador (WH), lavadora 120V, tomas GFCI y despacha hacia Cocina (CR-8) y Garaje.',
    conduits: {
      top: { label: 'Llega de Tablero S.E.P. (1")', trade: '1"' },
      bottom: { label: 'Bajante a Secadora 240V + WH (1")', trade: '1"' },
      left: { label: 'Salida Troncal hacia Cocina CR-8 (1")', trade: '1"' },
      right: { label: 'Salida a Garaje y WP (3/4")', trade: '3/4"' }
    },
    centerType: "lamp",
    centerLabel: "Luz Lavandería",
    splices: [
      { id: "Nudo 1", name: "Nudo 1 (Alimentadores Fuerza 240V - 2× #10 AWG):", labelSVG: "Nudo 1: Fases 240V #10", color: "#f43f5e", x: 230, y: 140, tx: 145, ty: 135, desc: "Fases bifásicas L1-L2 directas para secadora y calentador de agua." },
      { id: "Nudo 2", name: "Nudo 2 (Fase Lavadora y GFCI - 1× #12 AWG):", labelSVG: "Nudo 2: Fase Lavadora #12", color: "#38bdf8", x: 175, y: 220, tx: 100, ty: 240, desc: "Circuito ramal de lavandería de 20A (NEC 210.11(C)(2))." },
      { id: "Nudo 3", name: "Nudo 3 (Neutros de Fuerza y Servicio - Blanco #10/#12):", labelSVG: "Nudo 3: Neutros #10/#12", color: "#ffffff", x: 195, y: 155, tx: 110, ty: 150, desc: "Neutros independientes conectados con capuchón de alta capacidad." },
      { id: "Nudo 4", name: "Nudo 4 (Fase y Retorno Iluminación - Rojo/Azul #14):", labelSVG: "Luz + Retorno S", color: "#ef4444", x: 245, y: 265, tx: 250, ty: 280, desc: "Conexión de luminaria y switch S de lavandería." },
      { id: "Nudo 5", name: "Nudo 5 (Puesta a Tierra General - Verde #10):", labelSVG: "Tierra General (GND)", color: "#10b981", x: 285, y: 295, tx: 295, ty: 310, desc: "Conexión de tierra principal a la barra del S.E.P." }
    ]
  },
  {
    id: "CR-8",
    tabName: "CR-8 Cocina",
    room: "Cocina",
    title: 'CR-8 • CAJA OCTOGONAL 4×4" EN COCINA Y COMEDOR',
    badge: "Fuerza 240V Range + GFCI + S3 • 4 Tecnoductos",
    locationDesc: '📍 Ubicación y Función en Plano: Caja octogonal 4×4" en losa de Cocina y Comedor. Gestiona la alimentación de la Estufa Eléctrica (RANGE 240V), circuitos de pequeños artefactos GFCI de barra y mesón, refrigerador, lavaplatos y coordina la iluminación de isla (R) y comedor conmutado (S3).',
    conduits: {
      top: { label: 'Llega de Lavandería CR-7 (1")', trade: '1"' },
      bottom: { label: 'Bajante a Switch S3 + S3 + S (3/4")', trade: '3/4"' },
      left: { label: 'Salida hacia Pasillo CR-6 (3/4")', trade: '3/4"' },
      right: { label: 'Salida hacia Sala CR-9 (3/4")', trade: '3/4"' }
    },
    centerType: "lamp",
    centerLabel: "Luz Cocina / Comedor",
    splices: [
      { id: "Nudo 1", name: "Nudo 1 (Fases 240V Estufa - 2× #8 AWG):", labelSVG: "Nudo 1: Fases Range #8", color: "#f43f5e", x: 230, y: 135, tx: 145, ty: 125, desc: "Línea directa para tomacorriente NEMA 14-50R de estufa (50A)." },
      { id: "Nudo 2", name: "Nudo 2 (Fases GFCI Mesón y Barra - 2× #12 AWG):", labelSVG: "Nudo 2: Fases GFCI #12", color: "#fb923c", x: 250, y: 265, tx: 255, ty: 280, desc: "Dos circuitos ramales de pequeños artefactos de 20A (NEC 210.52(B))." },
      { id: "Nudo 3", name: "Nudo 3 (Neutros Combinados - Blanco #8/#12/#14):", labelSVG: "Nudo 3: Neutros Combinados", color: "#ffffff", x: 190, y: 150, tx: 105, ty: 145, desc: "Empalme de neutros de fuerza e iluminación." },
      { id: "Nudo 4", name: "Nudo 4 (Viajeros 3-Way Comedor - 2× Amarillo #14):", labelSVG: "Viajeros 3-Way Comedor", color: "#facc15", x: 230, y: 115, tx: 165, ty: 105, desc: "Interconexión de apagadores de escalera para luz de comedor." },
      { id: "Nudo 5", name: "Nudo 5 (Retornos Iluminación - 2× Azul #14):", labelSVG: "Retornos Luz + Isla (R)", color: "#38bdf8", x: 175, y: 220, tx: 100, ty: 240, desc: "Retornos a lámpara de comedor y luminaria de isla (R)." },
      { id: "Nudo 6", name: "Nudo 6 (Tierra Física - Verde #10):", labelSVG: "Tierra Cocina (GND)", color: "#10b981", x: 285, y: 295, tx: 295, ty: 310, desc: "Conductor de puesta a tierra a tubería y chasis de equipos." }
    ]
  },
  {
    id: "CR-9",
    tabName: "CR-9 Sala / Comed...",
    room: "Sala / Comedor (3-WAY)",
    title: 'CR-9 • CAJA OCTOGONAL 4×4" EN SALA / COMEDOR (3-WAY)',
    badge: "Conmutada 3-Way • 4 Tecnoductos",
    locationDesc: '📍 Ubicación y Función en Plano: Caja octogonal 4×4" principal de Sala y Comedor. Recibe alimentación desde la Caja Térmica GE, envía línea a Cocina (CR-8) y coordina los 2 switches Three-Way de acceso y comedor.',
    conduits: {
      top: { label: 'Salida a Ramal (1/2")', trade: '1/2"' },
      bottom: { label: 'Llega de Tablero GE', trade: '3/4"' },
      left: { label: 'Switch 3-Way #1', trade: '1/2"' },
      right: { label: '3-Way #2', trade: '1/2"' }
    },
    centerType: "lamp",
    centerLabel: "Roseta Sala",
    splices: [
      { id: "Nudo 1", name: "Nudo 1 (Cola de Rata de 3 Hilos - Blanco #14):", labelSVG: "Nudo 1: Neutro #14", color: "#ffffff", x: 185, y: 140, tx: 100, ty: 135, desc: "Llegada desde Caja Térmica GE + salida hacia Cocina + rabillo a roseta de Sala." },
      { id: "Nudo 2", name: "Nudo 2 (Derivación de 3 Hilos - Rojo #14):", labelSVG: "Nudo 2: Fase a 3-Way #1", color: "#ef4444", x: 250, y: 275, tx: 255, ty: 290, desc: "Llegada desde GE + salida a Cocina + bajada al Común del switch 3-Way de entrada." },
      { id: "Nudo 3", name: "Nudo 3 (Par de Viajeros - 2× Amarillo #14):", labelSVG: "2 Viajeros Amarillos #14 (3-Way)", color: "#facc15", x: 230, y: 130, tx: 155, ty: 118, desc: "2 hilos amarillos que interconectan los dos conmutadores Three-Way (Entrada ↔ Comedor)." },
      { id: "Nudo 4", name: "Nudo 4 (Retorno Conmutado - Amarillo #14):", labelSVG: "Retorno de 3-Way #2", color: "#f59e0b", x: 275, y: 200, tx: 280, ty: 215, desc: "Regresa desde el Común del 2do switch 3-Way hasta la roseta." },
      { id: "Nudo 5", name: "Nudo 5 (Tierra de Protección - Verde #14):", labelSVG: "Tierra Protección (GND)", color: "#10b981", x: 285, y: 295, tx: 295, ty: 310, desc: "Puesta a tierra fijada a la caja metálica octogonal y continuidad al ramal." }
    ]
  }
];

/** Caja de ejemplo por id (CR-1…CR-9); si no existe, la CR-9. */
export function detailedBox(boxId: string): JunctionBoxDetail {
  return DETAILED_JUNCTION_BOXES.find((b) => b.id === boxId) ?? DETAILED_JUNCTION_BOXES[8]!;
}

/** Copia de las 9 cajas originales (las del plano 16×9) para poder volver a ellas. */
const ORIGINAL_BOXES: readonly JunctionBoxDetail[] = structuredClone(DETAILED_JUNCTION_BOXES);

/** Vuelve a las 9 cajas originales del plano de referencia 16×9. */
export function restoreOriginalBoxes(): void {
  ORIGINAL_BOXES.forEach((orig, idx) => {
    DETAILED_JUNCTION_BOXES[idx] = structuredClone(orig);
  });
}

/** Datos mínimos de una caja de registro del plano para describirla en el detalle de cajas. */
export interface PlanBoxInfo {
  id: string;
  name?: string;
  roomName?: string;
  parentNode?: string | null;
  conduitTrade?: string;
  branchesDesc?: string;
  wires?: unknown[];
}

/**
 * Adapta las 9 cajas del detalle (CR-1…CR-9) a las primeras 9 cajas del plano activo: cuarto,
 * de dónde llega la tubería y hacia dónde sigue.
 */
export function syncDetailedBoxesWithPlan(nodes: readonly PlanBoxInfo[]): void {
  nodes.slice(0, 9).forEach((jn, idx) => {
    const target = DETAILED_JUNCTION_BOXES[idx];
    if (!target) return;
    const crId = `CR-${idx + 1}`;
    const room = jn.roomName || (jn.name ?? '').replace('Caja Octogonal ', '').replace('Caja Registro ', '');
    const trade = jn.conduitTrade ?? '3/4"';
    const parentLabel = !jn.parentNode || jn.parentNode === 'SEP' ? 'Tablero General S.E.P.' : `Caja ${jn.parentNode}`;
    const children = nodes.filter((n) => n.parentNode === jn.id);
    const childLabel = children.length > 0 ? `Continúa a ${children.map((c) => c.id).join(', ')} (${trade})` : 'Fin de Ramal Troncal';
    target.id = crId;
    target.tabName = `${crId} ${room}`;
    target.room = room;
    target.title = `${crId} (${jn.id}) • CAJA OCTOGONAL 4×4" EN ${room.toUpperCase()}`;
    target.badge = `Ducto ${trade} • ${(jn.wires ?? []).length} Grupos de Conductores`;
    target.locationDesc = `📍 Ubicación y Función en Plano: ${jn.branchesDesc || `Caja octogonal 4×4" en losa de ${room}.`}`;
    target.conduits = {
      top: { label: `Llega de ${parentLabel} (${trade})`, trade },
      bottom: { label: childLabel, trade },
      left: { label: 'Bajante a Apagadores ($) (1/2")', trade: '1/2"' },
      right: { label: 'Derivación a Tomacorrientes (1/2")', trade: '1/2"' },
    };
    (target as JunctionBoxDetail & { planNodeId?: string }).planNodeId = jn.id;
  });
}

// ------------------------------------------------------------------ Cajas vivas calculadas desde la red real (#10/#12/#14)
const SIDE_SLOTS: readonly PortSide[] = [
  'bottom',
  'top',
  'left',
  'right',
  'topLeft',
  'topRight',
  'bottomLeft',
  'bottomRight',
];

const SPLICE_SLOTS: readonly { x: number; y: number; tx: number; ty: number }[] = [
  { x: 185, y: 138, tx: 102, ty: 126 },
  { x: 252, y: 262, tx: 242, ty: 282 },
  { x: 168, y: 222, tx: 96, ty: 242 },
  { x: 274, y: 152, tx: 248, ty: 136 },
  { x: 282, y: 292, tx: 252, ty: 310 },
  { x: 156, y: 282, tx: 96, ty: 298 },
  { x: 228, y: 118, tx: 168, ty: 106 },
  { x: 290, y: 210, tx: 266, ty: 226 },
];

const WIRE_HEX: Record<string, string> = {
  negro: '#38bdf8',
  rojo: '#ef4444',
  blanco: '#f8fafc',
  verde: '#10b981',
  retorno: '#60a5fa',
  viajero: '#facc15',
};

const WIRE_NAME_ES: Record<string, string> = {
  negro: 'Negro',
  rojo: 'Rojo',
  blanco: 'Blanco',
  verde: 'Verde',
  retorno: 'Azul/Rojo (Retorno)',
  viajero: 'Amarillo (Viajero)',
};

const WIRE_ROLE_ES: Record<string, string> = {
  phase: 'Fase viva',
  neutral: 'Neutro',
  ground: 'Tierra física (GND)',
  return: 'Retorno de apagador',
  traveler: 'Viajero conmutado (3-Way)',
};

function mapHoleWires(lines: readonly ConductorLine[], circuitNames: ReadonlyMap<string, string>): HoleWireItem[] {
  return lines.map((l) => ({
    count: l.count,
    awg: l.awg,
    colorName: WIRE_NAME_ES[l.color] ?? l.color,
    colorHex: WIRE_HEX[l.color] ?? '#94a3b8',
    roleLabel: WIRE_ROLE_ES[l.role] ?? l.role,
    circuitLabel: l.circuitId ? `${l.circuitId} (${circuitNames.get(l.circuitId) ?? l.circuitId})` : 'Protección común (GND)',
  }));
}

function enrichStaticFallbackBox(b: JunctionBoxDetail): JunctionBoxDetail {
  const entries = (['bottom', 'top', 'left', 'right'] as const)
    .map((side) => (b.conduits[side] ? { side, port: b.conduits[side]! } : null))
    .filter((x): x is { side: 'bottom' | 'top' | 'left' | 'right'; port: ConduitPort } => !!x);
  const holes: BoxHolePort[] = entries.map((e, idx) => ({
    portId: `hole-${idx + 1}`,
    holeNumber: idx + 1,
    side: e.side,
    direction: idx === 0 ? 'in' : idx === 1 ? 'out' : 'drop',
    dirBadge: idx === 0 ? '⬅ Llegada' : idx === 1 ? '➡ Continúa' : '⬇ Derivación',
    label: e.port.label,
    shortSvgLabel: `Ag.${idx + 1}: ${e.port.trade}`,
    trade: e.port.trade,
    lengthM: 2.5,
    totalWires: 3,
    wires: [
      { count: 1, awg: idx <= 1 ? '10' : '12', colorName: 'Negro', colorHex: '#38bdf8', roleLabel: 'Fase viva', circuitLabel: 'Circuito ramal' },
      { count: 1, awg: idx <= 1 ? '10' : '12', colorName: 'Blanco', colorHex: '#f8fafc', roleLabel: 'Neutro', circuitLabel: 'Circuito ramal' },
      { count: 1, awg: '12', colorName: 'Verde', colorHex: '#10b981', roleLabel: 'Tierra física (GND)', circuitLabel: 'Protección común' },
    ],
  }));
  const splices = b.splices.map((sp) => {
    const isRed = /#(10|8)\b/.test(sp.name) || /4 Hilos/i.test(sp.name);
    return {
      ...sp,
      capKind: (isRed ? 'red' : 'yellow') as CapuchonKind,
      capLabel: isRed ? '1× Capuchón 3M Scotchlok Rojo (18–10 AWG)' : '1× Capuchón 3M Scotchlok Amarillo (18–12 AWG)',
      capShort: isRed ? '1× 3M Scotchlok Rojo' : '1× 3M Scotchlok Amarillo',
      capSkuHint: isRed ? 'Freund 49934537 / Vidrí 22549' : 'Freund 49540237 / Vidrí 22548',
    };
  });
  return { ...b, holes, splices };
}

/**
 * Devuelve las cajas de registro con sus agujeros de tubería, cables exactos (#10/#12/#14) y capuchones
 * calculados en vivo a partir de `currentNetwork()` del proyecto actual.
 */
export function activeDetailedBoxes(): JunctionBoxDetail[] {
  const s = project();
  if (!s.junctionNodes.length) {
    return DETAILED_JUNCTION_BOXES.map(enrichStaticFallbackBox);
  }
  const net = currentNetwork();
  const sheets = buildBoxWorkSheets({ network: net, nodes: s.junctionNodes, circuits: s.circuits });
  const circuitNames = new Map(s.circuits.map((c) => [c.id, c.name || c.id]));

  return sheets.map((sh, idx): JunctionBoxDetail => {
    const jn = s.junctionNodes[idx]!;
    const crId = jn.id.startsWith('CR-') ? jn.id : `CR-${idx + 1}`;
    const room = sh.room || jn.id;

    // Armar todos los agujeros / tuberías reales conectados a esta caja
    const rawRuns: { direction: BoxHolePort['direction']; dirBadge: string; label: string; prefSide: PortSide; run: SheetRun }[] = [];
    if (sh.incoming) {
      rawRuns.push({
        direction: 'in',
        dirBadge: '⬅ Llegada',
        label: `Llega de ${sh.from}`,
        prefSide: 'bottom',
        run: sh.incoming,
      });
    }
    sh.outgoing.forEach((r, oIdx) => {
      rawRuns.push({
        direction: 'out',
        dirBadge: '➡ Continúa',
        label: `Sigue a ${r.label}`,
        prefSide: oIdx === 0 ? 'top' : 'topRight',
        run: r,
      });
    });
    sh.switches.forEach((sw, wIdx) => {
      rawRuns.push({
        direction: 'switch',
        dirBadge: '⬇ Apagador',
        label: `Bajada a Apagador ${sw.switchLabel}${sw.circuitId ? ` (${sw.circuitId})` : ''}`,
        prefSide: wIdx === 0 ? 'left' : 'bottomLeft',
        run: sw,
      });
    });
    sh.drops.forEach((dr, dIdx) => {
      rawRuns.push({
        direction: 'drop',
        dirBadge: '⬇ Bajada',
        label: `Bajada a ${dr.device} (${dr.circuitId})`,
        prefSide: dIdx === 0 ? 'right' : 'bottomRight',
        run: dr,
      });
    });

    const usedSides = new Set<PortSide>();
    const holes: BoxHolePort[] = rawRuns.map((entry, hIdx) => {
      let side: PortSide = entry.prefSide;
      if (usedSides.has(side)) {
        side = SIDE_SLOTS.find((cand) => !usedSides.has(cand)) ?? SIDE_SLOTS[hIdx % SIDE_SLOTS.length]!;
      }
      usedSides.add(side);
      const wires = mapHoleWires(entry.run.conductors, circuitNames);
      const totalWires = wires.reduce((sum, w) => sum + w.count, 0);
      return {
        portId: `hole-${hIdx + 1}`,
        holeNumber: hIdx + 1,
        side,
        direction: entry.direction,
        dirBadge: entry.dirBadge,
        label: entry.label,
        shortSvgLabel: `Ag.${hIdx + 1} (${entry.run.trade} • ${totalWires}H)`,
        trade: entry.run.trade,
        lengthM: entry.run.lengthM,
        totalWires,
        wires,
        segId: entry.run.id,
      };
    });

    const conduits: Partial<Record<PortSide, ConduitPort>> = {};
    for (const h of holes) {
      if (!conduits[h.side]) conduits[h.side] = { label: `${h.label} (${h.trade})`, trade: h.trade };
    }

    // Determinar si hay una luminaria o ventilador montado directamente bajo esta caja
    let centerType = 'none';
    let centerLabel = `Caja ${jn.id}`;
    for (const c of s.circuits) {
      for (const dev of [c, ...(c.subDevices ?? [])]) {
        const t = dev.iconType || c.iconType;
        if ((t === 'lamp' || t === 'fan') && Math.hypot(dev.x - jn.x, dev.z - jn.z) <= 0.65) {
          centerType = t;
          centerLabel = t === 'fan' ? 'Ventilador (F)' : c.name || 'Luminaria';
          break;
        }
      }
      if (centerType !== 'none') break;
    }

    // Construir nudos reales con su capuchón 3M Scotchlok exacto
    const splices: Splice[] = sh.splices.map((sp, k) => {
      const slot = SPLICE_SLOTS[k % SPLICE_SLOTS.length]!;
      const cap = classifySpliceCap(sp);
      const cName = sp.circuitId ? circuitNames.get(sp.circuitId) ?? sp.circuitId : 'Tierra física general';
      const color =
        sp.role === 'neutro'
          ? '#f8fafc'
          : sp.role === 'tierra'
            ? '#10b981'
            : sp.role === 'retorno'
              ? '#60a5fa'
              : sp.color === 'rojo'
                ? '#ef4444'
                : '#38bdf8';
      const roleTitle =
        sp.role === 'fase'
          ? `Fase (${sp.color})`
          : sp.role === 'neutro'
            ? 'Neutro (blanco)'
            : sp.role === 'tierra'
              ? 'Tierra física (verde)'
              : 'Retorno controlado';
      return {
        id: `Nudo ${k + 1}`,
        name: `Nudo ${k + 1} • ${sp.circuitId ? `${sp.circuitId} (${cName})` : 'Puesta a Tierra'} — ${roleTitle}: ${sp.detail} AWG`,
        labelSVG: `N${k + 1}: ${sp.circuitId ?? 'GND'} (${sp.detail})`,
        color,
        x: slot.x,
        y: slot.y,
        tx: slot.tx,
        ty: slot.ty,
        desc: `Une ${sp.detail} AWG de ${roleTitle}${sp.circuitId ? ` para ${sp.circuitId} (${cName})` : ' y rabillo al tornillo verde de la caja'}. Capuchón requerido: ${cap.label}.`,
        capKind: cap.kind,
        capLabel: cap.label,
        capShort: cap.shortLabel,
        capSkuHint: cap.skuHint,
        detail: sp.detail,
      };
    });

    // Si es una caja de paso pura sin cortes, mostrar igual los conductores #10 AWG que pasan corridos
    if (splices.length === 0) {
      const passLines = conductorLines(net.nodeConductors.get(jn.id) ?? []);
      passLines.slice(0, 5).forEach((pl, k) => {
        const slot = SPLICE_SLOTS[k % SPLICE_SLOTS.length]!;
        splices.push({
          id: `Paso ${k + 1}`,
          name: `Paso ${k + 1} • ${pl.circuitId ?? 'GND'} — ${pl.count}× #${pl.awg} AWG (${WIRE_NAME_ES[pl.color] ?? pl.color})`,
          labelSVG: `Paso: ${pl.count}×#${pl.awg} ${pl.circuitId ?? 'GND'}`,
          color: WIRE_HEX[pl.color] ?? '#38bdf8',
          x: slot.x,
          y: slot.y,
          tx: slot.tx,
          ty: slot.ty,
          desc: `Conductor #${pl.awg} AWG (${WIRE_ROLE_ES[pl.role] ?? pl.role}) pasa corrido sin cortar por esta caja hacia el siguiente tramo.`,
          capKind: 'pass',
          capLabel: 'Conductor corrido sin cortar (0 capuchones)',
          capShort: 'Corrido (sin capuchón)',
          capSkuHint: 'Sin corte',
          detail: `${pl.count}×#${pl.awg}`,
        });
      });
    }

    const nodeLines = conductorLines(net.nodeConductors.get(jn.id) ?? []);
    const gaugesSummary = [...new Set(nodeLines.map((l) => `#${l.awg}`))].join('/') || '#10';
    const boxTitleKind = sh.box.type === 'square' ? 'CAJA CUADRADA 4×4×2-1/8"' : 'CAJA OCTOGONAL 4×4"';

    return {
      id: crId,
      planNodeId: jn.id,
      tabName: `${jn.id} ${room}`,
      room,
      title: `${jn.id} (${crId}) • ${boxTitleKind} EN ${room.toUpperCase()}`,
      badge: `Calibres ${gaugesSummary} AWG • ${holes.length} Tubería(s) • ${sh.connectors} Capuchón(es)`,
      locationDesc: `📍 Ubicación y Función en Plano: ${sh.box.label} (${sh.box.usedIn3.toFixed(1)} de ${sh.box.capacityIn3} in³). Se alimenta de ${sh.from} con conductores troncales (${gaugesSummary} AWG), distribuye por ${holes.length} agujero(s) y lleva ${sh.connectors} capuchón(es) 3M Scotchlok.`,
      conduits,
      holes,
      boxStats: sh.box,
      centerType,
      centerLabel: centerLabel.slice(0, 22),
      splices,
    };
  });
}

/** Busca una caja activa por su ID de pestaña (`CR-1`), ID de plano (`J-1`) o devuelve la primera. */
export function activeDetailedBox(boxId: string): JunctionBoxDetail {
  const list = activeDetailedBoxes();
  return (
    list.find((b) => b.id === boxId || b.planNodeId === boxId) ??
    list[0] ??
    enrichStaticFallbackBox(DETAILED_JUNCTION_BOXES[0]!)
  );
}

