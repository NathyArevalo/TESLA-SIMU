// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import {
  PANEL_SPECS,
  SYSTEM_CONFIGS,
  buildConduitNetwork,
  computeBom,
  installedConductors,
  sizeBranchCircuit,
  toNetworkRules,
  type BomCircuit,
  type BomInput,
  type NetworkCircuit,
} from '../src/core/index.ts';
import { priceBook } from '../src/state/prices.ts';
import { userSettings } from '../src/state/settings.ts';
import { store } from '../src/state/store.ts';
import { initServerCompanySync, resetServerState } from '../src/ui/proyectos/servidor.ts';
import { applyInstallPreset, buildRealisticPanelSvg, setHasMainBreaker, setMainBreakerAmps } from '../src/ui/tablero.ts';

const sys = SYSTEM_CONFIGS['120/240-2']!;
const plan = { wallHeightM: 2.8, panelHeightM: 1.65, outletHeightM: 0.4, switchHeightM: 1.2 };
const ctx = { system: sys, panel: { x: 0, z: 0 }, plan, ambientFactor75: 0.94, energized: false };

const cLuces: BomCircuit = { id: 'C-1', name: 'Luminarias Sala', iconType: 'lamp', phase: 'A', watts: 360, pf: 0.95, continuous: true, x: 4, z: 2, nodeId: 'J-1', mountY: 2.75 };
const cTomas: BomCircuit = { id: 'C-2', name: 'Tomas Dormitorios', iconType: 'outlet120', phase: 'B', watts: 1800, pf: 0.9, continuous: false, x: 5, z: -2, nodeId: 'J-1', mountY: 0.4 };
const cEstufa: BomCircuit = { id: 'C-3', name: 'Estufa 240V', iconType: 'outlet240', phase: 'A-B', watts: 6500, pf: 0.99, continuous: true, x: 6, z: 2, nodeId: 'J-2', mountY: 0.5 };

function bomOf(extra: Partial<BomInput> = {}) {
  return computeBom({
    circuits: [cLuces, cTomas, cEstufa],
    nodes: [
      { id: 'J-1', x: 4, z: 0, parentNode: 'SEP' },
      { id: 'J-2', x: 7, z: 0, parentNode: 'SEP' },
    ],
    switchLoops: [{ label: 'S', sx: 3, sz: 2, tx: 4, tz: 2 }],
    conduitSegments: [],
    wireMarginPct: 15,
    branchContext: { system: sys, panel: { x: 0, z: 0 }, plan, ambientFactor75: 0.94 },
    panelKey: 'TLM1212C',
    demandPct: 70,
    feederAmbientFactor75: 0.94,
    serviceLengthM: 10,
    storeView: 'freund',
    ...extra,
  });
}

