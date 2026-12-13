/**
 * Gestor de proyectos: lista de planos trabajados, abrir (con su trabajo guardado), crear, renombrar,
 * duplicar, eliminar, filtrar y respaldar. Antes: src/legacy/15, más los envoltorios de src/legacy/18.
 */
import type { ProjectSnapshot } from '../../state/schema.ts';
import { refreshAllCalculations, switchViewportMode } from '../app.ts';
import { openJunctionBoxModal } from '../cajas/modal.ts';
import { byId, downloadFile, escHtml, fieldValue, setHtml, setText } from '../dom.ts';
import { loadCasa7x13PresetPlan } from '../ejemplos/casa-7x13.ts';
import { loadCasa7x13Oficial6Cktos } from '../ejemplos/oficial-6-circuitos.ts';
import { loadResidencia16x9PresetPlan } from '../ejemplos/residencia-16x9.ts';
import type { ActionMap } from '../events.ts';
import { applyVisionPlan } from '../plano2d/desde-plano.ts';
import { readFileAsDataUrl } from '../plano2d/escaner.ts';
import { blueprintImage } from '../plano2d/fondo.ts';
import { resetCanvasView, resize2DCanvas } from '../plano2d/lienzo.ts';
import { clearFloorPlanForNewDesign, setWholeSheetDimensions, syncPlanMetricsInputs } from '../plano2d/medidas.ts';
import { plan, project, ui, VIEWPORTS, type Viewport } from '../state.ts';
import { showToast } from '../toast.ts';
import { rebuild3DArchitecture } from '../vista3d.ts';
import {
  applySnapshot,
  forgetSignature,
  readSnapshot,
  rememberActive,
  rememberCurrentSignature,
  saveBeforeLeaving,
  saveSnapshot,
  snapDel,
  snapGet,
  snapPut,
} from './guardado.ts';
import {
  activeProjectId,
  addProject,
  findProject,
  isPlanProject,
  projectList,
  removeProject,
  resetProjects,
  saveProjects,
  setActiveProjectId,
  shortName,
  type WorkedProject,
} from './lista.ts';

const filters = { category: 'all', search: '' };
const CATEGORIES = ['all', 'architectural', 'details', 'diagrams'] as const;
/** Imagen pegada (Ctrl+V) con el gestor abierto: será el calco del proyecto nuevo. */
let pendingImage: string | null = null;

export function setPendingNewProjectImage(dataUrl: string): void {
  pendingImage = dataUrl;
}

export function openProjectsManagerModal(): void {
  const modal = byId('modal-projects-manager');
  if (!modal) return;
  modal.classList.remove('hidden');
  renderProjectsManagerUI();
}

export function closeProjectsManagerModal(): void {
  byId('modal-projects-manager')?.classList.add('hidden');
}

export function isProjectsManagerOpen(): boolean {
  const m = byId('modal-projects-manager');
  return !!m && !m.classList.contains('hidden');
}

/** Selector rápido del encabezado y tarjetas del gestor. */
export function renderProjectsManagerUI(): void {
  const list = projectList();
  const active = activeProjectId();
  const select = byId<HTMLSelectElement>('project-quick-select');
  if (select) {
    select.innerHTML = list.map((p) => `<option value="${escHtml(p.id)}" ${p.id === active ? 'selected' : ''}>${escHtml(p.shortName || p.name)}</option>`).join('');
  }
  setText('header-projects-count-badge', list.length);
  setText('pm-total-badge', `${list.length} Proyectos`);
  if (!byId('pm-projects-list-container')) return;

  const q = filters.search.toLowerCase();
  const filtered = list.filter((p) => {
    if (filters.category !== 'all' && p.category !== filters.category) return false;
    return !q || p.name.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q) || (p.specs ?? '').toLowerCase().includes(q);
  });
  if (filtered.length === 0) {
    setHtml(
      'pm-projects-list-container',
      `<div class="text-center py-12 text-slate-400 space-y-2">
          <div class="text-4xl">📂</div>
          <div class="text-sm font-bold text-slate-300">No se encontraron proyectos con ese filtro</div>
          <p class="text-xs">Intenta cambiar la categoría o limpiar el término de búsqueda.</p>
      </div>`,
    );
    return;
  }
  setHtml('pm-projects-list-container', filtered.map((p) => projectCard(p, p.id === active)).join(''));
}

