import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Motion } from './motion';

interface Part { name: string; n: number; k: number; ix: number; mean: number; max: number[]; basis: number; amount: number; fine: number; less: number }
export interface ClothMeta { verts: number; tail: number; frames: number; tris: number; jacket: number; hem: number; rest: number; idx: number; wgt: number; tri: number; parts: Part[]; posScale: number }

type Region = { ix: Uint16Array; mean: Float32Array; basis: Float32Array; amount: Int16Array; less: Int8Array; fine: number; max: number[]; k: number; sum: Float32Array };
const SIDES = 10;

/** Everything that moves, at one moment of the form. */
export interface Moment { frame: number; position: Float32Array; normal: Float32Array; tailPosition: Float32Array; tailNormal: Float32Array }

/**
 * Silk and ponytail, simulated beforehand (pipeline/cloth.py). Each region is a mixture of a few dozen shapes:
 * add them up, turn the result with the nearby bones, lay it over the skeleton, and work out which way the surface faces.
 */
export class Cloth {
  readonly moments: Moment[]; readonly rest: Float32Array; readonly tri: Uint16Array;
  readonly tailTri: Uint16Array; readonly strand: Float32Array;
  private all: Float32Array; private off: Float32Array; private idx: Uint8Array; private wgt: Float32Array;
  private parts: Region[];
  private move: Float32Array; private turn: Float32Array; private inverse: Matrix4[];
  private coming: { frame: number; steps: Generator<void, void>; done: number } | null = null;
  private slices: number;

  constructor(private meta: ClothMeta, buf: ArrayBuffer, rest: Matrix4[]) {
    const n = meta.verts, all = n + meta.tail;
    const r = new Int16Array(buf, meta.rest, all * 3);
    this.all = Float32Array.from(r, (v) => v / meta.posScale); this.off = new Float32Array(all * 3);
    this.rest = this.all.slice(0, n * 3);
    this.idx = new Uint8Array(buf, meta.idx, all * 4); this.wgt = Float32Array.from(new Uint8Array(buf, meta.wgt, all * 4), (v) => v / 255);
    this.tri = new Uint16Array(buf, meta.tri, meta.tris * 3);
    this.parts = meta.parts.map((p) => {
      const q = new Int8Array(buf, p.basis, p.k * p.n * 3), basis = new Float32Array(q.length);
      for (let c = 0, i = 0; c < p.k; c++) for (let j = 0; j < p.n * 3; j++, i++) basis[i] = (q[i] * p.max[c]) / 127;
      return { ix: new Uint16Array(buf, p.ix, p.n), mean: new Float32Array(buf, p.mean, p.n * 3), basis, amount: new Int16Array(buf, p.amount, p.fine * meta.frames), less: new Int8Array(buf, p.less, (p.k - p.fine) * meta.frames), fine: p.fine, max: p.max, k: p.k, sum: new Float32Array(p.n * 3) };
    });
    this.move = new Float32Array(rest.length * 12); this.turn = new Float32Array(rest.length * 4); this.inverse = rest.map((m) => m.clone().invert());
    // the tail: rings of hair around a line of beads
    const rings = (meta.tail - 1) * 2 + 1;
    this.moments = [0, 1, 2].map(() => ({ frame: -1, position: new Float32Array(n * 3), normal: new Float32Array(n * 3), tailPosition: new Float32Array(rings * SIDES * 3), tailNormal: new Float32Array(rings * SIDES * 3) }));
    this.slices = meta.parts.length * 2 + 3;
    this.strand = Float32Array.from({ length: rings * SIDES }, (_, i) => Math.abs((i % SIDES) / SIDES - 0.5) * 2.6);
    const t: number[] = [];
    for (let i = 0; i < rings - 1; i++) for (let j = 0; j < SIDES; j++) { const a = i * SIDES + j, b = i * SIDES + ((j + 1) % SIDES); t.push(a, b, a + SIDES, b, b + SIDES, a + SIDES); }
    this.tailTri = Uint16Array.from(t);
  }

