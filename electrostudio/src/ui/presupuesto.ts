/**
 * Presupuesto al cliente: panel de mano de obra, imprevistos, utilidad e IVA, y la cotización
 * imprimible (PDF) con su número correlativo. Antes: src/legacy/18 (parte del presupuesto).
 *
 * Las fórmulas viven en src/core/budget/quote.ts (con pruebas en tests/quote.test.ts).
 */
import type { BomResult } from '../core/bom/bom.ts';
import { computeQuote, QUOTE_DEFAULTS, type QuoteResult, type QuoteSettings } from '../core/budget/quote.ts';
import { PANEL_SPECS } from '../core/nec/tables.ts';
import { userSettings } from '../state/settings.ts';
import { lastBom, calculateDetailedBOM } from './bom/materiales.ts';
import { byId, escHtml, money, openPrintWindow, printButtonHtml, setHtml, setText } from './dom.ts';
import type { ActionMap } from './events.ts';
import { activeProjectName } from './proyectos/lista.ts';
import { plan, project } from './state.ts';
import { showToast } from './toast.ts';

type Quote = QuoteSettings & { number?: string };

/** Datos de la cotización del proyecto: catálogo < tus valores de siempre < lo guardado en este proyecto. */
export function getQuote(): Quote {
  const p = plan();
  p.quote = { ...QUOTE_DEFAULTS, ...userSettings.quoteDefaults(), ...(p.quote || {}) };
  return p.quote as Quote;
}

interface QuoteView extends QuoteResult {
  q: Quote;
  d: BomResult;
}

function computeQuoteView(): QuoteView | null {
  const d = lastBom();
  if (!d) return null;
  const q = getQuote();
  return { q, d, ...computeQuote(d.grandTotal, d.counts, q) };
}

const STORE_NAME = { freund: 'Freund', vidri: 'Vidrí', compare: 'compra mixta' } as const;

export function renderQuoteSummary(): void {
  const r = computeQuoteView();
  if (!r || !byId('quote-summary')) return;
  const n = r.d.counts;
  setText('q-cnt-lights', n.lights || 0);
  setText('q-cnt-outlets', n.outlets || 0);
  setText('q-cnt-switches', n.switches || 0);
  setText('q-cnt-p240', n.p240 || 0);
  const row = (lbl: string, v: number, cls = 'text-slate-200') =>
    `<div class="flex justify-between"><span class="text-slate-400">${lbl}</span><span class="${cls}">${money(v)}</span></div>`;
  setHtml(
    'quote-summary',
    row(`Materiales (${STORE_NAME[project().currentHardwareStoreView]})`, r.materials) +
      row('Mano de obra', r.labor) +
      row(`Imprevistos ${r.q.contingencyPct || 0}%`, r.contingency) +
      row(`Utilidad ${r.q.profitPct || 0}%`, r.profit) +
      (r.q.ivaOn ? row('IVA 13%', r.iva) : '') +
      `<div class="flex justify-between pt-1 mt-1 border-t border-slate-700 text-sm font-black"><span class="text-amber-300">TOTAL A COBRAR</span><span class="text-emerald-300">${money(r.total)}</span></div>`,
  );

  const notes: string[] = [];
  const f = r.d.feeder;
  if (r.d.panelUpgraded) {
    notes.push(`⚠️ Los circuitos ocupan <b>${r.d.spacesNeeded} espacios</b>: el tablero seleccionado no alcanza, se presupuestó <b>${escHtml(PANEL_SPECS[r.d.panelKey]?.name)}</b>.`);
  }
  const mainTxt = r.d.hasMainBreaker ? `breaker principal <b>${r.d.effectiveMainBreaker} A</b>` : 'tablero en <b>zapatas directas (sin dado Main)</b>';
  notes.push(`🔌 Acometida presupuestada: <b>#${escHtml(f.feederAwg)} AWG THHN</b> + tierra #${escHtml(f.gndAwg)}, ${escHtml(r.q.serviceLengthM)} m, ${mainTxt}.`);
  for (const t of r.d.warnings) notes.push('⚠️ ' + escHtml(t));
  if (r.d.refPriceItems > 0) {
    notes.push(
      `ℹ️ ${r.d.refPriceItems} artículo(s) con "precio ref." (sin código verificado): escribe tu precio en la tabla de materiales y queda guardado para todos tus proyectos.`,
    );
  }
  setHtml('quote-warnings', notes.map((t) => `<div class="text-slate-300">${t}</div>`).join(''));
}

