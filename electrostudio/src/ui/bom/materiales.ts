/**
 * Lista de materiales (BOM) con precios Freund / Vidrí: cálculo, tablas por categoría, precios
 * propios, cantidades editadas, materiales agregados, exportar a CSV e imprimir.
 * Antes: src/legacy/10 (sección 10.B) y src/legacy/12 (setHardwareStoreView).
 *
 * El cómputo completo vive en src/core/bom/bom.ts → computeBom() (con pruebas de paridad).
 * Aquí solo se reúnen los datos del plano y se pinta el resultado.
 */
import { computeBom, type BomItem, type BomResult, type BomSegment } from '../../core/bom/bom.ts';
import type { StoreView } from '../../core/bom/catalog.ts';
import { priceBook } from '../../state/prices.ts';
import { demandPct, selectedPanelKey } from '../balanceo.ts';
import { buildCsv, byId, downloadFile, escHtml, openPrintWindow, printButtonHtml, setHtml, setText } from '../dom.ts';
import type { ActionMap } from '../events.ts';
import { activeNetworkRules, ambientFactor75, designContext } from '../nec.ts';
import { renderQuoteSummary } from '../presupuesto.ts';
import { plan, project } from '../state.ts';
import { showToast } from '../toast.ts';
import {
  copySkuToClipboard,
  getFreundProductUrl,
  getVidriProductUrl,
  HARDWARE_STORE_CATALOG,
  realisticBomItemSvg,
} from './ferreterias.ts';

let bom: BomResult | null = null;
let searchFilter = '';

/** Último BOM calculado (null hasta el primer cálculo). */
export function lastBom(): BomResult | null {
  return bom;
}

const STORE_LABEL: Record<StoreView, string> = { freund: 'Ferretería Freund', vidri: 'Vidrí El Salvador', compare: 'Comparativa Directa' };

export function calculateDetailedBOM(): BomResult {
  const s = project();
  const p = plan();
  bom = computeBom({
    circuits: s.circuits,
    nodes: s.junctionNodes,
    switchLoops: s.switchControlLoops,
    conduitSegments: (p.conduitSegments || []) as unknown as BomSegment[],
    segmentOverrides: p.segmentWireOverrides || {},
    networkRules: activeNetworkRules(),
    wireMarginPct: p.wireMarginPct,
    branchContext: designContext(),
    panelKey: selectedPanelKey(),
    hasMainBreaker: !!s.panelBoard.hasMainBreaker,
    mainBreakerAmpsOverride: s.panelBoard.mainBreakerAmps ?? null,
    demandPct: demandPct(),
    feederAmbientFactor75: ambientFactor75(),
    serviceLengthM: p.quote?.serviceLengthM,
    storeView: s.currentHardwareStoreView,
    qtyOverrides: s.bomQtyOverrides,
    priceOverrides: priceBook.all(),
    customItems: s.bomCustomItems,
  });
  renderBomSummary(bom);
  renderAllBOMTablesAndTotals();
  renderQuoteSummary();
  return bom;
}

