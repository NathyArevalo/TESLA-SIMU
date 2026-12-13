/**
 * Modelo de datos de un proyecto de ElectroStudio.
 *
 * Con Zod, cada esquema sirve para dos cosas a la vez:
 *   1. Validar en tiempo de ejecución lo que llega de afuera (archivo .json importado, datos guardados).
 *   2. Generar los tipos de TypeScript con `z.infer` → una sola fuente de verdad.
 *
 * Criterio: aceptar todo lo que la app ya produce. Por eso los objetos usan `.passthrough()`
 * (conservan campos extra que agrega el código legado) y los números usan `z.coerce.number()`
 * (un "1500" escrito en un input se convierte en 1500).
 */
import { z } from 'zod';

const num = z.coerce.number();
const optNum = num.optional();

// ------------------------------------------------------------------ geometría del plano
export const SubDeviceSchema = z
  .object({
    name: z.string().optional(),
    iconType: z.string().optional(),
    watts: optNum,
    x: num,
    z: num,
  })
  .passthrough();

/** Circuito ramal: su punto principal en el plano y, opcionalmente, más salidas (subDevices). */
export const CircuitSchema = z
  .object({
    id: z.string(),
    name: z.string().default(''),
    iconType: z.string().optional(),
    watts: num,
    phase: z.string().default('A'),
    // Factor de potencia: si un archivo viejo no lo trae, 0.9 (el cálculo NEC lo necesita)
    pf: num.default(0.9),
    continuous: z.boolean().default(false),
    voltage: optNum,
    mountY: optNum,
    x: num,
    z: num,
    nodeId: z.string().optional(),
    color: z.string().optional(),
    breakerOn: z.boolean().default(true),
    tripped: z.boolean().default(false),
    fault: z.string().default('none'),
    awgOverride: z.string().optional(),
    subDevices: z.array(SubDeviceSchema).optional(),
  })
  .passthrough();

export const JunctionNodeSchema = z
  .object({
    id: z.string(),
    name: z.string().optional(),
    x: num,
    z: num,
    parentNode: z.string().nullable().optional(),
    conduitTrade: z.string().optional(),
    distFromSEP: optNum,
  })
  .passthrough();

export const WallSchema = z.object({ x1: num, z1: num, x2: num, z2: num }).passthrough();
export const OpeningSchema = z.object({ x: num, z: num, rot: optNum, width: optNum }).passthrough();
export const RoomLabelSchema = z.object({ text: z.string().default(''), x: num, z: num }).passthrough();

/** Lazo de control de un apagador: del interruptor (sx, sz) a la luminaria (tx, tz). */
export const SwitchLoopSchema = z
  .object({ label: z.string().default('S'), sx: num, sz: num, tx: num, tz: num })
  .passthrough();

/** Tramo de tubería trazado a mano o generado por la ruta sugerida. */
export const ConduitSegmentSchema = z
  .object({
    id: z.string().optional(),
    isManual: z.boolean().optional(),
    length2D: optNum,
    dropsM: optNum,
    phases: optNum,
    returns: optNum,
    travelers: optNum,
    neutrals: optNum,
    grounds: optNum,
    awg: z.string().optional(),
    conduitTrade: z.string().optional(),
  })
  .passthrough();

export const PanelBoardSchema = z
  .object({
    x: num,
    z: num,
    mainBreakerOn: z.boolean().default(true),
    hasMainBreaker: z.boolean().default(false),
    mainBreakerAmps: num.nullable().optional(),
    label: z.string().default('S.E.P.'),
  })
  .passthrough();

// ------------------------------------------------------------------ criterios de instalación y presupuesto
export const InstallRulesSchema = z
  .object({
    trunkMinAwg: z.enum(['10', '12', 'nec']),
    outletDropAwg: z.enum(['12', '10', 'nec']),
    lightingDropAwg: z.enum(['14', '12', 'nec']),
    groundMode: z.enum(['sv_12', 'nec_upsize', 'all_12', 'all_10']),
    groundToLighting: z.boolean(),
    groundToSwitches: z.boolean(),
  })
  .partial()
  .passthrough();
