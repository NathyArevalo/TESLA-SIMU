/**
 * Maqueta 3D interactiva (Three.js):
 *   - Muros extruidos, puertas y ventanas.
 *   - Modelos 3D realistas para tomas 120V duplex (placa + ranuras NEMA + tierra), tomas GFCI
 *     (botones TEST y RESET + LED), tomas 240V, calentadores, apagadores de pared, luminarias LED,
 *     ventiladores de techo con aspas, cajas 4×4" en losa y centro de carga S.E.P.
 *   - Resaltado en vivo (color cian brillante) del tramo de tubería seleccionado en la lista o el plano.
 *   - Selección por clic de tuberías y cajas, y arrastre directo en 3D (drag & drop) de cajas,
 *     tomacorrientes, luminarias, apagadores y tablero S.E.P.
 */
import * as THREE from 'three';
import { refreshAllCalculations, requestRender, scheduleRefresh } from './app.ts';
import { openCurrentJunctionBoxModal, openJunctionBoxModal } from './cajas/modal.ts';
import { byId } from './dom.ts';
import { computeCircuitNEC } from './nec.ts';
import { selectConduitSegment } from './plano2d/ductos.ts';
import { plan, project, ui } from './state.ts';
import { showToast } from './toast.ts';

let scene: any = null;
let camera: any = null;
let renderer: any = null;
let groupArch: any = null;
let groupElec: any = null;
let fanMeshes: any[] = [];

export type Draggable3DKind = 'junction' | 'circuit' | 'switch' | 'panel';

export interface Draggable3DMeta {
  kind: Draggable3DKind;
  dragY: number;
  label: string;
  idx?: number;
  cIdx?: number;
  subIdx?: number;
  swIdx?: number;
}

/** Cámara orbital: ángulos (rad), distancia (m) y punto al que mira. */
const orbit = { theta: 0.55, phi: 0.8, radius: 18.5, target: { x: 0, y: 0.8, z: 0 }, dragging: false, px: 0, py: 0 };

/** Estado de arrastre directo de objetos eléctricos dentro de la vista 3D. */
const dragState: {
  active: boolean;
  meta: Draggable3DMeta | null;
  offsetX: number;
  offsetZ: number;
  startPx: number;
  startPy: number;
  moved: boolean;
  clickedSegId: string | null;
} = {
  active: false,
  meta: null,
  offsetX: 0,
  offsetZ: 0,
  startPx: 0,
  startPy: 0,
  moved: false,
  clickedSegId: null,
};

export const SELECTED_CONDUIT_COLOR_3D = 0x22d3ee;

export function is3DReady(): boolean {
  return !!renderer;
}

/** Orientación perpendicular al muro más cercano (si está a ≤0.9 m) para adosar placas de tomas y switches. */
export function wallFacingRotationY(x: number, z: number): number {
  let bestDist = 0.9;
  let rotY = 0;
  for (const w of project().archWalls) {
    const dx = w.x2 - w.x1;
    const dz = w.z2 - w.z1;
    const l2 = dx * dx + dz * dz;
    if (l2 < 1e-4) continue;
    const t = Math.max(0, Math.min(1, ((x - w.x1) * dx + (z - w.z1) * dz) / l2));
    const px = w.x1 + t * dx;
    const pz = w.z1 + t * dz;
    const d = Math.hypot(x - px, z - pz);
    if (d < bestDist) {
      bestDist = d;
      // Vector normal hacia el lado donde está el punto (o hacia el centro si coincide exacto)
      let nx = x - px;
      let nz = z - pz;
      if (Math.hypot(nx, nz) < 0.02) {
        nx = -dz;
        nz = dx;
        if (px * nx + pz * nz > 0) {
          nx = -nx;
          nz = -nz;
        }
      }
      rotY = Math.atan2(nx, nz);
    }
  }
  return rotY;
}