function projectCard(p: WorkedProject, isActive: boolean): string {
  const id = escHtml(p.id);
  return `
    <div class="p-4 rounded-2xl border transition ${isActive ? 'bg-gradient-to-r from-blue-950/70 to-indigo-950/50 border-blue-500 shadow-xl shadow-blue-500/10' : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'} space-y-3">
        <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div class="flex items-start gap-3">
                <div class="w-11 h-11 rounded-2xl bg-slate-950 border border-slate-700 flex items-center justify-center text-2xl shrink-0 shadow-inner">${escHtml(p.thumbIcon || '⚡')}</div>
                <div class="space-y-1">
                    <div class="flex flex-wrap items-center gap-2">
                        <h4 class="text-sm font-black text-white leading-tight">${escHtml(p.name)}</h4>
                        <span class="px-2 py-0.5 rounded-full border text-[10px] font-bold ${escHtml(p.badgeColor || 'bg-blue-500/20 text-blue-300 border-blue-500/40')}">${escHtml(p.badge || 'Proyecto')}</span>
                        ${isActive ? '<span class="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[9px] font-black uppercase">● En Edición Activa</span>' : ''}
                    </div>
                    <p class="text-xs text-slate-300 leading-relaxed">${escHtml(p.desc)}</p>
                    <div class="text-[11px] text-slate-400 mono flex flex-wrap items-center gap-3 pt-0.5">
                        <span>⚙️ ${escHtml(p.specs || 'Parámetros estándar')}</span>
                        <span>📅 ${escHtml(p.date || 'Sesión actual')}</span>
                    </div>
                </div>
            </div>
            <div class="flex flex-wrap sm:flex-col items-end gap-1.5 shrink-0 self-end sm:self-start">
                <button type="button" data-action="switchWorkedProject" data-arg="${id}" class="px-3 py-1.5 rounded-xl font-black text-xs transition shadow flex items-center gap-1 ${isActive ? 'bg-blue-600 text-white shadow-blue-600/30' : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/30'}">
                    <span>${isActive ? '✔ Abierto' : '🚀 Abrir Plano'}</span>
                </button>
                <div class="flex items-center gap-1">
                    <button type="button" data-action="renameWorkedProject" data-arg="${id}" class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold border border-slate-700 transition" title="Cambiar nombre lógico al plano">✏️ Renombrar</button>
                    <button type="button" data-action="duplicateWorkedProject" data-arg="${id}" class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold border border-slate-700 transition" title="Crear copia de trabajo de este plano (con lo que tenga guardado)">📋 Duplicar</button>
                    ${p.isDefault ? '' : `<button type="button" data-action="deleteWorkedProject" data-arg="${id}" class="px-2 py-1 rounded-lg bg-rose-950/60 hover:bg-rose-900/80 text-rose-300 text-[11px] font-bold border border-rose-800/50 transition" title="Eliminar proyecto">🗑️</button>`}
                </div>
            </div>
        </div>
    </div>`;
}

// ------------------------------------------------------------------ abrir un proyecto
export interface OpenOptions {
  /** Proyecto ya leído (p. ej. recién importado de un archivo) */
  snapshot?: ProjectSnapshot | null;
  /** No guardar el proyecto anterior (ya se guardó antes de llegar aquí) */
  skipPresave?: boolean;
  /** Proyecto nuevo creado con una imagen de calco */
  newProjectHasImage?: boolean;
}

const OPENABLE_VIEWS: readonly Viewport[] = VIEWPORTS;

/**
 * Abre un proyecto: si tiene trabajo guardado, lo restaura tal cual; si es un plano nuevo, arranca en
 * blanco; si es un ejemplo, lo carga; si es de consulta (unifilar, balanceo…), cambia de vista.
 */
