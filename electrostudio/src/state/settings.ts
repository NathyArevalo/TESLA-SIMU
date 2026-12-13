/**
 * Ajustes del usuario que valen para todos sus proyectos: datos de su empresa, tarifas de mano de obra,
 * condiciones de la cotización y el correlativo de cotizaciones (COT-2026-0001, COT-2026-0002…).
 *
 * Cada proyecto guarda su propia copia en planConfig.quote; estos ajustes son los valores con los que
 * arranca un proyecto nuevo. Se guardan en el navegador y se validan con Zod al leerlos.
 */
import { z } from 'zod';
import { memoryStorage, type KeyValueStorage } from './prices.ts';

export const SETTINGS_STORAGE_KEY = 'es_user_settings_v1';

/** Campos de la cotización que son del usuario (no del cliente ni de la obra). */
export const USER_QUOTE_FIELDS = [
  'companyName',
  'laborLight',
  'laborOutlet',
  'laborSwitch',
  'labor240',
  'laborPanel',
  'contingencyPct',
  'profitPct',
  'ivaOn',
  'validityDays',
  'advancePct',
] as const;

export type UserQuoteField = (typeof USER_QUOTE_FIELDS)[number];

const InstallDefaultsSchema = z
  .object({
    trunkMinAwg: z.enum(['10', '12', 'nec']),
    outletDropAwg: z.enum(['12', '10', 'nec']),
    lightingDropAwg: z.enum(['14', '12', 'nec']),
    groundMode: z.enum(['sv_12', 'nec_upsize', 'all_12', 'all_10']),
    groundToLighting: z.boolean(),
    groundToSwitches: z.boolean(),
    hasMainBreaker: z.boolean(),
  })
  .partial();

const SettingsSchema = z.object({
  version: z.literal(1),
  quoteDefaults: z
    .object({
      companyName: z.string(),
      laborLight: z.number(),
      laborOutlet: z.number(),
      laborSwitch: z.number(),
      labor240: z.number(),
      laborPanel: z.number(),
      contingencyPct: z.number(),
      profitPct: z.number(),
      ivaOn: z.boolean(),
      validityDays: z.number(),
      advancePct: z.number(),
    })
    .partial(),
  installDefaults: InstallDefaultsSchema.optional(),
  quoteCounter: z.object({ year: z.number().int(), last: z.number().int().nonnegative() }).optional(),
});

export type UserSettings = z.infer<typeof SettingsSchema>;
export type QuoteDefaults = UserSettings['quoteDefaults'];
export type InstallDefaults = z.infer<typeof InstallDefaultsSchema>;

export function createUserSettings(storage: KeyValueStorage = memoryStorage()) {
  const empty = (): UserSettings => ({ version: 1, quoteDefaults: {} });
  const load = (): UserSettings => {
    try {
      const raw = storage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return empty();
      const parsed = SettingsSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : empty();
    } catch {
      return empty();
    }
  };
  let data = load();
  let syncListener: ((s: UserSettings) => void) | null = null;
  let remoteMode = false;
  const persist = () => {
    if (!remoteMode) {
      try {
        storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(data));
      } catch {
        /* almacenamiento bloqueado: se conserva en memoria durante la sesión */
      }
    }
    syncListener?.(data);
  };

  return {
    /** Valores con los que arranca la cotización de un proyecto nuevo. */
    quoteDefaults(): Readonly<QuoteDefaults> {
      return data.quoteDefaults;
    },
    /** Criterios de obra preferidos con los que arranca un proyecto nuevo. */
    installDefaults(): Readonly<InstallDefaults> {
      return data.installDefaults ?? {};
    },
    /** Guarda un criterio de instalación preferido del usuario/empresa. */
    rememberInstallDefaults(patch: Partial<InstallDefaults>): void {
      const parsed = InstallDefaultsSchema.safeParse({ ...(data.installDefaults ?? {}), ...patch });
      if (!parsed.success) return;
      data.installDefaults = parsed.data;
      persist();
    },
    /** Hidrata tarifas, criterios y correlativo desde el servidor (modo Laravel). */
    hydrateFromServer(remote: unknown): void {
      remoteMode = true;
      if (!remote || typeof remote !== 'object') return;
      const candidate = { version: 1 as const, ...(remote as Record<string, unknown>) };
      const parsed = SettingsSchema.safeParse(candidate);
      if (parsed.success) data = parsed.data;
    },
    /** Escucha cambios para sincronizar con el servidor en modo empresa. */
    onSync(fn: ((s: UserSettings) => void) | null): void {
      syncListener = fn;
    },
    /** Guarda un campo de la cotización si es del usuario (empresa, tarifas, condiciones). */
    rememberQuoteField(field: string, value: unknown): boolean {
      if (!(USER_QUOTE_FIELDS as readonly string[]).includes(field)) return false;
      const k = field as UserQuoteField;
      if (k === 'ivaOn') {
        if (typeof value !== 'boolean') return false;
        data.quoteDefaults = { ...data.quoteDefaults, ivaOn: value };
      } else if (k === 'companyName') {
        data.quoteDefaults = { ...data.quoteDefaults, companyName: String(value ?? '') };
      } else {
        const n = Number(value);
        if (!Number.isFinite(n) || n < 0) return false;
        data.quoteDefaults = { ...data.quoteDefaults, [k]: n };
      }
      persist();
      return true;
    },
    /** Siguiente número de cotización del año: COT-2026-0001, COT-2026-0002… (vuelve a 1 cada año). */
    nextQuoteNumber(date: Date = new Date()): string {
      const year = date.getFullYear();
      const last = data.quoteCounter && data.quoteCounter.year === year ? data.quoteCounter.last : 0;
      data.quoteCounter = { year, last: last + 1 };
      persist();
      return `COT-${year}-${String(last + 1).padStart(4, '0')}`;
    },
  };
}

export type UserSettingsStore = ReturnType<typeof createUserSettings>;

function browserStorage(): KeyValueStorage | undefined {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}

/** Ajustes del usuario en este navegador. */
export const userSettings = createUserSettings(browserStorage());
