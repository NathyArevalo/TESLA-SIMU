/**
 * Núcleo de ingeniería de ElectroStudio (TypeScript puro, sin DOM).
 * Todo lo que está aquí tiene pruebas en /tests y lo usa el código legado mediante window.ElectroCore.
 */
import * as tables from './nec/tables.ts';
import * as branch from './nec/branch.ts';
import * as feeder from './nec/feeder.ts';
import * as panel from './nec/panel.ts';
import * as quote from './budget/quote.ts';
import * as bom from './bom/bom.ts';
import * as catalog from './bom/catalog.ts';
import * as network from './bom/network.ts';

export * from './nec/tables.ts';
export * from './nec/branch.ts';
export * from './nec/feeder.ts';
export * from './nec/panel.ts';
export * from './budget/quote.ts';
export * from './bom/bom.ts';
export * from './bom/catalog.ts';
export * from './bom/network.ts';

export const ElectroCore = {
  version: '3.3.0',
  nec: { ...tables, ...branch, ...feeder, ...panel },
  budget: quote,
  bom: { ...bom, ...catalog, ...network },
};

export type ElectroCoreApi = typeof ElectroCore;