export async function openProject(projectId: string, opts: OpenOptions = {}): Promise<void> {
  if (!opts.skipPresave) await saveBeforeLeaving();
  const p = findProject(projectId);
  if (!p) return;
  let snap = opts.snapshot ?? null;
  if (!snap && isPlanProject(p)) {
    const raw = await snapGet(p.id);
    snap = raw ? readSnapshot(raw) : null;
  }
  setActiveProjectId(p.id);
  saveProjects();
  renderProjectsManagerUI();
  closeProjectsManagerModal();

  if (snap) {
    switchViewportMode(OPENABLE_VIEWS.includes(snap.viewport as Viewport) ? (snap.viewport as Viewport) : '2d');
    applySnapshot(snap);
    rememberCurrentSignature();
    rememberActive(p.id);
    showToast(`📂 Abierto con tu trabajo guardado: ${p.shortName || p.name}`);
    return;
  }

  if (!p.isDefault && p.viewportTarget === '2d' && !p.presetTarget) {
    // Proyecto nuevo: plano en blanco con sus medidas, sin heredar nada del proyecto anterior
    switchViewportMode('2d');
    if (!opts.newProjectHasImage) ui.bgImageLoaded = false;
    clearFloorPlanForNewDesign();
    const s = project();
    s.bomQtyOverrides = {};
    s.bomCustomItems = [];
    const q = plan().quote as (Record<string, unknown> & { clientName?: string; address?: string }) | undefined;
    if (q) {
      q.clientName = '';
      q.address = '';
      delete q.number;
    }
    syncPlanMetricsInputs();
    rebuild3DArchitecture();
    refreshAllCalculations();
    setTimeout(() => {
      resize2DCanvas();
      resetCanvasView();
    }, 80);
    try {
      await saveSnapshot(true);
    } catch {
      /* sin IndexedDB */
    }
    showToast(`📐 Proyecto nuevo listo: ${p.shortName || p.name}. Coloca el S.E.P. y la simbología.`);
    return;
  }

  openPresetOrView(p, p.presetTarget ?? p.viewportTarget);
  // Los ejemplos fijan su propio proyecto al cargarse; una copia sigue siendo la copia
  if (activeProjectId() !== p.id) {
    setActiveProjectId(p.id);
    renderProjectsManagerUI();
  }
  if (p.presetTarget) {
    delete p.presetTarget;
    saveProjects();
    try {
      await saveSnapshot(true);
    } catch {
      /* sin IndexedDB */
    }
  }
  if (isPlanProject(p)) rememberActive(p.id);
}

function openPresetOrView(p: WorkedProject, target: string): void {
  switch (target) {
    case 'balanceo_6cktos':
      loadCasa7x13Oficial6Cktos();
      switchViewportMode('balanceo');
      return;
    case '2d_casa7x13':
      switchViewportMode('2d');
      loadCasa7x13PresetPlan();
      return;
    case '2d_custom_gemini':
      if (!p.customVisionData) return;
      switchViewportMode('2d');
      if (p.customBgImageSrc) {
        blueprintImage().src = p.customBgImageSrc;
        ui.bgImageLoaded = true;
      }
      plan().bgOpacity = 0.82;
      plan().showBgImage = true;
      applyVisionPlan(p.customVisionData, p.customW, p.customH, p.customWallH);
      setTimeout(() => {
        resize2DCanvas();
        resetCanvasView();
      }, 80);
      showToast(`🗺️ Plano IA Restaurado: ${p.name}`);
      return;
    case '2d':
      switchViewportMode('2d');
      loadResidencia16x9PresetPlan();
      showToast(`🗺️ Plano Cargado: ${p.name}`);
      return;
    case 'cajas_modal':
      openJunctionBoxModal('CR-9');
      showToast('🔗 Abierto Detalle Constructivo de Cajas de Registro 4×4"');
      return;
    case 'unifilar':
      switchViewportMode('unifilar');
      showToast('⚡ Abierto Diagrama Unifilar S.E.P.');
      return;
    case 'balanceo':
      switchViewportMode('balanceo');
      showToast('⚖️ Abierto Cuadro de Cargas y Balanceo');
      return;
    case 'bom':
      switchViewportMode('bom');
      showToast('📋 Abierto Cómputo Métrico de Materiales (BOM)');
      return;
  }
}

