/**
 * Punto de entrada de ElectroStudio en el navegador.
 *   1. Estilos (Tailwind compilado + fuentes locales → funciona sin internet) e imágenes incluidas.
 *   2. src/boot.ts: núcleo de cálculo (src/core), estado del proyecto (src/state) e interfaz (src/ui),
 *      todo en TypeScript.
 *   3. window.onload → startApp() (src/ui/app.ts).
 */
import './styles/main.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/inter/latin-800.css';
import '@fontsource/inter/latin-900.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-600.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import '@fontsource/jetbrains-mono/latin-800.css';

import { bootApp } from './boot.ts';

import planoResidencia16x9 from './assets/plano-residencia-16x9.png?inline';
import planoCasa7x13 from './assets/plano-casa-7x13.png?inline';

bootApp(window, { planoResidencia16x9, planoCasa7x13 });

// La app arranca en window.onload. Si por algún motivo la página ya terminó de cargar
// (por ejemplo, en recargas rápidas del servidor de desarrollo), se invoca manualmente.
if (document.readyState === 'complete' && typeof window.onload === 'function') {
  window.onload(new Event('load'));
}
