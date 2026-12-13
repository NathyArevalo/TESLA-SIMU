/**
 * Lista de precios propia del usuario (Freund / Vidrí).
 *
 * Los precios del catálogo (src/core/bom/catalog.ts) son la base; cuando el usuario corrige un precio en
 * la tabla del BOM, se guarda aquí y se aplica a TODOS sus proyectos (son precios de su ferretería, no de
 * un proyecto). Se guarda en el navegador (localStorage) y se valida con Zod al leerla.
 */
import { z } from 'zod';

export type PriceStore = 'freund' | 'vidri';

const PriceEntrySchema = z.object({
  priceF: z.number().nonnegative().optional(),
  priceV: z.number().nonnegative().optional(),
  updatedAt: z.string().optional(),
});

const PriceListSchema = z.object({
  version: z.literal(1),
  prices: z.record(z.string(), PriceEntrySchema),
});

export type PriceEntry = z.infer<typeof PriceEntrySchema>;
export type PriceList = z.infer<typeof PriceListSchema>;

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const PRICE_STORAGE_KEY = 'es_price_list_v1';

/** Almacenamiento en memoria (pruebas, o navegadores con el almacenamiento bloqueado). */
export function memoryStorage(): KeyValueStorage {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

export function createPriceBook(storage: KeyValueStorage = memoryStorage()) {
  const empty = (): PriceList => ({ version: 1, prices: {} });

  const load = (): PriceList => {
    try {
      const raw = storage.getItem(PRICE_STORAGE_KEY);
      if (!raw) return empty();
      const parsed = PriceListSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : empty();
    } catch {
      return empty();
    }
  };

  let book = load();
  let syncListener: ((prices: Record<string, PriceEntry>) => void) | null = null;
  let remoteMode = false;
  const persist = () => {
    if (!remoteMode) {
      try {
        if (Object.keys(book.prices).length) storage.setItem(PRICE_STORAGE_KEY, JSON.stringify(book));
        else storage.removeItem(PRICE_STORAGE_KEY);
      } catch {
        /* almacenamiento lleno o bloqueado: los precios siguen en memoria durante la sesión */
      }
    }
    syncListener?.(book.prices);
  };

  return {
    /** Precios propios por clave de artículo, listos para computeBom({ priceOverrides }). */
    all(): Readonly<Record<string, PriceEntry>> {
      return book.prices;
    },
    /** Hidrata la lista de precios de la empresa desde el servidor (modo Laravel). */
    hydrateFromServer(rawPrices: unknown): void {
      remoteMode = true;
      const parsed = PriceListSchema.safeParse({ version: 1, prices: rawPrices && typeof rawPrices === 'object' ? rawPrices : {} });
      book = parsed.success ? parsed.data : empty();
    },
    /** Escucha cambios para sincronizar con el servidor en modo empresa. */
    onSync(fn: ((prices: Record<string, PriceEntry>) => void) | null): void {
      syncListener = fn;
    },
    /** Fija (o borra con null) el precio propio de un artículo en una ferretería. */
    set(key: string, store: PriceStore, value: number | null): void {
      const entry: PriceEntry = { ...book.prices[key] };
      const field = store === 'vidri' ? 'priceV' : 'priceF';
      if (value == null || !Number.isFinite(value) || value < 0) delete entry[field];
      else entry[field] = Math.round(value * 10000) / 10000;
      if (entry.priceF == null && entry.priceV == null) delete book.prices[key];
      else book.prices[key] = { ...entry, updatedAt: new Date().toISOString() };
      persist();
    },
    /** Vuelve al precio del catálogo: un artículo o toda la lista. */
    reset(key?: string): void {
      if (key) delete book.prices[key];
      else book = empty();
      persist();
    },
    count(): number {
      return Object.keys(book.prices).length;
    },
    /** Texto JSON para respaldar o pasar la lista a otra PC. */
    exportJson(): string {
      return JSON.stringify(book, null, 1);
    },
    /** Reemplaza la lista con un JSON exportado antes. */
    importJson(text: string): { ok: true; count: number } | { ok: false; error: string } {
      try {
        const parsed = PriceListSchema.safeParse(JSON.parse(text));
        if (!parsed.success) return { ok: false, error: 'El archivo no es una lista de precios de ElectroStudio' };
        book = parsed.data;
        persist();
        return { ok: true, count: Object.keys(book.prices).length };
      } catch {
        return { ok: false, error: 'El archivo no es un JSON válido' };
      }
    },
  };
}

export type PriceBook = ReturnType<typeof createPriceBook>;

function browserStorage(): KeyValueStorage | undefined {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}

/** Lista de precios del usuario en este navegador. */
export const priceBook = createPriceBook(browserStorage());
