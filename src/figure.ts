import {
  Bone, BufferAttribute, BufferGeometry, DetachedBindMode, DoubleSide, DynamicDrawUsage, FrontSide, Group, Matrix4, Mesh, MeshDepthMaterial, MeshStandardMaterial, Skeleton, SkinnedMesh, Sphere, Vector3, Vector4,
  type MeshStandardMaterialParameters, type Texture,
} from 'three';
import { Cloth, type ClothMeta } from './cloth';
import type { Motion } from './motion';

interface MeshInfo { name: string; mat: string; verts: number; tris: number; pos: number; nrm: number; idx: number; wgt: number; loose: number; tri: number; wide: boolean; uv?: number }
export interface FigureMeta { bones: string[]; rest: number[][]; meshes: MeshInfo[]; posScale: number; tie: number[] }

export function restMatrices(meta: FigureMeta) {
  return Object.fromEntries(meta.bones.map((b, i) => {
    const r = meta.rest[i];
    return [b, new Matrix4().set(r[0], r[3], r[6], r[9], r[1], r[4], r[7], r[10], r[2], r[5], r[8], r[11], 0, 0, 0, 1)];
  }));
}

// Her body as a few capsules. Each point of her clothes asks how much of its sky they block, so an arm
// crossing the chest or a leg behind a leg shows a soft edge of shade. Done per vertex, so it costs next to nothing.
const LIMBS = 14;
const shade = { limbA: { value: Array.from({ length: LIMBS }, () => new Vector4()) }, limbB: { value: Array.from({ length: LIMBS }, () => new Vector3()) } };
// The cloth is given as two moments; this is how far between them she is.
const between = { value: 0 };
const MOVING = 'attribute vec3 positionB; attribute vec3 normalB; uniform float between;\n';
const blended = (shader: string) => MOVING + shader.replace('#include <begin_vertex>', 'vec3 transformed = mix(position, positionB, between);').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = mix(normal, normalB, between);');

type Look = { open?: string; fragment?: string; rim?: number; head?: string; moving?: boolean };
function material(p: MeshStandardMaterialParameters, look: Look = {}) {
  const m = new MeshStandardMaterial(p);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shade, { between });
    if (look.moving) s.vertexShader = blended(s.vertexShader);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        uniform vec4 limbA[${LIMBS}]; uniform vec3 limbB[${LIMBS}];
        varying float vSky; varying vec3 vRest; varying vec2 vMark;
        float sky(vec3 p, vec3 n) {
          float o = 0.0;
          for (int i = 0; i < ${LIMBS}; i++) {
            vec3 a = limbA[i].xyz, u = limbB[i] - a, w = p - a;
            vec3 d = u * clamp(dot(w, u) / dot(u, u), 0.0, 1.0) - w;
            float l = max(length(d), 1e-4), r = limbA[i].w;
            o += max(0.0, dot(n, d) / l + 0.12) * min(1.0, r * r / (l * l));
          }
          o += max(0.0, 0.35 - 0.65 * n.y) * (1.0 - smoothstep(0.0, 0.55, p.y)) * 0.7;
          return exp(-1.25 * o);
        }
        ${look.head ?? 'vec3 restAt() { return position; } vec2 markAt() { return vec2(0.0); }'}`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
        vRest = restAt(); vMark = markAt(); vSky = ${look.moving ? 'sky(transformed, normalize(objectNormal))' : '1.0'};`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vSky; varying vec3 vRest; varying vec2 vMark;\n${look.open ?? ''}`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n${look.open ? 'if (opening(vRest, vMark.x) < 0.5) normal *= faceDirection;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${look.fragment ?? ''}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.indirectDiffuse *= vSky; reflectedLight.indirectSpecular *= vSky;
        reflectedLight.directDiffuse *= mix(1.0, vSky, 0.45); reflectedLight.directSpecular *= vSky;
        float edge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * edge * ${(look.rim ?? 0.2).toFixed(2)} * vSky;`);
  };
  m.customProgramCacheKey = () => JSON.stringify(look);
  return m;
}

