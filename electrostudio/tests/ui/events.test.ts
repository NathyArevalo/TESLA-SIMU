// @vitest-environment happy-dom
/**
 * Delegación de eventos (src/ui/events.ts): un solo escuchador en el documento ejecuta la acción
 * declarada con data-action / data-change / data-input / data-dragstart.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearActions, findDeclaredActions, installEventDelegation, registerActions, type ActionContext } from '../../src/ui/events.ts';

let off: () => void;
let errors: { error: unknown; name: string }[];

beforeEach(() => {
  clearActions();
  errors = [];
  off = installEventDelegation(document, (error, name) => errors.push({ error, name }));
});

afterEach(() => {
  off();
  document.body.innerHTML = '';
});

const click = (el: Element) => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));

describe('delegación de eventos', () => {
  it('un clic ejecuta la acción con su data-arg', () => {
    const seen: string[] = [];
    registerActions({ setTool: ({ arg }) => seen.push(arg) });
    document.body.innerHTML = '<button data-action="setTool" data-arg="wall"><span id="t">Muro</span></button>';
    click(document.getElementById('t')!); // clic sobre el texto interno: sube hasta el botón
    expect(seen).toEqual(['wall']);
  });

  it('la acción más cercana gana: el botón dentro de una fila no dispara también la fila', () => {
    const seen: string[] = [];
    registerActions({ row: () => seen.push('fila'), phase: ({ arg }) => seen.push(`fase ${arg}`) });
    document.body.innerHTML = '<table><tr data-action="row"><td><button id="b" data-action="phase" data-arg="3">A</button></td><td id="c">x</td></tr></table>';
    click(document.getElementById('b')!);
    click(document.getElementById('c')!);
    expect(seen).toEqual(['fase 3', 'fila']);
  });

  it('change e input entregan el valor y el estado de la casilla', () => {
    const got: Partial<ActionContext>[] = [];
    registerActions({ pick: ({ value }) => got.push({ value }), flag: ({ checked }) => got.push({ checked }) });
    document.body.innerHTML = '<select id="s" data-change="pick"><option>A</option><option>B</option></select><input id="k" type="checkbox" data-change="flag"><input id="n" data-input="pick">';
    const s = document.getElementById('s') as HTMLSelectElement;
    s.value = 'B';
    s.dispatchEvent(new Event('change', { bubbles: true }));
    const k = document.getElementById('k') as HTMLInputElement;
    k.checked = true;
    k.dispatchEvent(new Event('change', { bubbles: true }));
    const n = document.getElementById('n') as HTMLInputElement;
    n.value = '42';
    n.dispatchEvent(new Event('input', { bubbles: true }));
    expect(got).toEqual([{ value: 'B' }, { checked: true }, { value: '42' }]);
  });

  it('funciona en elementos SVG (unifilar) y en elementos creados después', () => {
    const seen: string[] = [];
    registerActions({ brk: ({ arg }) => seen.push(arg) });
    document.body.innerHTML = '<svg><g data-action="brk" data-arg="2"><rect id="r"></rect></g></svg>';
    click(document.getElementById('r')!);
    document.body.insertAdjacentHTML('beforeend', '<div data-action="brk" data-arg="nuevo" id="d"></div>');
    click(document.getElementById('d')!);
    expect(seen).toEqual(['2', 'nuevo']);
  });

  it('un error en una acción se reporta (síncrono o asíncrono) y no detiene la app', async () => {
    registerActions({
      boom: () => {
        throw new Error('falló');
      },
      later: async () => {
        throw new Error('después');
      },
    });
    document.body.innerHTML = '<button id="a" data-action="boom"></button><button id="b" data-action="later"></button>';
    click(document.getElementById('a')!);
    click(document.getElementById('b')!);
    await new Promise((r) => setTimeout(r, 0));
    expect(errors.map((e) => [e.name, (e.error as Error).message])).toEqual([
      ['boom', 'falló'],
      ['later', 'después'],
    ]);
  });

  it('una acción no registrada solo avisa en la consola', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    document.body.innerHTML = '<button id="x" data-action="noExiste"></button>';
    expect(() => click(document.getElementById('x')!)).not.toThrow();
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it('desconectar el escuchador deja de despachar', () => {
    const fn = vi.fn();
    registerActions({ a: fn });
    document.body.innerHTML = '<button id="x" data-action="a"></button>';
    off();
    click(document.getElementById('x')!);
    expect(fn).not.toHaveBeenCalled();
    off = installEventDelegation(document, () => {});
  });
});

describe('findDeclaredActions', () => {
  it('encuentra acciones fijas e ignora las que se arman con ${…}', () => {
    const found = findDeclaredActions('<b data-action="setTool" data-arg="x"></b><i data-change="pick"></i><u data-action="${dyn}"></u>');
    expect(found).toEqual([
      { attr: 'action', name: 'setTool' },
      { attr: 'change', name: 'pick' },
    ]);
  });
});
