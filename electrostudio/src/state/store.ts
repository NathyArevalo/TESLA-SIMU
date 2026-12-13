/**
 * Estado vivo del proyecto (lo que se dibuja, se calcula y se guarda).
 *
 * Antes vivía en variables `let` regadas por el código legado (circuits, planConfig…). Ahora vive
 * aquí, tipado, y las vistas (src/ui) leen y escriben store.state directamente.
 */
import type {
  Circuit,
  CustomBomItem,
  JunctionNode,
  Opening,
  PanelBoard,
  PlanConfig,
  RoomLabel,
  StoreView,
  SwitchLoop,
  Wall,
} from './schema.ts';

export interface ProjectState {
  /** Clave de SYSTEM_CONFIGS: '120/240-2', '120/208-3'… */
  currentSystemKey: string;
  planConfig: PlanConfig;
  panelBoard: PanelBoard;
  archWalls: Wall[];
  archDoors: Opening[];
  archWindows: Opening[];
  roomLabels: RoomLabel[];
  junctionNodes: JunctionNode[];
  circuits: Circuit[];
  switchControlLoops: SwitchLoop[];
  /** Ferretería con la que se valoriza el BOM */
  currentHardwareStoreView: StoreView;
  /** Cantidades del BOM editadas a mano, por id de artículo */
  bomQtyOverrides: Record<string, number>;
  /** Materiales agregados a mano al BOM */
  bomCustomItems: CustomBomItem[];
}

/** Valores iniciales (los mismos que tenía el HTML original). */
export function createInitialState(): ProjectState {
  return {
    currentSystemKey: '120/240-2',
    planConfig: {
      widthM: 16.0,
      heightM: 9.0,
      aspectRatio: 1024 / 576,
      wallHeightM: 2.8,
      switchHeightM: 1.2,
      outletHeightM: 0.4,
      panelHeightM: 1.65,
      wireMarginPct: 15,
      bgOpacity: 0.45,
      showConduitsLayer: true,
      showSwitchesLayer: true,
      showTickMarksLayer: true,
      conduitSegments: [],
      selectedConduitSegId: null,
      calibrationPts: [],
      conduitStartPt: null,
      switchStartPt: null,
      installRules: {
        trunkMinAwg: '10',
        outletDropAwg: '12',
        lightingDropAwg: '14',
        groundMode: 'sv_12',
        groundToLighting: false,
        groundToSwitches: false,
      },
    },
    panelBoard: { x: 6.45, z: -1.65, mainBreakerOn: true, hasMainBreaker: false, mainBreakerAmps: null, label: 'S.E.P.' },
    archWalls: [],
    archDoors: [],
    archWindows: [],
    roomLabels: [],
    junctionNodes: [],
    circuits: [],
    switchControlLoops: [],
    currentHardwareStoreView: 'freund',
    bomQtyOverrides: {},
    bomCustomItems: [],
  };
}

/** Las partes del estado del proyecto (cada una se puede reemplazar por separado). */
export const STATE_KEYS = [
  'currentSystemKey',
  'planConfig',
  'panelBoard',
  'archWalls',
  'archDoors',
  'archWindows',
  'roomLabels',
  'junctionNodes',
  'circuits',
  'switchControlLoops',
  'currentHardwareStoreView',
  'bomQtyOverrides',
  'bomCustomItems',
] as const satisfies readonly (keyof ProjectState)[];

export type StateKey = keyof ProjectState;
type Listener = (key: StateKey) => void;

export class ProjectStore {
  state: ProjectState = createInitialState();
  private listeners = new Set<Listener>();

  get<K extends StateKey>(key: K): ProjectState[K] {
    return this.state[key];
  }

  set<K extends StateKey>(key: K, value: ProjectState[K]): void {
    this.state[key] = value;
    this.listeners.forEach((fn) => fn(key));
  }

  /** Reemplaza todo el estado (abrir proyecto, importar archivo). */
  replace(next: ProjectState): void {
    this.state = next;
    STATE_KEYS.forEach((k) => this.listeners.forEach((fn) => fn(k)));
  }

  /**
   * Avisa cuando una variable se REASIGNA (`circuits = [...]`).
   * Nota: los cambios internos (`circuits[0].watts = 900`) no pasan por aquí; para eso el
   * autoguardado compara firmas cada pocos segundos.
   */
  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

}

export const store = new ProjectStore();