/** Aplica una nueva coordenada (x, z) a un elemento arrastrado en el modelo 3D. */
export function apply3DDragPosition(meta: Draggable3DMeta, rawX: number, rawZ: number): { x: number; z: number } {
  const s = project();
  const x = Math.max(-24, Math.min(24, Math.round(rawX * 20) / 20));
  const z = Math.max(-24, Math.min(24, Math.round(rawZ * 20) / 20));

  if (meta.kind === 'junction' && meta.idx != null && s.junctionNodes[meta.idx]) {
    s.junctionNodes[meta.idx]!.x = x;
    s.junctionNodes[meta.idx]!.z = z;
  } else if (meta.kind === 'circuit' && meta.cIdx != null && s.circuits[meta.cIdx]) {
    const c = s.circuits[meta.cIdx]!;
    if (meta.subIdx != null && meta.subIdx >= 0 && c.subDevices?.[meta.subIdx]) {
      c.subDevices[meta.subIdx]!.x = x;
      c.subDevices[meta.subIdx]!.z = z;
    } else {
      c.x = x;
      c.z = z;
    }
  } else if (meta.kind === 'switch' && meta.swIdx != null && s.switchControlLoops[meta.swIdx]) {
    s.switchControlLoops[meta.swIdx]!.sx = x;
    s.switchControlLoops[meta.swIdx]!.sz = z;
  } else if (meta.kind === 'panel') {
    s.panelBoard.x = x;
    s.panelBoard.z = z;
  }
  return { x, z };
}

function findHitMeta(obj: any): { draggable?: Draggable3DMeta; segId?: string; boxId?: string } {
  let cur = obj;
  while (cur && cur !== groupElec) {
    if (cur.userData?.draggable || cur.userData?.segId || cur.userData?.boxId) {
      return {
        draggable: cur.userData.draggable as Draggable3DMeta | undefined,
        segId: cur.userData.segId as string | undefined,
        boxId: cur.userData.boxId as string | undefined,
      };
    }
    cur = cur.parent;
  }
  return {};
}

function currentPosOf(meta: Draggable3DMeta): { x: number; z: number } {
  const s = project();
  if (meta.kind === 'junction' && meta.idx != null && s.junctionNodes[meta.idx]) {
    return { x: s.junctionNodes[meta.idx]!.x, z: s.junctionNodes[meta.idx]!.z };
  }
  if (meta.kind === 'circuit' && meta.cIdx != null && s.circuits[meta.cIdx]) {
    const c = s.circuits[meta.cIdx]!;
    if (meta.subIdx != null && meta.subIdx >= 0 && c.subDevices?.[meta.subIdx]) {
      return { x: c.subDevices[meta.subIdx]!.x, z: c.subDevices[meta.subIdx]!.z };
    }
    return { x: c.x, z: c.z };
  }
  if (meta.kind === 'switch' && meta.swIdx != null && s.switchControlLoops[meta.swIdx]) {
    return { x: s.switchControlLoops[meta.swIdx]!.sx, z: s.switchControlLoops[meta.swIdx]!.sz };
  }
  return { x: s.panelBoard.x, z: s.panelBoard.z };
}

export function update3DCameraPos(): void {
  if (!camera) return;
  const { theta, phi, radius, target } = orbit;
  camera.position.set(
    target.x + radius * Math.sin(phi) * Math.sin(theta),
    target.y + radius * Math.cos(phi),
    target.z + radius * Math.sin(phi) * Math.cos(theta),
  );
  camera.lookAt(target.x, target.y, target.z);
  requestRender();
}

export function zoomOrbit3D(f: number): void {
  orbit.radius = Math.max(5, Math.min(32, orbit.radius / f));
  update3DCameraPos();
}

export function resetOrbit3D(): void {
  orbit.theta = 0.55;
  orbit.phi = 0.8;
  orbit.radius = 18.5;
  update3DCameraPos();
}

/** Ajusta el render al tamaño del contenedor (al cambiar de vista o maximizar). */
export function resize3D(): void {
  const container = byId('three-canvas-container');
  if (!renderer || !camera || !container || !container.clientWidth || !container.clientHeight) return;
  camera.aspect = container.clientWidth / container.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(container.clientWidth, container.clientHeight);
  requestRender();
}

