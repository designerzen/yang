import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FORM } from './content/form';
import { buildTimeline, locate, toForm, toSource, type TimeMap } from './timeline';

const meta = JSON.parse(readFileSync('public/data/motion.json', 'utf8')) as { timeMap: TimeMap; duration: number; frames: number; stride: number };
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
    for (let f = 0; f < meta.frames; f += 97) for (let b = 0; b < 17; b++) {
      const o = f * meta.stride + 3 + b * 4;
      expect(Math.hypot(d[o], d[o + 1], d[o + 2], d[o + 3]) / 32767).toBeCloseTo(1, 2);
    }
  });
});