const SILK = (hem: number, front: number) => material({ color: '#ee86b0', roughness: 0.44, side: DoubleSide }, {
  rim: 0.55, moving: true,
  // the lining shows at cuffs and hems; anywhere else an inside face is only the lip of a tight fold
  open: `float opening(vec3 p, float leg) { return leg > 0.5 ? step(p.y, 0.2) : max(step(0.33, abs(p.x)), step(p.y, ${(hem + 0.1).toFixed(3)})); }`,
  head: 'attribute vec3 rest; attribute float leg; vec3 restAt() { return rest; } vec2 markAt() { return vec2(leg, 0.0); }',
  fragment: `
    if (!gl_FrontFacing) diffuseColor.rgb *= mix(0.85, 0.42, opening(vRest, vMark.x));
    if (vMark.x < 0.5 && vRest.z > 0.02 && abs(vRest.x) < 0.05) {
      // the front closes with seven knotted loops
      float y = (${front.toFixed(3)} - vRest.y) / ${((front - hem - 0.06) / 6).toFixed(4)}, k = abs(y - clamp(floor(y + 0.5), 0.0, 6.0)) * ${((front - hem - 0.06) / 6).toFixed(4)};
      float x = abs(vRest.x), w = fwidth(vRest.y) + 1e-4;
      float loop = max(smoothstep(0.0036 + w, 0.0036, k) * smoothstep(0.034, 0.032, x), smoothstep(0.0075 + w, 0.0075, length(vec2(x, k))));
      diffuseColor.rgb *= mix(1.0, 0.62, smoothstep(0.0022, 0.0006, x) * 0.7);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.065, 0.17), loop);
    }
    diffuseColor.rgb *= mix(1.0, 0.86, vMark.x);`,
});
const HAIR = (tie: number[] | null) => material({ color: '#1d1614', roughness: 0.4, side: tie ? FrontSide : DoubleSide }, {
  rim: 0.5, moving: !tie,
  head: tie
    ? `vec3 restAt() { return position; } vec2 markAt() { vec2 d = position.xy - vec2(0.0, ${tie[1].toFixed(4)}); return vec2(atan(d.x, d.y + 0.02) * 1.6 + position.z * 5.0, 1.0); }`
    : 'attribute float strand; vec3 restAt() { return position; } vec2 markAt() { return vec2(strand, 1.0); }',
  fragment: `
    float f = sin(vMark.x * 47.0) * 0.5 + sin(vMark.x * 83.0 + 1.7) * 0.3 + sin(vMark.x * 151.0 + 0.6) * 0.2;
    diffuseColor.rgb *= 1.0 + 0.55 * f;`,
});

export class Figure extends Group {
  private bones: Bone[];
  private skeleton: Skeleton;
  private cloth: Cloth;
  private silk: Mesh; private tail: Mesh;
  private silkAt: BufferAttribute[][]; private tailAt: BufferAttribute[][];
  private sent = [-1, -1, -1];

