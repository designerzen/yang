import {
  Bone, BufferAttribute, BufferGeometry, Color, DetachedBindMode, DoubleSide, Group, Matrix4, MeshPhysicalMaterial, Skeleton, SkinnedMesh, Sphere, Vector3, type Material,
} from 'three';
import type { Motion } from './motion';

interface MeshInfo { name: string; mat: string; verts: number; tris: number; pos: number; nrm: number; idx: number; wgt: number; loose: number; tri: number; wide: boolean }
export interface FigureMeta { bones: string[]; rest: number[][]; meshes: MeshInfo[]; posScale: number }

export function restMatrices(meta: FigureMeta) {
  return Object.fromEntries(meta.bones.map((b, i) => {
    const r = meta.rest[i];
    return [b, new Matrix4().set(r[0], r[3], r[6], r[9], r[1], r[4], r[7], r[10], r[2], r[5], r[8], r[11], 0, 0, 0, 1)];
  }));
}

/** Loose cloth hangs: the underside of a sleeve drops away from the arm, whichever way the arm is held. */
function silk(color: string, sheen: string) {
  const m = new MeshPhysicalMaterial({ color, roughness: 0.45, sheen: 0.53, sheenColor: new Color(sheen), sheenRoughness: 0.38, side: DoubleSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float loose; varying vec3 vRest; varying float vLoose;')
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
        vRest = position; vLoose = loose;
        transformed.y -= loose * 0.042 * smoothstep(0.05, 1.0, -normalize(objectNormal).y);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRest; varying float vLoose;
        float fold(vec3 p) {
          float a = sin(p.y * 21.0 + sin(p.x * 17.0 + p.z * 9.0) * 1.9);
          float b = sin(p.x * 46.0 + p.y * 13.0 + sin(p.y * 31.0) * 1.3);
          float c = sin(p.z * 52.0 - p.y * 19.0 + sin(p.x * 23.0) * 1.6);
          return a * 0.5 + b * 0.32 + c * 0.32;
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float h = fold(vRest) * (0.0022 + 0.0034 * vLoose);
        vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
        vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
        float det = dot(dx, r1) * faceDirection;
        vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
        normal = normalize(abs(det) * normal - g);`);
  };
  return m;
}

export class Figure extends Group {
  private bones: Bone[];
  private skeleton: Skeleton;

  constructor(private meta: FigureMeta, buf: ArrayBuffer) {
    super();
    const rest = restMatrices(meta);
    this.bones = meta.bones.map(() => { const b = new Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; return b; });
    this.skeleton = new Skeleton(this.bones, meta.bones.map((b) => rest[b].clone().invert()));
    const mats: Record<string, Material> = {
      silk: silk('#eb8cb2', '#ffe1ea'),
      silk2: silk('#e586ad', '#ffd9e4'),
      trim: new MeshPhysicalMaterial({ color: '#a8476a', roughness: 0.55 }),
      skin: new MeshPhysicalMaterial({ color: '#e2b59d', roughness: 0.62, sheen: 0.3, sheenColor: new Color('#ffd7bd') }),
      detail: new MeshPhysicalMaterial({ color: '#603932', roughness: .85 }),
      hair: new MeshPhysicalMaterial({ color: '#211a1c', roughness: 0.48 }),
      sole: new MeshPhysicalMaterial({ color: '#c5ab88', roughness: 0.85 }),
      shoe: new MeshPhysicalMaterial({ color: '#efeade', roughness: 0.7 }),
    };
    for (const i of meta.meshes) {
      const g = new BufferGeometry(), n = i.verts;
      const src = new Int16Array(buf, i.pos, n * 3), pos = new Float32Array(n * 3);
      for (let k = 0; k < pos.length; k++) pos[k] = src[k] / meta.posScale;
      g.setAttribute('position', new BufferAttribute(pos, 3));
      g.setAttribute('normal', new BufferAttribute(new Int8Array(buf, i.nrm, n * 3), 3, true));
      g.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(buf, i.idx, n * 4), 4));
      g.setAttribute('skinWeight', new BufferAttribute(new Uint8Array(buf, i.wgt, n * 4), 4, true));
      g.setAttribute('loose', new BufferAttribute(new Uint8Array(buf, i.loose, n), 1, true));
      g.setIndex(new BufferAttribute(i.wide ? new Uint32Array(buf, i.tri, i.tris * 3) : new Uint16Array(buf, i.tri, i.tris * 3), 1));
      const mesh = new SkinnedMesh(g, mats[i.name === 'soles' ? 'sole' : i.mat]);
      mesh.bindMode = DetachedBindMode;
      mesh.bind(this.skeleton, new Matrix4());
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.boundingSphere = new Sphere(new Vector3(), 10);
      this.add(mesh);
    }
  }

  pose(m: Motion) {
    this.meta.bones.forEach((b, i) => this.bones[i].matrixWorld.copy(m.bone[b]));
    this.skeleton.update();
  }
}
