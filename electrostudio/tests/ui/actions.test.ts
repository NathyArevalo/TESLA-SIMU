/**
 * Cada acción que el HTML o las plantillas declaran (data-action, data-change, data-input,
 * data-dragstart) debe existir en el registro (src/ui/acciones.ts). Así un botón nunca queda
 * "muerto" por un nombre mal escrito.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ACTION_GROUPS, ALL_ACTIONS } from '../../src/ui/acciones.ts';
import { findDeclaredActions } from '../../src/ui/events.ts';

const root = path.resolve(__dirname, '../..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');
const listFiles = (dir: string, ext: RegExp): string[] =>
  fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((d) => {
    const rel = `${dir}/${d.name}`;
    return d.isDirectory() ? listFiles(rel, ext) : ext.test(d.name) ? [rel] : [];
  });

const sources = ['index.html', ...listFiles('src/ui', /\.ts$/)];

describe('acciones de la interfaz', () => {
  it('ningún HTML ni plantilla usa onclick/onchange/oninput en línea', () => {
    for (const file of sources) {
      const code = read(file).replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, ''); // sin comentarios
      expect(code.match(/\son(click|change|input|dragstart|drop|dragover|submit|keydown)\s*=\s*["'`]/g), file).toBeNull();
    }
  });

  it('toda acción declarada está registrada', () => {
    const missing: string[] = [];
    for (const file of sources) {
      for (const { attr, name } of findDeclaredActions(read(file))) {
        if (!(name in ALL_ACTIONS)) missing.push(`${file}: data-${attr}="${name}"`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('el HTML declara una buena cantidad de acciones (la conversión no se perdió)', () => {
    expect(findDeclaredActions(read('index.html')).length).toBeGreaterThan(170);
  });

  it('ningún nombre de acción se repite entre vistas', () => {
    const seen = new Map<string, string>();
    const dups: string[] = [];
    for (const [group, map] of Object.entries(ACTION_GROUPS)) {
      for (const name of Object.keys(map)) {
        if (seen.has(name)) dups.push(`${name} (${seen.get(name)} y ${group})`);
        seen.set(name, group);
      }
    }
    expect(dups).toEqual([]);
  });

});