  constructor(private meta: FigureMeta, buf: ArrayBuffer, clothMeta: ClothMeta, clothBuf: ArrayBuffer, face: Texture, boneNames: string[]) {
    super();
    const rest = restMatrices(meta);
    this.bones = meta.bones.map(() => { const b = new Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; return b; });
    this.skeleton = new Skeleton(this.bones, meta.bones.map((b) => rest[b].clone().invert()));
    const neckline = rest.chest.elements[13] + 0.045;
    const silk = SILK(clothMeta.hem, neckline);
    const mats: Record<string, MeshStandardMaterial> = {
      silk: material({ color: '#ee86b0', roughness: 0.44 }, { rim: 0.55 }),
      trim: material({ color: '#a8305f', roughness: 0.6 }),
      skin: material({ color: '#dfae91', roughness: 0.55 }, { rim: 0.3 }),
      face: material({ map: face, roughness: 0.55 }, { rim: 0.25 }),
      eye: material({ vertexColors: true, roughness: 0.16 }),
      hair: HAIR(meta.tie),
      sole: material({ color: '#b79d7b', roughness: 0.9 }),
      shoe: material({ color: '#efeade', roughness: 0.7 }),
    };
    const show = (mesh: Mesh) => { mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; this.add(mesh); return mesh; };
    for (const i of meta.meshes) {
      const g = new BufferGeometry(), n = i.verts;
      const src = new Int16Array(buf, i.pos, n * 3), pos = new Float32Array(n * 3);
      for (let k = 0; k < pos.length; k++) pos[k] = src[k] / meta.posScale;
      g.setAttribute('position', new BufferAttribute(pos, 3));
      g.setAttribute('normal', new BufferAttribute(new Int8Array(buf, i.nrm, n * 3), 3, true));
      g.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(buf, i.idx, n * 4), 4));
      g.setAttribute('skinWeight', new BufferAttribute(new Uint8Array(buf, i.wgt, n * 4), 4, true));
      if (i.uv !== undefined) g.setAttribute('uv', new BufferAttribute(new Float32Array(buf, i.uv, n * 2), 2));
      if (i.mat === 'eye') {
        const at = new Uint8Array(buf, i.loose, n), c = new Float32Array(n * 3);
        for (let k = 0; k < n; k++) { const a = (at[k] / 255) * 1.7; c.set(a < 0.203 ? [0.004, 0.003, 0.003] : a < 0.45 ? [0.055, 0.024, 0.012] : a < 0.55 ? [0.02, 0.012, 0.01] : [0.62, 0.56, 0.53], k * 3); }
        g.setAttribute('color', new BufferAttribute(c, 3));
      }
      g.setIndex(new BufferAttribute(i.wide ? new Uint32Array(buf, i.tri, i.tris * 3) : new Uint16Array(buf, i.tri, i.tris * 3), 1));
      const mesh = new SkinnedMesh(g, mats[i.mat]);
      mesh.bindMode = DetachedBindMode;
      mesh.bind(this.skeleton, new Matrix4());
      show(mesh).castShadow = !['eye', 'trim', 'sole'].includes(i.mat) && i.name !== 'collar'; // lost in the shadow of the parts around them
    }
    const c = this.cloth = new Cloth(clothMeta, clothBuf, boneNames.map((b) => rest[b]));
    const moving = (key: 'position' | 'tailPosition', way: 'normal' | 'tailNormal') => c.moments.map((m) => [new BufferAttribute(m[key], 3).setUsage(DynamicDrawUsage), new BufferAttribute(m[way], 3).setUsage(DynamicDrawUsage)]);
    this.silkAt = moving('position', 'normal'); this.tailAt = moving('tailPosition', 'tailNormal');
    const geometry = (tri: Uint16Array) => {
      const g = new BufferGeometry();
      g.setIndex(new BufferAttribute(tri, 1)); g.boundingSphere = new Sphere(new Vector3(), 10); return g;
    };
    const g = geometry(c.tri);
    g.setAttribute('rest', new BufferAttribute(c.rest, 3));
    g.setAttribute('leg', new BufferAttribute(Float32Array.from({ length: clothMeta.verts }, (_, k) => +(k >= clothMeta.jacket)), 1));
    this.silk = show(new Mesh(g, silk));
    const h = geometry(c.tailTri); h.setAttribute('strand', new BufferAttribute(c.strand, 1));
    this.tail = show(new Mesh(h, HAIR(null)));
    const depth = new MeshDepthMaterial();
    depth.onBeforeCompile = (s) => { s.uniforms.between = between; s.vertexShader = blended(s.vertexShader); };
    this.silk.customDepthMaterial = this.tail.customDepthMaterial = depth;
  }

  pose(m: Motion) {
    this.meta.bones.forEach((b, i) => this.bones[i].matrixWorld.copy(m.bone[b]));
    this.skeleton.update();
    const [now, next, u] = this.cloth.at(m), moments = this.cloth.moments;
    between.value = u;
    moments.forEach((k, i) => { if (k.frame >= 0 && k.frame !== this.sent[i]) { this.sent[i] = k.frame; for (const a of [...this.silkAt[i], ...this.tailAt[i]]) a.needsUpdate = true; } });
    for (const [mesh, at] of [[this.silk, this.silkAt], [this.tail, this.tailAt]] as const) for (const [end, k] of [['', now], ['B', next]] as const) {
      const [p, n] = at[moments.indexOf(k)]; mesh.geometry.setAttribute('position' + end, p); mesh.geometry.setAttribute('normal' + end, n);
    }
    const A = shade.limbA.value, B = shade.limbB.value, p = new Vector3(), q = new Vector3();
    let k = 0;
    const limb = (a: string, b: string, r: number, from?: [number, number, number], to?: [number, number, number]) => {
      if (from) p.set(...from).applyMatrix4(m.bone[a]); else m.position(a, p);
      if (to) q.set(...to).applyMatrix4(m.bone[b]); else m.position(b, q);
      A[k].set(p.x, p.y, p.z, r); B[k++].copy(q);
    };
    for (const s of ['L', 'R']) {
      limb('uarm' + s, 'farm' + s, 0.058); limb('farm' + s, 'hand' + s, 0.062); limb('hand' + s, 'hand' + s, 0.035, [0, -0.03, 0], [0, -0.13, 0]);
      limb('thigh' + s, 'shin' + s, 0.088); limb('shin' + s, 'foot' + s, 0.08);
    }
    limb('chest', 'chest', 0.115, [-0.045, -0.14, 0], [0.045, -0.14, 0]); limb('pelvis', 'pelvis', 0.13, [-0.05, 0, 0], [0.05, 0, 0]);
    limb('pelvis', 'chest', 0.11, [0, 0.08, 0], [0, -0.16, 0]); limb('head', 'head', 0.088, [0, 0.03, 0], [0, 0.031, 0.02]);
  }
}
