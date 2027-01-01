import { readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FORM } from './content/form';
import { buildTimeline, locate, toForm, toSource, type TimeMap } from './timeline';

const meta = JSON.parse(readFileSync('public/data/motion.json', 'utf8')) as { timeMap: TimeMap; duration: number; frames: number; stride: number; bones: string[]; lengths: Record<string, number> };
const tl = buildTimeline(meta.timeMap, meta.duration);

describe('form content', () => {
  it('has the 24 movements in order, touching end to end', () => {
    expect(FORM.map((m) => m.n)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    for (let i = 1; i < 24; i++) expect(FORM[i].start).toBe(FORM[i - 1].end);
  });
  it('keeps every phase inside its movement and in order', () => {
    for (const m of FORM) {
      let last = m.start - 1e-9;
      for (const p of m.phases) {
        expect(p.at, `${m.n} ${p.name}`).toBeGreaterThan(last);
        expect(p.at).toBeLessThan(m.end);
        last = p.at;
      }
    }
  });
});

describe('time mapping', () => {
  it('round-trips between form and film time', () => {
    for (let t = 0; t <= meta.duration - 0.1; t += 0.37) expect(toForm(meta.timeMap, toSource(meta.timeMap, t))).toBeCloseTo(t, 2);
  });
  it('never runs backward', () => {
    let last = -1;
    for (let s = 0; s < 340; s += 0.2) { const f = toForm(meta.timeMap, s); expect(f).toBeGreaterThanOrEqual(last); last = f; }
  });
  it('gives every phase a visible length and locates it', () => {
    for (const m of tl) for (const p of m.phases) {
      expect(p.t1 - p.t0, `${m.n} ${p.name}`).toBeGreaterThan(0.5);
      expect(locate(tl, (p.t0 + p.t1) / 2)).toBe(p);
    }
  });
});

describe('motion file', () => {
  const raw = readFileSync('public/data/motion.bin');
  const d = new Int16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2);
  it('matches its description', () => expect(d.length).toBe(meta.frames * meta.stride));
  it('holds unit quaternions', () => {
    for (let f = 0; f < meta.frames; f += 97) for (let b = 0; b < meta.bones.length; b++) {
      const o = f * meta.stride + 3 + b * 4;
      expect(Math.hypot(d[o], d[o + 1], d[o + 2], d[o + 3]) / 32767).toBeCloseTo(1, 2);
    }
  });

  // What no body can do must never be published: joints that bend sideways or backward, and arms inside the trunk.
  const at = (f: number, bone: string) => { const o = f * meta.stride + 3 + meta.bones.indexOf(bone) * 4; return new Quaternion(d[o], d[o + 1], d[o + 2], d[o + 3]).normalize(); };
  const deg = (r: number) => (r * 180) / Math.PI;
  it('bends elbows and knees only as hinges, within human range', () => {
    for (let f = 0; f < meta.frames; f++) for (const s of ['L', 'R']) for (const [a, b, most] of [['uarm', 'farm', 148], ['thigh', 'shin', 141]] as const) {
      // direction of the lower bone seen from the upper one: x is sideways, a joint folds toward -z
      const v = new Vector3(0, -1, 0).applyQuaternion(at(f, b + s)).applyQuaternion(at(f, a + s).invert());
      const where = `${b}${s} at ${(f / 14.985).toFixed(1)} s`;
      expect(Math.abs(deg(Math.asin(v.x))), `${where}, sideways`).toBeLessThan(2);
      const fold = deg(Math.atan2(-v.z, -v.y));
      expect(fold, `${where}, folded`).toBeGreaterThan(-2); expect(fold, where).toBeLessThan(most);
    }
  });
  it('keeps forearms and hands out of the trunk', () => {
    const L = meta.lengths;
    for (let f = 0; f < meta.frames; f++) {
      const spine = at(f, 'spine'), chest = at(f, 'chest').invert();
      for (const [s, g] of [['L', 1], ['R', -1]] as const) {
        const down = (b: string, l: number) => new Vector3(0, -l, 0).applyQuaternion(at(f, b + s));
        const el = new Vector3((g * L.sh) / 2, 0, 0).applyQuaternion(at(f, 'clav' + s)).add(down('uarm', L.uarm)), wr = el.clone().add(down('farm', L.farm));
        for (const p of [el, el.clone().lerp(wr, 0.5), wr, wr.clone().add(down('hand', 0.09)), wr.clone().add(down('hand', 0.16))]) {
          const up = p.dot(new Vector3(0, 1, 0).applyQuaternion(spine)), q = p.clone().applyQuaternion(chest);
          if (up > -0.3 && up < 0) expect(Math.hypot(q.x / 0.145, q.z / 0.09), `${s} arm at ${(f / 14.985).toFixed(1)} s`).toBeGreaterThan(1);
        }
      }
    }
  });
});
