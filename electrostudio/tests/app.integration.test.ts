// @vitest-environment happy-dom
/**
 * Prueba de integración: arranca la app COMPLETA (index.html + TypeScript) en un DOM simulado
 * (happy-dom), igual que en el navegador (src/boot.ts), y verifica:
 *   1. Que arranca sin errores y carga el plano de ejemplo.
 *   2. Los cálculos de punta a punta (antes scripts/verify-legacy.mjs).
 *   3. Que TODOS los botones, selectores y campos de la pantalla responden sin errores.
 *
 * No hay WebGL ni dibujo en canvas en este entorno: la vista 3D muestra su aviso y el plano 2D no
 * se pinta, pero toda la lógica corre.
 */
import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { bootApp } from '../src/boot.ts';
import { userSettings } from '../src/state/settings.ts';
import { store } from '../src/state/store.ts';
import { startApp, switchViewportMode } from '../src/ui/app.ts';
import { searchCatalog } from '../src/ui/catalogo.ts';
import { ui } from '../src/ui/state.ts';
import { currentStep, goToStep } from '../src/ui/navegacion.ts';
import { cycleCircuitPhase, exportBalanceoToCSV, lastBalanceo, printBalanceoReport } from '../src/ui/balanceo.ts';
import { HARDWARE_STORE_CATALOG } from '../src/ui/bom/ferreterias.ts';
import { exportBOMToCSV, lastBom, printBOMReport, resetBOMQtyOverrides, updateBOMQtyOverride } from '../src/ui/bom/materiales.ts';
import { filterCatalogCategory } from '../src/ui/catalogo.ts';
import { loadCasa7x13PresetPlan } from '../src/ui/ejemplos/casa-7x13.ts';
import { loadCasa7x13Oficial6Cktos } from '../src/ui/ejemplos/oficial-6-circuitos.ts';
import { scanBlueprintWithGeminiAI } from '../src/ui/ia/copiloto.ts';
import { adjustSelectedSegmentWire, selectConduitSegment, suggestConduitRoutingForPlacedSymbols } from '../src/ui/plano2d/ductos.ts';
import { blueprintImage } from '../src/ui/plano2d/fondo.ts';
import { calibrateScaleFromTwoPoints, setTool } from '../src/ui/plano2d/herramientas.ts';
import { setWireMarginPct, toggleLayer } from '../src/ui/plano2d/medidas.ts';
import { printBoxWorkSheets, printCircuitDirectory } from '../src/ui/obra.ts';
import { printClientQuote } from '../src/ui/presupuesto.ts';
import { duplicateWorkedProject, openProject } from '../src/ui/proyectos/gestor.ts';
import { activeProjectId, findProject, projectList } from '../src/ui/proyectos/lista.ts';
import { refreshAllCalculations } from '../src/ui/app.ts';
import type { Tool } from '../src/ui/state.ts';

const errors: string[] = [];
/** Mensajes esperados en un entorno sin GPU. */
const EXPECTED_NOISE = [/THREE\.WebGLRenderer/];

beforeAll(async () => {
  const html = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
  const body = /<body[^>]*>([\s\S]*)<\/body>/.exec(html)![1]!.replace(/<script[\s\S]*?<\/script>/g, '');
  document.body.innerHTML = body;

  // Lo que el entorno de pruebas no tiene (o no debe hacer): animación, diálogos, ventanas, red, descargas
  window.requestAnimationFrame = (() => 0) as typeof requestAnimationFrame;
  window.confirm = () => true;
  window.prompt = () => null;
  window.alert = () => {};
  window.open = (() => null) as typeof window.open;
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
  HTMLAnchorElement.prototype.click = function () {};
  URL.createObjectURL = () => 'blob:prueba';
  URL.revokeObjectURL = () => {};
  globalThis.fetch = (() => Promise.reject(new Error('sin red en pruebas'))) as typeof fetch;
  console.error = (...args: unknown[]) => {
    const msg = args.map((a) => (a instanceof Error ? a.stack || a.message : String(a))).join(' ');
    if (!EXPECTED_NOISE.some((re) => re.test(msg))) errors.push(msg);
  };
  window.addEventListener('error', (e) => errors.push(String((e as ErrorEvent).message || (e as ErrorEvent).error)));
  // Sin ruido en la salida de las pruebas; los avisos del sistema de acciones sí cuentan como error
  console.log = () => {};
  console.warn = (...args: unknown[]) => {
    const msg = args.map(String).join(' ');
    if (msg.startsWith('[acciones]')) errors.push(msg);
  };

  bootApp(window, { planoResidencia16x9: 'data:image/png;base64,UkVTSURFTkNJQQ==', planoCasa7x13: 'data:image/png;base64,Q0FTQTd4MTM=' });
  // Igual que window.onload en el navegador (sin IndexedDB en este entorno: no hay trabajo que restaurar)
  await startApp();
});

