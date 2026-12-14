/*
 * The MSRE main control room in three.js: twelve 2-ft graphic panels in an arc centred on the
 * operator's console (ORNL-TM-729 Part IIA §1.3.2), the console with its rod, scram and load
 * controls (§2.6–2.8), the visitors' gallery glass behind, and the instruments on canvas textures.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { gsap } from 'gsap';
import * as I from './instruments.js';

const PANEL_W = 0.61, PANEL_H = 2.13, PANEL_Y = 1.07, ARC_R = 4.0, ARC_CENTER_Z = 0.9;
const TEX_W = 512, TEX_H = 1792;
const CONSOLE_W = 3.0;

export function createRoom(container, handlers) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch (err) {
    // No WebGL: the plant model and the control panel still work; the room is replaced by a notice.
    console.warn('WebGL unavailable, running without the 3D room', err);
    const note = document.createElement('div');
    note.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;color:#8f8a7a;font:300 18px Georgia,serif;text-align:center;padding:24px';
    note.textContent = 'This browser could not create a WebGL context, so the 3D control room is not shown. The reactor model and the control panel still run.';
    container.appendChild(note);
    return { update() {}, focus() {}, resize() {}, resetCharts() {}, views: [], camera: null, controls: null, webgl: false };
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0e1014);
  scene.fog = new THREE.Fog(0x0e1014, 14, 30);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 60);
  camera.position.set(0.8, 2.6, 4.6);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.0, -0.6); controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.52; controls.minDistance = 0.4; controls.maxDistance = 12;

  // ---------- lighting ----------
  scene.add(new THREE.HemisphereLight(0xe8eef6, 0x3a3630, 0.75));
  const key = new THREE.DirectionalLight(0xfff2dc, 0.6); key.position.set(2, 5, 3); scene.add(key);
  const fill = new THREE.DirectionalLight(0xcfe0ff, 0.25); fill.position.set(-3, 3, -2); scene.add(fill);

  // ---------- room shell ----------
  const floorTex = makeFloorTexture();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.6, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -1); scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshStandardMaterial({ color: 0xd8d6cc, roughness: 1 }));
  ceiling.rotation.x = Math.PI / 2; ceiling.position.set(0, 3.3, -1); scene.add(ceiling);
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xbfc4bd, roughness: 0.95 });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(16, 3.3), wallMat); backWall.position.set(0, 1.65, -6); scene.add(backWall);
  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.3), wallMat); leftWall.rotation.y = Math.PI / 2; leftWall.position.set(-8, 1.65, -1); scene.add(leftWall);
  const rightWall = leftWall.clone(); rightWall.rotation.y = -Math.PI / 2; rightWall.position.x = 8; scene.add(rightWall);
  // fluorescent fixtures
  const fixMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6e6, emissiveIntensity: 1.6 });
  for (const [x, z] of [[-2.4, -3], [0, -3], [2.4, -3], [-2.4, 0.2], [0, 0.2], [2.4, 0.2], [-2.4, 3.4], [0, 3.4], [2.4, 3.4]]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 0.3), fixMat); f.position.set(x, 3.27, z); scene.add(f);
  }
  const pl = new THREE.PointLight(0xfff1dd, 0.5, 9, 2); pl.position.set(0, 3.0, -1.5); scene.add(pl);
  const pl2 = new THREE.PointLight(0xfff1dd, 0.35, 9, 2); pl2.position.set(0, 3.0, 2.5); scene.add(pl2);

  // visitors' gallery: glass wall behind the console, dim room beyond
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.5), new THREE.MeshPhysicalMaterial({ color: 0x9fb8c8, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0, side: THREE.DoubleSide }));
  glass.position.set(0, 1.85, 5.0); scene.add(glass);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(9, 1.1, 0.25), wallMat); sill.position.set(0, 0.55, 5.0); scene.add(sill);
  const header = new THREE.Mesh(new THREE.BoxGeometry(9, 0.7, 0.25), wallMat); header.position.set(0, 2.95, 5.0); scene.add(header);
  for (let i = -4; i <= 4; i += 2) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.5, 0.08), new THREE.MeshStandardMaterial({ color: 0x444a55 })); m.position.set(i * 1.125, 1.85, 5.0); scene.add(m); }
  const galleryWall = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.3), new THREE.MeshStandardMaterial({ color: 0x3b3d42, roughness: 1 })); galleryWall.rotation.y = Math.PI; galleryWall.position.set(0, 1.65, 7.8); scene.add(galleryWall);
  const sign = makeSign('VISITORS  ·  REACTOR CONTROL ROOM  ·  BUILDING 7503'); sign.position.set(0, 2.72, 4.87); scene.add(sign);
  // wall clock
  const clockCanvas = document.createElement('canvas'); clockCanvas.width = clockCanvas.height = 256; const clockTex = new THREE.CanvasTexture(clockCanvas);
  const clock = new THREE.Mesh(new THREE.CircleGeometry(0.22, 48), new THREE.MeshStandardMaterial({ map: clockTex })); clock.position.set(0, 2.78, -5.98); scene.add(clock);

  // ---------- the main control board: 12 panels on an arc ----------
  const panels = [];
  const panelGroup = new THREE.Group(); scene.add(panelGroup);
  const defs = panelDefs();
  const span = 10 * (Math.PI / 180);
  for (let i = 0; i < 12; i++) {
    const theta = (i - 5.5) * span;
    const canvas = document.createElement('canvas'); canvas.width = TEX_W; canvas.height = TEX_H;
    const tex = new THREE.CanvasTexture(canvas); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(PANEL_W, PANEL_H), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.15 }));
    const body = new THREE.Mesh(new THREE.BoxGeometry(PANEL_W + 0.02, PANEL_H + 0.04, 0.6), new THREE.MeshStandardMaterial({ color: 0x9a9f98, roughness: 0.8 }));
    const g = new THREE.Group();
    g.position.set(ARC_R * Math.sin(theta), PANEL_Y, ARC_CENTER_Z - ARC_R * Math.cos(theta));
    g.rotation.y = -theta;
    face.position.z = 0.301; body.position.z = 0; g.add(body, face);
    panelGroup.add(g);
    panels.push({ i, def: defs[i], canvas, ctx: canvas.getContext('2d'), tex, group: g, theta });
  }
  // kick plate / base along the arc
  for (let i = 0; i < 12; i++) {
    const theta = (i - 5.5) * span;
    const b = new THREE.Mesh(new THREE.BoxGeometry(PANEL_W + 0.02, 0.1, 0.6), new THREE.MeshStandardMaterial({ color: 0x2a2c2a }));
    b.position.set(ARC_R * Math.sin(theta), 0.05, ARC_CENTER_Z - ARC_R * Math.cos(theta)); b.rotation.y = -theta; scene.add(b);
  }

  // ---------- operator's console ----------
  const consoleGroup = new THREE.Group(); consoleGroup.position.set(0, 0, 0.0); scene.add(consoleGroup);
  const deskMat = new THREE.MeshStandardMaterial({ color: 0xd9d6c8, roughness: 0.5 });
  const sideMat = new THREE.MeshStandardMaterial({ color: 0x8e9290, roughness: 0.8 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(CONSOLE_W, 0.72, 0.9), sideMat); base.position.set(0, 0.36, 0); consoleGroup.add(base);
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(CONSOLE_W + 0.04, 0.04, 0.42), deskMat); deskTop.position.set(0, 0.74, 0.24); consoleGroup.add(deskTop);
  // sloped control surface with its own canvas texture
  const slopeCanvas = document.createElement('canvas'); slopeCanvas.width = 2048; slopeCanvas.height = 512;
  const slopeTex = new THREE.CanvasTexture(slopeCanvas); slopeTex.encoding = THREE.sRGBEncoding; slopeTex.anisotropy = 4;
  const SLOPE_ANGLE = 0.33; // rises toward the panels, faces the operator
  const slopeBody = new THREE.Mesh(new THREE.BoxGeometry(CONSOLE_W, 0.03, 0.5), sideMat);
  slopeBody.position.set(0, 0.84, -0.22); slopeBody.rotation.x = SLOPE_ANGLE; consoleGroup.add(slopeBody);
  const slope = new THREE.Mesh(new THREE.PlaneGeometry(CONSOLE_W, 0.5), new THREE.MeshStandardMaterial({ map: slopeTex, roughness: 0.6 }));
  slope.position.copy(slopeBody.position).add(new THREE.Vector3(0, 0.016 * Math.cos(SLOPE_ANGLE), 0.016 * Math.sin(SLOPE_ANGLE)));
  slope.rotation.x = -Math.PI / 2 + SLOPE_ANGLE; consoleGroup.add(slope);
  const backRail = new THREE.Mesh(new THREE.BoxGeometry(CONSOLE_W, 0.25, 0.06), sideMat); backRail.position.set(0, 0.88, -0.46); consoleGroup.add(backRail);

  // controls on the slope: pushbuttons and the scram mushroom
  const controlsList = [];
  const slopeToWorld = (u, v) => { // u: -1..1 across, v: 0..1 front..back on the slope
    const local = new THREE.Vector3(u * CONSOLE_W / 2, 0.015, 0.25 - v * 0.5);
    local.applyAxisAngle(new THREE.Vector3(1, 0, 0), SLOPE_ANGLE); local.add(slopeBody.position); return local;
  };
  const btnGeo = new THREE.CylinderGeometry(0.017, 0.019, 0.014, 20);
  const addButton = (id, u, v, color, big = false) => {
    const geo = big ? new THREE.CylinderGeometry(0.045, 0.04, 0.03, 28) : btnGeo;
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.1, emissive: color, emissiveIntensity: 0.0 });
    const m = new THREE.Mesh(geo, mat);
    const p = slopeToWorld(u, v); m.position.copy(p); m.rotation.x = SLOPE_ANGLE;
    m.userData = { id, color, base: p.clone(), big };
    consoleGroup.add(m); controlsList.push(m); return m;
  };
  // layout (left to right): SALT | RODS 1 2 3 | SCRAM | SERVO | LOAD
  const L = defsConsoleLayout();
  for (const b of L.buttons) addButton(b.id, b.u, b.v, b.color, b.big);

  // telephone, microphone, log book
  const phone = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.16), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 })); phone.position.set(0.95, 0.795, 0.2); consoleGroup.add(phone);
  const handset = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 12), phone.material); handset.rotation.z = Math.PI / 2; handset.position.set(0.95, 0.85, 0.16); consoleGroup.add(handset);
  const micBase = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.02, 20), phone.material); micBase.position.set(0.55, 0.77, 0.3); consoleGroup.add(micBase);
  const micStem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.32, 8), new THREE.MeshStandardMaterial({ color: 0xaaaaaa, metalness: 0.8, roughness: 0.3 })); micStem.position.set(0.55, 0.93, 0.3); micStem.rotation.x = 0.3; consoleGroup.add(micStem);
  const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.08, 10), new THREE.MeshStandardMaterial({ color: 0x999999, metalness: 0.9, roughness: 0.25 })); mic.position.set(0.55, 1.09, 0.25); mic.rotation.x = 0.3; consoleGroup.add(mic);
  const book = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.025, 0.4), new THREE.MeshStandardMaterial({ color: 0xeee8d8, roughness: 0.9 })); book.position.set(-0.55, 0.77, 0.26); book.rotation.y = -0.15; consoleGroup.add(book);
  const chart = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 16), new THREE.MeshStandardMaterial({ color: 0xf4efdc })); chart.rotation.z = Math.PI / 2; chart.position.set(-1.1, 0.79, 0.3); consoleGroup.add(chart);
  // chair
  const chairMat = new THREE.MeshStandardMaterial({ color: 0x4a4e52, roughness: 0.7 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.46), chairMat); seat.position.set(0, 0.47, 0.95); scene.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.4, 0.05), chairMat); back.position.set(0, 0.75, 1.17); scene.add(back);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.44, 12), new THREE.MeshStandardMaterial({ color: 0x888888 })); post.position.set(0, 0.24, 0.95); scene.add(post);
  const feet = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 5), new THREE.MeshStandardMaterial({ color: 0x777777 })); feet.position.set(0, 0.02, 0.95); scene.add(feet);
  // a second desk (data logger) on the right
  const desk2 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.75, 0.7), sideMat); desk2.position.set(3.4, 0.375, 1.2); desk2.rotation.y = -0.4; scene.add(desk2);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.9, 0.7), new THREE.MeshStandardMaterial({ color: 0x6d7570, roughness: 0.8 })); cab.position.set(-4.6, 0.95, 1.4); scene.add(cab);

  // ---------- strip charts (state lives here, drawn by panel defs) ----------
  const charts = {
    counts: new I.StripChart({ min: 1, max: 1e7, log: true, pens: [{ color: '#1a4ea3', get: r => r.countRate }], samplesPerSec: 1, length: 300 }),
    logn: new I.StripChart({ min: 1e-8, max: 15, log: true, grid: 9, pens: [{ color: '#b1221a', get: r => Math.max(r.powerMW, 1e-8) }, { color: '#1a4ea3', get: r => periodToScale(r.period) * 15 }], samplesPerSec: 1, length: 300 }),
    linear: new I.StripChart({ min: 0, max: 100, pens: [{ color: '#b1221a', get: r => r.linearPct }, { color: '#1a4ea3', get: r => 10 + 8 * r.rangeIdx }], samplesPerSec: 1, length: 300 }),
    temps: new I.StripChart({ min: 800, max: 1400, grid: 6, pens: [{ color: '#b1221a', get: r => r.Tout_F }, { color: '#1a4ea3', get: r => r.Tin_F }, { color: '#2a8a3a', get: r => r.Trad_F }], samplesPerSec: 1, length: 300 }),
    load: new I.StripChart({ min: 0, max: 10, pens: [{ color: '#b1221a', get: r => r.powerMW }, { color: '#1a4ea3', get: r => r.heatBalanceMW }], samplesPerSec: 1, length: 300 }),
  };

  // ---------- interaction: raycast on console controls ----------
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
  let hover = null, pressed = null;
  const pick = (ev) => {
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(controlsList, false);
    return hits.length ? hits[0].object : null;
  };
  renderer.domElement.addEventListener('pointermove', ev => {
    if (pressed) return;
    const h = pick(ev);
    if (h !== hover) { hover = h; renderer.domElement.style.cursor = h ? 'pointer' : ''; handlers.onHover?.(h ? h.userData.id : null, ev); }
  });
  renderer.domElement.addEventListener('pointerdown', ev => {
    const h = pick(ev);
    if (h) { pressed = h; controls.enabled = false; h.position.copy(h.userData.base).add(new THREE.Vector3(0, -0.004, 0)); handlers.onPress?.(h.userData.id); ev.stopImmediatePropagation(); }
  }, { capture: true });
  const release = () => { if (pressed) { pressed.position.copy(pressed.userData.base); handlers.onRelease?.(pressed.userData.id); pressed = null; controls.enabled = true; } };
  window.addEventListener('pointerup', release); window.addEventListener('pointercancel', release); renderer.domElement.addEventListener('pointerleave', release);

  // ---------- camera presets ----------
  const views = {
    overview: { pos: [0.8, 2.6, 4.6], tgt: [0, 1.0, -0.6] },
    console: { pos: [0, 1.75, 1.15], tgt: [0, 0.85, -0.2] },
    rods: { pos: [0.15, 1.45, 0.35], tgt: [0.05, 0.85, -0.3] },
    nuclear: panelView(4), rodpanel: panelView(5), load: panelView(7), temps: panelView(9), graphic: panelView(1), safety: panelView(10), salt: panelView(8),
    gallery: { pos: [0, 1.7, 7.2], tgt: [0, 1.0, -1] },
  };
  function panelView(i) {
    const theta = (i - 5.5) * span;
    const r = ARC_R - 1.7;
    return { pos: [r * Math.sin(theta), 1.35, ARC_CENTER_Z - r * Math.cos(theta)], tgt: [ARC_R * Math.sin(theta), 1.15, ARC_CENTER_Z - ARC_R * Math.cos(theta)] };
  }
  function focus(name, immediate = false) {
    const v = views[name]; if (!v) return;
    if (immediate) { camera.position.set(...v.pos); controls.target.set(...v.tgt); controls.update(); return; }
    gsap.to(camera.position, { x: v.pos[0], y: v.pos[1], z: v.pos[2], duration: 1.1, ease: 'power2.inOut' });
    gsap.to(controls.target, { x: v.tgt[0], y: v.tgt[1], z: v.tgt[2], duration: 1.1, ease: 'power2.inOut' });
  }

  // ---------- resize ----------
  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize); resize();

  // ---------- update ----------
  let frame = 0; let lastClockMin = -1;
  const annState = new Map(); // alarm -> {on, ack}
  function update(r, simDt, simClock, extra) {
    frame++;
    for (const c of Object.values(charts)) c.push(r, simDt);
    // annunciator bookkeeping (new alarms blink until acknowledged)
    for (const a of r.alarms) if (!annState.has(a)) annState.set(a, { ack: false });
    for (const k of [...annState.keys()]) if (!r.alarms.includes(k)) annState.delete(k);
    if (extra?.ack) for (const v of annState.values()) v.ack = true;
    // redraw two panels per frame (each ~10 Hz)
    for (const p of panels) if (frame === 1 || p.i % 6 === frame % 6) { p.def.draw(p.ctx, r, charts, annState, extra); p.tex.needsUpdate = true; }
    if (frame % 3 === 0) { drawConsoleSlope(slopeCanvas.getContext('2d'), r, L, extra); slopeTex.needsUpdate = true; }
    // button lamps
    for (const m of controlsList) {
      const lit = L.lit(m.userData.id, r, extra);
      m.material.emissiveIntensity = (lit ? 0.9 : 0) + (m === hover ? 0.35 : 0);
    }
    // wall clock: shift starts at 23:00 on the given date; hands follow simulated time
    const minutes = Math.floor(simClock / 60);
    if (minutes !== lastClockMin) { lastClockMin = minutes; drawClock(clockCanvas.getContext('2d'), 23 * 60 + simClock / 60); clockTex.needsUpdate = true; }
    controls.update();
    renderer.render(scene, camera);
  }
  function resetCharts() { for (const c of Object.values(charts)) c.reset(); annState.clear(); }

  return { update, focus, resize, resetCharts, views: Object.keys(views), camera, controls, webgl: true };
}

// ===================================================================================
// console slope: labels and small indicators around the physical buttons
function defsConsoleLayout() {
  const R = I.RED, G = '#2f8f55', W = '#d9d5c8', Y = '#e0a62a', B = '#3b6fb6';
  const buttons = [
    // SALT (left)
    { id: 'fuelpump', u: -0.90, v: 0.70, color: G }, { id: 'coolpump', u: -0.90, v: 0.40, color: G }, { id: 'heaters', u: -0.78, v: 0.70, color: Y },
    { id: 'thaw', u: -0.78, v: 0.40, color: B }, { id: 'fill', u: -0.66, v: 0.70, color: W }, { id: 'drain', u: -0.66, v: 0.40, color: W },
    // RODS 1,2,3: OUT (up) / IN (down)
    { id: 'rod1-out', u: -0.42, v: 0.72, color: W }, { id: 'rod1-in', u: -0.42, v: 0.40, color: W },
    { id: 'rod2-out', u: -0.30, v: 0.72, color: W }, { id: 'rod2-in', u: -0.30, v: 0.40, color: W },
    { id: 'rod3-out', u: -0.18, v: 0.72, color: W }, { id: 'rod3-in', u: -0.18, v: 0.40, color: W },
    // SCRAM + reset + servo
    { id: 'scram', u: 0.0, v: 0.62, color: R, big: true }, { id: 'reset', u: 0.0, v: 0.22, color: W },
    { id: 'servo', u: 0.15, v: 0.72, color: G }, { id: 'servomode', u: 0.15, v: 0.40, color: B },
    // LOAD (right)
    { id: 'blower1', u: 0.40, v: 0.72, color: G }, { id: 'blower3', u: 0.40, v: 0.40, color: G },
    { id: 'doors-up', u: 0.54, v: 0.72, color: W }, { id: 'doors-down', u: 0.54, v: 0.40, color: W },
    { id: 'damper-close', u: 0.68, v: 0.72, color: W }, { id: 'damper-open', u: 0.68, v: 0.40, color: W },
    { id: 'setpt-up', u: 0.86, v: 0.72, color: W }, { id: 'setpt-down', u: 0.86, v: 0.40, color: W },
  ];
  const lit = (id, r, x) => ({
    fuelpump: r.fuelFlow > 0.5, coolpump: r.coolFlow > 0.5, heaters: r.heaters, thaw: r.freezeValve !== 'frozen', fill: x?.fillCmd > 0, drain: x?.fillCmd < 0,
    scram: r.scrammed, reset: false, servo: r.servo, servomode: r.servoMode === 'temp', blower1: r.blowers[0], blower3: r.blowers[1],
  }[id] || false);
  return { buttons, lit };
}

function drawConsoleSlope(ctx, r, L, x) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.fillStyle = '#d7d4c6'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(0,0,0,.06)'; ctx.fillRect(0, 0, W, 6); ctx.fillRect(0, H - 6, W, 6);
  const toX = u => (u + 1) / 2 * W, toY = v => (1 - v) * H;   // v=1 is the back (top of texture)
  const label = (u, v, text, size = 15, color = '#222', weight = 700) => { ctx.fillStyle = color; ctx.font = I.font(size, weight); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, toX(u), toY(v)); };
  const group = (u0, u1, text) => { ctx.strokeStyle = '#555'; ctx.lineWidth = 2; ctx.strokeRect(toX(u0), 22, toX(u1) - toX(u0), H - 44); I.nameplate(ctx, toX((u0 + u1) / 2) - 70, 10, 140, 26, text); };
  group(-0.97, -0.58, 'SALT SYSTEMS'); group(-0.50, -0.10, 'CONTROL RODS'); group(-0.08, 0.24, 'SAFETY · SERVO'); group(0.32, 0.97, 'LOAD CONTROL  S-24');
  // SALT labels
  label(-0.90, 0.88, 'FUEL PUMP', 13); label(-0.90, 0.56, 'ON/OFF', 11, '#555', 500); label(-0.90, 0.24, 'COOLANT PUMP', 13);
  label(-0.78, 0.88, 'HEATERS', 13); label(-0.78, 0.24, 'THAW FV-103', 13);
  label(-0.66, 0.88, 'FILL', 13); label(-0.66, 0.24, 'DRAIN', 13);
  I.readout(ctx, toX(-0.97) + 8, toY(0.12), 150, 36, 'LOOP FILL', `${(r.fill * 100).toFixed(0)} %`);
  I.readout(ctx, toX(-0.80) + 8, toY(0.12), 180, 36, 'FV-103', r.freezeValve.toUpperCase());
  // RODS
  for (let i = 0; i < 3; i++) {
    const u = -0.42 + i * 0.12;
    label(u, 0.90, `ROD ${i + 1}`, 15); label(u, 0.57, 'OUT  ↑', 11, '#555', 600); label(u, 0.25, 'IN  ↓', 11, '#555', 600);
    I.readout(ctx, toX(u) - 50, toY(0.12), 100, 36, 'WITHDRAWN', `${(60 - r.rods[i]).toFixed(1)}"`);
  }
  // SCRAM / servo
  label(0.0, 0.92, 'MANUAL SCRAM', 15, I.RED); label(0.0, 0.08, 'RESET', 12);
  label(0.15, 0.90, 'SERVO', 13); label(0.15, 0.57, r.servo ? 'ON' : 'OFF', 11, '#555'); label(0.15, 0.25, r.servoMode === 'temp' ? 'OUTLET TEMP' : 'FLUX', 11);
  I.readout(ctx, toX(0.08), toY(0.12), 170, 36, 'SET POINT', r.servoMode === 'temp' ? `${x?.toutSetF ?? 1225} °F` : fmtPower(x?.fluxSet ?? 1));
  // LOAD
  label(0.40, 0.90, 'MAIN BLOWER 1', 13); label(0.40, 0.25, 'MAIN BLOWER 3', 13);
  label(0.54, 0.90, 'RADIATOR DOORS', 13); label(0.54, 0.57, 'RAISE', 11, '#555'); label(0.54, 0.25, 'LOWER', 11, '#555');
  label(0.68, 0.90, 'BYPASS DAMPER', 13); label(0.68, 0.57, 'CLOSE', 11, '#555'); label(0.68, 0.25, 'OPEN', 11, '#555');
  label(0.86, 0.90, 'SERVO SET PT', 13); label(0.86, 0.57, '+', 14, '#555'); label(0.86, 0.25, '−', 14, '#555');
  I.readout(ctx, toX(0.33) + 6, toY(0.12), 130, 36, 'DOORS', `${(r.doors * 100).toFixed(0)} %`);
  I.readout(ctx, toX(0.47) + 6, toY(0.12), 130, 36, 'DAMPER', `${(r.damper * 100).toFixed(0)} %`);
  I.readout(ctx, toX(0.61) + 6, toY(0.12), 130, 36, 'LOAD', `${(r.load * 100).toFixed(0)} %`);
  I.readout(ctx, toX(0.75) + 6, toY(0.12), 210, 36, 'HEAT BALANCE', `${r.heatBalanceMW.toFixed(2)} MW`);
  // mode lamps
  const mode = r.powerMW < 1 ? (r.fill < 0.999 ? 'PREFILL' : 'OPERATE · START') : 'OPERATE · RUN';
  I.nameplate(ctx, toX(-0.07), toY(0.47), 280, 24, `MODE  ${mode}`);
}
const fmtPower = mw => mw >= 1 ? `${mw.toFixed(1)} MW` : mw >= 1e-3 ? `${(mw * 1e3).toFixed(0)} kW` : `${(mw * 1e6).toFixed(0)} W`;

// ===================================================================================
// panels
function periodToScale(T) { // inverse-period meter: −0.2 .. +1 (1/s) mapped to 0..1
  const inv = Number.isFinite(T) ? 1 / T : 0;
  return Math.min(1, Math.max(0, (inv + 0.2) / 1.2));
}
function linearRange(P) { // range switch: full-scale 10 kW, 100 kW, 1 MW, 10 MW
  const ranges = [1e-2, 1e-1, 1, 10];
  let idx = ranges.findIndex(fs => P <= fs * 0.95); if (idx < 0) idx = 3;
  return { idx, fs: ranges[idx], pct: Math.min(100, P / ranges[idx] * 100), label: ['10 kW', '100 kW', '1 MW', '10 MW'][idx] };
}
const ALARM_TILES = [
  ['SHORT PERIOD', 'FLUX HIGH', 'ROD SCRAM', 'LOAD SCRAM'], ['HIGH OUTLET TEMP', 'LOW RADIATOR\nSALT TEMP', 'RADIATOR FROZEN', 'FUEL SALT\nFREEZING'],
  ['FUEL PUMP OFF', 'COOLANT PUMP OFF', 'FREEZE VALVE\nOPEN', 'FILL / DRAIN\nIN PROGRESS'], ['HEATERS OFF', 'SERVO ON', 'ROD AT\nUPPER LIMIT', 'BLOWER 3 OFF'],
];
function tiles(group, r, annState, x) {
  const map = {
    'SHORT PERIOD': r.alarms.includes('SHORT PERIOD'), 'FLUX HIGH': r.powerMW > 10, 'ROD SCRAM': r.scrammed, 'LOAD SCRAM': r.scrammed && r.doors > 0.02,
    'HIGH OUTLET TEMP': r.alarms.includes('HIGH OUTLET TEMP'), 'LOW RADIATOR\nSALT TEMP': r.alarms.includes('LOW RADIATOR SALT TEMP'), 'RADIATOR FROZEN': r.alarms.includes('RADIATOR FROZEN'), 'FUEL SALT\nFREEZING': r.alarms.includes('FUEL SALT FREEZING'),
    'FUEL PUMP OFF': r.alarms.includes('FUEL PUMP OFF'), 'COOLANT PUMP OFF': r.alarms.includes('COOLANT PUMP OFF'), 'FREEZE VALVE\nOPEN': r.freezeValve === 'open', 'FILL / DRAIN\nIN PROGRESS': (x?.fillCmd || 0) !== 0 && r.fill > 0 && r.fill < 1,
    'HEATERS OFF': !r.heaters, 'SERVO ON': r.servo, 'ROD AT\nUPPER LIMIT': r.rods.some(v => v < 0.5), 'BLOWER 3 OFF': !r.blowers[1] && r.powerMW > 2,
  };
  return ALARM_TILES[group].map(t => ({ text: t, on: !!map[t], ack: annState.get(t.replace('\n', ' '))?.ack ?? !['SHORT PERIOD', 'ROD SCRAM', 'FLUX HIGH', 'RADIATOR FROZEN', 'FUEL SALT\nFREEZING', 'HIGH OUTLET TEMP'].includes(t), color: ['ROD SCRAM', 'RADIATOR FROZEN', 'FUEL SALT\nFREEZING', 'FLUX HIGH'].includes(t) ? I.RED : I.AMBER }));
}

function panelDefs() {
  const W = TEX_W, H = TEX_H;
  const head = (ctx, title, sub) => { I.panelBackground(ctx, W, H); I.nameplate(ctx, 40, 36, W - 80, 54, title, sub); };
  return [
    { name: 'FUEL PUMP', draw(ctx, r) {
      head(ctx, 'FUEL PUMP', 'Lubrication · Speed · Bowl level');
      I.meter(ctx, 60, 130, 180, 180, { label: 'PUMP SPEED', unit: 'rpm', min: 0, max: 1500, value: r.fuelFlow * 1180, ticks: 5, minor: 3 });
      I.meter(ctx, 270, 130, 180, 180, { label: 'BOWL LEVEL', unit: '%', min: 0, max: 100, value: 55 + 5 * Math.sin(r.t / 7) * r.fuelFlow, ticks: 5 });
      I.meter(ctx, 60, 340, 180, 180, { label: 'MOTOR CURRENT', unit: 'amps', min: 0, max: 100, value: r.fuelFlow > 0.5 ? 52 + 3 * Math.sin(r.t / 3) : 0, ticks: 5 });
      I.meter(ctx, 270, 340, 180, 180, { label: 'OIL FLOW', unit: 'gpm', min: 0, max: 6, value: 4.1, ticks: 6, minor: 1 });
      I.vessel(ctx, 180, 620, 150, 220, 'FUEL\nPUMP\nBOWL', I.tempColor(r.Tout_F));
      I.pipe(ctx, [[255, 840], [255, 980]], I.tempColor(r.Tout_F), 14, r.fuelFlow, r.t);
      I.readout(ctx, 60, 1000, 390, 50, 'FUEL SALT FLOW', `${(r.fuelFlow * 1200).toFixed(0)} gpm`);
      I.readout(ctx, 60, 1060, 390, 50, 'OVERFLOW TANK', `${(12 + 3 * r.fuelFlow).toFixed(1)} %`);
      I.toggle(ctx, 80, 1180, 120, 60, 'MOTOR', r.fuelFlow > 0.5, 'RUN', 'STOP');
      I.toggle(ctx, 310, 1180, 120, 60, 'OIL PUMP', true);
      I.nameplate(ctx, 60, 1300, 390, 36, 'FUEL SALT CIRCULATING PUMP  FP-1', '1180 rpm · 1200 gpm · 50 gpm spray to strip Xe');
      I.nameplate(ctx, 60, 1400, 390, 300, 'ORNL-TM-728 §5.4', ''); ctx.fillStyle = '#ddd'; ctx.font = I.font(15, 500); ctx.textAlign = 'left';
      wrap(ctx, 'The sump pump bowl is the surge space of the fuel loop; salt sprayed into its gas space strips xenon and krypton, reducing Xe-135 poisoning about six-fold.', 80, 1470, 350, 22);
    } },
    { name: 'FUEL SALT SYSTEM', draw(ctx, r, c, ann, x) {
      head(ctx, 'FUEL SALT SYSTEM', 'Graphic panel');
      I.annunciator(ctx, 40, 100, W - 80, 110, tiles(0, r, ann, x), 4);
      // mimic: reactor vessel, outlet pipe up to pump, HX to the right (continued on panel 8)
      const Tout = r.Tout_F, Tin = r.Tin_F;
      I.pipe(ctx, [[256, 560], [256, 420], [400, 420], [400, 330]], I.tempColor(Tout), 16, r.fuelFlow, r.t);
      I.pipe(ctx, [[120, 330], [120, 420], [180, 420], [180, 900], [256, 900], [256, 820]], I.tempColor(Tin), 16, r.fuelFlow, r.t);
      I.vessel(ctx, 176, 560, 160, 260, 'REACTOR\nVESSEL\ngraphite core', I.tempColor((Tout + Tin) / 2));
      I.vessel(ctx, 350, 240, 100, 90, 'FUEL\nPUMP', I.tempColor(Tout));
      I.vessel(ctx, 70, 240, 100, 90, 'FROM\nHX', I.tempColor(Tin));
      // rods drawn into the vessel
      for (let i = 0; i < 3; i++) { const x0 = 220 + i * 36; ctx.fillStyle = '#222'; ctx.fillRect(x0 - 5, 520, 10, 40 + (r.rods[i] / 60) * 200); }
      ctx.fillStyle = '#111'; ctx.font = I.font(12, 600); ctx.textAlign = 'center'; ctx.fillText('CONTROL RODS 1 2 3', 256, 505);
      I.readout(ctx, 40, 930, 210, 56, 'OUTLET TEMP TE-100', `${Tout.toFixed(0)} °F`);
      I.readout(ctx, 262, 930, 210, 56, 'INLET TEMP TE-101', `${Tin.toFixed(0)} °F`);
      I.readout(ctx, 40, 996, 210, 56, 'ΔT CORE', `${(Tout - Tin).toFixed(1)} °F`);
      I.readout(ctx, 262, 996, 210, 56, 'GRAPHITE', `${r.Tg_F.toFixed(0)} °F`);
      I.readout(ctx, 40, 1062, 432, 56, 'NET REACTIVITY (computed)', `${(r.rho * 1e5).toFixed(0)} pcm   rods ${(r.rhoRods * 1e5).toFixed(0)}  temp ${(r.rhoFb * 1e5).toFixed(0)}  circ ${(r.rhoCirc * 1e5).toFixed(0)}`);
      I.meter(ctx, 60, 1160, 180, 180, { label: 'FUEL FLOW', unit: 'gpm', min: 0, max: 1500, value: r.fuelFlow * 1200, ticks: 5, minor: 3 });
      I.meter(ctx, 270, 1160, 180, 180, { label: 'PUMP BOWL PRESS', unit: 'psig', min: 0, max: 20, value: 5 + r.fuelFlow * 0.5, ticks: 4, minor: 5 });
      I.nameplate(ctx, 60, 1400, 390, 36, 'FUEL SALT  LiF-BeF₂-ZrF₄-UF₄', '65 · 29.1 · 5 · 0.9 mole %   liquidus 813°F');
      ctx.fillStyle = '#222'; ctx.font = I.font(15, 500); ctx.textAlign = 'left';
      wrap(ctx, 'Red is hot salt out of the core (design 1225°F), orange is salt returning from the heat exchanger (1175°F). Rods: 1 regulating, 2 and 3 shim. All three fully in = 6.7% Δk/k.', 60, 1480, 390, 22);
    } },
    { name: 'COUNT RATE', draw(ctx, r, c) {
      head(ctx, 'WIDE-RANGE COUNTING CHANNEL', 'Fission chamber · source range');
      I.meter(ctx, 60, 130, 390, 230, { label: 'COUNT RATE', unit: 'counts / sec', min: 1, max: 1e7, value: r.countRate, log: true, ticks: 7, minor: 1 });
      c.counts.draw(ctx, 60, 400, 390, 760, 'LOG COUNT RATE  RR-8101');
      I.counter(ctx, 60, 1200, 390, 90, String(Math.round(r.countRate)).padStart(8, '0'), 'SCALER  counts / sec');
      I.readout(ctx, 60, 1310, 390, 56, 'CHAMBER POSITION', 'IN  ·  guide tube 2');
      ctx.fillStyle = '#222'; ctx.font = I.font(15, 500); ctx.textAlign = 'left';
      wrap(ctx, 'The only instrument that sees the reactor at source level. On the approach to critical, plot 1/counts against rod position: the line heads for zero at the critical position.', 60, 1420, 390, 22);
    } },
    { name: 'LOG N · PERIOD', draw(ctx, r, c) {
      head(ctx, 'LOG N  ·  PERIOD', 'Nuclear safety channels A · B · C');
      I.meter(ctx, 40, 130, 210, 210, { label: 'LOG POWER', unit: 'MW', min: 1e-8, max: 15, value: Math.max(r.powerMW, 1e-8), log: true, ticks: 9, minor: 1, redFrom: 12 });
      I.meter(ctx, 262, 130, 210, 210, { label: 'PERIOD', unit: 'seconds', min: 0, max: 1, value: periodToScale(r.period), ticks: 6, minor: 1, redFrom: periodToScale(5), fmt: v => ['−5', '∞', '10', '5', '3.3', '2.5', '1'][Math.round(v * 6)] });
      c.logn.draw(ctx, 60, 380, 390, 760, 'LOG N & PERIOD  RR-8102', 'red: log power   blue: 1/period');
      I.readout(ctx, 60, 1180, 390, 56, 'PERIOD', Number.isFinite(r.period) ? `${r.period > 0 ? '+' : ''}${Math.abs(r.period) > 999 ? '∞' : r.period.toFixed(1)} s` : '∞');
      I.readout(ctx, 60, 1246, 390, 56, 'LOG POWER', fmtPower(r.powerMW));
      const trip = r.period > 0 && r.period < 1;
      for (let k = 0; k < 3; k++) { I.lamp(ctx, 110 + k * 140, 1350, 14, trip, I.RED); ctx.fillStyle = '#222'; ctx.font = I.font(13, 700); ctx.textAlign = 'center'; ctx.fillText(`PERIOD TRIP ${'ABC'[k]}`, 110 + k * 140, 1385); }
      ctx.fillStyle = '#222'; ctx.font = I.font(15, 500); ctx.textAlign = 'left';
      wrap(ctx, 'Period = time for power to grow e-fold. Two of three channels at a positive period of 1 s or less scram the rods (ORNL-TM-733). Keep it above 30 s while you pull rods.', 60, 1430, 390, 22);
    } },
    { name: 'LINEAR POWER', draw(ctx, r, c) {
      head(ctx, 'LINEAR POWER', 'Compensated ion chambers 1 · 2');
      const lr = linearRange(r.powerMW);
      I.meter(ctx, 40, 130, 140, 140, { label: 'CHANNEL 1', unit: '% of range', min: 0, max: 100, value: lr.pct, ticks: 5 });
      I.meter(ctx, 186, 130, 140, 140, { label: 'CHANNEL 2', unit: '% of range', min: 0, max: 100, value: lr.pct * (1 + 0.01 * Math.sin(r.t)), ticks: 5 });
      I.meter(ctx, 332, 130, 140, 140, { label: 'HEAT BALANCE', unit: 'MW', min: 0, max: 10, value: r.heatBalanceMW, ticks: 5, redFrom: 8.1 });
      // range flag (the Series 360 visual readout above the recorder)
      ctx.fillStyle = '#0d0e10'; I.roundRect(ctx, 60, 290, 390, 60, 4); ctx.fill();
      ctx.fillStyle = '#f6e9b0'; ctx.font = I.font(30, 700, true); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(`RANGE  ${lr.label}  FULL SCALE`, 256, 320);
      c.linear.draw(ctx, 60, 370, 390, 760, 'LINEAR POWER  RR-8100', 'left 40%: range step   right 60%: % of range');
      I.readout(ctx, 60, 1170, 390, 60, 'REACTOR POWER (nuclear)', fmtPower(r.powerMW));
      I.readout(ctx, 60, 1240, 390, 60, 'HEAT BALANCE (coolant ΔT × flow)', `${r.heatBalanceMW.toFixed(2)} MW`);
      ctx.fillStyle = '#222'; ctx.font = I.font(15, 500); ctx.textAlign = 'left';
      wrap(ctx, 'This is the recorder in the famous photograph: Alvin Weinberg wrote “6000 FULL-POWER HOURS!” on its chart in 1967. The range flag above it is legible from the visitors’ gallery.', 60, 1340, 390, 22);
      I.nameplate(ctx, 60, 1480, 390, 36, 'FLUX TRIP  12 MW   ·   PUMP OFF  12 kW', '');
    } },
    { name: 'CONTROL RODS', draw(ctx, r, c, ann, x) {
      head(ctx, 'CONTROL ROD POSITION', 'Synchro receivers · coarse');
      I.annunciator(ctx, 40, 100, W - 80, 110, tiles(3, r, ann, x), 4);
      for (let i = 0; i < 3; i++) I.rodDial(ctx, 40 + i * 148, 240, 140, 200, 60 - r.rods[i], `ROD ${i + 1}`, { lower: r.rods[i] > 59.5, upper: r.rods[i] < 0.5 });
      for (let i = 0; i < 3; i++) I.counter(ctx, 40 + i * 148, 460, 140, 56, (60 - r.rods[i]).toFixed(1).padStart(4, '0'), 'INCHES');
      // rod worth curve
      ctx.fillStyle = I.DIAL_CREAM; ctx.fillRect(60, 560, 390, 300); ctx.strokeStyle = '#333'; ctx.strokeRect(60, 560, 390, 300);
      ctx.strokeStyle = '#1a4ea3'; ctx.lineWidth = 2; ctx.beginPath();
      for (let k = 0; k <= 60; k++) { const u = k / 60, w = u - Math.sin(2 * Math.PI * u) / (2 * Math.PI); const px = 60 + 390 * (1 - u), py = 850 - 280 * w; k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.stroke();
      for (let i = 0; i < 3; i++) { const u = r.rods[i] / 60, w = u - Math.sin(2 * Math.PI * u) / (2 * Math.PI); I.lamp(ctx, 60 + 390 * (1 - u), 850 - 280 * w, 7, true, [I.RED, I.GREEN, I.AMBER][i]); }
      ctx.fillStyle = '#222'; ctx.font = I.font(12, 600); ctx.textAlign = 'center'; ctx.fillText('INTEGRAL ROD WORTH  (0 → 2.8% Δk/k, one rod)  ←withdrawn', 256, 880);
      I.readout(ctx, 60, 910, 390, 56, 'TOTAL ROD REACTIVITY', `${(r.rhoRods * 1e5).toFixed(0)} pcm`);
      I.readout(ctx, 60, 976, 390, 56, 'NET REACTIVITY', `${(r.rho * 1e5).toFixed(0)} pcm   (${(r.rho / r.beta_t).toFixed(2)} $)`);
      I.toggle(ctx, 70, 1090, 110, 60, 'SERVO', r.servo); I.toggle(ctx, 200, 1090, 110, 60, 'MODE', r.servoMode === 'temp', 'TEMP', 'FLUX'); I.toggle(ctx, 330, 1090, 110, 60, 'SCRAM RELAY', !r.scrammed, 'SET', 'TRIP');
      ctx.fillStyle = '#222'; ctx.font = I.font(15, 500); ctx.textAlign = 'left';
      wrap(ctx, 'Three flexible rods of gadolinium oxide elements in Hastelloy thimbles, 60 in. travel at 0.5 in/s. Each rod 2.8% Δk/k alone, 6.7% all three. Scram: magnetic clutch releases, on the seat in 1.3 s.', 60, 1190, 390, 22);
      I.nameplate(ctx, 60, 1340, 390, 36, 'β = 0.65% (U-235)   β = 0.26% (U-233)', 'circulating fuel loses ~0.2% to the external loop');
    } },
    { name: 'HEAT EXCHANGER', draw(ctx, r, c, ann, x) {
      head(ctx, 'PRIMARY HEAT EXCHANGER', 'Graphic panel');
      I.annunciator(ctx, 40, 100, W - 80, 110, tiles(1, r, ann, x), 4);
      I.pipe(ctx, [[60, 300], [120, 300], [120, 420]], I.tempColor(r.Tout_F), 16, r.fuelFlow, r.t);
      I.pipe(ctx, [[120, 700], [120, 820], [60, 820]], I.tempColor(r.Tin_F), 16, r.fuelFlow, r.t);
      I.pipe(ctx, [[450, 820], [392, 820], [392, 700]], I.tempColor(r.Tcool_in_F), 12, r.coolFlow, r.t);
      I.pipe(ctx, [[392, 420], [392, 300], [450, 300]], I.tempColor(r.Tcool_out_F), 12, r.coolFlow, r.t);
      I.vessel(ctx, 90, 420, 332, 280, 'SHELL & TUBE\n159 tubes\nfuel in shell · coolant in tubes', I.tempColor((r.Tout_F + r.Tcool_out_F) / 2));
      ctx.fillStyle = '#111'; ctx.font = I.font(12, 700); ctx.textAlign = 'left'; ctx.fillText('FUEL IN', 60, 285); ctx.fillText('FUEL OUT', 60, 850); ctx.textAlign = 'right'; ctx.fillText('COOLANT OUT', 450, 285); ctx.fillText('COOLANT IN', 450, 850);
      I.readout(ctx, 40, 900, 210, 56, 'FUEL IN', `${r.Tout_F.toFixed(0)} °F`); I.readout(ctx, 262, 900, 210, 56, 'FUEL OUT', `${r.Tin_F.toFixed(0)} °F`);
      I.readout(ctx, 40, 966, 210, 56, 'COOLANT IN', `${r.Tcool_in_F.toFixed(0)} °F`); I.readout(ctx, 262, 966, 210, 56, 'COOLANT OUT', `${r.Tcool_out_F.toFixed(0)} °F`);
      I.readout(ctx, 40, 1032, 432, 56, 'HEAT TRANSFERRED', `${r.heatBalanceMW.toFixed(2)} MW`);
      I.meter(ctx, 60, 1120, 180, 180, { label: 'COOLANT FLOW', unit: 'gpm', min: 0, max: 1000, value: r.coolFlow * 850, ticks: 5 });
      I.meter(ctx, 270, 1120, 180, 180, { label: 'ΔP SHELL', unit: 'psi', min: 0, max: 40, value: 24 * r.fuelFlow * r.fuelFlow, ticks: 4, minor: 5 });
      ctx.fillStyle = '#222'; ctx.font = I.font(15, 500); ctx.textAlign = 'left';
      wrap(ctx, 'Fuel salt gives its heat to a second salt, ⁷LiF-BeF₂ (coolant), which carries it to the radiator. Transit time core→HX 3.8 s, HX→core 8.7 s: the loop remembers what you did ten seconds ago.', 60, 1350, 390, 22);
    } },
    { name: 'RADIATOR · LOAD', draw(ctx, r, c, ann, x) {
      head(ctx, 'RADIATOR  ·  LOAD CONTROL', 'Doors · bypass damper · blowers 1 & 3');
      I.meter(ctx, 40, 130, 140, 140, { label: 'INLET DOOR', unit: '% open', min: 0, max: 100, value: r.doors * 100, ticks: 5 });
      I.meter(ctx, 186, 130, 140, 140, { label: 'OUTLET DOOR', unit: '% open', min: 0, max: 100, value: r.doors * 100, ticks: 5 });
      I.meter(ctx, 332, 130, 140, 140, { label: 'BYPASS DAMPER', unit: '% closed', min: 0, max: 100, value: r.damper * 100, ticks: 5 });
      // radiator graphic: tube bank, doors as grey slabs, airflow
      ctx.fillStyle = '#1b1c1e'; ctx.fillRect(60, 300, 390, 330);
      for (let row = 0; row < 10; row++) for (let k = 0; k < 12; k++) { ctx.fillStyle = I.tempColor(r.Trad_F + 20 * (row / 10)); ctx.beginPath(); ctx.arc(85 + k * 31, 325 + row * 31, 9, 0, Math.PI * 2); ctx.fill(); }
      const doorH = (1 - r.doors) * 330;
      ctx.fillStyle = '#7d8280'; ctx.fillRect(60, 300, 390, doorH); ctx.fillStyle = '#eee'; ctx.font = I.font(14, 700); ctx.textAlign = 'center'; if (doorH > 24) ctx.fillText('RADIATOR DOORS', 256, 300 + doorH / 2 + 5);
      I.readout(ctx, 40, 650, 210, 56, 'RADIATOR SALT', `${r.Trad_F.toFixed(0)} °F`); I.readout(ctx, 262, 650, 210, 56, 'AIR OUT', `${r.Tair_F.toFixed(0)} °F`);
      I.readout(ctx, 40, 716, 210, 56, 'LOAD', `${(r.load * 100).toFixed(0)} %`); I.readout(ctx, 262, 716, 210, 56, 'HEAT REJECTED', `${r.heatBalanceMW.toFixed(2)} MW`);
      I.toggle(ctx, 70, 820, 110, 60, 'BLOWER 1', r.blowers[0], 'RUN', 'OFF'); I.toggle(ctx, 200, 820, 110, 60, 'BLOWER 3', r.blowers[1], 'RUN', 'OFF'); I.toggle(ctx, 330, 820, 110, 60, 'LOAD SCRAM', !(r.scrammed), 'SET', 'TRIP');
      c.load.draw(ctx, 60, 920, 390, 560, 'POWER vs HEAT BALANCE  MW', 'red: nuclear   blue: heat balance');
      ctx.fillStyle = '#222'; ctx.font = I.font(14, 500); ctx.textAlign = 'left';
      wrap(ctx, 'Two 250 hp axial blowers push air over 120 tubes of coolant salt. The MSRE had no turbine: the radiator was the load. Coolant salt freezes at 858°F — low load at high air flow will freeze it.', 60, 1560, 390, 21);
    } },
    { name: 'COOLANT · DRAIN TANKS', draw(ctx, r, c, ann, x) {
      head(ctx, 'COOLANT SALT  ·  DRAIN TANKS', 'Graphic panel');
      I.annunciator(ctx, 40, 100, W - 80, 110, tiles(2, r, ann, x), 4);
      I.vessel(ctx, 60, 240, 110, 80, 'COOLANT\nPUMP', I.tempColor(r.Tcool_out_F));
      I.pipe(ctx, [[170, 280], [300, 280], [300, 380]], I.tempColor(r.Tcool_out_F), 12, r.coolFlow, r.t);
      I.vessel(ctx, 220, 380, 160, 120, 'RADIATOR', I.tempColor(r.Trad_F));
      I.pipe(ctx, [[300, 500], [300, 560], [115, 560], [115, 320]], I.tempColor(r.Tcool_in_F), 12, r.coolFlow, r.t);
      I.readout(ctx, 40, 600, 210, 50, 'COOLANT PUMP', r.coolFlow > 0.5 ? 'RUNNING' : 'STOPPED'); I.readout(ctx, 262, 600, 210, 50, 'COOLANT FLOW', `${(r.coolFlow * 850).toFixed(0)} gpm`);
      // drain tanks with fill level
      const fillLevel = 1 - r.fill;
      for (let k = 0; k < 2; k++) {
        const tx = 70 + k * 150; ctx.fillStyle = '#333'; I.roundRect(ctx, tx, 720, 110, 260, 20); ctx.fill();
        ctx.fillStyle = I.tempColor(1200); ctx.fillRect(tx + 8, 720 + 260 - 8 - (k === 0 ? fillLevel : 0) * 244, 94, (k === 0 ? fillLevel : 0) * 244);
        ctx.fillStyle = '#eee'; ctx.font = I.font(13, 700); ctx.textAlign = 'center'; ctx.fillText(`FUEL DRAIN TANK ${k + 1}`, tx + 55, 705);
      }
      ctx.fillStyle = '#333'; I.roundRect(ctx, 370, 720, 90, 260, 20); ctx.fill(); ctx.fillStyle = '#eee'; ctx.fillText('FLUSH TANK', 415, 705);
      // freeze valve
      const fv = r.freezeValve;
      ctx.fillStyle = fv === 'frozen' ? '#8fb3d9' : fv === 'thawing' ? I.AMBER : I.tempColor(1200); ctx.fillRect(100, 650, 50, 60);
      ctx.fillStyle = '#222'; ctx.font = I.font(12, 700); ctx.textAlign = 'left'; ctx.fillText(`FV-103  ${fv.toUpperCase()}`, 160, 685);
      I.readout(ctx, 40, 1000, 210, 56, 'LOOP INVENTORY', `${(r.fill * 100).toFixed(0)} %`); I.readout(ctx, 262, 1000, 210, 56, 'TANK 1 LEVEL', `${(fillLevel * 100).toFixed(0)} %`);
      I.readout(ctx, 40, 1066, 432, 56, 'LOOP HEATERS', r.heaters ? 'ON  — holding 1200°F' : 'OFF');
      I.toggle(ctx, 70, 1180, 110, 60, 'HEATERS', r.heaters); I.toggle(ctx, 200, 1180, 110, 60, 'FV-103 AIR', fv === 'frozen', 'COOL', 'OFF'); I.toggle(ctx, 330, 1180, 110, 60, 'He PRESS', (x?.fillCmd || 0) > 0, 'FILL', 'VENT');
      ctx.fillStyle = '#222'; ctx.font = I.font(14, 500); ctx.textAlign = 'left';
      wrap(ctx, 'No mechanical valves in the salt lines. A freeze valve is a flattened pipe with a frozen salt plug; cooling air keeps it frozen, heaters thaw it. Drain tanks have cooling thimbles for decay heat.', 60, 1290, 390, 21);
    } },
    { name: 'TEMPERATURES', draw(ctx, r, c) {
      head(ctx, 'TEMPERATURE RECORDERS', 'Thermocouples · °F');
      c.temps.draw(ctx, 60, 120, 390, 760, 'SALT TEMPERATURES  RR-8103', 'red: outlet   blue: inlet   green: radiator');
      I.readout(ctx, 40, 920, 210, 56, 'REACTOR OUTLET', `${r.Tout_F.toFixed(0)} °F`); I.readout(ctx, 262, 920, 210, 56, 'REACTOR INLET', `${r.Tin_F.toFixed(0)} °F`);
      I.readout(ctx, 40, 986, 210, 56, 'RADIATOR SALT', `${r.Trad_F.toFixed(0)} °F`); I.readout(ctx, 262, 986, 210, 56, 'GRAPHITE', `${r.Tg_F.toFixed(0)} °F`);
      I.readout(ctx, 40, 1052, 432, 56, 'SERVO SET POINT (outlet)', `${r.toutSetF} °F`);
      I.meter(ctx, 60, 1140, 180, 180, { label: 'OUTLET TEMP', unit: '°F', min: 1000, max: 1400, value: r.Tout_F, ticks: 4, minor: 5, redFrom: 1300 });
      I.meter(ctx, 270, 1140, 180, 180, { label: 'RADIATOR SALT', unit: '°F', min: 800, max: 1200, value: r.Trad_F, ticks: 4, minor: 5 });
      ctx.fillStyle = '#222'; ctx.font = I.font(15, 500); ctx.textAlign = 'left';
      wrap(ctx, 'Outlet-temperature trip at 1300°F. Design point 1225°F out, 1175°F in at 8 MW. Below ~950°F in the radiator the coolant is close to freezing.', 60, 1370, 390, 22);
    } },
    { name: 'SAFETY SYSTEM', draw(ctx, r) {
      head(ctx, 'SAFETY SYSTEM', 'Two-of-three coincidence · jumper board');
      const rows = [['PERIOD < 1 s', r.period > 0 && r.period < 1 && r.powerMW > 1e-6], ['FLUX > 12 MW', r.powerMW > 12], ['FLUX > 12 kW · PUMP OFF', r.fuelFlow < 0.5 && r.powerMW > 0.012], ['OUTLET > 1300°F', r.Tout_F > 1300], ['ROD SCRAM RELAY', r.scrammed], ['LOAD SCRAM (doors)', r.scrammed && r.doors > 0.02]];
      rows.forEach(([t, on], k) => {
        const y = 140 + k * 70; ctx.fillStyle = '#1c1d1f'; I.roundRect(ctx, 50, y, 412, 56, 6); ctx.fill();
        for (let ch = 0; ch < 3; ch++) I.lamp(ctx, 90 + ch * 40, y + 28, 11, on, I.RED);
        ctx.fillStyle = '#eee'; ctx.font = I.font(16, 700); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(t, 220, y + 28);
      });
      I.readout(ctx, 50, 580, 412, 56, 'TRIPS THIS SHIFT', String(r.trips.length));
      ctx.fillStyle = '#eee'; ctx.font = I.font(13, 500); ctx.textAlign = 'left';
      r.trips.slice(-5).forEach((t, k) => { ctx.fillStyle = '#222'; ctx.fillText(`${formatClock(t.t)}  ${t.why}`, 60, 670 + k * 24); });
      // jumper board
      ctx.fillStyle = '#1c1d1f'; ctx.fillRect(50, 820, 412, 520);
      for (let yy = 0; yy < 12; yy++) for (let xx = 0; xx < 10; xx++) { ctx.fillStyle = '#444'; ctx.beginPath(); ctx.arc(72 + xx * 41, 845 + yy * 42, 7, 0, Math.PI * 2); ctx.fill(); if ((xx * 7 + yy * 3) % 5 === 0) { ctx.strokeStyle = '#c8b36a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(72 + xx * 41, 845 + yy * 42); ctx.lineTo(72 + ((xx + 1) % 10) * 41, 845 + ((yy + 1) % 12) * 42); ctx.stroke(); } }
      I.nameplate(ctx, 150, 1350, 212, 30, 'JUMPER BOARD', '');
      ctx.fillStyle = '#222'; ctx.font = I.font(15, 500); ctx.textAlign = 'left';
      wrap(ctx, 'Safety circuits are independent of the control circuits and wired two-of-three. Jumpers on this board document every bypassed interlock — an entry in the log for each.', 60, 1420, 390, 22);
    } },
    { name: 'OFF-GAS · RADIATION', draw(ctx, r) {
      head(ctx, 'OFF-GAS  ·  PROCESS RADIATION', 'Stack monitors · cell atmosphere');
      I.meter(ctx, 60, 130, 180, 180, { label: 'STACK ACTIVITY', unit: 'cpm', min: 10, max: 1e6, value: 300 + r.powerMW * 40 + 50 * Math.sin(r.t / 5), log: true, ticks: 5, minor: 1 });
      I.meter(ctx, 270, 130, 180, 180, { label: 'CELL PRESSURE', unit: 'psig', min: -5, max: 5, value: -2 + 0.2 * Math.sin(r.t / 11), ticks: 5 });
      I.meter(ctx, 60, 340, 180, 180, { label: 'OFF-GAS FLOW', unit: 'l/min', min: 0, max: 10, value: 4.2 + 0.3 * Math.sin(r.t / 3), ticks: 5 });
      I.meter(ctx, 270, 340, 180, 180, { label: 'CELL O₂', unit: '%', min: 0, max: 21, value: 2.5, ticks: 3, minor: 7, redFrom: 5 });
      ctx.fillStyle = '#222'; ctx.font = I.font(15, 500); ctx.textAlign = 'left';
      wrap(ctx, 'Fission gases leave the pump bowl with the helium cover gas and decay for 47 hours in a holdup line and charcoal beds. In 1965–66 oil vapour polymerised in these lines and delayed the approach to power for months.', 60, 580, 390, 22);
      I.nameplate(ctx, 60, 760, 390, 36, 'REACTOR CELL ATMOSPHERE  N₂ · O₂ < 5%', '');
      I.nameplate(ctx, 60, 820, 390, 36, `FUEL LOADING  ${r.fuelName}`, '');
      const hours = (r.t / 3600).toFixed(2);
      I.readout(ctx, 60, 900, 390, 56, 'SHIFT CLOCK', formatClock(r.t));
      I.readout(ctx, 60, 966, 390, 56, 'CRITICAL HOURS THIS SHIFT', hours);
      ctx.fillStyle = '#222'; ctx.font = I.font(15, 500); ctx.textAlign = 'left';
      wrap(ctx, 'Operating record 1965–69: 13,172 equivalent full-power hours; fuel pump 19,405 h; coolant pump 23,566 h. Critical about 80% of the time through 1967.', 60, 1060, 390, 22);
    } },
  ];
}

function wrap(ctx, text, x, y, w, lh) {
  const words = text.split(' '); let line = '';
  for (const word of words) { const t = line ? line + ' ' + word : word; if (ctx.measureText(t).width > w && line) { ctx.fillText(line, x, y); y += lh; line = word; } else line = t; }
  if (line) ctx.fillText(line, x, y);
}
export function formatClock(t) { const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = Math.floor(t) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`; }

function makeFloorTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const ctx = c.getContext('2d');
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { ctx.fillStyle = (x + y) % 2 ? '#6e7470' : '#5a615d'; ctx.fillRect(x * 64, y * 64, 64, 64); ctx.fillStyle = 'rgba(255,255,255,.05)'; for (let k = 0; k < 20; k++) ctx.fillRect(x * 64 + Math.random() * 64, y * 64 + Math.random() * 64, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 5); t.encoding = THREE.sRGBEncoding; return t;
}
function makeSign(text) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 128; const ctx = c.getContext('2d');
  ctx.fillStyle = '#111'; ctx.fillRect(0, 0, c.width, c.height); ctx.fillStyle = '#f3efe4'; ctx.font = I.font(56, 700); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 1024, 64);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  return new THREE.Mesh(new THREE.PlaneGeometry(4.0, 0.25), new THREE.MeshStandardMaterial({ map: t }));
}
function drawClock(ctx, minutesOfDay) {
  const W = 256; ctx.clearRect(0, 0, W, W);
  ctx.fillStyle = '#f4f1e8'; ctx.beginPath(); ctx.arc(128, 128, 124, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#222'; ctx.lineWidth = 6; ctx.stroke();
  for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2; const r1 = 116, r2 = i % 5 ? 108 : 100; ctx.lineWidth = i % 5 ? 2 : 4; ctx.beginPath(); ctx.moveTo(128 + r1 * Math.sin(a), 128 - r1 * Math.cos(a)); ctx.lineTo(128 + r2 * Math.sin(a), 128 - r2 * Math.cos(a)); ctx.stroke(); }
  const h = (minutesOfDay / 60) % 12, m = minutesOfDay % 60;
  const hand = (a, len, w) => { ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(128 + len * Math.sin(a), 128 - len * Math.cos(a)); ctx.stroke(); };
  ctx.strokeStyle = '#111'; hand(h / 12 * Math.PI * 2, 65, 7); hand(m / 60 * Math.PI * 2, 95, 5);
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(128, 128, 6, 0, Math.PI * 2); ctx.fill();
}