function renderBomSummary(d: BomResult): void {
  const view = project().currentHardwareStoreView;
  setText('bom-total-points', d.totalPoints);
  setText('bom-total-boxes', `${d.totalBoxes} u`);
  setText('bom-total-wire-m', `${Math.ceil(d.totalWireMeters)} m`);
  setText('bom-total-conduit-m', `${Math.ceil(d.totalConduitMeters)} m`);
  setText('bom-total-cost', `$${d.grandTotal.toFixed(2)}`);
  setText('bom-total-store-lbl', view === 'freund' ? 'Ferretería Freund (USD)' : view === 'vidri' ? 'Vidrí El Salvador (USD)' : 'Compra Mixta Óptima (USD)');
  if (!byId('bom-store-comparison-banner')) return;
  const saving = Math.max(d.totalFreund, d.totalVidri) - d.totalMix;
  const card = (key: StoreView, bg: string, border: string, title: string, sub: string, total: number, color: string) => `
    <div class="${bg} border ${view === key ? border : 'border-slate-800'} rounded-xl p-2.5 flex justify-between items-center cursor-pointer" data-action="setHardwareStoreView" data-arg="${key}">
        <div><div class="text-[10px] ${color} font-bold uppercase">${title}</div>${sub}</div>
        <div class="text-base font-black ${color} mono">$${total.toFixed(2)}</div>
    </div>`;
  setHtml(
    'bom-store-comparison-banner',
    card('freund', 'bg-blue-950/40', 'border-blue-500', '🏪 100% Ferretería Freund', '<div class="text-xs text-slate-400">SKUs numéricos directos verificados</div>', d.totalFreund, 'text-blue-300') +
      card('vidri', 'bg-teal-950/40', 'border-teal-500', '🏪 100% Vidrí El Salvador', '<div class="text-xs text-slate-400">SKUs numéricos directos verificados</div>', d.totalVidri, 'text-teal-300') +
      card('compare', 'bg-emerald-950/40', 'border-emerald-500', '⚖️ Compra Mixta Óptima', `<div class="text-xs text-emerald-400 font-bold">Ahorro máx: $${saving.toFixed(2)}</div>`, d.totalMix, 'text-emerald-300'),
  );
}

const TABLE_IDS = ['boxes', 'devices', 'wires', 'conduits', 'panels', 'consumables'] as const;

export function renderAllBOMTablesAndTotals(): void {
  if (!bom) return;
  bom.categories.forEach((cat, idx) => {
    const key = TABLE_IDS[idx];
    if (!key) return;
    renderBomTableRows(`bom-table-${key}`, cat.items);
    setText(`bom-subtotal-${key}`, `$${cat.subtotal.toFixed(2)}`);
  });
  renderRealisticMaterialsGallery(bom);
}

/** Galería visual realista de todo lo que se va a comprar en obra (filtrada con el buscador del BOM). */
function renderRealisticMaterialsGallery(d: BomResult): void {
  if (!byId('bom-realistic-gallery')) return;
  const q = searchFilter;
  const allItems = d.categories
    .flatMap((c) => c.items)
    .filter((it) => it.qty > 0 && (!q || `${it.item} ${it.desc} ${it.brand} ${it.skuF} ${it.skuV}`.toLowerCase().includes(q)));
  setText('bom-gallery-count', `${allItems.length} artículo${allItems.length === 1 ? '' : 's'}`);

  const cards = allItems
    .map((it) => {
      const svg = realisticBomItemSvg(it, 'w-14 h-14');
      const skuBadge = it.skuF && it.skuF !== '—' ? `F:${it.skuF}` : it.skuV && it.skuV !== '—' ? `V:${it.skuV}` : it.item;
      return `
      <div class="bg-slate-950/90 hover:bg-slate-900 border border-slate-800 hover:border-sky-500/50 rounded-xl p-2.5 flex items-center gap-2.5 transition shadow-sm">
        <div class="w-16 h-16 rounded-xl bg-gradient-to-br from-slate-800/90 to-slate-950 border border-slate-700/90 flex items-center justify-center shrink-0 p-1 shadow-inner">
          ${svg}
        </div>
        <div class="min-w-0 flex-1 space-y-0.5">
          <div class="flex items-center justify-between gap-1">
            <span class="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-black mono text-[10px] shrink-0">${it.qty} ${escHtml(it.unit)}</span>
            <span class="mono text-[10px] font-black text-emerald-400 shrink-0">$${(it.qty * it.pu).toFixed(2)}</span>
          </div>
          <div class="text-[11px] font-bold text-white leading-tight line-clamp-2" title="${escHtml(it.desc)}">${escHtml(it.desc)}</div>
          <div class="flex items-center justify-between text-[9px] text-slate-400 mono pt-0.5">
            <span class="truncate text-sky-300">${escHtml(it.brand)}</span>
            <span class="shrink-0 text-slate-400">${escHtml(skuBadge)}</span>
          </div>
        </div>
      </div>`;
    })
    .join('');

  setHtml(
    'bom-realistic-gallery',
    cards || '<div class="col-span-full text-xs text-slate-500 italic py-3 text-center">No hay materiales que coincidan con la búsqueda.</div>',
  );
}

