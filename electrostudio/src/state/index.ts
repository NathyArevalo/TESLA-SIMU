/**
 * Estado del proyecto: modelo tipado (schema), contenedor vivo (store) y guardado (snapshot).
 */
import { store, createInitialState, STATE_KEYS } from './store.ts';
import * as snapshot from './snapshot.ts';
import * as schema from './schema.ts';
import { priceBook } from './prices.ts';
import { userSettings } from './settings.ts';

export * from './schema.ts';
export * from './store.ts';
export * from './snapshot.ts';
export * from './prices.ts';
export * from './settings.ts';

export const ElectroState = {
  store,
  createInitialState,
  STATE_KEYS,
  snapshot,
  schema,
  /** Lista de precios propia del usuario (todas sus obras) */
  prices: priceBook,
  /** Empresa, tarifas de mano de obra y correlativo de cotizaciones del usuario */
  settings: userSettings,
};

export type ElectroStateApi = typeof ElectroState;
