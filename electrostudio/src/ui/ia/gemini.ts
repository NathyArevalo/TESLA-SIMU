/**
 * Conexión con Google AI Studio (Gemini) para leer planos: la clave del usuario, la cascada de modelos
 * (si uno está saturado o no existe, se prueba el siguiente) y la compresión de la imagen.
 * Antes: src/legacy/17.
 *
 * Seguridad: la clave NUNCA va en el código; cada usuario pega la suya y queda solo en su navegador.
 * Se envía en el encabezado x-goog-api-key (no en la dirección, para que no quede en historiales).
 */

/** Modelos en orden de preferencia (rápido primero, de mayor capacidad después). */
export const GEMINI_MODELS_CASCADE = ['gemini-3.1-flash-lite-preview', 'gemini-3.8-flash', 'gemini-flash-latest', 'gemini-3.1-pro-preview', 'gemini-2.5-pro'] as const;

const KEY_STORAGE = 'gemini_api_key';
const endpoint = (model: string) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

export function getGeminiApiKey(): string {
  try {
    const stored = localStorage.getItem(KEY_STORAGE);
    if (stored && stored.trim().length > 10) return stored.trim();
  } catch {
    /* almacenamiento bloqueado */
  }
  return '';
}

export function setGeminiApiKey(key: string): void {
  try {
    if (key.trim()) localStorage.setItem(KEY_STORAGE, key.trim());
  } catch {
    /* almacenamiento bloqueado */
  }
}

interface GeminiResponse {
  error?: { code?: number; message?: string };
  candidates?: { content?: { parts?: { text?: string }[] } }[];
}

async function generate(model: string, key: string, payload: unknown, signal?: AbortSignal): Promise<GeminiResponse> {
  const res = await fetch(endpoint(model), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify(payload),
    signal,
  });
  return (await res.json()) as GeminiResponse;
}

export interface ConnectionTest {
  ok: boolean;
  model?: string;
  latencyMs: number;
  error?: string;
}

/** Prueba la clave con cada modelo de la cascada hasta que uno responda. */
export async function testGeminiConnection(onTry?: (model: string, i: number) => void): Promise<ConnectionTest> {
  const key = getGeminiApiKey();
  const t0 = Date.now();
  let lastErr = 'Error desconocido';
  for (const [i, model] of GEMINI_MODELS_CASCADE.entries()) {
    onTry?.(model, i);
    try {
      const data = await generate(model, key, { contents: [{ parts: [{ text: 'Responde: {"test": "ok"}' }] }], generationConfig: { response_mime_type: 'application/json' } });
      if (data.error) {
        console.warn(`[Gemini] ${model} no disponible (${data.error.code}): ${data.error.message}`);
        lastErr = data.error.message || String(data.error.code);
        continue;
      }
      if (data.candidates?.[0]) return { ok: true, model, latencyMs: Date.now() - t0 };
    } catch (e) {
      lastErr = e instanceof Error ? e.message : String(e);
    }
  }
  return { ok: false, latencyMs: Date.now() - t0, error: lastErr };
}

export interface CompressedImage {
  base64: string;
  mimeType: string;
  width: number;
  height: number;
}

/** Reduce la imagen a 1150 px como máximo (JPEG sobre fondo blanco) para que el análisis sea rápido. */
export function compressImageForGemini(src: string): Promise<CompressedImage | null> {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1150;
        let w = img.naturalWidth || img.width || 1024;
        let h = img.naturalHeight || img.height || 768;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const jpeg = c.toDataURL('image/jpeg', 0.84);
        resolve({ base64: jpeg.split(',')[1] ?? '', mimeType: 'image/jpeg', width: img.naturalWidth || img.width, height: img.naturalHeight || img.height });
      };
      img.onerror = () => resolve(null);
      img.src = src;
    } catch {
      resolve(null);
    }
  });
}

export type VisionResult =
  | { success: true; modelUsed: string; parsedJson: unknown }
  | { success: false; message: string };

/**
 * Envía la imagen y el pedido (prompt) a la cascada de modelos y devuelve el JSON del primero que
 * responda bien. `onStatus` informa cada intento (para la ventana de progreso).
 */
export async function callGeminiVision(
  base64Image: string,
  mimeType: string,
  prompt: string,
  onStatus?: (msg: string, model: string, attempt: number) => void,
): Promise<VisionResult> {
  const key = getGeminiApiKey();
  if (!key) return { success: false, message: 'Falta tu API Key de Gemini. Ábrela en 🤖 Copiloto IA y pégala (se guarda solo en este navegador).' };
  const n = GEMINI_MODELS_CASCADE.length;
  for (const [i, model] of GEMINI_MODELS_CASCADE.entries()) {
    onStatus?.(`Analizando plano con ${model} (Intento ${i + 1}/${n})...`, model, i);
    const next = GEMINI_MODELS_CASCADE[i + 1] ?? 'Respaldo Local';
    const genCfg: Record<string, unknown> = { response_mime_type: 'application/json', temperature: 0.1 };
    if (model === 'gemini-3.8-flash' || model === 'gemini-3.1-pro-preview') genCfg.thinkingConfig = { thinkingLevel: 'LOW' };
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 32000);
    try {
      const data = await generate(
        model,
        key,
        { contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType || 'image/jpeg', data: base64Image } }] }], generationConfig: genCfg },
        controller.signal,
      );
      if (data.error) {
        console.warn(`[Gemini] ${model} devolvió ${data.error.code}: ${data.error.message}`);
        onStatus?.(`⚠️ Modelo ${model} saturado/no disponible. Saltando a ${next}...`, next, i + 1);
        continue;
      }
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return { success: true, modelUsed: model, parsedJson: JSON.parse(text) };
    } catch (e) {
      console.warn(`[Gemini] Error o tiempo agotado en ${model}:`, e);
      onStatus?.(`⚠️ Tiempo agotado en ${model}. Saltando a ${next}...`, next, i + 1);
    } finally {
      clearTimeout(timeout);
    }
  }
  return { success: false, message: 'Todos los modelos de la cascada de Gemini fallaron o la cuota fue excedida.' };
}
