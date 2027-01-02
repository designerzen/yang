import { Matrix4, Quaternion, Vector3 } from 'three';
import type { TimeMap } from './timeline';

interface Meta {
  fps: number; frames: number; duration: number; bones: string[]; stride: number; timeMap: TimeMap;
  lengths: Record<'hip' | 'sh' | 'torso' | 'neck' | 'thigh' | 'shin' | 'uarm' | 'farm' | 'ankle', number>;
}

/** Hand shapes as curl angles (radians) for each joint from knuckle to tip. Thumb last. */
const OPEN = { f: [[0.16, 0.24, 0.16], [0.2, 0.28, 0.18], [0.24, 0.3, 0.2], [0.26, 0.3, 0.2]], t: [0.05, 0.15, 0.12], close: 0.12 };
const FIST = { f: [[1.45, 1.75, 0.9], [1.5, 1.75, 0.9], [1.52, 1.75, 0.9], [1.55, 1.7, 0.9]], t: [0.75, 0.75, 0.7], close: 0.25 };
const HOOK = { f: [[.47, .52, .372], [.638, .833, .655], [.596, .725, .556], [.618, .365, .112]], t: [-.05, -.013, .014], close: 1 };
const FINGERS = ['ix', 'mi', 'rg', 'pk'];
const CLOSE = [.984, .357, -.186, -.794];

export interface Print { side: 'L' | 'R'; t0: number; t1: number; x: number; z: number; yaw: number }

/** One moment of the performance. Bone matrices are in figure space: metres, Y up, South = +Z, East = +X. */
export class Motion {
  readonly bone: Record<string, Matrix4> = {};
  readonly root = new Vector3();
  readonly com = new Vector3();
  weightLeft = 0.5;
  time = 0;
  private d: Int16Array;
  private q: Record<string, Quaternion> = {};
  private fingerLocal: Record<string, Matrix4> = {};
  private cachedPrints: Print[] | null = null;

  constructor(readonly meta: Meta, buf: ArrayBuffer, rest: Record<string, Matrix4>) {
    this.d = new Int16Array(buf);
    for (const b of meta.bones) { this.bone[b] = new Matrix4(); this.q[b] = new Quaternion(); }
    for (const s of ['L', 'R']) {
      const inv = rest['hand' + s].clone().invert();
      for (const f of [...FINGERS, 'th']) for (let k = 0; k < 3; k++) {
        const n = f + k + s;
        this.bone[n] = new Matrix4();
        // each joint relative to the one before it
        const parent = k === 0 ? inv : rest[f + (k - 1) + s].clone().invert();
        this.fingerLocal[n] = parent.clone().multiply(rest[n]);
      }
    }
  }

  private value(f: number, o: number) { return this.d[f * this.meta.stride + o]; }

  sample(t: number) {
    const { fps, frames, bones, lengths: L } = this.meta;
    this.time = t;
    const x = Math.min(Math.max(t * fps, 0), frames - 1.001), i = Math.floor(x), u = x - i;
    const at = (o: number) => {
      // Catmull-Rom, so slow movement stays smooth between samples
      const a = this.value(Math.max(i - 1, 0), o), b = this.value(i, o), c = this.value(i + 1, o), d = this.value(Math.min(i + 2, frames - 1), o);
      return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
    };
    this.root.set(at(0), at(1), at(2)).multiplyScalar(1 / 5000);
    bones.forEach((b, k) => { const o = 3 + k * 4; this.q[b].set(at(o), at(o + 1), at(o + 2), at(o + 3)).normalize(); });
    const e = 3 + bones.length * 4;
    this.weightLeft = Math.min(1, Math.max(0, at(e) / 32767));
    const hook = { L: at(e + 1) / 32767, R: at(e + 3) / 32767 }, fist = { L: at(e + 2) / 32767, R: at(e + 4) / 32767 };
    this.com.set(at(e + 5), at(e + 6), at(e + 7)).multiplyScalar(1 / 5000).add(this.root);

    const axis = (b: string, v: [number, number, number], len: number) => new Vector3(...v).applyQuaternion(this.q[b]).multiplyScalar(len);
    const put = (b: string, p: Vector3) => this.bone[b].makeRotationFromQuaternion(this.q[b]).setPosition(p);
    const neck = this.root.clone().add(axis('spine', [0, 1, 0], L.torso));
    put('pelvis', this.root); put('spine', this.root); put('chest', neck); put('neck', neck);
    put('head', neck.clone().add(axis('neck', [0, 1, 0], L.neck)));
    for (const s of ['L', 'R'] as const) {
      const g = s === 'L' ? 1 : -1;
      const sh = neck.clone().add(axis('clav' + s, [g, 0, 0], L.sh / 2));
      const el = sh.clone().add(axis('uarm' + s, [0, -1, 0], L.uarm)), wr = el.clone().add(axis('farm' + s, [0, -1, 0], L.farm));
      const hp = this.root.clone().add(axis('pelvis', [g, 0, 0], L.hip / 2));
      const kn = hp.clone().add(axis('thigh' + s, [0, -1, 0], L.thigh)), an = kn.clone().add(axis('shin' + s, [0, -1, 0], L.shin));
      put('clav' + s, neck); put('uarm' + s, sh); put('farm' + s, el); put('hand' + s, wr); put('thigh' + s, hp); put('shin' + s, kn); put('foot' + s, an);
      this.fingers(s, g, hook[s], fist[s]);
    }
  }

