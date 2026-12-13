/**
 * Registro de TODAS las acciones de la interfaz (lo que el HTML declara con data-action,
 * data-change, data-input y data-dragstart). Cada vista aporta las suyas.
 *
 * tests/ui/actions.test.ts comprueba que cada acción declarada en el HTML y en las plantillas
 * exista aquí, y que ningún nombre se repita entre vistas.
 */
import { appActions } from './app.ts';
import { balanceoActions } from './balanceo.ts';
import { materialesActions } from './bom/materiales.ts';
import { cajasActions } from './cajas/inspector.ts';
import { cajasDetalleActions } from './cajas/modal.ts';
import { catalogActions } from './catalogo.ts';
import { openFilePicker } from './dom.ts';
import { ejemplosActions } from './ejemplos/oficial-6-circuitos.ts';
import type { ActionMap } from './events.ts';
import { copilotoActions } from './ia/copiloto.ts';
import { navegacionActions } from './navegacion.ts';
import { panelesActions } from './paneles.ts';
import { obraActions } from './obra.ts';
import { ductosActions } from './plano2d/ductos.ts';
import { escanerActions } from './plano2d/escaner.ts';
import { herramientasActions } from './plano2d/herramientas.ts';
import { medidasActions } from './plano2d/medidas.ts';
import { pegarActions } from './pegar.ts';
import { presupuestoActions } from './presupuesto.ts';
import { gestorActions } from './proyectos/gestor.ts';
import { guardadoActions } from './proyectos/guardado.ts';
import { inspectorActions } from './inspector.ts';
import { tableroActions } from './tablero.ts';
import { unifilarActions } from './unifilar.ts';

const utilActions = {
  /** Botón que abre un <input type="file"> oculto: data-arg = id del input */
  openFilePicker: ({ arg }) => openFilePicker(arg),
} satisfies ActionMap;

/** Cada grupo por separado (las pruebas verifican que no se repitan nombres). */
export const ACTION_GROUPS: Readonly<Record<string, ActionMap>> = {
  app: appActions,
  catalogo: catalogActions,
  herramientas: herramientasActions,
  ductos: ductosActions,
  inspector: inspectorActions,
  tablero: tableroActions,
  unifilar: unifilarActions,
  balanceo: balanceoActions,
  materiales: materialesActions,
  presupuesto: presupuestoActions,
  cajas: cajasActions,
  cajasDetalle: cajasDetalleActions,
  paneles: panelesActions,
  ejemplos: ejemplosActions,
  util: utilActions,
  medidas: medidasActions,
  escaner: escanerActions,
  pegar: pegarActions,
  proyectos: gestorActions,
  guardado: guardadoActions,
  copiloto: copilotoActions,
  obra: obraActions,
  navegacion: navegacionActions,
};

export const ALL_ACTIONS: ActionMap = Object.assign({}, ...Object.values(ACTION_GROUPS));
