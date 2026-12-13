/** Utilidades pequeñas para trabajar con la página. */

export function byId<T extends HTMLElement = HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

export function setText(id: string, text: string | number): void {
  const el = document.getElementById(id);
  if (el) el.textContent = String(text);
}

export function setHtml(id: string, html: string): void {
  const el = document.getElementById(id);
  if (el) el.innerHTML = html;
}

/** Valor de un input/select por id (null si no existe). */
export function fieldValue(id: string): string | null {
  const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null;
  return el ? el.value : null;
}

export function setFieldValue(id: string, value: string | number): void {
  const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null;
  if (el) el.value = String(value);
}

export function toggleHidden(id: string, hidden: boolean): void {
  document.getElementById(id)?.classList.toggle('hidden', hidden);
}

/** Escapa texto para insertarlo en HTML (nombres de clientes, descripciones…). */
export function escHtml(value: unknown): string {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch,
  );
}

/** Descarga un archivo generado en el navegador (CSV, JSON, SVG…). */
export function downloadFile(filename: string, content: BlobPart, mime: string): void {
  if (typeof Blob === 'undefined' || typeof URL?.createObjectURL !== 'function') return;
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Abre el selector de archivos de un <input type="file"> oculto. */
export function openFilePicker(inputId: string): void {
  document.getElementById(inputId)?.click();
}

/**
 * Abre un documento imprimible (reportes, cotizaciones) en una ventana nueva.
 * Los botones con la clase "es-print-btn" se conectan aquí a window.print()
 * (antes llevaban onclick="window.print()" dentro del HTML generado).
 */
export function openPrintWindow(html: string, features = 'width=1100,height=800'): Window | null {
  let win: Window | null = null;
  try {
    win = window.open('', '_blank', features);
  } catch {
    win = null;
  }
  if (!win || !win.document) return null;
  win.document.open();
  win.document.write(html);
  win.document.close();
  const printWin = win;
  win.document.querySelectorAll('.es-print-btn').forEach((btn) => btn.addEventListener('click', () => printWin.print()));
  win.focus();
  return win;
}

/** Botón "Imprimir / Guardar PDF" para los documentos de openPrintWindow (oculto al imprimir). */
export function printButtonHtml(label = '🖨️ Imprimir / Guardar como PDF'): string {
  return `<div class="no-print" style="margin-bottom:12px"><button type="button" class="es-print-btn" style="padding:8px 14px;font-weight:bold">${label}</button></div>`;
}

/** Formato de dinero en dólares: $1,234.50 */
export function money(n: number): string {
  return '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Celda CSV entre comillas (escapa comillas internas). */
export function csvCell(v: unknown): string {
  return `"${String(v ?? '').replace(/"/g, '""')}"`;
}

/** Arma un CSV que Excel abre bien en español (BOM UTF-8 y saltos \r\n). */
export function buildCsv(rows: readonly (readonly unknown[])[]): string {
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
}
