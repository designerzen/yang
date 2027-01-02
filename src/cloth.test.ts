import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Cloth } from './cloth';
import { restMatrices } from './figure';
import { Motion } from './motion';

const data = (name: string) => readFileSync('public/data/' + name);
const json = (name: string) => JSON.parse(data(name).toString());
const bin = (name: string) => Uint8Array.from(data(name)).buffer;
const rest = restMatrices(json('figure.json')), meta = json('motion.json');
const motion = new Motion(meta, bin('motion.bin'), rest), clothMeta = json('cloth.json');
const cloth = new Cloth(clothMeta, bin('cloth.bin'), meta.bones.map((b: string) => rest[b]));

it('belongs to this motion file', () => expect(clothMeta.frames).toBe(meta.frames));

it('keeps wrists in their sleeves and shins in their trousers', () => {
  const ring = (bone: string, from: number, to: number) => {
    const p = new Vector3(), inv = rest[bone].clone().invert(), out: number[] = [];
    for (let i = 0; i < clothMeta.verts; i++) { p.fromArray(cloth.rest, i * 3).applyMatrix4(inv); if (p.y < from && p.y > to && Math.hypot(p.x, p.z) < .1 && (i >= clothMeta.jacket) === bone.startsWith('shin')) out.push(i); }
    return out;
  };
  for (const [bone, y] of [['farmL', -.18], ['farmR', -.18], ['shinL', -.2], ['shinR', -.2]] as const) {
    const around = ring(bone, y + .02, y - .02); expect(around.length).toBeGreaterThan(20);
    for (let t = 0; t < motion.duration; t += 1.37) {
      motion.sample(t);
      const [now] = cloth.at(motion), inv = motion.bone[bone].clone().invert(), p = new Vector3();
      motion.sample(now.frame / meta.fps); inv.copy(motion.bone[bone]).invert();
      // seen along the limb, the cloth lies on every side of it
      const turns = around.map((i) => { p.fromArray(now.position, i * 3).applyMatrix4(inv); return Math.atan2(p.z, p.x); }).sort((a, b) => a - b);
      const gap = Math.max(...turns.map((a, i) => (i ? a - turns[i - 1] : a + 2 * Math.PI - turns[turns.length - 1])));
      expect(gap, `${bone} at ${t.toFixed(1)} s`).toBeLessThan(Math.PI);
    }
  }
}, 15_000);