/** Copia los datos de la cotización del proyecto a los campos del panel. */
export function syncQuoteInputs(): void {
  const q = getQuote() as unknown as Record<string, unknown>;
  document.querySelectorAll<HTMLInputElement>('#quote-panel [data-q]').forEach((el) => {
    const k = el.dataset.q ?? '';
    if (el.type === 'checkbox') el.checked = !!q[k];
    else el.value = String(q[k] ?? '');
  });
  renderQuoteSummary();
}

/** Un campo del panel cambió: se guarda en el proyecto y, si es tuyo (empresa, tarifas), se recuerda. */
export function setQuoteField(el: HTMLInputElement): void {
  const q = getQuote() as unknown as Record<string, unknown>;
  const k = el.dataset.q;
  if (!k) return;
  q[k] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? parseFloat(el.value) || 0 : el.value;
  userSettings.rememberQuoteField(k, q[k]);
  // El largo de la acometida cambia el cable del BOM; lo demás solo el resumen
  if (k === 'serviceLengthM') calculateDetailedBOM();
  else renderQuoteSummary();
}

/** Cotización formal para el cliente (sin códigos ni costos de ferretería), lista para imprimir o PDF. */
export function printClientQuote(): string | null {
  calculateDetailedBOM();
  const r = computeQuoteView();
  if (!r) return null;
  const { q, d } = r;
  const k = r.markup;
  const now = new Date();
  // Correlativo del año (COT-2026-0001…); el proyecto conserva su número al volver a imprimir
  if (!q.number) q.number = userSettings.nextQuoteNumber(now);
  const number = q.number;
  const n = d.counts;
  // Imprevistos y utilidad se reparten proporcionalmente en las partidas (práctica usual en cotizaciones)
  const laborRows = r.laborLines
    .map((l) => `<tr><td>${escHtml(l.desc)}</td><td class="c">${l.qty}</td><td class="r">${money(l.pu * k)}</td><td class="r">${money(l.qty * l.pu * k)}</td></tr>`)
    .join('');
  const matRows = d.categories
    .filter((c) => c.subtotal > 0)
    .map((c) => `<tr><td>${escHtml(c.name)}</td><td class="c">${c.items.length} art.</td><td></td><td class="r">${money(c.subtotal * k)}</td></tr>`)
    .join('');
  const annex = d.categories
    .map((c) => c.items.map((it) => `<tr><td>${escHtml(it.item)}</td><td>${escHtml(it.desc)}</td><td class="c">${escHtml(it.unit)}</td><td class="c">${it.qty}</td></tr>`).join(''))
    .join('');
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${number} — ${escHtml(q.clientName || 'Cotización')}</title>
<style>
 body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:28px;font-size:12px}
 h1{font-size:20px;margin:0} h2{font-size:13px;margin:18px 0 6px;color:#1e3a8a;border-bottom:2px solid #1e3a8a;padding-bottom:3px}
 .top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #f59e0b;padding-bottom:10px}
 .muted{color:#475569} table{width:100%;border-collapse:collapse} th,td{border:1px solid #cbd5e1;padding:5px 7px;vertical-align:top}
 th{background:#0f172a;color:#fff;text-align:left;font-size:11px} .c{text-align:center} .r{text-align:right;white-space:nowrap}
 .tot td{font-weight:bold} .grand td{background:#fef3c7;font-size:14px;font-weight:900}
 .box{border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;margin-top:8px}
 .annex{font-size:10px} .sign{display:flex;gap:40px;margin-top:50px} .sign div{flex:1;border-top:1px solid #0f172a;text-align:center;padding-top:4px}
 @media print{.no-print{display:none} body{margin:12mm}}
</style></head><body>
${printButtonHtml()}
<div class="top"><div><h1>${escHtml(q.companyName || 'Cotización de Instalación Eléctrica')}</h1><div class="muted">Instalaciones eléctricas residenciales y comerciales</div></div>
<div style="text-align:right"><div style="font-size:16px;font-weight:900">COTIZACIÓN</div><div>N.º <b>${number}</b></div><div>Fecha: ${now.toLocaleDateString('es-SV')}</div><div>Válida por ${escHtml(q.validityDays)} días</div></div></div>
<div class="box"><b>Cliente:</b> ${escHtml(q.clientName || '—')}<br><b>Obra:</b> ${escHtml(activeProjectName())}<br><b>Ubicación:</b> ${escHtml(q.address || '—')}<br>
<b>Alcance:</b> ${n.lights || 0} salidas de iluminación, ${n.outlets || 0} tomacorrientes, ${n.switches || 0} interruptores, ${n.p240 || 0} salidas 240V, ${n.circuits || 0} circuitos ramales, tablero ${escHtml(PANEL_SPECS[d.panelKey]?.name ?? '')} y acometida #${escHtml(d.feeder.feederAwg)} AWG.</div>
<h2>1. Mano de obra</h2>
<table><tr><th>Descripción</th><th class="c">Cant.</th><th class="r">P. unitario</th><th class="r">Subtotal</th></tr>${laborRows || '<tr><td colspan="4" class="c muted">Sin mano de obra</td></tr>'}
<tr class="tot"><td colspan="3" class="r">Total mano de obra</td><td class="r">${money(r.labor * k)}</td></tr></table>
<h2>2. Materiales eléctricos</h2>
<table><tr><th>Partida</th><th class="c">Detalle</th><th></th><th class="r">Subtotal</th></tr>${matRows}
<tr class="tot"><td colspan="3" class="r">Total materiales</td><td class="r">${money(r.materials * k)}</td></tr></table>
<h2>3. Resumen</h2>
<table><tr><td>Subtotal (mano de obra + materiales)</td><td class="r">${money(r.base)}</td></tr>
${q.ivaOn ? `<tr><td>IVA 13%</td><td class="r">${money(r.iva)}</td></tr>` : ''}
<tr class="grand"><td>TOTAL ${q.ivaOn ? '(IVA incluido)' : '(no incluye IVA)'}</td><td class="r">${money(r.total)}</td></tr></table>
<div class="box"><b>Condiciones:</b><br>• Forma de pago: ${escHtml(q.advancePct)}% de anticipo para compra de materiales y el saldo contra entrega.<br>
• Instalación conforme a NEC (NFPA 70): conductores THHN de cobre, protecciones termomagnéticas y GFCI en zonas húmedas.<br>
• No incluye obra civil (picado, resanes, pintura) ni trámites ante la distribuidora, salvo que se indique.<br>
• Precios sujetos a cambio después de la vigencia por variación de precios de materiales.</div>
<div class="sign"><div>${escHtml(q.companyName || 'Contratista')}</div><div>${escHtml(q.clientName || 'Cliente')} — Aceptación</div></div>
<h2 style="margin-top:30px">Anexo: lista de materiales (cantidades)</h2>
<table class="annex"><tr><th>Ítem</th><th>Descripción</th><th class="c">Und</th><th class="c">Cant.</th></tr>${annex}</table>
</body></html>`;
  const win = openPrintWindow(html, 'width=1000,height=800');
  showToast(win ? '🧾 Cotización generada: usa "Imprimir / Guardar como PDF"' : '⚠️ El navegador bloqueó la ventana emergente. Permite pop-ups para generar la cotización.');
  return html;
}

export const presupuestoActions = {
  setQuoteField: ({ el }) => setQuoteField(el as HTMLInputElement),
  printClientQuote: () => printClientQuote(),
} satisfies ActionMap;