export function init3DScene(): void {
  const container = byId('three-canvas-container');
  if (!container || renderer) return;
  const w = container.clientWidth || 700;
  const h = container.clientHeight || 520;

  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch (e) {
    renderer = null;
    console.warn('Vista 3D no disponible (WebGL):', e);
    container.innerHTML =
      '<div class="w-full h-full flex items-center justify-center text-center p-6 text-slate-400 text-sm">' +
      '🧊 La maqueta 3D necesita WebGL y este navegador o equipo no lo tiene activo.<br>El plano 2D, el balanceo y el presupuesto funcionan igual.</div>';
    return;
  }
  renderer.setSize(w, h);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  container.appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070b14);
  camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 160);
  update3DCameraPos();

  groupArch = new THREE.Group();
  groupElec = new THREE.Group();
  scene.add(groupArch, groupElec);
  scene.add(new THREE.AmbientLight(0xffffff, 0.82));
  const dirLight = new THREE.DirectionalLight(0xffffff, 0.72);
  dirLight.position.set(12, 24, 14);
  scene.add(dirLight);
  const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.32);
  fillLight.position.set(-10, 10, -12);
  scene.add(fillLight);

  const grid = new THREE.GridHelper(22, 22, 0x334155, 0x1e293b);
  grid.position.y = 0.01;
  scene.add(grid);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 18),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9, side: THREE.DoubleSide }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const dom: HTMLCanvasElement = renderer.domElement;
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();

  const updateMouse = (e: PointerEvent | MouseEvent) => {
    const rect = dom.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
  };

  dom.addEventListener('pointerdown', (e: PointerEvent) => {
    updateMouse(e);
    dragState.startPx = e.clientX;
    dragState.startPy = e.clientY;
    dragState.moved = false;
    dragState.clickedSegId = null;

    // Clic izquierdo sin Shift intenta primero seleccionar/arrastrar un objeto eléctrico o tubería
    if (e.button === 0 && !e.shiftKey && groupElec) {
      const hits = raycaster.intersectObjects(groupElec.children, true);
      for (const hit of hits) {
        const info = findHitMeta(hit.object);
        if (info.draggable) {
          dragState.active = true;
          dragState.meta = info.draggable;
          dragPlane.set(new THREE.Vector3(0, 1, 0), -info.draggable.dragY);
          const pos = currentPosOf(info.draggable);
          if (raycaster.ray.intersectPlane(dragPlane, hitPoint)) {
            dragState.offsetX = pos.x - hitPoint.x;
            dragState.offsetZ = pos.z - hitPoint.z;
          } else {
            dragState.offsetX = 0;
            dragState.offsetZ = 0;
          }
          if (info.draggable.kind === 'junction' && info.draggable.idx != null) {
            ui.selectedNodeIdx = info.draggable.idx;
          } else if (info.draggable.kind === 'circuit' && info.draggable.cIdx != null) {
            ui.selectedCircuitIdx = info.draggable.cIdx;
          }
          dom.style.cursor = 'grabbing';
          return;
        }
        if (info.segId) {
          dragState.clickedSegId = info.segId;
          break;
        }
      }
    }

    orbit.dragging = true;
    orbit.px = e.clientX;
    orbit.py = e.clientY;
  });

  window.addEventListener('pointermove', (e: PointerEvent) => {
    if (dragState.active && dragState.meta) {
      if (Math.hypot(e.clientX - dragState.startPx, e.clientY - dragState.startPy) > 3) {
        dragState.moved = true;
      }
      updateMouse(e);
      dragPlane.set(new THREE.Vector3(0, 1, 0), -dragState.meta.dragY);
      if (raycaster.ray.intersectPlane(dragPlane, hitPoint)) {
        apply3DDragPosition(dragState.meta, hitPoint.x + dragState.offsetX, hitPoint.z + dragState.offsetZ);
        scheduleRefresh();
      }
      return;
    }

    if (orbit.dragging) {
      if (Math.hypot(e.clientX - dragState.startPx, e.clientY - dragState.startPy) > 4) {
        dragState.clickedSegId = null;
      }
      orbit.theta -= (e.clientX - orbit.px) * 0.007;
      orbit.phi = Math.max(0.15, Math.min(Math.PI / 2 - 0.05, orbit.phi - (e.clientY - orbit.py) * 0.007));
      orbit.px = e.clientX;
      orbit.py = e.clientY;
      update3DCameraPos();
      return;
    }

    // Cursor contextual al pasar sobre objetos o tuberías en 3D
    if (ui.currentViewport === '3d' && groupElec && e.target === dom) {
      updateMouse(e);
      const hits = raycaster.intersectObjects(groupElec.children, true);
      const top = hits[0] ? findHitMeta(hits[0].object) : {};
      dom.style.cursor = top.draggable ? 'grab' : top.segId ? 'pointer' : 'default';
    }
  });

  window.addEventListener('pointerup', () => {
    if (dragState.active && dragState.meta) {
      const meta = dragState.meta;
      const wasMoved = dragState.moved;
      dragState.active = false;
      dragState.meta = null;
      dom.style.cursor = 'grab';
      refreshAllCalculations();
      if (wasMoved) {
        const pNow = currentPosOf(meta);
        showToast(`🧊 ${meta.label} movido en 3D a (${pNow.x.toFixed(2)} m, ${pNow.z.toFixed(2)} m)`);
      }
    }
    if (dragState.clickedSegId) {
      const segId = dragState.clickedSegId;
      dragState.clickedSegId = null;
      selectConduitSegment(segId);
      showToast(`📏 Tramo ${segId} seleccionado en 3D (mira sus cables en el inspector derecho)`);
    }
    orbit.dragging = false;
  });

  dom.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      orbit.radius = Math.max(5, Math.min(34, orbit.radius + e.deltaY * 0.012));
      update3DCameraPos();
    },
    { passive: false },
  );

  // Doble clic sobre una caja de registro → detalle de sus empalmes, capuchones y agujeros
  dom.addEventListener('dblclick', (e) => {
    updateMouse(e);
    const hits = raycaster.intersectObjects(groupElec.children, true);
    if (hits.length === 0) return;
    const info = findHitMeta(hits[0].object);
    if (info.boxId) openJunctionBoxModal(info.boxId);
    else openCurrentJunctionBoxModal();
  });

  rebuild3DArchitecture();
  rebuild3DElectrical();
}

