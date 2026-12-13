// Copia la herramienta compilada (dist/index.html, un solo archivo) a la carpeta TESLA SIMU como
// "ElectroStudio.html", para abrirla con doble clic. Se ejecuta con: npm run publicar
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'dist', 'index.html');
const target = path.join(root, '..', 'ElectroStudio.html');

if (!fs.existsSync(source)) {
  console.error('❌ No existe dist/index.html: corre primero "npm run build".');
  process.exit(1);
}
fs.copyFileSync(source, target);
const kb = Math.round(fs.statSync(target).size / 1024);
console.log(`✔ Herramienta lista para usar: ${target} (${kb} KB). Ábrela con doble clic.`);
