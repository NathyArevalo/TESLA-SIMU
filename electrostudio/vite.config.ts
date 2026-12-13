/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Dos formas de compilar el mismo editor:
//
//   npm run build      → dist/index.html como UN SOLO ARCHIVO (JS, CSS, fuentes e imágenes incrustados).
//                        Se abre con doble clic, sin servidor y sin internet (ElectroStudio.html).
//
//   npm run build:web  → el editor para ElectroStudio web (Laravel): archivos normales en
//                        ../electrostudio-web/public/editor, servidos en /editor/. Laravel abre la página
//                        con window.ES_SERVER y el editor guarda en el servidor (src/ui/proyectos/servidor.ts).
export default defineConfig(({ mode }) => {
  const web = mode === 'web';
  return {
    base: web ? '/editor/' : './',
    plugins: web ? [] : [viteSingleFile()],
    build: web
      ? {
          target: 'es2020',
          outDir: fileURLToPath(new URL('../electrostudio-web/public/editor', import.meta.url)),
          emptyOutDir: true,
          chunkSizeWarningLimit: 10_000,
        }
      : {
          target: 'es2020',
          assetsInlineLimit: 100_000_000,
          chunkSizeWarningLimit: 10_000,
        },
    server: { port: 5173, open: false },
    test: {
      include: ['tests/**/*.test.ts'],
    },
  };
});