// ------------------------------------------------------------------ editar la lista
export function renameWorkedProject(projectId: string): void {
  const p = findProject(projectId);
  if (!p) return;
  const name = prompt('Asigna un nombre lógico a este plano o proyecto:', p.name)?.trim();
  if (!name) return;
  p.name = name;
  p.shortName = shortName(name, 30);
  saveProjects();
  renderProjectsManagerUI();
  showToast(`✏️ Nombre actualizado: ${p.name}`);
}

/** Copia de trabajo: incluye lo guardado del plano (antes la copia abría en blanco). */
export async function duplicateWorkedProject(projectId: string): Promise<void> {
  const src = findProject(projectId);
  if (!src) return;
  const newId = 'proj_' + Date.now();
  const copy: WorkedProject = {
    ...structuredClone(src),
    id: newId,
    name: `${src.name} (Copia de Ensayo)`,
    shortName: `${src.shortName || src.name} (Copia)`,
    isDefault: false,
    date: 'Creado: ' + new Date().toLocaleTimeString(),
  };
  delete copy.lastSavedAt;
  if (isPlanProject(src)) {
    if (src.id === activeProjectId()) {
      try {
        await saveSnapshot(true);
      } catch {
        /* sin IndexedDB */
      }
    }
    const raw = await snapGet(src.id);
    let copied = false;
    if (raw) {
      try {
        await snapPut(newId, raw);
        copied = true;
      } catch {
        copied = false;
      }
    }
    // Un ejemplo que nunca se guardó: la copia carga ese ejemplo la primera vez que se abre
    if (!copied && (src.isDefault || src.presetTarget)) copy.presetTarget = src.presetTarget ?? src.viewportTarget;
  }
  addProject(copy);
  renderProjectsManagerUI();
  showToast(`📋 Proyecto duplicado con éxito: ${copy.name}`);
}

export function deleteWorkedProject(projectId: string): void {
  if (!confirm('¿Deseas eliminar este proyecto personalizado de la lista?')) return;
  removeProject(projectId);
  void snapDel(projectId);
  if (activeProjectId() === projectId) setActiveProjectId('plan_residencia_16x9');
  renderProjectsManagerUI();
  showToast('🗑️ Proyecto eliminado');
}

export function toggleNewProjectForm(show: boolean): void {
  const form = byId('pm-new-project-card');
  if (!form) return;
  form.classList.toggle('hidden', !show);
  if (show) byId('pm-new-name')?.focus();
}

/** Proyecto nuevo con sus medidas reales y, opcionalmente, la imagen del plano como calco. */
export async function saveNewWorkedProject(): Promise<void> {
  const fileInput = byId<HTMLInputElement>('pm-new-img-file');
  const file = fileInput?.files?.[0];
  const pasted = pendingImage;
  pendingImage = null;
  // Guardar el proyecto actual ANTES de cambiar medidas e imagen de fondo
  await saveBeforeLeaving();

  const name = (fieldValue('pm-new-name') ?? '').trim() || 'Nuevo Plano de Instalación Eléctrica';
  const w = parseFloat(fieldValue('pm-new-w') ?? '') || 16.0;
  const h = parseFloat(fieldValue('pm-new-h') ?? '') || 9.0;
  const newId = 'proj_' + Date.now();
  const image = pasted ?? (file ? await readFileAsDataUrl(file) : null);
  const p = plan();
  if (image) {
    blueprintImage().src = image;
    ui.bgImageLoaded = true;
    p.bgOpacity = 0.8;
  }
  setWholeSheetDimensions(w, h);
  addProject({
    id: newId,
    category: 'architectural',
    name,
    shortName: shortName(name),
    desc: `Plano personalizado configurado a escala real: ${w.toFixed(2)}m frente × ${h.toFixed(2)}m fondo. Listo para agregar muros, cajas y circuitos.`,
    badge: 'Plano Personalizado',
    badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    thumbIcon: '📐',
    viewportTarget: '2d',
    date: 'Creado hoy: ' + new Date().toLocaleDateString(),
    specs: `${w.toFixed(1)}m × ${h.toFixed(1)}m • Escala calibrada`,
    isDefault: false,
  });
  toggleNewProjectForm(false);
  await openProject(newId, { skipPresave: true, newProjectHasImage: !!image });
}