/** Quita y libera (memoria de video) todo lo que tenga el grupo. */
function clearGroup(group: any): void {
  for (const child of [...group.children]) {
    group.remove(child);
    child.traverse((o: any) => {
      o.geometry?.dispose?.();
      const m = o.material;
      if (Array.isArray(m)) m.forEach((x: any) => x.dispose?.());
      else m?.dispose?.();
    });
  }
}

export function rebuild3DArchitecture(): void {
  if (!groupArch) return;
  clearGroup(groupArch);
  const s = project();
  const wallH = plan().wallHeightM || 2.8;
  for (const w of s.archWalls) {
    const dx = w.x2 - w.x1;
    const dz = w.z2 - w.z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.15) continue;
    const geo = new THREE.BoxGeometry(len, wallH, 0.14);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color: 0x475569, transparent: true, opacity: 0.4, roughness: 0.55 }),
    );
    mesh.position.set((w.x1 + w.x2) / 2, wallH / 2, (w.z1 + w.z2) / 2);
    mesh.rotation.y = -Math.atan2(dz, dx);
    mesh.add(
      new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.45 }),
      ),
    );
    groupArch.add(mesh);
  }
  for (const d of s.archDoors) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(d.width || 0.85, 2.05, 0.16),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.6 }),
    );
    mesh.position.set(d.x, 1.025, d.z);
    mesh.rotation.y = -(d.rot || 0);
    groupArch.add(mesh);
  }
  for (const win of s.archWindows) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(win.width || 1.4, 1.05, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.5, roughness: 0.1 }),
    );
    mesh.position.set(win.x, 1.5, win.z);
    mesh.rotation.y = -(win.rot || 0);
    groupArch.add(mesh);
  }
}

// ------------------------------------------------------------------ Tuberías 3D con resaltado de selección
function addTube(p1: any, p2: any, color: number, radius: number, segId?: string): void {
  const dist = p1.distanceTo(p2);
  if (dist < 0.02) return;
  const isSelected = !!segId && segId === plan().selectedConduitSegId;
  const effRadius = isSelected ? radius * 1.65 : radius;
  const mat = isSelected
    ? new THREE.MeshStandardMaterial({
        color: SELECTED_CONDUIT_COLOR_3D,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.75,
        roughness: 0.2,
      })
    : new THREE.MeshStandardMaterial({ color, roughness: 0.42 });
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(effRadius, effRadius, dist, 10), mat);
  cyl.position.copy(new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5));
  cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
  if (segId) cyl.userData = { type: 'conduit', segId };
  groupElec.add(cyl);
}

