/** Aviso flotante en la esquina inferior (antes showToast en src/legacy/10). */
let timer: ReturnType<typeof setTimeout> | undefined;

export function showToast(message: string, ms = 3400): void {
  const box = document.getElementById('toast-msg');
  const text = document.getElementById('toast-text');
  if (!box || !text) return;
  text.textContent = message;
  box.classList.remove('hidden');
  clearTimeout(timer);
  timer = setTimeout(() => box.classList.add('hidden'), ms);
}

/** Muestra un error inesperado de forma entendible (y el detalle técnico en la consola). */
export function reportActionError(error: unknown, actionName: string): void {
  console.error(`[acciones] Falló "${actionName}":`, error);
  const msg = error instanceof Error ? error.message : String(error);
  showToast(`⚠️ Algo falló (${actionName}): ${msg}`, 6000);
}
