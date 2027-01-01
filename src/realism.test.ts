import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { restMatrices } from './figure';
import { Motion } from './motion';
import { toForm } from './timeline';

const data = (name: string) => readFileSync('public/data/' + name);
const meta = JSON.parse(data('motion.json').toString());
const rest = restMatrices(JSON.parse(data('figure.json').toString()));
const motion = new Motion(meta, Uint8Array.from(data('motion.bin')).buffer, rest);

it('limits median ground speed under a heavily loaded foot', () => {
  for (const side of ['L', 'R']) {
    const speeds: number[] = [];
    let last: Vector3 | undefined;
    for (let i = 0; i < meta.frames; i++) {
      motion.sample(i / meta.fps);
      const sole = new Vector3(0, -.075, .034).applyMatrix4(motion.bone['foot' + side]);
      const load = side === 'L' ? motion.weightLeft : 1 - motion.weightLeft;
      if (last && load > .85) speeds.push(Math.hypot(sole.x - last.x, sole.z - last.z) * meta.fps);
      last = sole;
    }
    expect(speeds.length).toBeGreaterThan(250);
    expect(speeds.sort((a,b) => a-b)[Math.floor(speeds.length / 2)]).toBeLessThan(.016);
  }
});

it('gathers the fingers and thumb into a hook on either side', () => {
  for (const [side, source] of [['R', 161], ['L', 250]] as const) {
    motion.sample(toForm(meta.timeMap, source));
    const tips = ['ix','mi','rg','pk','th'].map((finger,i) =>
      new Vector3(0, -[.018,.019,.018,.016,.026][i], 0).applyMatrix4(motion.bone[finger+'2'+side]));
    for (const tip of tips) expect(Math.min(...tips.filter(p => p !== tip).map(p => p.distanceTo(tip)))).toBeLessThan(.022);
  }
});

it('looks toward the right kick while the arm passes the face', () => {
  motion.sample(toForm(meta.timeMap, 210.4));
  const degrees = motion.heading('head') * 180 / Math.PI;
  expect(degrees).toBeGreaterThan(105);
  expect(degrees).toBeLessThan(130);
});
