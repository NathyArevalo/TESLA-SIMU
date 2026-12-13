/** Ventana de progreso del análisis con IA (pasos, barra, modelo en uso y cronómetro). Antes: src/legacy/17. */
import { byId, setText } from '../dom.ts';

let timer: ReturnType<typeof setInterval> | undefined;

export function openGeminiProgressModal(imgSrc: string, title: string): void {
  const modal = byId('modal-gemini-progress');
  if (!modal) return;
  const thumb = byId<HTMLImageElement>('gemini-progress-thumb');
  if (thumb && imgSrc) thumb.src = imgSrc;
  setText('gemini-progress-title', title);
  updateGeminiProgressState(12, 'gemini-3.1-flash-lite-preview', 1, 'Calibrando dimensiones y resolución del plano subido...');
  modal.classList.remove('hidden');
  const start = Date.now();
  clearInterval(timer);
  timer = setInterval(() => setText('gemini-progress-timer', ((Date.now() - start) / 1000).toFixed(1) + 's'), 100);
}

/** pct: 0–100 · activeStep: 1–4 (los anteriores quedan ✅). */
export function updateGeminiProgressState(pct: number, modelName: string, activeStep: number, status: string): void {
  const bar = byId('gemini-progress-bar');
  if (bar) bar.style.width = Math.min(100, Math.max(5, pct)) + '%';
  setText('gemini-progress-pct', Math.round(pct) + '%');
  if (modelName) setText('gemini-progress-model', modelName);
  if (status) setText('gemini-progress-status', status);
  for (let s = 1; s <= 4; s++) {
    const row = byId(`gemini-step-row-${s}`);
    const icon = byId(`gemini-step-icon-${s}`);
    if (!row || !icon) continue;
    if (s < activeStep) {
      row.className = 'flex items-center gap-2.5 p-2 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 text-xs font-bold';
      icon.textContent = '✅';
    } else if (s === activeStep) {
      row.className = 'flex items-center gap-2.5 p-2 rounded-xl bg-purple-950/60 border border-purple-400/60 text-white text-xs font-black shadow';
      icon.innerHTML = '<span class="inline-block animate-spin">⚙️</span>';
    } else {
      row.className = 'flex items-center gap-2.5 p-2 rounded-xl bg-slate-900/60 border border-slate-800 text-slate-400 text-xs';
      icon.textContent = '⏳';
    }
  }
}

export function closeGeminiProgressModal(): void {
  clearInterval(timer);
  byId('modal-gemini-progress')?.classList.add('hidden');
}