  private fingers(s: 'L' | 'R', g: number, hook: number, fist: number) {
    const m = new Matrix4(), r = new Matrix4();
    const mix = (a: number, h: number, f: number) => a + (h - a) * hook + (f - a) * fist;
    FINGERS.forEach((f, fi) => {
      let parent = this.bone['hand' + s];
      for (let k = 0; k < 3; k++) {
        const n = f + k + s;
        m.makeRotationX(-g * mix(OPEN.f[fi][k], HOOK.f[fi][k], FIST.f[fi][k]));
        if (k === 0) m.premultiply(r.makeRotationZ(-CLOSE[fi] * mix(OPEN.close, HOOK.close, FIST.close)));
        this.bone[n].multiplyMatrices(parent, this.fingerLocal[n]).multiply(m);
        parent = this.bone[n];
      }
    });
    let parent = this.bone['hand' + s];
    for (let k = 0; k < 3; k++) {
      const n = 'th' + k + s;
      // Oppose the thumb across the palm about its base, keeping the base fixed.
      const local = m.copy(this.fingerLocal[n]);
      if (k === 0 && hook > 0) local.premultiply(r.makeRotationZ(-1.039 * hook)).copyPosition(this.fingerLocal[n]);
      this.bone[n].multiplyMatrices(parent, local).multiply(r.makeRotationX(-mix(OPEN.t[k], HOOK.t[k], FIST.t[k])));
      parent = this.bone[n];
    }
  }

  position(b: string, out = new Vector3()) { return out.setFromMatrixPosition(this.bone[b]); }
  /** A point in the middle of the palm. */
  palm(s: 'L' | 'R', out = new Vector3()) { return out.set(0, -0.07, 0).applyMatrix4(this.bone['hand' + s]); }
  /** Compass heading of a bone's forward axis: 0 = South (toward the film camera), +90° = East. */
  heading(b: string) { const e = this.bone[b].elements; return Math.atan2(e[8], e[10]); }
  get duration() { return this.meta.duration; }

  /** Every place a foot is set down, found from the motion itself (cached). */
  footprints(): Print[] {
    if (this.cachedPrints) return this.cachedPrints;
    const prevTime = this.time;
    const out: Print[] = [], dt = 1 / this.meta.fps;
    const cur: Record<string, { n: number; x: number; z: number; yaw: number; t0: number; last: number } | null> = { L: null, R: null };
    const prev: Record<string, Vector3 | null> = { L: null, R: null };
    const sole = new Vector3();
    const close = (s: 'L' | 'R') => {
      const c = cur[s];
      if (c && c.last - c.t0 > 0.45) out.push({ side: s, t0: c.t0, t1: c.last, x: c.x / c.n, z: c.z / c.n, yaw: c.yaw });
      cur[s] = null;
    };
    for (let f = 0; f < this.meta.frames; f++) {
      const t = f * dt; this.sample(t);
      for (const s of ['L', 'R'] as const) {
        sole.set(0, -0.075, 0.03).applyMatrix4(this.bone['foot' + s]);
        const v = prev[s] ? Math.hypot(sole.x - prev[s]!.x, sole.z - prev[s]!.z) / dt : 0;
        prev[s] = sole.clone();
        const yaw = this.heading('foot' + s);
        const c = cur[s], turned = c ? Math.abs(Math.atan2(Math.sin(yaw - c.yaw), Math.cos(yaw - c.yaw))) > 0.35 : false;
        if (sole.y > 0.035 || v > 0.16 || turned) close(s);
        if (sole.y <= 0.035 && v <= 0.16) {
          const k = (cur[s] ??= { n: 0, x: 0, z: 0, yaw, t0: t, last: t });
          k.n++; k.x += sole.x; k.z += sole.z; k.last = t;
        }
      }
    }
    close('L'); close('R');
    this.sample(prevTime);
    this.cachedPrints = out.sort((a, b) => a.t0 - b.t0);
    return this.cachedPrints;
  }
}