export const QuoteSettingsSchema = z
  .object({
    companyName: z.string(),
    clientName: z.string(),
    address: z.string(),
    laborLight: num,
    laborOutlet: num,
    laborSwitch: num,
    labor240: num,
    laborPanel: num,
    serviceLengthM: num,
    contingencyPct: num,
    profitPct: num,
    ivaOn: z.boolean(),
    validityDays: num,
    advancePct: num,
  })
  .partial()
  .passthrough();

export const PlanConfigSchema = z
  .object({
    widthM: num,
    heightM: num,
    aspectRatio: optNum,
    wallHeightM: num,
    switchHeightM: num,
    outletHeightM: num,
    panelHeightM: num,
    wireMarginPct: num,
    bgOpacity: optNum,
    showConduitsLayer: z.boolean().optional(),
    showSwitchesLayer: z.boolean().optional(),
    showTickMarksLayer: z.boolean().optional(),
    conduitSegments: z.array(ConduitSegmentSchema).default([]),
    selectedConduitSegId: z.string().nullable().optional(),
    installRules: InstallRulesSchema.optional(),
    quote: QuoteSettingsSchema.optional(),
  })
  .passthrough();

export const StoreViewSchema = z.enum(['freund', 'vidri', 'compare']);

export const CustomBomItemSchema = z
  .object({
    id: z.string(),
    skuKey: z.string().default('toma_120'),
    item: z.string().default(''),
    desc: z.string(),
    brand: z.string().default('Agregado Manual'),
    skuF: z.coerce.string().default('—'),
    skuV: z.coerce.string().default('—'),
    unit: z.string().default('Pza'),
    qty: num,
    puF: num,
    puV: num,
  })
  .passthrough();

// ------------------------------------------------------------------ archivo de proyecto
export const SNAPSHOT_FORMAT = 'electrostudio-project';
export const SNAPSHOT_VERSION = 1;

export const ProjectSnapshotSchema = z
  .object({
    format: z.literal(SNAPSHOT_FORMAT),
    version: z.number().int().min(1).max(SNAPSHOT_VERSION),
    savedAt: z.string(),
    projectId: z.string().nullable().optional(),
    projectName: z.string().optional(),
    systemKey: z.string().default('120/240-2'),
    viewport: z.string().optional(),
    planConfig: PlanConfigSchema,
    panelBoard: PanelBoardSchema,
    archWalls: z.array(WallSchema).default([]),
    archDoors: z.array(OpeningSchema).default([]),
    archWindows: z.array(OpeningSchema).default([]),
    roomLabels: z.array(RoomLabelSchema).default([]),
    junctionNodes: z.array(JunctionNodeSchema).default([]),
    circuits: z.array(CircuitSchema).default([]),
    switchControlLoops: z.array(SwitchLoopSchema).default([]),
    bomQtyOverrides: z.record(z.string(), num).default({}),
    bomCustomItems: z.array(CustomBomItemSchema).default([]),
    storeView: StoreViewSchema.optional(),
    balanceo: z
      .object({ panel: z.string().nullable(), fd: z.string().nullable(), temp: z.string().nullable() })
      .partial()
      .optional(),
    bg: z.object({ loaded: z.boolean(), src: z.string().nullable() }).optional(),
  })
  .passthrough();

// ------------------------------------------------------------------ tipos derivados
export type SubDevice = z.infer<typeof SubDeviceSchema>;
export type Circuit = z.infer<typeof CircuitSchema>;
export type JunctionNode = z.infer<typeof JunctionNodeSchema>;
export type Wall = z.infer<typeof WallSchema>;
export type Opening = z.infer<typeof OpeningSchema>;
export type RoomLabel = z.infer<typeof RoomLabelSchema>;
export type SwitchLoop = z.infer<typeof SwitchLoopSchema>;
export type ConduitSegment = z.infer<typeof ConduitSegmentSchema>;
export type PanelBoard = z.infer<typeof PanelBoardSchema>;
export type InstallRules = z.infer<typeof InstallRulesSchema>;
export type PlanConfig = z.infer<typeof PlanConfigSchema>;
export type StoreView = z.infer<typeof StoreViewSchema>;
export type CustomBomItem = z.infer<typeof CustomBomItemSchema>;
export type ProjectSnapshot = z.infer<typeof ProjectSnapshotSchema>;