describe('arranque', () => {
  it('arranca sin errores y carga el plano de ejemplo con su presupuesto', () => {
    expect(errors).toEqual([]);
    expect(store.state.circuits.length).toBeGreaterThan(0);
    expect(lastBom()?.grandTotal).toBeGreaterThan(0);
    expect(document.getElementById('quote-summary')!.innerHTML).toContain('TOTAL A COBRAR');
    expect(document.querySelectorAll('#balanceo-table-rows tr').length).toBeGreaterThan(0);
    expect(document.getElementById('interactive-unifilar-svg')!.innerHTML).toContain('data-action="toggleCircuitBreakerByIdx"');
  });

  it('totales de toda la cadena (plano → red → BOM → presupuesto) con práctica El Salvador y margen ≥30% en caja térmica', () => {
    // Casa 7×13 (12 polos instalados): pasa automáticamente a TLM1612C (16 espacios, +4 libres = +33% reserva), sin dado Main.
    expect(store.state.currentHardwareStoreView).toBe('freund');
    expect(store.state.panelBoard.hasMainBreaker).toBe(false);
    expect(lastBom()!.panelKey).toBe('TLM1612C');
    expect(lastBom()!.spareSpaces).toBe(4);
    expect(lastBom()!.grandTotal).toBeCloseTo(1823.6, 2);

    // Al activar el dado térmico Main + tierra escalada NEC 250.122(B) suma $60.60 de materiales (con TLM1612C)
    store.state.panelBoard.hasMainBreaker = true;
    store.state.planConfig.installRules = { trunkMinAwg: '10', outletDropAwg: '12', lightingDropAwg: '14', groundMode: 'nec_upsize', groundToLighting: false, groundToSwitches: false };
    refreshAllCalculations();
    expect(lastBom()!.grandTotal).toBeCloseTo(1884.2, 2);
    expect(document.getElementById('quote-summary')!.textContent).toContain('$3,110.43');

    // Volver al estándar El Salvador por defecto
    store.state.panelBoard.hasMainBreaker = false;
    store.state.planConfig.installRules = { trunkMinAwg: '10', outletDropAwg: '12', lightingDropAwg: '14', groundMode: 'sv_12', groundToLighting: false, groundToSwitches: false };
    loadCasa7x13Oficial6Cktos();
    expect(lastBom()!.feeder.feederAwg).toBe('6');
    expect(lastBom()!.hasMainBreaker).toBe(false);
    loadCasa7x13PresetPlan();
  });

  it('sin WebGL la maqueta 3D muestra un aviso en vez de detener la app', () => {
    expect(document.getElementById('three-canvas-container')!.textContent).toContain('WebGL');
  });
});