function priceCells(it: BomItem, view: StoreView): string {
  if (view === 'compare') {
    const subF = it.qty * it.puF;
    const subV = it.qty * it.puV;
    const diff = subF - subV;
    const winner = diff > 0.009 ? `Vidrí (-$${diff.toFixed(2)})` : diff < -0.009 ? `Freund (-$${Math.abs(diff).toFixed(2)})` : 'Igual';
    return `
      <td class="py-2 px-2 text-right text-slate-300">
          <div><span class="text-[9px] text-blue-400">Freund:</span> $${it.puF.toFixed(2)}</div>
          <div><span class="text-[9px] text-teal-400">Vidrí:</span> $${it.puV.toFixed(2)}</div>
      </td>
      <td class="py-2 px-2 text-right font-bold">
          <div class="text-emerald-400">$${Math.min(subF, subV).toFixed(2)}</div>
          <div class="text-[9px] ${diff >= 0 ? 'text-teal-300' : 'text-blue-300'}">${winner}</div>
      </td>`;
  }
  // Precio editable: lo que escribas queda en tu lista de precios (vale para todos tus proyectos)
  const store = view === 'vidri' ? 'vidri' : 'freund';
  const storeName = store === 'vidri' ? 'Vidrí' : 'Freund';
  const key = escHtml(it.priceKey);
  const tag = it.userPrice
    ? `<button type="button" data-action="resetBOMPrice" data-arg="${key}" data-store="${store}" class="block ml-auto text-[9px] text-emerald-300 hover:text-white" title="Volver al precio del catálogo">✎ precio propio ↺</button>`
    : it.refPrice
      ? '<span class="block text-[9px] text-amber-400">precio ref.</span>'
      : '';
  const border = it.userPrice ? 'border-emerald-500 text-emerald-300' : it.refPrice ? 'border-amber-600/60 text-amber-200' : 'border-slate-700 text-slate-200';
  return `
    <td class="py-2 px-2 text-right text-slate-300">
        <span class="text-slate-500">$</span><input type="number" min="0" step="0.01" value="${it.pu.toFixed(2)}" data-change="updateBOMPrice" data-arg="${key}" data-store="${store}" title="Escribe tu precio de ${storeName}" class="w-16 bg-slate-900 border ${border} rounded px-1 py-0.5 text-right mono text-[11px]">
        ${tag}
    </td>
    <td class="py-2 px-3 text-right font-bold text-emerald-400">$${(it.qty * it.pu).toFixed(2)}</td>`;
}

