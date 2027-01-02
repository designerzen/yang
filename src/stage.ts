import { landscape, treeline } from './landscape';
import {
  ACESFilmicToneMapping, BufferAttribute, BufferGeometry, CircleGeometry, Color, DirectionalLight, DynamicDrawUsage, Fog, Group, HemisphereLight, Line, LineBasicMaterial,
  Mesh, MeshBasicMaterial, MeshLambertMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, RingGeometry, Scene, Shape, ShapeGeometry, Vector3, WebGLRenderer, CanvasTexture, SRGBColorSpace,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import type { Figure } from './figure';
import type { Motion, Print } from './motion';
import type { TimedMovement, TimedPhase } from './timeline';

export type View = 'guided' | 'film' | 'behind' | 'face' | 'side' | 'above' | 'hands' | 'feet' | 'free';
export type Overlay = 'weight' | 'prints' | 'paths' | 'turn';

const PINE = '#173321', STRAW = '#d8c07f', SILK = '#f2a3bd', MIST = '#e9efe0';
const TRAIL = 72;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Stage {
  readonly renderer: WebGLRenderer;
  readonly camera = new PerspectiveCamera(32, 1, 0.1, 60);
  readonly controls: OrbitControls;
  private scene = new Scene();
  private labels: Mesh[] = [];
  private world = new Group();
  private sun = new DirectionalLight('#fff0d2', 2.9);
  private prints: { mesh: Mesh; print: Print }[] = [];
  private trails: Record<'L' | 'R', { past: Line2; next: Line2 }>;
  private discs: Record<'L' | 'R', { fill: Mesh; ring: Mesh }>;
  private plumb: Line; private dot: Mesh;
  private needles: { hip: Mesh; chest: Mesh };
  private groups: Record<Overlay, Group> = { weight: new Group(), prints: new Group(), paths: new Group(), turn: new Group() };
  private focus = new Vector3(0, 0.9, 0);
  private goal = { az: 0, el: 0.14, dist: 5.2, y: 0.88 };
  private cur = { az: 0, el: 0.14, dist: 5.2, y: 0.88 };
  private headroom = 0;
  view: View = 'guided';
  mirrored = false;
  calm = false;
  onUserOrbit: () => void = () => {};

  constructor(canvas: HTMLCanvasElement, private figure: Figure, private motion: Motion) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.scene.background = new Color(PINE);
    this.scene.fog = new Fog(PINE, 9, 23);

    this.scene.add(new HemisphereLight('#d9ead8', '#3f4a34', 1.35));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1536, 1536);
    Object.assign(this.sun.shadow.camera, { left: -2, right: 2, top: 2.4, bottom: -1.6, near: 1, far: 14 });
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.009; this.sun.shadow.radius = 3;
    const rim = new DirectionalLight('#cfe6e0', 2.2); rim.position.set(-4, 3.5, -5);
    this.scene.add(this.sun, this.sun.target, rim, this.world);
    this.world.add(this.ground(), figure, ...Object.values(this.groups));

    const ink = (color: string, width: number, opacity: number) => new LineMaterial({ color, linewidth: width, transparent: true, opacity, depthWrite: false });
    const trail = (c: string) => {
      const mk = (w: number, o: number) => { const l = new Line2(new LineGeometry(), ink(c, w, o)); l.frustumCulled = false; this.groups.paths.add(l); return l; };
      return { past: mk(3.5, 0.95), next: mk(1.5, 0.45) };
    };
    this.trails = { L: trail(STRAW), R: trail('#8fd0c4') };

    const disc = (c: string) => {
      const fill = new Mesh(new CircleGeometry(0.17, 48), new MeshBasicMaterial({ color: c, transparent: true, opacity: 0.5, depthWrite: false }));
      const ring = new Mesh(new RingGeometry(0.165, 0.172, 64), new MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, depthWrite: false }));
      for (const m of [fill, ring]) { m.rotation.x = -Math.PI / 2; this.groups.weight.add(m); }
      return { fill, ring };
    };
    this.discs = { L: disc(STRAW), R: disc('#8fd0c4') };
    this.plumb = new Line(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(6), 3).setUsage(DynamicDrawUsage)), new LineBasicMaterial({ color: MIST, transparent: true, opacity: 0.8, depthTest: false }));
    this.plumb.frustumCulled = false; this.plumb.renderOrder = 5;
    this.dot = new Mesh(new CircleGeometry(0.022, 24), new MeshBasicMaterial({ color: MIST, depthTest: false })); this.dot.rotation.x = -Math.PI / 2; this.dot.renderOrder = 5;
    this.groups.weight.add(this.plumb, this.dot);

    const needle = (c: string, len: number, y: number) => {
      const s = new Shape(); s.moveTo(-0.02, 0.05); s.lineTo(-0.006, len); s.lineTo(0, len + 0.05); s.lineTo(0.006, len); s.lineTo(0.02, 0.05); s.closePath();
      const g = new ShapeGeometry(s); g.rotateX(Math.PI / 2);
      const m = new Mesh(g, new MeshBasicMaterial({ color: c, side: 2, transparent: true, opacity: 0.95 })); m.position.y = y; this.groups.turn.add(m); return m;
    };
    this.needles = { hip: needle(MIST, 0.66, 0.014), chest: needle(SILK, 0.8, 0.02) };
    this.makePrints();

    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.08, minDistance: 0.9, maxDistance: 11, maxPolarAngle: Math.PI / 2 - 0.015, enablePan: false });
    this.controls.addEventListener('start', () => { this.view = 'free'; this.onUserOrbit(); });
    for (const k of Object.keys(this.groups) as Overlay[]) this.groups[k].visible = false;
  }

  /** A mown clearing: the line of travel, and the four directions. */
  private ground() {
    const g = new Group();
    const lawn = new Mesh(new PlaneGeometry(36, 36), new MeshLambertMaterial({ map: landscape(false) }));
    lawn.rotation.x = -Math.PI / 2; lawn.position.set(2.2, 0, -.4); lawn.receiveShadow = true;
    g.add(lawn, treeline());
    for (const [label, px, pz] of [['南 S', 2.2, 3.1], ['北 N', 2.2, -2.6], ['东 E', 6.1, 0.3], ['西 W', -1.7, 0.3]] as const) {
      const k = document.createElement('canvas'); k.width = 256; k.height = 128; const y = k.getContext('2d')!;
      y.font = '500 64px "Noto Serif SC", "Alegreya Sans", serif'; y.fillStyle = MIST; y.textAlign = 'center'; y.textBaseline = 'middle'; y.fillText(label, 128, 64);
      const t = new CanvasTexture(k); t.colorSpace = SRGBColorSpace;
      const m = new Mesh(new PlaneGeometry(0.72, 0.36), new MeshBasicMaterial({ map: t, transparent: true, opacity: 0.6, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(px, 0.006, pz);
      this.labels.push(m); g.add(m);
    }
    return g;
  }

  private makePrints() {
    const sole = (g: number) => {
      const s = new Shape(); // heel at -0.075, toe at 0.175
      s.moveTo(0, -0.078); s.bezierCurveTo(0.036, -0.078, 0.036, -0.02, 0.031, 0.02); s.bezierCurveTo(0.03, 0.05, 0.047, 0.08, 0.046, 0.115);
      s.bezierCurveTo(0.045, 0.16, 0.02, 0.18, 0, 0.178); s.bezierCurveTo(-0.03, 0.176, -0.04, 0.14, -0.038, 0.1); s.bezierCurveTo(-0.037, 0.06, -0.028, 0.04, -0.029, 0.01); s.bezierCurveTo(-0.034, -0.03, -0.034, -0.078, 0, -0.078);
      const geo = new ShapeGeometry(s, 10); geo.scale(g, 1, 1); geo.rotateX(Math.PI / 2); return geo;
    };
    const geo = { L: sole(1), R: sole(-1) };
    for (const p of this.motion.footprints()) {
      const mesh = new Mesh(geo[p.side], new MeshBasicMaterial({ color: p.side === 'L' ? STRAW : '#8fd0c4', transparent: true, opacity: 0, side: 2, depthWrite: false }));
      mesh.position.set(p.x - Math.sin(p.yaw) * 0.03, 0.007, p.z - Math.cos(p.yaw) * 0.03); mesh.rotation.y = p.yaw; mesh.visible = false;
      this.groups.prints.add(mesh); this.prints.push({ mesh, print: p });
    }
  }

  setOverlay(o: Overlay, on: boolean) { this.groups[o].visible = on; }
  setMirror(on: boolean) { this.mirrored = on; }

  setView(v: View) {
    this.view = v;
    if (v !== 'free' && v !== 'guided' && this.camera.position.distanceToSquared(this.controls.target) > 0) { const off = this.camera.position.clone().sub(this.controls.target); this.cur.dist = off.length(); this.cur.az = Math.atan2(off.x, off.z); this.cur.el = Math.asin(Math.min(1, off.y / this.cur.dist)); this.cur.y = this.controls.target.y; }
  }

  /** Pixels at the top to keep clear for the buttons. The figure is drawn lower and a little smaller. */
  setHeadroom(px: number) { this.headroom = px; this.resize(); }

  resize() {
    const c = this.renderer.domElement, w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, 0, .02 * h - this.headroom / 2, w, h);
    for (const t of Object.values(this.trails)) for (const l of [t.past, t.next]) l.material.resolution.set(w, h);
  }

  update(t: number, dt: number, phase: TimedPhase, movement: TimedMovement, snap = false) {
    const m = this.motion;
    // paths first: they sample other moments
    if (this.groups.paths.visible) this.drawPaths(t, movement);
    m.sample(t);
    this.figure.pose(m);
    this.world.scale.x = this.mirrored ? -1 : 1;
    const sgn = this.mirrored ? -1 : 1;

    const footL = m.position('footL'), footR = m.position('footR');
    if (this.groups.weight.visible) {
      const w = { L: m.weightLeft, R: 1 - m.weightLeft };
      for (const [s, p] of [['L', footL], ['R', footR]] as const) {
        const f = new Vector3(0, 0, 0.04).applyMatrix4(m.bone['foot' + s]);
        this.discs[s].fill.position.set(f.x, 0.009, f.z); this.discs[s].ring.position.set(f.x, 0.01, f.z);
        this.discs[s].fill.scale.setScalar(Math.max(0.001, Math.sqrt(w[s])));
        (this.discs[s].ring.material as MeshBasicMaterial).opacity = p.y > 0.16 ? 0.25 : 0.9;
      }
      const a = this.plumb.geometry.attributes.position as BufferAttribute;
      a.setXYZ(0, m.com.x, m.com.y, m.com.z); a.setXYZ(1, m.com.x, 0.01, m.com.z); a.needsUpdate = true;
      this.dot.position.set(m.com.x, 0.012, m.com.z);
    }
    if (this.groups.prints.visible) for (const { mesh, print: p } of this.prints) {
      const inside = p.t1 > movement.t0 && p.t0 < movement.t1;
      mesh.visible = inside && p.t0 <= t + 2.5;
      (mesh.material as MeshBasicMaterial).opacity = t < p.t0 ? 0.22 : t <= p.t1 ? 0.85 : Math.max(0.18, 0.5 - (t - p.t1) * 0.06);
    }
    if (this.groups.turn.visible) for (const [n, b] of [['hip', 'pelvis'], ['chest', 'chest']] as const) {
      this.needles[n].rotation.y = m.heading(b); this.needles[n].position.x = m.root.x; this.needles[n].position.z = m.root.z;
    }

    // camera
    const target = new Vector3(m.root.x * sgn, 0, m.root.z);
    const body = m.heading('chest') * sgn;
    const close = this.view === 'hands' ? 'hands' : this.view === 'feet' ? 'feet' : this.view === 'guided' ? phase.focus : undefined;
    const g = this.goal;
    Object.assign(g, { el: 0.13, dist: 4.7, y: 0.84 });
    if (close === 'hands') {
      const h = m.palm('L').add(m.palm('R')).multiplyScalar(0.5); target.set(h.x * sgn, 0, h.z); g.y = h.y; g.dist = this.view === 'hands' ? 2.1 : 3.2; g.el = 0.16;
    } else if (close === 'feet') {
      const f = footL.clone().add(footR).multiplyScalar(0.5); target.set(f.x * sgn, 0, f.z); g.y = this.view === 'feet' ? 0.22 : 0.5; g.dist = this.view === 'feet' ? 2.5 : 3.7; g.el = 0.3;
    }
    if (this.view === 'film') { g.az = 0; g.el = 0.105; g.dist = 4.22; g.y = .81; }
    else if (this.view === 'behind') { g.az = body + Math.PI; g.el = 0.2; }
    else if (this.view === 'face') g.az = body;
    else if (this.view === 'side') g.az = body + Math.PI / 2;
    else if (this.view === 'above') { g.az = 0; g.el = 1.45; g.dist = 5.4; g.y = 0.5; }
    else if (this.view === 'hands' || this.view === 'feet') g.az = body + 0.45;
    else if (this.view === 'guided') g.az = body - 0.6 * Math.tanh(3 * Math.sin(body));

    const k = snap || this.calm ? 1 : 1 - Math.exp(-dt * 3.2), slow = snap || this.calm ? 1 : 1 - Math.exp(-dt * (this.view === 'guided' ? 0.75 : 2.6));
    target.y = this.view === 'free' ? this.controls.target.y : 0;
    const before = this.focus.clone();
    this.focus.x += (target.x - this.focus.x) * k; this.focus.z += (target.z - this.focus.z) * k;
    if (this.view === 'free') {
      const dx = this.focus.x - before.x, dz = this.focus.z - before.z;
      this.camera.position.x += dx; this.camera.position.z += dz; this.controls.target.x = this.focus.x; this.controls.target.z = this.focus.z;
      this.controls.update();
      const off = this.camera.position.clone().sub(this.controls.target); this.cur = { dist: off.length(), az: Math.atan2(off.x, off.z), el: Math.asin(Math.min(1, off.y / off.length())), y: this.controls.target.y };
    } else {
      const c = this.cur;
      const { clientWidth: w, clientHeight: h } = this.renderer.domElement;
      const fit = Math.max(h / (h - this.headroom), (.81 * h) / w) * (w < h * 1.15 ? 1.05 : 1);
      c.az += wrap(g.az - c.az) * slow; c.el += (g.el - c.el) * slow; c.dist += (g.dist * fit - c.dist) * slow; c.y += (g.y - c.y) * slow;
      this.controls.target.set(this.focus.x, c.y, this.focus.z);
      this.camera.position.set(this.focus.x + Math.sin(c.az) * Math.cos(c.el) * c.dist, c.y + Math.sin(c.el) * c.dist, this.focus.z + Math.cos(c.az) * Math.cos(c.el) * c.dist);
      this.camera.lookAt(this.controls.target);
    }
    // seen from a low angle the compass marks are only smears on the grass
    for (const l of this.labels) l.visible = this.camera.position.y - this.controls.target.y > 0.5 * this.camera.position.distanceTo(this.controls.target);
    this.sun.target.position.set(this.focus.x, 0.7, this.focus.z); this.sun.position.set(this.focus.x + 2.6, 6.2, this.focus.z + 3.4);
    this.renderer.render(this.scene, this.camera);
  }

  private drawPaths(t: number, mv: TimedMovement) {
    const step = 1 / 15, pts: Record<'L' | 'R', { past: number[]; next: number[] }> = { L: { past: [], next: [] }, R: { past: [], next: [] } };
    const v = new Vector3();
    for (let i = -TRAIL; i <= 36; i++) {
      const s = t + i * step;
      if (s < mv.t0 - 1 || s < 0 || s > this.motion.duration) continue;
      this.motion.sample(s);
      for (const h of ['L', 'R'] as const) { this.motion.palm(h, v); if (i <= 0) pts[h].past.push(v.x, v.y, v.z); if (i >= 0) pts[h].next.push(v.x, v.y, v.z); }
    }
    for (const h of ['L', 'R'] as const) for (const k of ['past', 'next'] as const) {
      const line = this.trails[h][k]; line.visible = pts[h][k].length >= 6;
      if (line.visible) { line.geometry.dispose(); line.geometry = new LineGeometry().setPositions(pts[h][k]); }
    }
  }
}