describe('cálculos de punta a punta', () => {
  it('fichas reales de ferretería (Freund / Vidrí)', () => {
    expect(Object.keys(HARDWARE_STORE_CATALOG).length).toBeGreaterThanOrEqual(20);
    expect(HARDWARE_STORE_CATALOG.toma_120!.freundSku).toBe('520377');
  });


  it('cuadro oficial Casa 7×13 (6 circuitos): 13,460 VA y desbalance ≤ 5 %', () => {
    loadCasa7x13Oficial6Cktos();
    const d = lastBalanceo()!;
    expect(d.totalVA).toBe(13460);
    expect(d.feeder.percentD).toBeLessThanOrEqual(5);
    cycleCircuitPhase(0);
    expect(store.state.circuits[0]!.phase).toBe('B');
    loadCasa7x13Oficial6Cktos();
  });

  it('BOM: 6 categorías, códigos reales y cantidades editables', () => {
    const bom = lastBom()!;
    expect(bom.categories).toHaveLength(6);
    const skus = new Set(bom.categories.flatMap((c) => c.items.flatMap((it) => [String(it.skuF), String(it.skuV)])));
    expect([...skus].some((s) => s.startsWith('FR-') || s.startsWith('VD-'))).toBe(false);
    // Casa 7×13 (6 circuitos = 8 polos) también incluye TLM1212C (1053730 / 473227)
    loadCasa7x13Oficial6Cktos();
    const skus6 = new Set(lastBom()!.categories.flatMap((c) => c.items.flatMap((it) => [String(it.skuF), String(it.skuV)])));
    for (const sku of ['520377', '61679', '49934537', '22549', '49540237', '22548', '1053730', '473227']) expect(skus6.has(sku), sku).toBe(true);
    loadCasa7x13PresetPlan();
    updateBOMQtyOverride('sc_red', 55);
    expect(lastBom()!.categories[5]!.items[0]!.qty).toBe(55);
    resetBOMQtyOverrides();
  });

  it('exportar a CSV e imprimir (cuadro y materiales)', () => {
    expect(exportBalanceoToCSV()).toContain('CUADRO OFICIAL DE BALANCEO');
    expect(printBalanceoReport()).toContain('es-print-btn');
    expect(exportBOMToCSV()).toContain('TOTAL GENERAL');
    expect(printBOMReport()).toContain('Lista Oficial de Materiales');
  });

  it('pestañas, herramientas, filtros y capas', () => {
    ([1, 2, 3, 4, 5] as const).forEach(goToStep);
    goToStep(1);
    (['select', 'calibrate', 'panel', 'switch_loop', 'conduit', 'junction'] as Tool[]).forEach(setTool);
    filterCatalogCategory('lighting');
    filterCatalogCategory('all');
    toggleLayer('ticks');
    toggleLayer('ticks');
    expect(errors).toEqual([]);
  });

  it('los 5 pasos de arriba muestran solo sus herramientas y sus vistas', () => {
    const shown = (id: string) => !document.getElementById(id)!.classList.contains('hidden');
    expect(document.getElementById('lib-tab-arq')).toBeNull(); // ya no hay dos menús numerados
    expect(document.getElementById('quick-catalog-list')).toBeNull(); // ni el catálogo repetido
    goToStep(2);
    expect(shown('lib-panel-cargas') && !shown('lib-panel-arq')).toBe(true);
    expect(shown('vp-btn-2d') && shown('vp-btn-3d') && !shown('vp-btn-bom')).toBe(true);
    expect(shown('right-inspector')).toBe(true);
    goToStep(4);
    expect(ui.currentViewport).toBe('balanceo');
    expect(shown('lib-panel-revisar') && shown('vp-btn-unifilar') && !shown('vp-btn-bom')).toBe(true);
    expect(shown('right-inspector')).toBe(false); // las tablas usan el ancho
    goToStep(5);
    expect(ui.currentViewport).toBe('bom');
    expect(shown('view-tabs')).toBe(false);
    // abrir una vista desde otro lado (p. ej. un proyecto que abre en el balanceo) mueve el paso
    switchViewportMode('balanceo');
    expect(currentStep()).toBe(4);
    switchViewportMode('2d');
    expect(currentStep()).toBe(4);
    goToStep(1);
    expect(ui.currentViewport).toBe('2d');
    expect(shown('right-inspector')).toBe(false);
    expect(errors).toEqual([]);
  });

  it('no incluye herramientas de análisis de circuitos ni osciloscopio en la interfaz de campo', () => {
    expect(document.getElementById('sim-toolbar')).toBeNull();
    expect(document.getElementById('sim-meter-card')).toBeNull();
    expect(document.getElementById('oscilloscope-canvas')).toBeNull();
  });

  it('catálogo: grupos con íconos y buscador sin tildes', () => {
    const tiles = () => document.querySelectorAll('#full-catalog-list [data-action="selectCatalogForPlacement"]').length;
    filterCatalogCategory('power');
    expect(tiles()).toBe(5);
    searchCatalog('lampara'); // Lámpara general y Lámpara incandescente
    expect(tiles()).toBe(2);
    searchCatalog('secadora');
    expect(tiles()).toBe(1);
    filterCatalogCategory('lighting');
    expect((document.getElementById('catalog-search') as HTMLInputElement).value).toBe('');
    expect(tiles()).toBe(9);
  });

  it('el margen de cable cambia los metros y vuelve exacto', () => {
    loadCasa7x13Oficial6Cktos();
    const base = lastBom()!.totalWireMeters;
    setWireMarginPct(30);
    expect(lastBom()!.totalWireMeters).toBeGreaterThan(base);
    setWireMarginPct(15);
    expect(lastBom()!.totalWireMeters).toBe(base);
  });

  it('calibración en 2 clics, ruta sugerida y edición de conductores de un tramo', () => {
    loadCasa7x13PresetPlan();
    const cal = calibrateScaleFromTwoPoints({ x: 0, z: 0 }, { x: 3.5, z: 0 }, 7.0);
    expect(cal && cal.factor).toBeCloseTo(2.0, 2);
    loadCasa7x13PresetPlan();
    expect(suggestConduitRoutingForPlacedSymbols()).toBe(true);
    const segs = store.state.planConfig.conduitSegments as unknown as { id: string; totalWires: number }[];
    expect(segs.length).toBeGreaterThanOrEqual(10);
    const first = segs[0]!;
    const before = first.totalWires; // copia del valor: el tramo se modifica al ajustar
    selectConduitSegment(first.id);
    adjustSelectedSegmentWire('phases', 1);
    const updated = (store.state.planConfig.conduitSegments as unknown as { id: string; totalWires: number }[]).find((s) => s.id === first.id)!;
    expect(updated.totalWires).toBe(before + 1);
    adjustSelectedSegmentWire('reset', 0);
  });

  it('un tramo trazado a mano suma cable al presupuesto', () => {
    const before = lastBom()!.totalWireMeters;
    (store.state.planConfig.conduitSegments as unknown[]).push({
      id: 'MAN-TEST', kind: 'manual', isManual: true, fromId: 'SEP', toId: 'J-1', fromLabel: 'S.E.P.', toLabel: 'J-1',
      x1: 0, z1: 0, x2: 10, z2: 0, length2D: 10, dropsM: 2, phases: 2, returns: 0, travelers: 0, neutrals: 1, grounds: 1, awg: '12', conduitTrade: '3/4"',
    });
    refreshAllCalculations();
    expect(lastBom()!.totalWireMeters).toBeGreaterThan(before);
  });

  it('los datos de tu empresa y tus tarifas se guardan desde el panel de presupuesto', () => {
    const company = document.querySelector<HTMLInputElement>('#quote-panel [data-q="companyName"]')!;
    const labor = document.querySelector<HTMLInputElement>('#quote-panel [data-q="laborOutlet"]')!;
    company.value = 'Instalaciones de Prueba';
    company.dispatchEvent(new Event('input', { bubbles: true }));
    labor.value = '14.5';
    labor.dispatchEvent(new Event('input', { bubbles: true }));
    const q = store.state.planConfig.quote as { companyName?: string; laborOutlet?: number };
    expect(q.companyName).toBe('Instalaciones de Prueba');
    expect(q.laborOutlet).toBe(14.5);
    // Quedan como valores de arranque para los proyectos nuevos (src/state/settings.ts)
    expect(userSettings.quoteDefaults()).toMatchObject({ companyName: 'Instalaciones de Prueba', laborOutlet: 14.5 });
  });

  it('la cotización al cliente tiene número y no muestra códigos ni costos de ferretería', () => {
    const html = printClientQuote()!;
    expect(html).toContain('COTIZACIÓN');
    expect(html).toMatch(/COT-\d{4}-\d{4}/);
    expect(html).not.toContain('520377');
    expect(errors).toEqual([]);
  });
});