function renderBomTableRows(tableId: string, items: readonly BomItem[]): void {
  if (!byId(tableId)) return;
  const view = project().currentHardwareStoreView;
  const q = searchFilter;
  const rows = items
    .filter((it) => !q || `${it.item} ${it.desc} ${it.brand} ${it.skuF} ${it.skuV}`.toLowerCase().includes(q))
    .map((it) => {
      const hw = HARDWARE_STORE_CATALOG[it.skuKey];
      const thumb = realisticBomItemSvg(it, 'w-10 h-10');
      const brand = it.brand || (hw ? hw.brand : 'Genérico');
      const urlF = escHtml(getFreundProductUrl(it.skuF));
      const urlV = escHtml(getVidriProductUrl(it.skuV));
      const skuF = escHtml(it.skuF);
      const skuV = escHtml(it.skuV);
      const activeIsVidri = view === 'vidri';
      return `
        <tr class="hover:bg-slate-900/80 transition border-b border-slate-800/60">
            <td class="py-2 px-2.5 text-center shrink-0">
                <div class="w-12 h-12 rounded-xl bg-gradient-to-br from-slate-800/90 to-slate-950 border border-slate-700 flex items-center justify-center p-1 mx-auto shadow-inner">${thumb}</div>
            </td>
            <td class="py-2 px-2 font-bold text-sky-400">${escHtml(it.item)}</td>
            <td class="py-2 px-2 text-white font-sans">
                <div class="font-bold text-slate-200 text-xs">${escHtml(it.desc)}</div>
                <div class="text-[10px] text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span class="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 font-bold">${escHtml(brand)}</span>
                    <a href="${urlF}" target="_blank" rel="noopener" class="px-1.5 py-0.5 rounded bg-blue-950/70 hover:bg-blue-800 border border-blue-600/50 text-blue-200 mono font-bold" title="Abrir en Ferretería Freund">Freund: ${skuF} ↗</a>
                    <button type="button" data-action="copySkuToClipboard" data-arg="${skuF}" data-store="Freund" class="px-1 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[9px] text-slate-300" title="Copiar código Freund">📋</button>
                    <a href="${urlV}" target="_blank" rel="noopener" class="px-1.5 py-0.5 rounded bg-teal-950/70 hover:bg-teal-800 border border-teal-600/50 text-teal-200 mono font-bold" title="Abrir en Vidrí El Salvador">Vidrí: ${skuV} ↗</a>
                    <button type="button" data-action="copySkuToClipboard" data-arg="${skuV}" data-store="Vidrí" class="px-1 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[9px] text-slate-300" title="Copiar código Vidrí">📋</button>
                    <a href="${activeIsVidri ? urlV : urlF}" target="_blank" rel="noopener" class="hidden sm:inline text-[9px] text-slate-500">(${activeIsVidri ? 'Vidrí' : 'Freund'} #${activeIsVidri ? skuV : skuF})</a>
                </div>
            </td>
            <td class="py-2 px-2 text-center text-slate-400">${escHtml(it.unit)}</td>
            <td class="py-2 px-2 text-center">
                <input type="number" min="0" step="1" value="${it.qty}" data-change="updateBOMQtyOverride" data-arg="${escHtml(it.id)}" class="w-14 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-center font-bold text-amber-300 mono text-[11px] focus:outline-none focus:border-blue-500">
            </td>
            ${priceCells(it, view)}
        </tr>`;
    })
    .join('');
  setHtml(tableId, rows || '<tr><td colspan="7" class="py-3 text-center text-slate-500 italic">Sin artículos que coincidan con el filtro</td></tr>');
}

// ------------------------------------------------------------------ edición
export function filterBOMRows(value: string): void {
  searchFilter = String(value || '').trim().toLowerCase();
  renderAllBOMTablesAndTotals();
}

export function updateBOMQtyOverride(itemId: string, value: string | number): void {
  project().bomQtyOverrides[itemId] = Math.max(0, Math.round((parseFloat(String(value)) || 0) * 100) / 100);
  calculateDetailedBOM();
}

/** Precio propio (vacío = volver al del catálogo). Vale para todos los proyectos (src/state/prices.ts). */
export function updateBOMPrice(priceKey: string, store: 'freund' | 'vidri', value: string): void {
  const v = String(value).trim() === '' ? null : parseFloat(value);
  priceBook.set(priceKey, store, v);
  calculateDetailedBOM();
  showToast(v == null ? '↺ Precio del catálogo restaurado' : `💲 Precio propio guardado (${store === 'vidri' ? 'Vidrí' : 'Freund'}): $${v.toFixed(2)}`);
}

export function exportPriceList(): void {
  const n = priceBook.count();
  if (!n) {
    showToast('ℹ️ Aún no tienes precios propios: escribe tus precios en la tabla de materiales');
    return;
  }
  downloadFile('mis-precios.electrostudio.json', priceBook.exportJson(), 'application/json');
  showToast(`📤 Lista de ${n} precio(s) propio(s) exportada`);
}

export function importPriceList(input: HTMLInputElement): void {
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const r = priceBook.importJson(String(reader.result));
    if (!r.ok) {
      showToast('⚠️ ' + r.error);
      return;
    }
    calculateDetailedBOM();
    showToast(`📥 Lista de precios importada: ${r.count} precio(s) propio(s)`);
  };
  reader.readAsText(file);
}