// ------------------------------------------------------------------ Modelos 3D Realistas de Equipos Eléctricos
function buildRealisticDuplexOutlet3D(energized: boolean, accentHex: number): any {
  const g = new THREE.Group();
  // Chalupa 4×2" empotrada trasera
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.17, 0.055),
    new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.6 }),
  );
  box.position.z = -0.022;
  g.add(box);

  // Placa blanca/marfil biselada Eagle
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.135, 0.205, 0.018),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 }),
  );
  plate.position.z = 0.01;
  g.add(plate);

  const slotMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.8 });
  const faceMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 });
  const gndMat = new THREE.MeshStandardMaterial({ color: energized ? 0x10b981 : 0x1e293b, roughness: 0.4 });

  for (const fy of [0.046, -0.046]) {
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.012, 16), faceMat);
    face.rotation.x = Math.PI / 2;
    face.position.set(0, fy, 0.02);
    g.add(face);

    // Ranura Neutro (izquierda, más larga) y Fase (derecha)
    const slotN = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.024, 0.008), slotMat);
    slotN.position.set(-0.013, fy + 0.007, 0.025);
    const slotH = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.019, 0.008), slotMat);
    slotH.position.set(0.013, fy + 0.007, 0.025);
    // Polo a tierra inferior
    const gndPin = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.009, 10), gndMat);
    gndPin.rotation.x = Math.PI / 2;
    gndPin.position.set(0, fy - 0.015, 0.025);
    g.add(slotN, slotH, gndPin);
  }

  // Tornillo central
  const screw = new THREE.Mesh(
    new THREE.CylinderGeometry(0.005, 0.005, 0.006, 8),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.3 }),
  );
  screw.rotation.x = Math.PI / 2;
  screw.position.set(0, 0, 0.021);
  g.add(screw);

  // Halo sutil del color del circuito en el borde
  const rim = new THREE.Mesh(
    new THREE.BoxGeometry(0.145, 0.215, 0.006),
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: energized ? accentHex : 0x000000,
      emissiveIntensity: energized ? 0.35 : 0,
    }),
  );
  rim.position.z = 0.002;
  g.add(rim);
  return g;
}

function buildRealisticGfciOutlet3D(energized: boolean): any {
  const g = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.115, 0.175, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 }),
  );
  box.position.z = -0.024;
  g.add(box);

  // Placa Decora rectangular
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.145, 0.215, 0.018),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22 }),
  );
  plate.position.z = 0.01;
  g.add(plate);

  // Cuerpo rectangular GFCI
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.078, 0.148, 0.014),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.3 }),
  );
  body.position.z = 0.018;
  g.add(body);

  const slotMat = new THREE.MeshStandardMaterial({ color: 0x0f172a });
  for (const fy of [0.048, -0.048]) {
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.021, 0.008), slotMat);
    s1.position.set(-0.014, fy + 0.006, 0.025);
    const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.018, 0.008), slotMat);
    s2.position.set(0.014, fy + 0.006, 0.025);
    const gp = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.008, 10), slotMat);
    gp.rotation.x = Math.PI / 2;
    gp.position.set(0, fy - 0.013, 0.025);
    g.add(s1, s2, gp);
  }

  // Botón RESET (rojo) y botón TEST (negro) en el centro + LED verde
  const btnReset = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.016, 0.012),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 }),
  );
  btnReset.position.set(-0.015, 0, 0.027);
  const btnTest = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.016, 0.012),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }),
  );
  btnTest.position.set(0.015, 0, 0.027);
  const led = new THREE.Mesh(
    new THREE.SphereGeometry(0.005, 8, 8),
    new THREE.MeshStandardMaterial({
      color: energized ? 0x10b981 : 0x475569,
      emissive: energized ? 0x10b981 : 0x000000,
      emissiveIntensity: energized ? 0.9 : 0,
    }),
  );
  led.position.set(0.028, -0.018, 0.026);
  g.add(btnReset, btnTest, led);
  return g;
}