  /**
   * The cloth has 15 moments a second. Two are on show, blended by the graphics card, while the next is worked
   * out a slice at a time, so no single frame of the page carries the cost. Returns [this moment, the next, blend].
   */
  at(m: Motion): [Moment, Moment, number] {
    const x = Math.min(Math.max(m.time * m.meta.fps, 0), this.meta.frames - 1.001), f = Math.floor(x), last = this.meta.frames - 1;
    const now = this.ready(f, m, f + 1), next = this.ready(f + 1, m, f);
    if (f + 2 <= last && !this.moments.some((k) => k.frame === f + 2)) {
      if (this.coming?.frame !== f + 2) this.coming = { frame: f + 2, steps: this.make(f + 2, this.moments.find((k) => k !== now && k !== next)!, m), done: 0 };
      const c = this.coming;
      while (c.done <= (x - f) * 1.2 * this.slices) { c.done++; if (c.steps.next().done) { this.coming = null; break; } }
    }
    return [now, next, x - f];
  }

  private ready(f: number, m: Motion, keep: number) {
    const have = this.moments.find((k) => k.frame === f); if (have) return have;
    let steps = this.coming?.frame === f ? this.coming.steps : null;
    steps ??= this.make(f, this.moments.find((k) => k.frame !== keep)!, m);
    this.coming = null;
    while (!steps.next().done);
    return this.moments.find((k) => k.frame === f)!;
  }