export function filterProjectsByCategory(cat: string): void {
  filters.category = cat;
  for (const c of CATEGORIES) {
    const btn = byId('pm-cat-' + c);
    if (btn) btn.className = c === cat ? 'px-2.5 py-1 rounded-lg font-bold bg-blue-600 text-white transition shadow' : 'px-2.5 py-1 rounded-lg font-bold text-slate-400 hover:text-white transition';
  }
  renderProjectsManagerUI();
}

export function filterProjectsBySearch(term: string): void {
  filters.search = term.trim();
  renderProjectsManagerUI();
}

export function exportProjectsBackupJSON(): void {
  downloadFile('respaldo_planos_y_proyectos_electrobim.json', JSON.stringify(projectList(), null, 2), 'application/json');
  showToast('💾 Respaldo JSON descargado con éxito');
}

export function restoreDefaultProjects(): void {
  if (!confirm('¿Restaurar la lista de proyectos de ejemplo? Los proyectos que creaste se quitan de la lista.')) return;
  resetProjects();
  renderProjectsManagerUI();
  showToast('↺ Proyectos originales restaurados');
}

/**
 * Botones de plantilla del Paso 1. Si esa plantilla tiene trabajo guardado, pregunta antes de pisarlo.
 */
export async function esLoadPresetFromButton(which: string): Promise<void> {
  const id = which === 'casa7x13' ? 'plan_casa_7x13_ia' : 'plan_residencia_16x9';
  await saveBeforeLeaving();
  const raw = await snapGet(id);
  const snap = raw ? readSnapshot(raw) : null;
  if (snap) {
    const when = new Date(snap.savedAt).toLocaleString();
    const openSaved = confirm(
      `Este plano tiene trabajo tuyo guardado (${when}).

Aceptar = abrir tu versión guardada
Cancelar = reiniciar desde la plantilla original (se reemplaza lo guardado)`,
    );
    if (openSaved) {
      await openProject(id, { skipPresave: true, snapshot: snap });
      return;
    }
  }
  if (which === 'casa7x13') loadCasa7x13PresetPlan();
  else loadResidencia16x9PresetPlan();
  forgetSignature();
}

export const gestorActions = {
  openProjectsManagerModal: () => openProjectsManagerModal(),
  closeProjectsManagerModal: () => closeProjectsManagerModal(),
  // El selector rápido del encabezado usa el valor elegido; los botones de la lista, data-arg
  switchWorkedProject: ({ arg, value }) => openProject(arg || value),
  renameWorkedProject: ({ arg }) => renameWorkedProject(arg),
  duplicateWorkedProject: ({ arg }) => duplicateWorkedProject(arg),
  deleteWorkedProject: ({ arg }) => deleteWorkedProject(arg),
  toggleNewProjectForm: ({ arg }) => toggleNewProjectForm(arg === 'true'),
  saveNewWorkedProject: () => saveNewWorkedProject(),
  filterProjectsByCategory: ({ arg }) => filterProjectsByCategory(arg),
  filterProjectsBySearch: ({ value }) => filterProjectsBySearch(value),
  exportProjectsBackupJSON: () => exportProjectsBackupJSON(),
  restoreDefaultProjects: () => restoreDefaultProjects(),
  esLoadPresetFromButton: ({ arg }) => esLoadPresetFromButton(arg),
} satisfies ActionMap;