function buildRealistic240OutletOrHeater3D(isHeater: boolean, energized: boolean): any {
  const g = new THREE.Group();
  if (isHeater) {
    // Tanque calentador de agua cilíndrico blanco con conexiones roja y azul
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.72, 18),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.3, metalness: 0.15 }),
    );
    const capTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.222, 0.222, 0.05, 18),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.4 }),
    );
    capTop.position.y = 0.36;
    const hotPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.1, 10), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
    hotPipe.position.set(-0.08, 0.41, 0);
    const coldPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.1, 10), new THREE.MeshStandardMaterial({ color: 0x3b82f6 }));
    coldPipe.position.set(0.08, 0.41, 0);
    const pilot = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 10, 10),
      new THREE.MeshStandardMaterial({ color: energized ? 0xef4444 : 0x475569, emissive: energized ? 0xef4444 : 0x000000, emissiveIntensity: 0.8 }),
    );
    pilot.position.set(0, -0.15, 0.22);
    g.add(tank, capTop, hotPipe, coldPipe, pilot);
    return g;
  }

  // Receptáculo de Fuerza 240V 50A (NEMA 14-50R) sobre placa cuadrada 4×4" de acero inoxidable
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.16, 0.065),
    new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5, roughness: 0.4 }),
  );
  box.position.z = -0.028;
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.185, 0.185, 0.018),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.65, roughness: 0.25 }),
  );
  plate.position.z = 0.01;
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.062, 0.062, 0.024, 20),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }),
  );
  body.rotation.x = Math.PI / 2;
  body.position.z = 0.024;
  const slotMat = new THREE.MeshStandardMaterial({ color: energized ? 0xfbbf24 : 0x94a3b8, metalness: 0.7 });
  const sL = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.032, 0.008), slotMat);
  sL.position.set(-0.026, -0.005, 0.036);
  const sR = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.032, 0.008), slotMat);
  sR.position.set(0.026, -0.005, 0.036);
  const sN = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.026, 0.008), slotMat);
  sN.position.set(0, -0.032, 0.036);
  const gnd = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.008, 10), new THREE.MeshStandardMaterial({ color: 0x10b981 }));
  gnd.rotation.x = Math.PI / 2;
  gnd.position.set(0, 0.03, 0.036);
  g.add(box, plate, body, sL, sR, sN, gnd);
  return g;
}

function buildRealisticWallSwitch3D(label: string): any {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.125, 0.185, 0.016),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.22 }),
  );
  plate.position.z = 0.008;
  g.add(plate);

  const mods = label.toUpperCase().includes('SS') || label.includes('2') ? 2 : 1;
  for (let i = 0; i < mods; i++) {
    const ry = mods === 1 ? 0 : i === 0 ? 0.036 : -0.036;
    const rocker = new THREE.Mesh(
      new THREE.BoxGeometry(0.052, mods === 1 ? 0.088 : 0.052, 0.016),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3 }),
    );
    rocker.position.set(0, ry, 0.019);
    rocker.rotation.x = 0.14;
    const pip = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.006, 0.005),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.5 }),
    );
    pip.position.set(0, ry, 0.028);
    g.add(rocker, pip);
  }
  return g;
}

function buildRealisticLampOrFan3D(isFan: boolean, energized: boolean): { root: any; spinTarget?: any } {
  const g = new THREE.Group();
  if (isFan) {
    const canopy = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.11, 0.05, 14),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.4, roughness: 0.3 }),
    );
    canopy.position.y = 0.06;
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.14, 10),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.5 }),
    );
    const rotor = new THREE.Group();
    rotor.position.y = -0.05;
    const motor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.07, 18),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.35, roughness: 0.4 }),
    );
    rotor.add(motor);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.5 });
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.012, 0.11), bladeMat);
      const angle = (b * Math.PI) / 2;
      blade.position.set(Math.cos(angle) * 0.31, 0, Math.sin(angle) * 0.31);
      blade.rotation.y = -angle;
      rotor.add(blade);
    }
    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 14, 10),
      new THREE.MeshStandardMaterial({
        color: energized ? 0xfef08a : 0x64748b,
        emissive: energized ? 0xfacc15 : 0x000000,
        emissiveIntensity: energized ? 0.85 : 0,
      }),
    );
    globe.position.y = -0.05;
    rotor.add(globe);
    g.add(canopy, rod, rotor);
    return { root: g, spinTarget: rotor };
  }

  // Luminaria Panel LED superficial redondo 18W
  const frame = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.036, 20),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.2 }),
  );
  const diffuser = new THREE.Mesh(
    new THREE.CylinderGeometry(0.152, 0.152, 0.012, 20),
    new THREE.MeshStandardMaterial({
      color: energized ? 0xfef9c3 : 0x475569,
      emissive: energized ? 0xfde047 : 0x000000,
      emissiveIntensity: energized ? 0.9 : 0,
      roughness: 0.2,
    }),
  );
  diffuser.position.y = -0.018;
  g.add(frame, diffuser);
  return { root: g };
}