describe('Criterios de conductores y tierra física (El Salvador vs NEC)', () => {
  it('distingue los 4 modos de tierra: sv_12, nec_upsize, all_12 y all_10', () => {
    const run = (groundMode: 'sv_12' | 'nec_upsize' | 'all_12' | 'all_10') =>
      buildConduitNetwork({
        panel: { x: 0, z: 0 },
        nodes: [
          { id: 'J-1', x: 4, z: 0, parentNode: 'SEP' }, // solo luces y tomas 120V (20A)
          { id: 'J-2', x: 7, z: 0, parentNode: 'SEP' }, // estufa 240V (40A)
        ],
        circuits: [cLuces, cTomas, cEstufa] as unknown as NetworkCircuit[],
        switchLoops: [],
        plan,
        size: (c) => sizeBranchCircuit(c as never, ctx),
        rules: { groundMode },
      });

    const gnd = (n: ReturnType<typeof run>, id: string) => n.segments.find((s) => s.id === id)!.wires.find((w) => w.role === 'ground')?.awg;

    // sv_12: #12 en la troncal de tomas (J-1) y #10 en la de la estufa de 40 A (J-2)
    const sv = run('sv_12');
    expect(gnd(sv, 'TRK-J-1')).toBe('12');
    expect(gnd(sv, 'BR-C-2-0')).toBe('12');
    expect(gnd(sv, 'TRK-J-2')).toBe('10');

    // nec_upsize: J-1 sube a #10 porque sus fases van en #10
    const nec = run('nec_upsize');
    expect(gnd(nec, 'TRK-J-1')).toBe('10');
    expect(gnd(nec, 'BR-C-2-0')).toBe('12');

    // all_12: #12 en todo, pero nunca menos que la Tabla 250.122: la estufa de 40 A sigue con tierra #10
    const a12 = run('all_12');
    expect(gnd(a12, 'TRK-J-1')).toBe('12');
    expect(gnd(a12, 'TRK-J-2')).toBe('10');
    const bom12 = bomOf({ networkRules: { groundMode: 'all_12' } });
    expect(bom12.warnings.some((w) => w.includes('Tabla 250.122'))).toBe(true);

    // all_10: toda troncal con tierra lleva al menos #10, y la bajada a toma sigue en #12
    const a10 = run('all_10');
    expect(gnd(a10, 'TRK-J-1')).toBe('10');
    expect(gnd(a10, 'BR-C-2-0')).toBe('12');
  });

  it('permite cambiar calibres de troncal (#10 / #12 / NEC) y de bajadas', () => {
    const rLiviano = toNetworkRules({ trunkMinAwg: '12', outletDropAwg: '12', lightingDropAwg: '14', groundMode: 'sv_12' });
    expect(installedConductors({ iconType: 'outlet120' }, { poles: 1, finalAwg: '12', breakerAmps: 20 }, rLiviano).label).toBe('#12');
    expect(installedConductors({ iconType: 'lamp' }, { poles: 1, finalAwg: '14', breakerAmps: 15 }, rLiviano).label).toBe('#12/#14');

    const rNec = toNetworkRules({ trunkMinAwg: 'nec', outletDropAwg: 'nec', lightingDropAwg: 'nec' });
    expect(installedConductors({ iconType: 'lamp' }, { poles: 1, finalAwg: '14', breakerAmps: 15 }, rNec).label).toBe('#14');
  });
});

describe('Dado térmico Main opcional y tamaños de caja térmica', () => {
  it('por defecto no presupuesta dado Main (zapatas directas); al activarlo lo agrega con amperaje auto o manual', () => {
    const sinMain = bomOf();
    expect(sinMain.hasMainBreaker).toBe(false);
    expect(sinMain.categories[4]!.items.some((i) => i.id === 'brk_main')).toBe(false);

    const conMainAuto = bomOf({ hasMainBreaker: true });
    expect(conMainAuto.hasMainBreaker).toBe(true);
    const itemAuto = conMainAuto.categories[4]!.items.find((i) => i.id === 'brk_main')!;
    expect(itemAuto.qty).toBe(1);
    expect(conMainAuto.grandTotal).toBeGreaterThan(sinMain.grandTotal);

    const conMain100 = bomOf({ hasMainBreaker: true, mainBreakerAmpsOverride: 100 });
    expect(conMain100.effectiveMainBreaker).toBe(100);
    expect(conMain100.categories[4]!.items.find((i) => i.id === 'brk_main')!.desc).toContain('100A');
  });

  it('incluye cajas térmicas de 4, 8, 12, 16, 20, 24 y 30 espacios y amplía en orden ascendente', () => {
    expect(Object.keys(PANEL_SPECS).map((k) => PANEL_SPECS[k]!.spaces)).toEqual([4, 8, 12, 16, 20, 24, 30]);
    // 4 polos caben en 4 espacios; si se piden más de 8 espacios en TLM812C sube a TLM1212C
    const cabeEn4 = bomOf({ circuits: [cLuces, cTomas], panelKey: 'TLM412C' });
    expect(cabeEn4.panelKey).toBe('TLM412C');
    expect(cabeEn4.panelUpgraded).toBe(false);
  });
});