export function resetBOMPrices(): void {
  const n = priceBook.count();
  if (!n) {
    showToast('ℹ️ No tienes precios propios: todos son los del catálogo');
    return;
  }
  if (!confirm(`¿Volver a los precios del catálogo? Se borrarán tus ${n} precio(s) propio(s) en todos los proyectos.`)) return;
  priceBook.reset();
  calculateDetailedBOM();
  showToast('↺ Precios del catálogo restaurados');
}

export function resetBOMQtyOverrides(): void {
  project().bomQtyOverrides = {};
  searchFilter = '';
  const search = byId<HTMLInputElement>('bom-search-input');
  if (search) search.value = '';
  calculateDetailedBOM();
  showToast('↺ Cantidades restauradas al cálculo automático del plano');
}

/** Agregar un material que el plano no calcula (luminaria especial, breakers extra…). */
export function addCustomBOMItemPrompt(): void {
  const desc = prompt('Descripción del material adicional:', 'Luminaria adicional / Breakers');
  if (!desc) return;
  const qty = parseFloat(prompt('Cantidad:', '1') ?? '') || 1;
  const puF = parseFloat(prompt('Precio Unitario Freund (USD):', '5.00') ?? '') || 5.0;
  const puV = parseFloat(prompt('Precio Unitario Vidrí (USD):', puF.toFixed(2)) ?? '') || puF;
  const skuF = prompt('Código numérico Freund (opcional):', '000000') || '000000';
  const skuV = prompt('Código numérico Vidrí (opcional):', '000000') || '000000';
  const items = project().bomCustomItems;
  items.push({ id: `custom_${Date.now()}`, skuKey: 'toma_120', item: `6.${5 + items.length}`, desc, brand: 'Agregado Manual', skuF, skuV, unit: 'Pza', qty, puF, puV });
  calculateDetailedBOM();
  showToast(`➕ Agregado al BOM: ${desc}`);
}

export function setHardwareStoreView(view: StoreView): void {
  project().currentHardwareStoreView = view;
  syncStoreButtons();
  calculateDetailedBOM();
  showToast(`🏪 Precios y SKUs reales actualizados: ${STORE_LABEL[view]}`);
}