function buildRealisticPanelBoard3D(mainOn: boolean): any {
  const g = new THREE.Group();
  // Gabinete metálico NEMA 1
  const cab = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.58, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.45, roughness: 0.35 }),
  );
  // Frente muerto y ventana de breakers
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.5, 0.016),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.35, roughness: 0.3 }),
  );
  door.position.z = 0.072;
  const win = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.32, 0.014),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 }),
  );
  win.position.set(0, -0.02, 0.08);
  const statusBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.035, 0.016),
    new THREE.MeshStandardMaterial({
      color: mainOn ? 0x10b981 : 0xef4444,
      emissive: mainOn ? 0x10b981 : 0xef4444,
      emissiveIntensity: 0.65,
    }),
  );
  statusBar.position.set(0, 0.19, 0.082);
  g.add(cab, door, win, statusBar);
  return g;
}

export function rebuild3DElectrical(): void {
  if (!groupElec) return;
  clearGroup(groupElec);
  fanMeshes = [];
  const s = project();
  const p = plan();
  const ceilingH = p.wallHeightM || 2.8;
  const panelH = p.panelHeightM || 1.65;
  const switchH = p.switchHeightM || 1.2;
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  // 1. Tablero S.E.P. realista (arrastrable)
  const sep = buildRealisticPanelBoard3D(s.panelBoard.mainBreakerOn !== false);
  sep.position.set(s.panelBoard.x, panelH, s.panelBoard.z);
  sep.rotation.y = wallFacingRotationY(s.panelBoard.x, s.panelBoard.z);
  sep.userData = {
    draggable: { kind: 'panel', dragY: panelH, label: 'Caja Térmica S.E.P.' } satisfies Draggable3DMeta,
  };
  groupElec.add(sep);

  // 2. Cajas de registro en losa y tuberías troncales (con segId = TRK-J-x)
  s.junctionNodes.forEach((jn, jIdx) => {
    const isSel = jIdx === ui.selectedNodeIdx;
    const boxGrp = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.17, 0.09, 8),
      new THREE.MeshStandardMaterial({
        color: isSel ? 0xd946ef : 0x64748b,
        emissive: isSel ? 0xa21caf : 0x000000,
        emissiveIntensity: isSel ? 0.5 : 0,
        metalness: 0.5,
        roughness: 0.35,
      }),
    );
    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.175, 0.175, 0.018, 8),
      new THREE.MeshStandardMaterial({ color: isSel ? 0xf0abfc : 0xfacc15, roughness: 0.3 }),
    );
    lid.position.y = -0.048;
    boxGrp.add(body, lid);
    boxGrp.position.set(jn.x, ceilingH, jn.z);
    boxGrp.userData = {
      type: 'junction',
      boxId: jn.id,
      idx: jIdx,
      draggable: { kind: 'junction', idx: jIdx, dragY: ceilingH, label: `Caja ${jn.id}` } satisfies Draggable3DMeta,
    };
    groupElec.add(boxGrp);

    const trkSegId = `TRK-${jn.id}`;
    const parent = jn.parentNode && jn.parentNode !== 'SEP' ? s.junctionNodes.find((n) => n.id === jn.parentNode) : null;
    if (!parent) {
      // Subida desde el tablero S.E.P. hasta la losa
      addTube(V(s.panelBoard.x, panelH, s.panelBoard.z), V(s.panelBoard.x, ceilingH, s.panelBoard.z), 0xf59e0b, 0.032, trkSegId);
    }
    const start = parent ? V(parent.x, ceilingH, parent.z) : V(s.panelBoard.x, ceilingH, s.panelBoard.z);
    const corner = V(jn.x, ceilingH, start.z);
    addTube(start, corner, 0xf59e0b, 0.032, trkSegId);
    addTube(corner, V(jn.x, ceilingH, jn.z), 0xf59e0b, 0.032, trkSegId);
  });

  // 3. Salidas (principal + subDevices) con geometría realista y bajadas etiquetadas con segId = BR-C-x-i
  s.circuits.forEach((c, cIdx) => {
    const eng = computeCircuitNEC(c);
    const col = eng.isEnergized ? parseInt((c.color || '#10b981').replace('#', ''), 16) : 0x475569;
    const devices = [
      { x: c.x, z: c.z, nodeId: c.nodeId, iconType: c.iconType, mountY: c.mountY, name: c.name },
      ...(c.subDevices || []),
    ];
    devices.forEach((dev, dIdx) => {
      const type = dev.iconType || c.iconType;
      const isFan = type === 'fan';
      const isLamp = type === 'lamp' || isFan;
      const my =
        (dev.mountY as number | undefined) ||
        (isLamp ? ceilingH - 0.05 : type === 'heater' ? 1.35 : p.outletHeightM || 0.4);

      let model: any;
      if (isLamp) {
        const built = buildRealisticLampOrFan3D(isFan, eng.isEnergized);
        model = built.root;
        if (built.spinTarget && eng.isEnergized) fanMeshes.push(built.spinTarget);
      } else if (type === 'gfci') {
        model = buildRealisticGfciOutlet3D(eng.isEnergized);
        model.rotation.y = wallFacingRotationY(dev.x, dev.z);
      } else if (type === 'outlet240' || type === 'heater') {
        model = buildRealistic240OutletOrHeater3D(type === 'heater', eng.isEnergized);
        model.rotation.y = wallFacingRotationY(dev.x, dev.z);
      } else {
        model = buildRealisticDuplexOutlet3D(eng.isEnergized, col);
        model.rotation.y = wallFacingRotationY(dev.x, dev.z);
      }

      model.position.set(dev.x, my, dev.z);
      model.userData = {
        draggable: {
          kind: 'circuit',
          cIdx,
          subIdx: dIdx === 0 ? -1 : dIdx - 1,
          dragY: my,
          label: `${c.id} (${dev.name || c.name || 'Salida'})`,
        } satisfies Draggable3DMeta,
      };
      groupElec.add(model);

      const nodeId = (dev.nodeId as string | undefined) || c.nodeId;
      const node = s.junctionNodes.find((n) => n.id === nodeId) || s.junctionNodes[0];
      if (!node) return;
      const brSegId = `BR-${c.id}-${dIdx}`;
      const top = V(dev.x, ceilingH, dev.z);
      const corner = V(dev.x, ceilingH, node.z);
      addTube(V(node.x, ceilingH, node.z), corner, col, 0.019, brSegId);
      addTube(corner, top, col, 0.019, brSegId);
      addTube(top, V(dev.x, my, dev.z), col, 0.019, brSegId);
    });
  });

  // 4. Apagadores de pared Bticino y sus bajadas (segId = SW-1..N)
  s.switchControlLoops.forEach((sw, swIdx) => {
    const swSegId = `SW-${swIdx + 1}`;
    const swMesh = buildRealisticWallSwitch3D(sw.label || 'S');
    swMesh.position.set(sw.sx, switchH, sw.sz);
    swMesh.rotation.y = wallFacingRotationY(sw.sx, sw.sz);
    swMesh.userData = {
      draggable: {
        kind: 'switch',
        swIdx,
        dragY: switchH,
        label: `Apagador ${sw.label || 'S'}`,
      } satisfies Draggable3DMeta,
    };
    groupElec.add(swMesh);

    const topSw = V(sw.sx, ceilingH, sw.sz);
    const cornerSw = V(sw.sx, ceilingH, sw.tz);
    addTube(V(sw.tx, ceilingH, sw.tz), cornerSw, 0xa855f7, 0.016, swSegId);
    addTube(cornerSw, topSw, 0xa855f7, 0.016, swSegId);
    addTube(topSw, V(sw.sx, switchH, sw.sz), 0xa855f7, 0.016, swSegId);
  });

  // 5. Tramos manuales trazados por el usuario (MAN-*)
  for (const seg of p.conduitSegments || []) {
    if (!seg?.isManual) continue;
    addTube(V(seg.x1, ceilingH, seg.z1), V(seg.x2, ceilingH, seg.z2), 0x10b981, 0.024, seg.id);
  }
}

/** Renderiza un cuadro de la maqueta 3D bajo demanda. */
export function render3DFrame(): void {
  if (!renderer || !scene || !camera) return;
  renderer.render(scene, camera);
}
