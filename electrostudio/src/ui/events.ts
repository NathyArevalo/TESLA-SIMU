/**
 * Eventos de la interfaz registrados desde TypeScript (etapa 3).
 *
 * Antes cada botón llamaba a una función global escrita dentro del HTML:
 *     <button onclick="setTool('wall')">
 * Ahora el HTML solo DESCRIBE qué acción dispara, con atributos data-*:
 *     <button data-action="setTool" data-arg="wall">            → al hacer clic
 *     <select data-change="changeSystemVoltage">                 → al cambiar (la acción lee el valor)
 *     <input  data-input="setWireMarginPct">                     → mientras se escribe o se arrastra
 *     <div    data-dragstart="catalogDragStart" data-arg="3">    → al empezar a arrastrar
 * y UN SOLO escuchador en el documento busca la acción en un registro y la ejecuta
 * (esto se llama "delegación de eventos").
 *
 * Ventajas:
 *   - El HTML ya no ejecuta código: se puede activar una política de seguridad estricta (CSP).
 *   - Los botones que se crean después (filas de tablas, listas) funcionan sin conectar nada.
 *   - Todas las acciones de la app quedan en un registro tipado que las pruebas recorren
 *     (tests/ui/actions.test.ts verifica que cada data-action del HTML exista).
 *   - Si una acción falla, se avisa en pantalla en vez de fallar en silencio.
 */

/** Lo que recibe cada acción. */
export interface ActionContext {
  /** Elemento que declara la acción (el más cercano al punto del clic). */
  el: HTMLElement | SVGElement;
  event: Event;
  /** data-arg tal cual (texto). Cada acción lo convierte al tipo que necesita. */
  arg: string;
  /** Valor actual si el elemento es input, select o textarea ('' si no lo es). */
  value: string;
  /** Estado si es casilla de verificación. */
  checked: boolean;
  /** Archivos elegidos si es <input type="file">. */
  files: FileList | null;
}

export type ActionHandler = (ctx: ActionContext) => unknown;
export type ActionMap = Readonly<Record<string, ActionHandler>>;

/** Evento del navegador → atributo data-* que lo declara. */
export const EVENT_ATTRIBUTES = {
  click: 'action',
  change: 'change',
  input: 'input',
  dragstart: 'dragstart',
} as const;
export type DelegatedEvent = keyof typeof EVENT_ATTRIBUTES;

const registry = new Map<string, ActionHandler>();

/** Agrega acciones al registro. Si un nombre se repite con otra función, avisa en consola. */
export function registerActions(...maps: ActionMap[]): void {
  for (const map of maps) {
    for (const [name, fn] of Object.entries(map)) {
      const prev = registry.get(name);
      if (prev && prev !== fn) console.warn(`[acciones] "${name}" estaba registrada; se reemplaza.`);
      registry.set(name, fn);
    }
  }
}

export function getAction(name: string): ActionHandler | undefined {
  return registry.get(name);
}

export function registeredActionNames(): string[] {
  return [...registry.keys()].sort();
}

/** Vacía el registro (solo para pruebas). */
export function clearActions(): void {
  registry.clear();
}

export type ActionErrorReporter = (error: unknown, actionName: string) => void;

function contextFor(el: HTMLElement | SVGElement, event: Event): ActionContext {
  const field = el as Partial<HTMLInputElement>;
  return {
    el,
    event,
    arg: el.dataset.arg ?? '',
    value: typeof field.value === 'string' ? field.value : '',
    checked: field.checked === true,
    files: field.files ?? null,
  };
}

/** Ejecuta la acción declarada por el elemento más cercano al objetivo del evento. Devuelve su nombre. */
export function dispatchDelegated(type: DelegatedEvent, event: Event, onError: ActionErrorReporter): string | null {
  const target = event.target as Element | null;
  if (!target || typeof target.closest !== 'function') return null;
  const attr = EVENT_ATTRIBUTES[type];
  const el = target.closest<HTMLElement | SVGElement>(`[data-${attr}]`);
  if (!el) return null;
  const name = el.dataset[attr] ?? '';
  const fn = registry.get(name);
  if (!fn) {
    console.warn(`[acciones] No hay ninguna acción registrada con el nombre "${name}" (data-${attr}).`);
    return null;
  }
  try {
    const result = fn(contextFor(el, event));
    if (result instanceof Promise) result.catch((e: unknown) => onError(e, name));
  } catch (e) {
    onError(e, name);
  }
  return name;
}

/**
 * Conecta el escuchador único al documento (o a cualquier contenedor).
 * Devuelve una función que lo desconecta.
 */
export function installEventDelegation(root: Pick<Document, 'addEventListener' | 'removeEventListener'>, onError: ActionErrorReporter): () => void {
  const offs = (Object.keys(EVENT_ATTRIBUTES) as DelegatedEvent[]).map((type) => {
    const listener = (event: Event) => {
      dispatchDelegated(type, event, onError);
    };
    root.addEventListener(type, listener);
    return () => root.removeEventListener(type, listener);
  });
  return () => offs.forEach((off) => off());
}

/** Busca en un texto (HTML o plantilla) todas las acciones declaradas: [{ attr, name }]. */
export function findDeclaredActions(source: string): { attr: string; name: string }[] {
  const attrs = Object.values(EVENT_ATTRIBUTES).join('|');
  const re = new RegExp(`data-(${attrs})="([^"$]+)"`, 'g');
  return [...source.matchAll(re)].map((m) => ({ attr: m[1]!, name: m[2]! }));
}