describe('Vista realista y etiquetada de la Caja Térmica', () => {
  it('dibuja frente metálico con etiquetas e interior cableado, con y sin dado térmico Main', () => {
    store.state.circuits = [
      { id: 'C-1', name: 'Luminarias Sala', iconType: 'lamp', phase: 'A', watts: 360, x: 4, z: 2, nodeId: 'J-1', mountY: 2.75, breakerOn: true, tripped: false, fault: 'none', pf: 0.95, continuous: true },
      { id: 'C-2', name: 'Tomas Dormitorios', iconType: 'outlet120', phase: 'B', watts: 1800, x: 5, z: -2, nodeId: 'J-1', mountY: 0.4, breakerOn: false, tripped: false, fault: 'none', pf: 0.9, continuous: false },
      { id: 'C-3', name: 'Estufa 240V', iconType: 'outlet240', phase: 'A-B', watts: 6500, x: 6, z: 2, nodeId: 'J-2', mountY: 0.5, breakerOn: true, tripped: false, fault: 'none', pf: 0.99, continuous: true },
    ];
    setHasMainBreaker(false);

    const coverSinMain = buildRealisticPanelSvg({ mode: 'cover' });
    expect(coverSinMain.hasMain).toBe(false);
    expect(coverSinMain.svg).toContain('MAIN LUGS (SIN DADO MAIN)');
    expect(coverSinMain.svg).toContain('Luminarias Sala');
    expect(coverSinMain.svg).toContain('Estufa 240V');
    expect(coverSinMain.svg).toContain('TAPÓN CIEGO');

    const interiorSinMain = buildRealisticPanelSvg({ mode: 'interior' });
    expect(interiorSinMain.svg).toContain('ZAPATAS L1/L2');
    expect(interiorSinMain.svg).toContain('NEUTRO (N)');
    expect(interiorSinMain.svg).toContain('TIERRA (GND)');

    setHasMainBreaker(true);
    setMainBreakerAmps('100');
    const coverConMain = buildRealisticPanelSvg({ mode: 'cover' });
    expect(coverConMain.hasMain).toBe(true);
    expect(coverConMain.mainAmps).toBe(100);
    expect(coverConMain.svg).toContain('2P×100A');

    applyInstallPreset('sv_std');
    expect(store.state.panelBoard.hasMainBreaker).toBe(false);
    expect(store.state.planConfig.installRules?.groundMode).toBe('sv_12');
  });
});

describe('Sincronización de empresa con el servidor Laravel', () => {
  it('hidrata precios y ajustes de la empresa y envía PUT cuando cambian en el editor', async () => {
    const fetchSpy = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 })));
    const prevFetch = globalThis.fetch;
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    try {
      initServerCompanySync({
        projectId: 7,
        projectName: 'Proyecto Web',
        widthM: 10,
        heightM: 12,
        loadUrl: '/api/proyectos/7',
        saveUrl: '/api/proyectos/7',
        backgroundUploadUrl: '/api/proyectos/7/fondo',
        backUrl: '/proyectos',
        csrfToken: 'tok-123',
        companyPrices: { toma_120: { priceF: 0.99 } },
        companySettings: { quoteDefaults: { laborOutlet: 16 }, installDefaults: { groundMode: 'sv_12', hasMainBreaker: true } },
        companySavePricesUrl: '/api/empresa/precios',
        companySaveSettingsUrl: '/api/empresa/ajustes',
      });

      expect(priceBook.all().toma_120?.priceF).toBe(0.99);
      expect(userSettings.quoteDefaults().laborOutlet).toBe(16);
      expect(userSettings.installDefaults().hasMainBreaker).toBe(true);

      priceBook.set('box_oct', 'freund', 1.4);
      userSettings.rememberQuoteField('laborLight', 13.5);
      expect(fetchSpy).toHaveBeenCalledWith('/api/empresa/precios', expect.objectContaining({ method: 'PUT' }));
      expect(fetchSpy).toHaveBeenCalledWith('/api/empresa/ajustes', expect.objectContaining({ method: 'PUT' }));
    } finally {
      resetServerState();
      priceBook.reset();
      globalThis.fetch = prevFetch;
    }
  });
});