/** Botones Freund / Vidrí / Comparar según la ferretería del proyecto. */
export function syncStoreButtons(): void {
  const view = project().currentHardwareStoreView;
  for (const k of ['freund', 'vidri', 'compare'] as const) {
    const btn = byId(`btn-store-${k}`);
    if (btn) btn.className = 'px-2.5 py-1 rounded-lg text-xs font-bold transition ' + (k === view ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white');
  }
}

// ------------------------------------------------------------------ exportar
export function exportBOMToCSV(): string | null {
  const d = bom ?? calculateDetailedBOM();
  const rows: unknown[][] = [
    ['COTIZACION OFICIAL DE MATERIALES ELECTRICOS (FREUND VS VIDRI)', `Tienda Activa: ${project().currentHardwareStoreView.toUpperCase()}`],
    ['CATEGORIA', 'ITEM', 'DESCRIPCION', 'MARCA', 'UNIDAD', 'CANTIDAD', 'SKU FREUND', 'P.U. FREUND (USD)', 'SUBTOTAL FREUND', 'SKU VIDRI', 'P.U. VIDRI (USD)', 'SUBTOTAL VIDRI'],
  ];
  let sumF = 0;
  let sumV = 0;
  for (const cat of d.categories) {
    for (const it of cat.items) {
      const sF = it.qty * it.puF;
      const sV = it.qty * it.puV;
      sumF += sF;
      sumV += sV;
      rows.push([cat.name, it.item, it.desc, it.brand, it.unit, it.qty, it.skuF, it.puF.toFixed(2), sF.toFixed(2), it.skuV, it.puV.toFixed(2), sV.toFixed(2)]);
    }
  }
  rows.push(['TOTAL GENERAL', '', '', '', '', '', 'FREUND', '', sumF.toFixed(2), 'VIDRI', '', sumV.toFixed(2)]);
  const csv = buildCsv(rows);
  downloadFile('Cotizacion_Materiales_Freund_Vidri.csv', csv, 'text/csv;charset=utf-8;');
  showToast('📥 Lista de materiales Freund vs Vidrí exportada a Excel (.CSV)');
  return csv;
}

/** Lista de materiales para comprar (uso interno: con códigos y precios de ferretería). */
export function printBOMReport(): string {
  const d = bom ?? calculateDetailedBOM();
  const view = project().currentHardwareStoreView.toUpperCase();
  const rowsHtml = d.categories
    .map(
      (cat) => `
      <tr><th colspan="8" style="background:#1e293b;color:#fff;text-align:left;padding:5px">${escHtml(cat.name)}</th></tr>
      ${cat.items
        .map(
          (it) => `
        <tr>
            <td>${escHtml(it.item)}</td><td>${escHtml(it.desc)}</td><td>${escHtml(it.brand)}</td><td>${escHtml(it.unit)}</td>
            <td style="text-align:center"><b>${it.qty}</b></td>
            <td style="font-family:monospace">${escHtml(it.skuF)} ($${it.puF.toFixed(2)})</td>
            <td style="font-family:monospace">${escHtml(it.skuV)} ($${it.puV.toFixed(2)})</td>
            <td style="text-align:right"><b>$${(it.qty * it.pu).toFixed(2)}</b></td>
        </tr>`,
        )
        .join('')}`,
    )
    .join('');
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Cotización Eléctrica Freund vs Vidrí</title>
    <style>body{font-family:Arial,sans-serif;padding:18px;color:#0f172a} table{width:100%;border-collapse:collapse;font-size:11px} th,td{border:1px solid #cbd5e1;padding:4px 6px} @media print{.no-print{display:none}}</style>
    </head><body>${printButtonHtml('🖨️ Imprimir / Guardar PDF')}
    <h2>Lista Oficial de Materiales Eléctricos (Códigos Verificados Freund vs Vidrí)</h2>
    <p>Tienda seleccionada: <b>${view}</b> | Total Activo: <b>$${d.grandTotal.toFixed(2)}</b> | Total Freund: <b>$${d.totalFreund.toFixed(2)}</b> | Total Vidrí: <b>$${d.totalVidri.toFixed(2)}</b></p>
    <table><thead><tr style="background:#0f172a;color:#fff"><th>Ítem</th><th>Descripción</th><th>Marca</th><th>Und</th><th>Cant</th><th>Freund SKU (P.U.)</th><th>Vidrí SKU (P.U.)</th><th>Subtotal</th></tr></thead>
    <tbody>${rowsHtml}</tbody></table></body></html>`;
  openPrintWindow(html);
  showToast('🖨️ Cotización lista para Imprimir / Guardar PDF');
  return html;
}

export const materialesActions = {
  filterBOMRows: ({ value }) => filterBOMRows(value),
  updateBOMQtyOverride: ({ arg, value }) => updateBOMQtyOverride(arg, value),
  updateBOMPrice: ({ arg, el, value }) => updateBOMPrice(arg, el.dataset.store === 'vidri' ? 'vidri' : 'freund', value),
  resetBOMPrice: ({ arg, el }) => updateBOMPrice(arg, el.dataset.store === 'vidri' ? 'vidri' : 'freund', ''),
  exportPriceList: () => exportPriceList(),
  importPriceList: ({ el }) => importPriceList(el as HTMLInputElement),
  resetBOMPrices: () => resetBOMPrices(),
  resetBOMQtyOverrides: () => resetBOMQtyOverrides(),
  addCustomBOMItemPrompt: () => addCustomBOMItemPrompt(),
  setHardwareStoreView: ({ arg }) => setHardwareStoreView(arg as StoreView),
  copySkuToClipboard: ({ arg, el }) => copySkuToClipboard(arg, el.dataset.store ?? ''),
  exportBOMToCSV: () => exportBOMToCSV(),
  printBOMReport: () => printBOMReport(),
} satisfies ActionMap;
