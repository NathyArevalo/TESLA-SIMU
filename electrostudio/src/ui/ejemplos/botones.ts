/** Botones de plantilla del Paso 1 (Casa 7×13 / Residencia 16×9): resalta la que está cargada. */
import { byId } from '../dom.ts';

const ON = {
  casa7x13: 'px-2 py-1 rounded-lg bg-purple-600/50 text-white font-black text-[10px] border border-purple-400 truncate shadow',
  res16x9: 'px-2 py-1 rounded-lg bg-blue-600/50 text-white font-black text-[10px] border border-blue-400 truncate shadow',
} as const;
const OFF = 'px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[10px] border border-slate-700 truncate';

export function highlightPresetButton(active: keyof typeof ON): void {
  for (const k of Object.keys(ON) as (keyof typeof ON)[]) {
    const btn = byId(`btn-preset-${k}`);
    if (btn) btn.className = k === active ? ON[k] : OFF;
  }
}