describe('proyectos y copiloto IA', () => {
  it('ya no existe el análisis de circuitos (Boylestad) ni sus proyectos de ejemplo', () => {
    expect(document.getElementById('viewport-circuits')).toBeNull();
    expect(document.getElementById('vp-btn-circuits')).toBeNull();
    expect(projectList().some((p) => p.category === 'circuits' || p.viewportTarget === 'circuits')).toBe(false);
    expect(projectList().length).toBe(7);
  });

  it('duplicar un ejemplo crea una copia que abre ese ejemplo y sigue guardándose como la copia', async () => {
    await openProject('plan_casa_7x13_ia');
    expect(activeProjectId()).toBe('plan_casa_7x13_ia');
    await duplicateWorkedProject('plan_casa_7x13_ia');
    const copy = projectList()[0]!;
    expect(copy.name).toContain('(Copia de Ensayo)');
    expect(copy.isDefault).toBe(false);
    // Sin IndexedDB no hay trabajo guardado que copiar: la copia recuerda de qué ejemplo sale
    expect(copy.presetTarget).toBe('2d_casa7x13');
    await openProject(copy.id);
    expect(activeProjectId()).toBe(copy.id);
    expect(store.state.circuits.length).toBe(10);
    expect(findProject(copy.id)!.presetTarget).toBeUndefined();
  });

  it('un proyecto nuevo de 10 × 7.5 m acota la construcción en 10 × 7.5 m (antes quedaba la cota del plano anterior)', async () => {
    await openProject('plan_residencia_16x9');
    (document.getElementById('pm-new-name') as HTMLInputElement).value = 'Casa nueva';
    (document.getElementById('pm-new-w') as HTMLInputElement).value = '10';
    (document.getElementById('pm-new-h') as HTMLInputElement).value = '7.5';
    document.querySelector('[data-action="saveNewWorkedProject"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 50));
    const p = store.state.planConfig as { widthM: number; heightM: number; realHouseWidthM?: number; realHouseLengthM?: number; bboxPct?: unknown };
    expect([p.widthM, p.heightM, p.realHouseWidthM, p.realHouseLengthM]).toEqual([10, 7.5, 10, 7.5]);
    expect(p.bboxPct).toBeUndefined();
    expect(store.state.circuits).toEqual([]);
    expect(projectList()[0]!.name).toBe('Casa nueva');
  });

  it('el escáner con IA sin clave avisa y deja el plano como estaba (antes lo cambiaba por el ejemplo)', async () => {
    loadCasa7x13Oficial6Cktos();
    const before = JSON.stringify(store.state.circuits);
    blueprintImage().src = 'data:image/png;base64,UExBTk9fUFJPUElP';
    await scanBlueprintWithGeminiAI();
    expect(JSON.stringify(store.state.circuits)).toBe(before);
    expect(document.getElementById('modal-gemini-settings')!.classList.contains('hidden')).toBe(false);
    expect(document.getElementById('modal-gemini-progress')!.classList.contains('hidden')).toBe(true);
    document.getElementById('modal-gemini-settings')!.classList.add('hidden');
  });

  it('la imagen de ejemplo Casa 7×13 se reconoce sin consultar a la IA', async () => {
    loadCasa7x13Oficial6Cktos();
    blueprintImage().src = 'data:image/png;base64,Q0FTQTd4MTM=';
    await scanBlueprintWithGeminiAI();
    expect(store.state.circuits.length).toBe(10);
    expect(store.state.junctionNodes.length).toBe(9);
    expect(activeProjectId()).toBe('plan_casa_7x13_ia');
  }, 10_000);
});

describe('documentos para la obra', () => {
  it('directorio del tablero de la Casa 7×13: 10 circuitos, reservas y NEC 408.4', () => {
    loadCasa7x13PresetPlan();
    const html = printCircuitDirectory();
    expect(html).toContain('DIRECTORIO DE CIRCUITOS');
    expect(html).toContain('NEC 408.4');
    expect(html).toContain('10 circuitos');
    // 8 circuitos de 1 polo + 2 de 2 polos = 12 polos → amplía a TLM1612C dejando 4 espacios de reserva (+33%)
    expect(html).toContain('4 espacios de reserva');
    expect(html).toContain('↑ C-9 — polo 2 de 2');
    expect(html).toMatch(/2P × \d+ A/); // estufa y secadora en 240 V
    expect(html).toContain('J-8, J-9, J-7, J-5 • 4 salida(s) • cable #10/#14');
    expect(errors).toEqual([]);
  });

  it('el cuadro de 6 circuitos deja 4 espacios de reserva marcados como tales', () => {
    loadCasa7x13Oficial6Cktos();
    const html = printCircuitDirectory();
    expect(html).toContain('6 circuitos • 4 espacios de reserva');
    expect(html.match(/Reserva \(espacio libre\)/g)).toHaveLength(4);
    loadCasa7x13PresetPlan();
  });

  it('hoja de obra: una ficha por cada caja de registro con tuberías, empalmes y lista de chequeo', () => {
    const html = printBoxWorkSheets()!;
    expect(html).toContain('HOJA DE OBRA POR CAJA DE REGISTRO');
    expect(html.match(/<div class="box">/g)).toHaveLength(9);
    for (const id of ['J-1', 'J-5', 'J-9']) expect(html).toContain(`Caja ${id} — `);
    expect(html).toContain('Llega de');
    expect(html).toContain('Conectores para esta caja');
    expect(html).toContain('Tapa colocada');
    expect(errors).toEqual([]);
  });

  it('sin cajas de registro avisa en vez de imprimir una hoja vacía', () => {
    const nodes = store.state.junctionNodes;
    store.state.junctionNodes = [];
    expect(printBoxWorkSheets()).toBeNull();
    expect(document.getElementById('toast-text')!.textContent).toContain('no tiene cajas de registro');
    store.state.junctionNodes = nodes;
  });
});

describe('cada control de la pantalla responde sin errores', () => {
  /** Las acciones del copiloto IA necesitan internet y una clave: se prueban aparte, a mano. */
  const SKIP = /Gemini/;

  const sig = (el: HTMLElement, attr: string) => `${el.dataset[attr]}|${el.dataset.arg ?? ''}|${el.dataset.delta ?? ''}|${el.dataset.store ?? ''}`;
  const live = (attr: string) => [...document.querySelectorAll<HTMLElement>(`[data-${attr}]`)];

  it('todos los botones (data-action)', () => {
    loadCasa7x13Oficial6Cktos();
    const done = new Set<string>();
    let clicked = 0;
    // La pantalla cambia al hacer clic (listas nuevas, otro proyecto): se busca de nuevo cada vez
    for (let guard = 0; guard < 2000; guard++) {
      const el = live('action').find((e) => !done.has(sig(e, 'action')) && !SKIP.test(e.dataset.action!));
      if (!el) break;
      done.add(sig(el, 'action'));
      el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      clicked++;
    }
    expect(clicked).toBeGreaterThan(150);
    expect(errors).toEqual([]);
  }, 120_000);

  it('todos los selectores y campos (data-change / data-input)', () => {
    let fired = 0;
    for (const attr of ['change', 'input'] as const) {
      for (const el of live(attr)) {
        if (SKIP.test(el.dataset[attr]!) || !el.isConnected) continue;
        if (el instanceof HTMLSelectElement) {
          if (el.options.length > 1) el.selectedIndex = (el.selectedIndex + 1) % el.options.length;
        } else if (el instanceof HTMLInputElement) {
          if (el.type === 'checkbox') el.checked = !el.checked;
          else if (el.type !== 'file') el.value = el.type === 'number' || el.type === 'range' ? '20' : 'prueba';
        }
        el.dispatchEvent(new Event(attr, { bubbles: true }));
        fired++;
      }
    }
    expect(fired).toBeGreaterThan(25);
    expect(errors).toEqual([]);
  }, 60_000);
});
