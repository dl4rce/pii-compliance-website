import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const t = (en, de) => document.documentElement.lang === 'de' ? de : en;
const host = document.getElementById('board-viewer');
const stage = document.querySelector('.hardware-canvas');
const status = document.getElementById('board-view-status');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

async function init() {
  const probe = document.createElement('canvas');
  if (!probe.getContext('webgl2')) {
    status.textContent = t('3D is unavailable here. The static component illustration and buttons remain available.', '3D ist nicht verfügbar. Die Abbildung und die Bauteilliste bleiben nutzbar.');
    return;
  }
  const response = await fetch('assets/board-layout.json');
  if (!response.ok) throw new Error('Board layout unavailable');
  const layout = await response.json();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, .1, 1500);
  camera.up.set(0, 0, 1);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, canvas: probe });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setSize(600, 450, false);
  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', t('Interactive 3D PolarFire board. Drag to rotate; use view buttons and component list for keyboard control.', 'Interaktive PolarFire-Platine. Durch Ziehen oder mit den Pfeiltasten drehen.'));
  host.append(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.enableDamping = false;
  controls.rotateSpeed = .6;
  controls.minPolarAngle = .02;
  controls.maxPolarAngle = Math.PI * .88;
  controls.target.set(0, 0, 0);
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.ROTATE };
  scene.add(new THREE.HemisphereLight(0xe4f4ff, 0x335041, 2));
  const key = new THREE.DirectionalLight(0xfff0d7, 3);
  key.position.set(-80, -110, 150);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x9cc7ff, 1.5);
  fill.position.set(100, 100, 90);
  scene.add(fill);

  const board = new THREE.Group();
  scene.add(board);
  const selectable = [];
  const componentGroups = new Map();
  const markers = new Map();
  const animatedGroups = [];
  let explosion = 0;
  let desiredExplosion = 0;
  let animationFrame = null;
  let visible = true;
  let dragging = false;
  let selectedComponent = null;

  const mat = (color, metalness = 0, roughness = .65) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
  const materials = {
    pcb: mat(0x171c20, .15), chip: mat(0x272d32, .25), plastic: mat(0x171a1d),
    silver: mat(0xc9cfd2, .78, .28), gold: mat(0xd7b76b, .7, .35),
    ceramic: mat(0xa6a38f, .15), dark: mat(0x22272b), green: mat(0x6bb98a, .25),
    trace: mat(0xaaa980, .45)
  };

  function box(parent, width, depth, height, x, y, z, material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, depth, height), material);
    mesh.position.set(x, y, z + height / 2);
    parent.add(mesh);
    return mesh;
  }

  function cylinder(parent, radius, height, x, y, z, material) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 24), material);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(x, y, z + height / 2);
    parent.add(mesh);
    return mesh;
  }

  function label(parent, text, x, y, z, width, height, color = '#d7ddd9') {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const context = canvas.getContext('2d');
    context.fillStyle = color;
    context.font = '500 40px monospace';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    text.split('\n').forEach((line, i, lines) => context.fillText(line, 256, 64 + (i - (lines.length - 1) / 2) * 44));
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    mesh.position.set(x, y, z);
    parent.add(mesh);
  }

  function part(id, x, y, height, lift = 20) {
    const group = new THREE.Group();
    group.position.set(x, y, 0);
    group.userData.component = id;
    group.userData.lift = lift;
    group.userData.marker = new THREE.Vector3(0, 0, height + 4);
    board.add(group);
    animatedGroups.push(group);
    if (!componentGroups.has(id)) componentGroups.set(id, group);
    return group;
  }

  const { thickness } = layout.board;
  const shape = new THREE.Shape();
  const first = layout.board.outline[0];
  shape.moveTo(...first.start_mm);
  for (const segment of layout.board.outline) {
    if (segment.kind === 'line') shape.lineTo(...segment.end_mm);
    else shape.absarc(...segment.center_mm, segment.radius_mm,
      Math.atan2(segment.start_mm[1] - segment.center_mm[1], segment.start_mm[0] - segment.center_mm[0]),
      Math.atan2(segment.end_mm[1] - segment.center_mm[1], segment.end_mm[0] - segment.center_mm[0]), segment.clockwise);
  }
  for (const hole of layout.holes) {
    const cut = new THREE.Path();
    cut.absarc(hole.x, hole.y, hole.radius, 0, Math.PI * 2, true);
    shape.holes.push(cut);
  }
  const pcb = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 12 }), materials.pcb);
  board.add(pcb);
  for (const hole of layout.holes) {
    const washer = new THREE.Mesh(new THREE.RingGeometry(hole.radius, hole.radius + 1.1, 32), materials.gold);
    washer.position.set(hole.x, hole.y, thickness + .02);
    board.add(washer);
    if (hole.standoff) {
      cylinder(board, 1.7, 13, hole.x, hole.y, -13, materials.silver);
      cylinder(board, 2.4, .8, hole.x, hole.y, thickness, materials.silver);
      box(board, 2.7, .4, .12, hole.x, hole.y, thickness + .8, materials.dark);
    }
  }

  function chip(spec) {
    const g = part(spec.component, spec.x, spec.y, thickness + spec.height, spec.lift);
    const bottom = spec.side === 'bottom';
    const baseZ = bottom ? -spec.height : thickness;
    if (bottom) g.userData.marker.z = -spec.height - 4;
    const w = spec.width;
    const d = spec.depth;
    box(g, w, d, spec.height, 0, 0, baseZ, materials.chip);
    if (spec.kind === 'qfp') {
      for (let i = 0; i < 10; i++) {
        const x = (i / 9 - .5) * w * .85;
        box(g, .25, 1.3, .15, x, -d / 2, baseZ + .4, materials.silver);
        box(g, .25, 1.3, .15, x, d / 2, baseZ + .4, materials.silver);
      }
    }
    label(g, spec.text || spec.ref, 0, 0, bottom ? baseZ - .03 : thickness + spec.height + .03, w * .9, d * .7);
    if (!bottom) label(board, spec.ref, spec.x, spec.y - d / 2 - 1.1, thickness + .03, 4, 1.2);
    return g;
  }

  for (const spec of layout.chips) chip(spec);

  const ethernet = layout.ethernet;
  const jack = part('ethernet', ethernet.x, ethernet.y, 13, 30);
  box(jack, ethernet.width, ethernet.depth, ethernet.height, 0, 0, thickness, materials.silver);
  box(jack, .15, 12, 7.5, 10.88, 0, thickness + 1.8, materials.plastic);
  for (let i = 0; i < 8; i++) box(jack, .3, .35, 3, 10.98, (i - 3.5) * 1.1, thickness + 3.5, materials.gold);
  box(jack, .3, 2.5, 1.4, 10.98, -6.5, thickness + 8.8, materials.green);
  box(jack, .3, 2.5, 1.4, 10.98, 6.5, thickness + 8.8, materials.gold);
  label(jack, 'RJ45 / GbE', 0, 0, thickness + 12.02, 13, 5);

  function header(spec) {
    const g = part('expansion', spec.x, spec.y, 9, 28);
    const rows = spec.rows || 1;
    const columns = spec.pins / rows;
    const pitch = 2.54;
    const length = columns * pitch;
    const body = box(g, length, rows * pitch + 1.3, spec.female ? 7 : 2.5, 0, 0, thickness, materials.plastic);
    if (spec.rotate) g.rotation.z = Math.PI / 2;
    for (let col = 0; col < columns; col++) {
      for (let row = 0; row < rows; row++) {
        const x = (col - (columns - 1) / 2) * pitch;
        const y = (row - (rows - 1) / 2) * pitch;
        if (spec.female) box(g, 1.3, 1.3, .1, x, y, thickness + 7, materials.dark);
        else if (spec.rightAngle) box(g, .6, 8.5, .6, x, y - 3, thickness + 2.5, materials.gold);
        else box(g, .6, .6, 8.5, x, y, thickness, materials.gold);
      }
    }
    body.userData.component = 'expansion';
    return g;
  }
  layout.headers.forEach(header);

  for (const spec of layout.usb) {
    const g = part('power', spec.x, spec.y, 4, 20);
    box(g, 7.8, 8, 3.5, 0, 0, thickness, materials.silver);
    box(g, .2, 6.4, 2, -4, 0, thickness + .75, materials.plastic);
    label(board, spec.text, spec.x + 5.5, spec.y, thickness + .03, 9, 2.2);
  }
  const power = part('power', layout.power.x, layout.power.y, 10, 20);
  box(power, 9, 11, 9.5, 0, 0, thickness, materials.plastic);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, .2, 24), materials.silver);
  barrel.rotation.z = Math.PI / 2;
  barrel.position.set(-4.6, 0, thickness + 5);
  power.add(barrel);
  const socket = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, .3, 24), materials.dark);
  socket.rotation.z = Math.PI / 2;
  socket.position.copy(barrel.position).x -= .15;
  power.add(socket);

  const sd = part('storage', layout.storage.x, layout.storage.y, 0, -16);
  box(sd, 14.75, 15.2, 1.5, 0, 0, -1.5, materials.silver);
  box(sd, 11, 15, .8, 0, -3, -1.6, materials.dark);
  sd.userData.marker.z = -5;
  label(board, 'microSD\n(underside)', layout.storage.x, layout.storage.y, thickness + .03, 12, 4);
  const cameraSocket = part('expansion', layout.camera.x, layout.camera.y, 0, -15);
  box(cameraSocket, 7.5, 21.3, 1.8, 0, 0, -1.8, materials.dark);
  box(cameraSocket, 2, 20, .8, 3.5, 0, -2.2, materials.ceramic);

  const dip = part('expansion', layout.switches.x, layout.switches.y, 5, 18);
  box(dip, 24, 9, 4.5, 0, 0, thickness, materials.dark);
  for (let i = 0; i < 8; i++) {
    box(dip, 1.5, 3.2, .8, (i - 3.5) * 2.6, .6, thickness + 4.5, materials.silver);
    label(dip, String(i + 1), (i - 3.5) * 2.6, -2.7, thickness + 4.52, 1.4, 1);
  }
  for (const spec of layout.buttons) {
    const g = part('expansion', spec.x, spec.y, 3, 16);
    box(g, 5.5, 5.5, 2.5, 0, 0, thickness, materials.silver);
    cylinder(g, 1.6, 1, 0, 0, thickness + 2.5, materials.dark);
  }

  // Placement anchors come from ECAD; body shapes and heights are simplified.
  for (const spec of layout.passives) {
    const g = new THREE.Group();
    g.position.set(spec.x, spec.y, thickness);
    g.rotation.z = THREE.MathUtils.degToRad(spec.rotation);
    board.add(g);
    const material = spec.kind === 'dark' ? materials.dark : spec.kind === 'led' ? materials.gold : materials.ceramic;
    box(g, spec.width, spec.depth, spec.height, 0, 0, 0, material);
    box(g, .22, spec.depth, spec.height + .02, -spec.width / 2, 0, 0, materials.silver);
    box(g, .22, spec.depth, spec.height + .02, spec.width / 2, 0, 0, materials.silver);
  }
  label(board, 'PolarFire SoC\nDISCOVERY KIT', 0, -10, thickness + .04, 25, 7);
  label(board, '40-PIN EXPANSION', -8, 31, thickness + .04, 28, 2.5);

  board.traverse(object => {
    if (object.isMesh) {
      let owner = object;
      while (owner && !owner.userData.component) owner = owner.parent;
      if (owner?.userData.component) {
        object.userData.component = owner.userData.component;
        object.material = object.material.clone();
        selectable.push(object);
      }
    }
  });

  for (const [id, group] of componentGroups) {
    const button = document.createElement('button');
    button.className = 'board-marker';
    button.type = 'button';
    button.dataset.component = id;
    const source = document.querySelector(`.layer[data-component="${id}"]`);
    button.textContent = source.querySelector('.layer-number').textContent;
    button.setAttribute('aria-label', source.querySelector('strong').textContent);
    button.addEventListener('click', () => select(id));
    button.addEventListener('focus', () => select(id));
    host.append(button);
    markers.set(id, { button, group });
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerStart = null;
  function pick(event) {
    const box = renderer.domElement.getBoundingClientRect();
    pointer.set((event.clientX - box.left) / box.width * 2 - 1, -(event.clientY - box.top) / box.height * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObjects(selectable, false)[0]?.object.userData.component;
  }
  renderer.domElement.addEventListener('pointerdown', event => { pointerStart = [event.clientX, event.clientY]; dragging = false; });
  renderer.domElement.addEventListener('pointermove', event => {
    if (pointerStart && Math.hypot(event.clientX - pointerStart[0], event.clientY - pointerStart[1]) > 4) dragging = true;
    if (!pointerStart) {
      const id = pick(event);
      renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
      if (id) select(id);
    }
  });
  renderer.domElement.addEventListener('pointerup', event => {
    if (!dragging && pointerStart) {
      const id = pick(event);
      if (id) select(id);
    }
    pointerStart = null;
  });
  renderer.domElement.addEventListener('pointercancel', () => { pointerStart = null; });
  renderer.domElement.addEventListener('pointerleave', () => { pointerStart = null; });
  renderer.domElement.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const offset = camera.position.clone().sub(controls.target);
    const spherical = new THREE.Spherical().setFromVector3(new THREE.Vector3(offset.x, offset.z, offset.y));
    spherical.theta += event.key === 'ArrowLeft' ? -.15 : event.key === 'ArrowRight' ? .15 : 0;
    spherical.phi = THREE.MathUtils.clamp(spherical.phi + (event.key === 'ArrowUp' ? -.12 : event.key === 'ArrowDown' ? .12 : 0), .05, Math.PI * .85);
    const next = new THREE.Vector3().setFromSpherical(spherical);
    camera.position.set(next.x, next.z, next.y).add(controls.target);
    controls.update();
    requestRender();
  });

  function select(id, notify = true) {
    if (selectedComponent === id) return;
    selectedComponent = id;
    for (const mesh of selectable) {
      if (mesh.material.emissive) mesh.material.emissive.setHex(mesh.userData.component === id ? 0x153523 : 0x000000);
    }
    for (const [name, { button }] of markers) button.setAttribute('aria-pressed', String(name === id));
    if (notify) document.dispatchEvent(new CustomEvent('board-component', { detail: id }));
    requestRender();
  }
  document.addEventListener('board-select', event => select(event.detail, false));

  function positionMarkers() {
    board.updateMatrixWorld(true);
    for (const { button, group } of markers.values()) {
      const v = group.localToWorld(group.userData.marker.clone()).project(camera);
      button.style.left = `${(v.x + 1) / 2 * 100}%`;
      button.style.top = `${(-v.y + 1) / 2 * 100}%`;
      button.hidden = v.z < -1 || v.z > 1 || Math.abs(v.x) > .94 || Math.abs(v.y) > .94;
    }
  }

  function render() {
    animationFrame = null;
    if (!visible || document.hidden) return;
    const difference = desiredExplosion - explosion;
    explosion = reducedMotion.matches || Math.abs(difference) < .02 ? desiredExplosion : explosion + difference * .18;
    for (const group of animatedGroups) group.position.z = group.userData.lift * explosion;
    renderer.render(scene, camera);
    positionMarkers();
    if (Math.abs(desiredExplosion - explosion) > .01) requestRender();
  }
  function requestRender() {
    if (animationFrame === null) animationFrame = requestAnimationFrame(render);
  }
  controls.addEventListener('change', requestRender);

  function view(name) {
    const distance = 172;
    camera.position.copy(name === 'top' ? new THREE.Vector3(0, -.01, distance) : new THREE.Vector3(-95, -125, 145));
    controls.target.set(0, 0, name === 'top' ? 0 : -3);
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    controls.update();
    document.querySelectorAll('[data-board-view]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.boardView === name)));
    status.textContent = name === 'top' ? t('Top view · component positions follow the reference board.', 'Draufsicht · Positionen nach Platinendesign.') : t('3D view · drag to rotate, or select a component.', '3D-Ansicht · zum Drehen ziehen oder Bauteil auswählen.');
    requestRender();
  }
  document.querySelectorAll('[data-board-view]').forEach(button => button.addEventListener('click', () => view(button.dataset.boardView)));
  document.getElementById('board-explode').addEventListener('input', event => {
    desiredExplosion = Number(event.target.value) / 100;
    document.getElementById('board-explode-value').textContent = desiredExplosion === 0 ? t('Assembled', 'Montiert') : `${Math.round(desiredExplosion * 100)}% ${t('separated', 'getrennt')}`;
    requestRender();
  });
  document.getElementById('board-zoom-in').addEventListener('click', () => {
    camera.zoom = Math.min(1.7, camera.zoom + .15);
    camera.updateProjectionMatrix();
    requestRender();
  });
  document.getElementById('board-zoom-out').addEventListener('click', () => {
    camera.zoom = Math.max(.65, camera.zoom - .15);
    camera.updateProjectionMatrix();
    requestRender();
  });
  function resize() {
    const { width, height } = host.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    requestRender();
  }
  new ResizeObserver(resize).observe(host);
  new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    if (visible) requestRender();
  }, { rootMargin: '100px' }).observe(host);
  document.addEventListener('visibilitychange', requestRender);
  window.addEventListener('pagehide', () => {
    if (animationFrame !== null) cancelAnimationFrame(animationFrame);
    animationFrame = null;
    visible = false;
  });
  window.addEventListener('pageshow', () => { visible = true; requestRender(); });
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    if (animationFrame !== null) cancelAnimationFrame(animationFrame);
    animationFrame = null;
    visible = false;
    stage.classList.remove('is-3d');
    document.getElementById('board-3d-controls').hidden = true;
    status.textContent = t('3D paused by the browser. The static component illustration is available.', '3D pausiert. Die Abbildung bleibt verfügbar.');
  });
  stage.classList.add('is-3d');
  document.getElementById('board-3d-controls').hidden = false;
  resize();
  view('perspective');
  select('soc', false);
}

init().catch(() => {
  status.textContent = t('3D could not load. The static component illustration and buttons remain available.', '3D konnte nicht geladen werden. Die Abbildung und Bauteilliste bleiben nutzbar.');
});