  /** One moment, in slices. The loops live in plain methods, which browsers run faster than loops in a generator. */
  private *make(f: number, out: Moment, m: Motion): Generator<void, void> {
    out.frame = -1;
    this.off.fill(0);
    for (const p of this.parts) { p.sum.set(p.mean); this.mix(p, f, 0, p.k >> 1); yield; this.mix(p, f, p.k >> 1, p.k); this.place(p); yield; }
    const shown = m.time, e = new Matrix4(), turn = new Quaternion(), mv = this.move; m.sample(f / m.meta.fps);
    m.meta.bones.forEach((b, i) => { const q = e.multiplyMatrices(m.bone[b], this.inverse[i]).elements; turn.setFromRotationMatrix(e).toArray(this.turn, i * 4); for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) mv[i * 12 + c * 3 + r] = q[c * 4 + r]; });
    const side = new Vector3(1, 0, 0).transformDirection(m.bone.head); m.sample(shown);
    const { verts, tail } = this.meta, P = out.position;
    this.skin(0, verts >> 1, P, 0); yield;
    this.skin(verts >> 1, verts, P, 0); yield;
    this.face(out); yield;
    const line = new Float32Array(tail * 3); this.skin(verts, verts + tail, line, verts);
    this.hair(Array.from({ length: tail }, (_, i) => new Vector3().fromArray(line, i * 3)), side, out);
    out.frame = f;
  }

  private mix({ basis, amount, less, fine, max, k, sum }: Region, f: number, from: number, to: number) {
    const n = sum.length, use: number[] = [], much: number[] = [];
    for (let c = from; c < to; c++) {
      const a = c < fine ? amount[f * fine + c] / 32767 : less[f * (k - fine) + c - fine] / 127;
      if (Math.abs(a) * max[c] > 2e-4) { use.push(c * n); much.push(a); } // anything less moves no point a fifth of a millimetre
    }
    while (use.length % 4) { use.push(0); much.push(0); }
    for (let g = 0; g < use.length; g += 4) { // four shapes a pass: most of the cost is in reading and writing the sum
      let i0 = use[g], i1 = use[g + 1], i2 = use[g + 2], i3 = use[g + 3]; const a0 = much[g], a1 = much[g + 1], a2 = much[g + 2], a3 = much[g + 3];
      for (let j = 0; j < n; j++) sum[j] += a0 * basis[i0++] + a1 * basis[i1++] + a2 * basis[i2++] + a3 * basis[i3++];
    }
  }

  private place({ ix, sum }: Region) {
    const off = this.off;
    for (let j = 0, s = 0; j < ix.length; j++) { const o = ix[j] * 3; off[o] += sum[s++]; off[o + 1] += sum[s++]; off[o + 2] += sum[s++]; }
  }

  /** Where a stiff suit would put each point, plus the cloth's own offset turned the same way. */
  private skin(from: number, to: number, P: Float32Array, base: number) {
    const { idx, wgt, off, all: rest, move: mv, turn: qt } = this;
    for (let v = from; v < to; v++) {
      const i = v * 3, a = rest[i], b = rest[i + 1], c = rest[i + 2], q0 = idx[v * 4] * 4, ax = qt[q0], ay = qt[q0 + 1], az = qt[q0 + 2], aw = qt[q0 + 3];
      let X = 0, Y = 0, Z = 0, qx = 0, qy = 0, qz = 0, qw = 0;
      for (let k = v * 4, end = k + 4; k < end; k++) {
        const w = wgt[k]; if (w === 0) break; // weights are sorted
        const o = idx[k] * 12, q = idx[k] * 4, bx = qt[q], by = qt[q + 1], bz = qt[q + 2], bw = qt[q + 3], s = bx * ax + by * ay + bz * az + bw * aw < 0 ? -w : w;
        X += w * (mv[o] * a + mv[o + 3] * b + mv[o + 6] * c + mv[o + 9]); Y += w * (mv[o + 1] * a + mv[o + 4] * b + mv[o + 7] * c + mv[o + 10]); Z += w * (mv[o + 2] * a + mv[o + 5] * b + mv[o + 8] * c + mv[o + 11]);
        qx += s * bx; qy += s * by; qz += s * bz; qw += s * bw;
      }
      const l = 1 / Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw); qx *= l; qy *= l; qz *= l; qw *= l;
      const dx = off[i], dy = off[i + 1], dz = off[i + 2], tx = 2 * (qy * dz - qz * dy), ty = 2 * (qz * dx - qx * dz), tz = 2 * (qx * dy - qy * dx), o = (v - base) * 3;
      P[o] = X + dx + qw * tx + qy * tz - qz * ty; P[o + 1] = Y + dy + qw * ty + qz * tx - qx * tz; P[o + 2] = Z + dz + qw * tz + qx * ty - qy * tx;
    }
  }

  private face({ position: P, normal: N }: Moment) {
    const tri = this.tri;
    N.fill(0);
    for (let t = 0; t < tri.length; t += 3) {
      const i = tri[t] * 3, j = tri[t + 1] * 3, k = tri[t + 2] * 3, x = P[i], y = P[i + 1], z = P[i + 2];
      const ax = P[j] - x, ay = P[j + 1] - y, az = P[j + 2] - z, bx = P[k] - x, by = P[k + 1] - y, bz = P[k + 2] - z;
      const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      N[i] += nx; N[i + 1] += ny; N[i + 2] += nz; N[j] += nx; N[j + 1] += ny; N[j + 2] += nz; N[k] += nx; N[k + 1] += ny; N[k + 2] += nz;
    }
    for (let i = 0; i < N.length; i += 3) { const l = 1 / (Math.sqrt(N[i] * N[i] + N[i + 1] * N[i + 1] + N[i + 2] * N[i + 2]) || 1); N[i] *= l; N[i + 1] *= l; N[i + 2] *= l; }
  }

  private hair(beads: Vector3[], side: Vector3, { tailPosition: P, tailNormal: N }: Moment) {
    const rings = P.length / 3 / SIDES, at = new Vector3(), ahead = new Vector3(), out = new Vector3(), up = new Vector3(), d = new Vector3();
    const point = (s: number, v: Vector3) => {
      const i = Math.min(Math.floor(s), beads.length - 2), u = s - i, a = beads[Math.max(i - 1, 0)], b = beads[i], c = beads[i + 1], e = beads[Math.min(i + 2, beads.length - 1)];
      const h = (k: 'x' | 'y' | 'z') => b[k] + 0.5 * u * (c[k] - a[k] + u * (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k] + u * (3 * (b[k] - c[k]) + e[k] - a[k])));
      return v.set(h('x'), h('y'), h('z'));
    };
    for (let i = 0; i < rings; i++) {
      const s = (i / (rings - 1)) * (beads.length - 1), t = i / (rings - 1);
      point(s, at); point(Math.min(s + 0.05, beads.length - 1), ahead); d.copy(ahead).sub(point(Math.max(s - 0.05, 0), up)).normalize();
      side.addScaledVector(d, -side.dot(d)).normalize(); up.crossVectors(d, side);
      const r = (0.014 + 0.021 * Math.sin(Math.PI * Math.min(1, t * 1.25 + 0.12))) * Math.min(1, (1 - t) * 3.2 + 0.06);
      for (let j = 0; j < SIDES; j++) {
        const a = (j / SIDES) * 2 * Math.PI, o = (i * SIDES + j) * 3;
        out.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a) * 0.72);
        P[o] = at.x + out.x * r; P[o + 1] = at.y + out.y * r; P[o + 2] = at.z + out.z * r;
        out.normalize(); N[o] = out.x; N[o + 1] = out.y; N[o + 2] = out.z;
      }
    }
  }
}
