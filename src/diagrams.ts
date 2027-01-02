/**
 * Traditional brush-and-ink instructional diagrams modeled after the 1956 Chinese National Sports
 * Commission manual ("Simplified Taijiquan", Foreign Languages Press, Beijing).
 *
 * Conventions:
 * - Warm rice-paper plate with dark sumi-ink figure linework and vermilion red step numerals/seals.
 * - Dashed ochre curved arrows: Left hand / Left foot trajectory.
 * - Solid jade-teal curved arrows: Right hand / Right foot trajectory.
 *
 * Posture and footwork plates are generated from the solved 3D skeleton & footprints once per
 * movement change (never inside the 60 fps render loop), keeping 3D performance untouched.
 */
import { Vector3 } from 'three';
import type { Motion, Print } from './motion';
import { toForm, type TimeMap, type TimedMovement } from './timeline';

const INK = '#1d2720';
const INK_SOFT = '#4b5a50';
const PAPER = '#f4eee0';
const PAPER_LINE = '#d6ccb5';
const RED = '#b33b2e';
const LEFT_COL = '#a6761c';
const RIGHT_COL = '#1e7166';
const CLOTH_TOP = '#efe4da';
const CLOTH_PANT = '#e6ddd2';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const f1 = (n: number) => n.toFixed(1);

interface P2 { x: number; y: number; z: number }

/** Project 3D world point (Y up, +Z South, +X East) onto a 2D manual drawing plane. */
function makeProjector(center: Vector3, azDeg: number, elDeg = 10) {
  const az = (azDeg * Math.PI) / 180, el = (elDeg * Math.PI) / 180;
  const ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
  // Camera looking from azimuth azDeg toward origin
  const rx = ca, rz = -sa;
  const ux = -sa * se, uy = ce, uz = -ca * se;
  const fx = sa * ce, fy = se, fz = ca * ce;
  return (p: Vector3): P2 => {
    const dx = p.x - center.x, dy = p.y - center.y, dz = p.z - center.z;
    return {
      x: dx * rx + dz * rz,
      y: -(dx * ux + dy * uy + dz * uz),
      z: dx * fx + dy * fy + dz * fz, // larger = closer to viewer
    };
  };
}

/** Build a smooth tapered limb polygon (sleeve or trouser tube) between two 2D points. */
function taperedTube(a: P2, b: P2, rA: number, rB: number, bulge = 0): string {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const ax1 = a.x + nx * rA, ay1 = a.y + ny * rA;
  const ax2 = a.x - nx * rA, ay2 = a.y - ny * rA;
  const bx1 = b.x + nx * rB, by1 = b.y + ny * rB;
  const bx2 = b.x - nx * rB, by2 = b.y - ny * rB;
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, rm = (rA + rB) * 0.5 + bulge;
  const cx1 = mx + nx * rm, cy1 = my + ny * rm;
  const cx2 = mx - nx * rm, cy2 = my - ny * rm;
  return `M${f1(ax1)},${f1(ay1)} Q${f1(cx1)},${f1(cy1)} ${f1(bx1)},${f1(by1)} L${f1(bx2)},${f1(by2)} Q${f1(cx2)},${f1(cy2)} ${f1(ax2)},${f1(ay2)} Z`;
}

/** Smooth SVG quadratic path through a polyline of 2D points. */
function smoothPath(pts: { x: number; y: number }[]): string {
  if (pts.length < 2) return '';
  let d = `M${f1(pts[0].x)},${f1(pts[0].y)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
    d += ` Q${f1(pts[i].x)},${f1(pts[i].y)} ${f1(mx)},${f1(my)}`;
  }
  const last = pts[pts.length - 1];
  return d + ` L${f1(last.x)},${f1(last.y)}`;
}

/** Traditional ink-manual posture & hand-arc diagram for one movement. */
export function postureDiagram(motion: Motion, mv: TimedMovement, map: TimeMap): string {
  const prevTime = motion.time;
  const tKey = toForm(map, mv.diagramAt);

  // Sample 3D palm trajectories leading into the signature posture (last ~2.4 s inside the movement)
  const tFrom = Math.max(mv.t0, tKey - 2.4);
  const trailL3: Vector3[] = [], trailR3: Vector3[] = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const s = tFrom + ((tKey - tFrom) * i) / steps;
    motion.sample(s);
    trailL3.push(motion.palm('L'));
    trailR3.push(motion.palm('R'));
  }

  // Sample key posture
  motion.sample(tKey);
  const pos = (b: string) => motion.position(b);
  const local = (b: string, x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(motion.bone[b]);

  const pts3 = {
    pelvis: pos('pelvis'),
    neck: pos('neck'),
    head: local('head', 0, 0.08, 0),
    nose: local('head', 0, 0.07, 0.14),
    gazeEnd: local('head', 0, 0.06, 0.62),
    pony1: local('head', 0, 0.01, -0.14),
    pony2: local('head', 0, -0.12, -0.22),
    shL: pos('uarmL'), elL: pos('farmL'), wrL: pos('handL'), tipL: local('handL', 0, -0.14, 0),
    shR: pos('uarmR'), elR: pos('farmR'), wrR: pos('handR'), tipR: local('handR', 0, -0.14, 0),
    hpL: pos('thighL'), knL: pos('shinL'), anL: pos('footL'), heelL: local('footL', 0, -0.065, -0.05), toeL: local('footL', 0, -0.065, 0.15),
    hpR: pos('thighR'), knR: pos('shinR'), anR: pos('footR'), heelR: local('footR', 0, -0.065, -0.05), toeR: local('footR', 0, -0.065, 0.15),
    com: motion.com.clone(),
    comFloor: new Vector3(motion.com.x, 0, motion.com.z),
  };
  const wL = Math.round(motion.weightLeft * 100);
  const wR = 100 - wL;

  const handShape = (side: 'L' | 'R'): 'palm' | 'hook' | 'fist' => {
    if (mv.n === 14) return 'fist';
    if (mv.n === 21 && side === 'R') return 'fist';
    if ((mv.n === 9 || mv.n === 11) && side === 'R') return 'hook';
    if (mv.n === 16 && side === 'R' && mv.diagramAt < 238) return 'hook';
    if (mv.n === 17 && side === 'L' && mv.diagramAt < 251) return 'hook';
    return 'palm';
  };

  // Restore motion time before returning
  motion.sample(prevTime);

  const center = new Vector3(pts3.pelvis.x, 0.84, pts3.pelvis.z);
  const proj = makeProjector(center, mv.diagramAz, 11);

  const allRaw = [...Object.values(pts3), ...trailL3, ...trailR3].map(proj);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of allRaw) {
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
  }
  const W = 380, H = 290;
  const padL = 24, padR = 24, padT = 36, padB = 56;
  const spanX = Math.max(0.85, maxX - minX + 0.24);
  const spanY = Math.max(1.45, maxY - minY + 0.22);
  const scale = Math.min((W - padL - padR) / spanX, (H - padT - padB) / spanY);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const toSvg = (v: Vector3): P2 => {
    const p = proj(v);
    return { x: W / 2 + (p.x - cx) * scale, y: padT + (H - padT - padB) / 2 + (p.y - cy) * scale, z: p.z };
  };

  const p = Object.fromEntries(Object.entries(pts3).map(([k, v]) => [k, toSvg(v)])) as Record<keyof typeof pts3, P2>;
  const tL = trailL3.map(toSvg), tR = trailR3.map(toSvg);

  // Build depth-sorted drawing layers so nearer limbs cleanly overlap farther ones
  const layers: { z: number; svg: string }[] = [];

  const drawLeg = (side: 'L' | 'R') => {
    const hp = side === 'L' ? p.hpL : p.hpR;
    const kn = side === 'L' ? p.knL : p.knR;
    const an = side === 'L' ? p.anL : p.anR;
    const heel = side === 'L' ? p.heelL : p.heelR;
    const toe = side === 'L' ? p.toeL : p.toeR;
    const rH = Math.max(8, 0.088 * scale), rK = Math.max(6.5, 0.072 * scale), rA = Math.max(4.5, 0.048 * scale);
    const col = side === 'L' ? LEFT_COL : RIGHT_COL;

    // Thigh
    layers.push({
      z: (hp.z + kn.z) / 2 - 0.01,
      svg: `<path d="${taperedTube(hp, kn, rH, rK, 1.8)}" fill="${CLOTH_PANT}" stroke="${INK}" stroke-width="1.7" stroke-linejoin="round"/>`,
    });
    // Shin
    layers.push({
      z: (kn.z + an.z) / 2,
      svg: `<path d="${taperedTube(kn, an, rK * 0.96, rA, 1.4)}" fill="${CLOTH_PANT}" stroke="${INK}" stroke-width="1.7" stroke-linejoin="round"/>`,
    });
    // Shoe
    const dx = toe.x - heel.x, dy = toe.y - heel.y, len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const shTipX = toe.x + ux * 3, shTipY = toe.y + uy * 3;
    const archX = (heel.x + shTipX) / 2, archY = Math.min(heel.y, shTipY) - 4;
    layers.push({
      z: (an.z + toe.z) / 2 + 0.01,
      svg: `<path d="M${f1(heel.x - ux * 2)},${f1(heel.y + 1.5)} Q${f1(archX)},${f1(archY - 2)} ${f1(shTipX)},${f1(shTipY + 1)} Q${f1((heel.x + shTipX) / 2)},${f1(Math.max(heel.y, shTipY) + 3.5)} ${f1(heel.x - ux * 2)},${f1(heel.y + 1.5)} Z" fill="${INK}" stroke="${col}" stroke-width="1.1"/>`,
    });
  };

  const drawArm = (side: 'L' | 'R') => {
    const sh = side === 'L' ? p.shL : p.shR;
    const el = side === 'L' ? p.elL : p.elR;
    const wr = side === 'L' ? p.wrL : p.wrR;
    const tip = side === 'L' ? p.tipL : p.tipR;
    const rS = Math.max(6.5, 0.068 * scale), rE = Math.max(5.5, 0.06 * scale), rW = Math.max(4.5, 0.046 * scale);
    const shape = handShape(side);
    const accent = side === 'L' ? LEFT_COL : RIGHT_COL;

    layers.push({
      z: (sh.z + el.z) / 2,
      svg: `<path d="${taperedTube(sh, el, rS, rE, 1.6)}" fill="${CLOTH_TOP}" stroke="${INK}" stroke-width="1.65" stroke-linejoin="round"/>`,
    });
    layers.push({
      z: (el.z + wr.z) / 2 + 0.01,
      svg: `<path d="${taperedTube(el, wr, rE * 0.95, rW, 1.8)}" fill="${CLOTH_TOP}" stroke="${INK}" stroke-width="1.65" stroke-linejoin="round"/>`,
    });

    // Hand shape
    const hdx = tip.x - wr.x, hdy = tip.y - wr.y, hlen = Math.hypot(hdx, hdy) || 1;
    const ux = hdx / hlen, uy = hdy / hlen, nx = -uy, ny = ux;
    let handSvg = '';
    if (shape === 'fist') {
      handSvg = `<circle cx="${f1(wr.x + ux * 5)}" cy="${f1(wr.y + uy * 5)}" r="5.2" fill="#f2d8c0" stroke="${INK}" stroke-width="1.5"/>` +
        `<path d="M${f1(wr.x + ux * 3 + nx * 2)},${f1(wr.y + uy * 3 + ny * 2)} L${f1(wr.x + ux * 7 + nx * 2)},${f1(wr.y + uy * 7 + ny * 2)}" stroke="${INK}" stroke-width="1"/>`;
    } else if (shape === 'hook') {
      const bx = wr.x + ux * 6, by = wr.y + uy * 6;
      const hx = bx + 2, hy = by + 8;
      handSvg = `<path d="M${f1(wr.x)},${f1(wr.y)} Q${f1(bx + 3)},${f1(by - 3)} ${f1(hx)},${f1(hy)} Q${f1(bx - 3)},${f1(by + 2)} ${f1(wr.x)},${f1(wr.y)}" fill="#f2d8c0" stroke="${INK}" stroke-width="1.45" stroke-linejoin="round"/>`;
    } else {
      const midX = wr.x + ux * (hlen * 0.55), midY = wr.y + uy * (hlen * 0.55);
      handSvg = `<path d="M${f1(wr.x + nx * 2.5)},${f1(wr.y + ny * 2.5)} Q${f1(midX + nx * 4.5)},${f1(midY + ny * 4.5)} ${f1(tip.x)},${f1(tip.y)} Q${f1(midX - nx * 4)},${f1(midY - ny * 4)} ${f1(wr.x - nx * 2.5)},${f1(wr.y - ny * 2.5)} Z" fill="#f2d8c0" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>`;
    }
    // Subtle cuff accent so left/right hands stay readable
    layers.push({
      z: (wr.z + tip.z) / 2 + 0.02,
      svg: `<circle cx="${f1(wr.x)}" cy="${f1(wr.y)}" r="2.2" fill="${accent}"/>${handSvg}`,
    });
  };

  drawLeg('L'); drawLeg('R');

  // Torso jacket (from shoulders to below hips with flowing hem)
  const shMid = { x: (p.shL.x + p.shR.x) / 2, y: (p.shL.y + p.shR.y) / 2, z: (p.shL.z + p.shR.z) / 2 };
  const hemY = Math.max(p.hpL.y, p.hpR.y) + 0.14 * scale;
  const hemL = { x: p.hpL.x + (p.hpL.x - p.pelvis.x) * 0.45, y: hemY };
  const hemR = { x: p.hpR.x + (p.hpR.x - p.pelvis.x) * 0.45, y: hemY };
  // Ensure torso silhouette has natural thickness even in pure side view
  const shSpread = Math.abs(p.shL.x - p.shR.x);
  const sidePad = shSpread < 16 ? 11 : 3;
  const sLx = p.shL.x + (p.shL.x >= p.shR.x ? sidePad : -sidePad);
  const sRx = p.shR.x + (p.shR.x > p.shL.x ? sidePad : -sidePad);
  const hLx = hemL.x + (p.shL.x >= p.shR.x ? sidePad + 3 : -(sidePad + 3));
  const hRx = hemR.x + (p.shR.x > p.shL.x ? sidePad + 3 : -(sidePad + 3));
  const collarY = p.neck.y + 4;
  layers.push({
    z: (p.pelvis.z + shMid.z) / 2,
    svg: `<path d="M${f1(sLx)},${f1(p.shL.y - 2)} Q${f1(p.neck.x)},${f1(collarY - 5)} ${f1(sRx)},${f1(p.shR.y - 2)} L${f1(hRx)},${f1(hemY)} Q${f1(p.pelvis.x)},${f1(hemY + 5)} ${f1(hLx)},${f1(hemY)} Z" fill="${CLOTH_TOP}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>` +
      `<path d="M${f1(p.neck.x)},${f1(collarY)} Q${f1((p.neck.x + p.pelvis.x) / 2 + 2)},${f1((collarY + hemY) / 2)} ${f1(p.pelvis.x)},${f1(hemY + 1)}" fill="none" stroke="${INK_SOFT}" stroke-width="1" stroke-dasharray="3 4"/>` +
      `<path d="M${f1((sLx + hLx) / 2)},${f1(p.pelvis.y)} Q${f1(p.pelvis.x)},${f1(p.pelvis.y + 4)} ${f1((sRx + hRx) / 2)},${f1(p.pelvis.y)}" fill="none" stroke="${INK_SOFT}" stroke-width="1.1" opacity="0.65"/>`,
  });

  // Head, hair & ponytail
  const headR = Math.max(9.5, 0.095 * scale);
  const faceDx = p.nose.x - p.head.x;
  layers.push({
    z: p.head.z + 0.01,
    svg: `<path d="M${f1(p.pony1.x)},${f1(p.pony1.y)} Q${f1((p.pony1.x + p.pony2.x) / 2)},${f1(p.pony1.y + 6)} ${f1(p.pony2.x)},${f1(p.pony2.y)}" fill="none" stroke="${INK}" stroke-width="4.2" stroke-linecap="round"/>` +
      `<circle cx="${f1(p.head.x)}" cy="${f1(p.head.y)}" r="${f1(headR)}" fill="#f2d8c0" stroke="${INK}" stroke-width="1.7"/>` +
      `<path d="M${f1(p.head.x - headR)},${f1(p.head.y - 1)} A${f1(headR)},${f1(headR)} 0 0 1 ${f1(p.head.x + headR)},${f1(p.head.y - 1)} Q${f1(p.head.x - faceDx * 0.4)},${f1(p.head.y - headR * 0.55)} ${f1(p.head.x - headR)},${f1(p.head.y - 1)} Z" fill="${INK}"/>` +
      `<circle cx="${f1(p.head.x + Math.max(-headR * 0.45, Math.min(headR * 0.45, faceDx * 0.55)))}" cy="${f1(p.head.y + 1)}" r="1.3" fill="${INK}"/>`,
  });

  drawArm('L'); drawArm('R');
  layers.sort((a, b) => a.z - b.z);

  // Floor ground line beneath lowest foot
  const floorY = Math.max(p.heelL.y, p.toeL.y, p.heelR.y, p.toeR.y) + 5;
  const uid = `p${mv.n}`;

  // Only draw a hand trail if the palm actually moved > 16px on screen
  const trailLen = (pts: P2[]) => pts.reduce((a, c, i) => (i ? a + Math.hypot(c.x - pts[i - 1].x, c.y - pts[i - 1].y) : 0), 0);
  const pathL = trailLen(tL) > 16 ? `<path d="${smoothPath(tL)}" fill="none" stroke="${LEFT_COL}" stroke-width="1.7" stroke-dasharray="5 3.5" marker-end="url(#al-${uid})" opacity="0.9"/>` : '';
  const pathR = trailLen(tR) > 16 ? `<path d="${smoothPath(tR)}" fill="none" stroke="${RIGHT_COL}" stroke-width="1.7" marker-end="url(#ar-${uid})" opacity="0.9"/>` : '';

  // Gaze sightline
  const gdx = p.gazeEnd.x - p.nose.x, gdy = p.gazeEnd.y - p.nose.y, glen = Math.hypot(gdx, gdy);
  const gazeSvg = glen > 12
    ? `<line x1="${f1(p.nose.x)}" y1="${f1(p.nose.y)}" x2="${f1(p.nose.x + (gdx / glen) * Math.min(glen, 46))}" y2="${f1(p.nose.y + (gdy / glen) * Math.min(glen, 46))}" stroke="${RED}" stroke-width="1.2" stroke-dasharray="2 3" marker-end="url(#ag-${uid})" opacity="0.75"/>`
    : '';

  const notesLine = mv.diagramNotes.slice(0, 3).map((n) => `· ${n}`).join('  ');
  const notesFit = notesLine.length > 64 ? notesLine.slice(0, 62).trimEnd() + '…' : notesLine;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="manual-svg" role="img" aria-label="Traditional ink diagram of ${esc(mv.name)} showing posture, hand paths and balance">
  <defs>
    <marker id="al-${uid}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M1,2 L8,5 L1,8 Z" fill="${LEFT_COL}"/></marker>
    <marker id="ar-${uid}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M1,2 L8,5 L1,8 Z" fill="${RIGHT_COL}"/></marker>
    <marker id="ag-${uid}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M1,2.5 L8,5 L1,7.5 Z" fill="${RED}"/></marker>
  </defs>
  <rect width="${W}" height="${H}" rx="6" fill="${PAPER}"/>
  <rect x="6" y="6" width="${W - 12}" height="${H - 12}" rx="4" fill="none" stroke="${PAPER_LINE}" stroke-width="1"/>
  <text x="16" y="23" font-family="Alegreya Sans, sans-serif" font-size="11.5" font-weight="700" fill="${INK_SOFT}" letter-spacing="0.04em">POSTURE &amp; HAND PATHS</text>
  <g transform="translate(${W - 44},11)">
    <rect width="30" height="20" rx="2" fill="none" stroke="${RED}" stroke-width="1.3"/>
    <text x="15" y="14" text-anchor="middle" font-family="Alegreya Sans, sans-serif" font-size="11" font-weight="700" fill="${RED}">${mv.n}</text>
  </g>
  <line x1="28" y1="${f1(floorY)}" x2="${W - 28}" y2="${f1(floorY)}" stroke="${PAPER_LINE}" stroke-width="1.3"/>
  <line x1="${f1(p.com.x)}" y1="${f1(p.com.y)}" x2="${f1(p.com.x)}" y2="${f1(floorY)}" stroke="${INK_SOFT}" stroke-width="1" stroke-dasharray="2.5 3" opacity="0.55"/>
  <circle cx="${f1(p.com.x)}" cy="${f1(floorY)}" r="2.6" fill="${RED}" opacity="0.8"/>
  ${gazeSvg}
  ${layers.map((l) => l.svg).join('\n  ')}
  ${pathL}
  ${pathR}
  <text x="16" y="${H - 31}" font-family="Alegreya Sans, sans-serif" font-size="10.5" fill="${INK_SOFT}">
    <tspan fill="${LEFT_COL}" font-weight="700">╌▸ Left (${wL}%)</tspan>
    <tspan dx="10" fill="${RIGHT_COL}" font-weight="700">──▸ Right (${wR}%)</tspan>
    <tspan dx="10" fill="${RED}">┄▸ Gaze</tspan>
  </text>
  <text x="16" y="${H - 14}" font-family="Alegreya Sans, sans-serif" font-size="9.8" fill="${INK}">${esc(notesFit)}</text>
</svg>`;
}

/** Draw one anatomical shoe-sole footprint centred at (x,y) oriented along yaw (0 = +Y / South, +PI/2 = +X / East). */
function soleSvg(x: number, y: number, yawRad: number, side: 'L' | 'R', scale: number, stepNum: number, filled: boolean): string {
  const deg = (-yawRad * 180) / Math.PI; // SVG +Y is South, +X is East -> rotation around +Z is -yaw
  const s = scale * 0.095;
  const g = side === 'L' ? 1 : -1;
  const col = side === 'L' ? LEFT_COL : RIGHT_COL;
  const fill = filled ? (side === 'L' ? 'rgb(166 118 28 / 0.28)' : 'rgb(30 113 102 / 0.28)') : PAPER;
  // Heel at -0.75, toe at +1.75 in normalized units
  const d = `M0,${f1(-0.8 * s)} C${f1(0.38 * g * s)},${f1(-0.8 * s)} ${f1(0.38 * g * s)},${f1(0.2 * s)} ${f1(0.48 * g * s)},${f1(1.1 * s)} C${f1(0.46 * g * s)},${f1(1.65 * s)} ${f1(0.18 * g * s)},${f1(1.8 * s)} 0,${f1(1.78 * s)} C${f1(-0.32 * g * s)},${f1(1.75 * s)} ${f1(-0.42 * g * s)},${f1(1.35 * s)} ${f1(-0.38 * g * s)},${f1(0.95 * s)} C${f1(-0.34 * g * s)},${f1(0.3 * s)} ${f1(-0.35 * g * s)},${f1(-0.8 * s)} 0,${f1(-0.8 * s)} Z`;
  return `<g transform="translate(${f1(x)},${f1(y)})">
    <g transform="rotate(${f1(deg)})">
      <path d="${d}" fill="${fill}" stroke="${col}" stroke-width="1.6"/>
      <circle cx="0" cy="${f1(1.42 * s)}" r="1.4" fill="${col}"/>
    </g>
    <circle cx="${f1(side === 'L' ? -10 : 10)}" cy="-9" r="7" fill="${PAPER}" stroke="${RED}" stroke-width="1.1"/>
    <text x="${f1(side === 'L' ? -10 : 10)}" y="-5.6" text-anchor="middle" font-family="Alegreya Sans, sans-serif" font-size="9.5" font-weight="700" fill="${RED}">${stepNum}</text>
  </g>`;
}

/** Traditional overhead Footwork & Direction Diagram (步法路线图) for one movement. */
export function footworkDiagram(motion: Motion, mv: TimedMovement, allPrints: Print[]): string {
  const prevTime = motion.time;
  // Gather footprints active during this movement
  let steps = allPrints.filter((p) => p.t1 > mv.t0 + 0.15 && p.t0 < mv.t1 - 0.05);

  // If no distinct print transitions occurred (e.g. stationary stance), sample start & end feet directly
  if (steps.length < 2) {
    steps = [];
    for (const sampleT of [mv.t0 + 0.2, (mv.t0 + mv.t1) / 2, mv.t1 - 0.2]) {
      motion.sample(Math.min(Math.max(sampleT, 0), motion.duration));
      for (const side of ['L', 'R'] as const) {
        const sole = new Vector3(0, -0.075, 0.03).applyMatrix4(motion.bone['foot' + side]);
        if (sole.y < 0.08) {
          const yaw = motion.heading('foot' + side);
          const dup = steps.find((s) => s.side === side && Math.hypot(s.x - sole.x, s.z - sole.z) < 0.12 && Math.abs(Math.atan2(Math.sin(s.yaw - yaw), Math.cos(s.yaw - yaw))) < 0.35);
          if (!dup) steps.push({ side, t0: sampleT, t1: mv.t1, x: sole.x, z: sole.z, yaw });
        }
      }
    }
  }
  // Keep at most 10 clearest footprints so multi-step movements stay legible
  if (steps.length > 10) {
    const keep: Print[] = [steps[0]];
    const stride = (steps.length - 1) / 8;
    for (let i = 1; i < 8; i++) keep.push(steps[Math.round(i * stride)]);
    keep.push(steps[steps.length - 1]);
    steps = keep;
  }

  // Final chest facing for directional arrow
  motion.sample(Math.min(mv.t1 - 0.1, motion.duration));
  const finalYaw = motion.heading('chest');
  const finalRoot = motion.root.clone();
  motion.sample(prevTime);

  const W = 380, H = 220;
  const padL = 32, padR = 32, padT = 36, padB = 34;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const s of steps) {
    if (s.x < minX) minX = s.x; if (s.x > maxX) maxX = s.x;
    if (s.z < minZ) minZ = s.z; if (s.z > maxZ) maxZ = s.z;
  }
  const spanX = Math.max(1.05, maxX - minX + 0.55);
  const spanZ = Math.max(0.75, maxZ - minZ + 0.55);
  const scale = Math.min((W - padL - padR) / spanX, (H - padT - padB) / spanZ);
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  // Map East (+X) to right (+x) and South (+Z) to down (+y) — standard Tai Chi manual overhead map
  const sx = (x: number) => W / 2 + (x - cx) * scale;
  const sy = (z: number) => padT + (H - padT - padB) / 2 + (z - cz) * scale;

  const uid = `f${mv.n}`;
  const arcs: string[] = [];
  const lastBySide: Partial<Record<'L' | 'R', Print>> = {};
  steps.forEach((s) => {
    const prev = lastBySide[s.side];
    if (prev) {
      const dist = Math.hypot(s.x - prev.x, s.z - prev.z);
      const col = s.side === 'L' ? LEFT_COL : RIGHT_COL;
      const dash = s.side === 'L' ? 'stroke-dasharray="4 3"' : '';
      const mark = s.side === 'L' ? `fl-${uid}` : `fr-${uid}`;
      if (dist > 0.1) {
        const x1 = sx(prev.x), y1 = sy(prev.z), x2 = sx(s.x), y2 = sy(s.z);
        const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        // Slight inward curve like classical stepping diagrams
        const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
        const bend = (s.side === 'L' ? 1 : -1) * Math.min(18, len * 0.18);
        const qx = mx - (dy / len) * bend, qy = my + (dx / len) * bend;
        arcs.push(`<path d="M${f1(x1)},${f1(y1)} Q${f1(qx)},${f1(qy)} ${f1(x2)},${f1(y2)}" fill="none" stroke="${col}" stroke-width="1.5" ${dash} marker-end="url(#${mark})" opacity="0.85"/>`);
      } else {
        // Pivot in place indicator
        arcs.push(`<circle cx="${f1(sx(s.x))}" cy="${f1(sy(s.z))}" r="14" fill="none" stroke="${col}" stroke-width="1.1" stroke-dasharray="2.5 2.5" opacity="0.7"/>`);
      }
    }
    lastBySide[s.side] = s;
  });

  const soles = steps.map((s, idx) =>
    soleSvg(sx(s.x), sy(s.z), s.yaw, s.side, Math.min(105, Math.max(68, scale)), idx + 1, idx >= steps.length - 2),
  );

  // Final facing arrow
  const fx0 = sx(finalRoot.x), fy0 = sy(finalRoot.z);
  const fx1 = fx0 + Math.sin(finalYaw) * 28, fy1 = fy0 + Math.cos(finalYaw) * 28;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="manual-svg" role="img" aria-label="Overhead footwork diagram of ${esc(mv.name)} showing stepping order and compass direction">
  <defs>
    <marker id="fl-${uid}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M1,2 L8,5 L1,8 Z" fill="${LEFT_COL}"/></marker>
    <marker id="fr-${uid}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M1,2 L8,5 L1,8 Z" fill="${RIGHT_COL}"/></marker>
    <marker id="ff-${uid}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M1,2 L8,5 L1,8 Z" fill="${RED}"/></marker>
  </defs>
  <rect width="${W}" height="${H}" rx="6" fill="${PAPER}"/>
  <rect x="6" y="6" width="${W - 12}" height="${H - 12}" rx="4" fill="none" stroke="${PAPER_LINE}" stroke-width="1"/>
  <text x="16" y="23" font-family="Alegreya Sans, sans-serif" font-size="11.5" font-weight="700" fill="${INK_SOFT}" letter-spacing="0.04em">OVERHEAD FOOTWORK PLAN</text>
  <g transform="translate(${W - 38},28)" font-family="Alegreya Sans, sans-serif" font-size="9" fill="${INK_SOFT}" text-anchor="middle">
    <line x1="0" y1="-11" x2="0" y2="11" stroke="${PAPER_LINE}" stroke-width="1"/>
    <line x1="-11" y1="0" x2="11" y2="0" stroke="${PAPER_LINE}" stroke-width="1"/>
    <text x="0" y="-13">N</text><text x="0" y="19">S</text><text x="17" y="3">E</text><text x="-17" y="3">W</text>
  </g>
  <line x1="22" y1="${f1(H / 2)}" x2="${W - 22}" y2="${f1(H / 2)}" stroke="${PAPER_LINE}" stroke-width="0.9" stroke-dasharray="4 4"/>
  ${arcs.join('\n  ')}
  ${soles.join('\n  ')}
  <line x1="${f1(fx0)}" y1="${f1(fy0)}" x2="${f1(fx1)}" y2="${f1(fy1)}" stroke="${RED}" stroke-width="1.4" marker-end="url(#ff-${uid})" opacity="0.8"/>
  <text x="16" y="${H - 13}" font-family="Alegreya Sans, sans-serif" font-size="10.5" fill="${INK_SOFT}">
    <tspan fill="${LEFT_COL}" font-weight="700">╌ Left foot</tspan>
    <tspan dx="10" fill="${RIGHT_COL}" font-weight="700">── Right foot</tspan>
    <tspan dx="10" fill="${RED}">● Facing</tspan>
    <tspan dx="10">${esc(mv.facing)}</tspan>
  </text>
</svg>`;
}

/** Plate 1: Full 24-Form Floor Plan (二十四式路线图) generated directly from the solved form path. */
export function fullRouteDiagram(motion: Motion, tl: TimedMovement[]): string {
  const prevTime = motion.time;
  const pts: { n: number; x: number; z: number }[] = [];
  for (const m of tl) {
    motion.sample(Math.min((m.t0 + m.t1) / 2, motion.duration));
    pts.push({ n: m.n, x: motion.root.x, z: motion.root.z });
  }
  motion.sample(prevTime);

  const W = 640, H = 250;
  // Arrange into 3 readable horizontal lanes (just like the official 1956 Foreign Languages Press floor plan)
  // Lane 1 (South, top): #1 -> #7 East
  // Lane 2 (middle): #8 West -> #9-#14 East
  // Lane 3 (bottom): #15-#20 West -> #21-#24 East & South
  const minX = Math.min(...pts.map((p) => p.x)), maxX = Math.max(...pts.map((p) => p.x));
  const mapX = (x: number) => 66 + ((x - minX) / Math.max(0.5, maxX - minX)) * (W - 132);
  const laneY = (n: number) => (n <= 7 ? 64 : n <= 14 ? 126 : 188);

  const coords = pts.map((p) => ({ n: p.n, x: mapX(p.x), y: laneY(p.n) }));
  const seg = (from: number, to: number, col: string, dash = '') => {
    const sub = coords.slice(from - 1, to);
    return `<path d="${smoothPath(sub)}" fill="none" stroke="${col}" stroke-width="2.2" ${dash}/>`;
  };

  const dots = coords.map((c) => {
    const turn = [1, 8, 9, 15, 21, 24].includes(c.n);
    const fill = turn ? RED : PAPER;
    const stroke = turn ? RED : INK;
    const textCol = turn ? PAPER : INK;
    return `<g transform="translate(${f1(c.x)},${f1(c.y)})">
      <circle r="${turn ? 10 : 8.5}" fill="${fill}" stroke="${stroke}" stroke-width="1.4"/>
      <text y="3.5" text-anchor="middle" font-family="Alegreya Sans, sans-serif" font-size="10" font-weight="700" fill="${textCol}">${c.n}</text>
    </g>`;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" class="manual-svg" role="img" aria-label="Complete 24-form floor plan showing movement route East, West, and back to South">
  <rect width="${W}" height="${H}" rx="6" fill="${PAPER}"/>
  <rect x="6" y="6" width="${W - 12}" height="${H - 12}" rx="4" fill="none" stroke="${PAPER_LINE}" stroke-width="1"/>
  <text x="18" y="25" font-family="Alegreya Sans, sans-serif" font-size="12" font-weight="700" fill="${INK_SOFT}" letter-spacing="0.04em">PLATE 1 · COMPLETE 24-FORM FLOOR PLAN (路线图)</text>
  <text x="${W - 18}" y="25" text-anchor="end" font-family="Alegreya Sans, sans-serif" font-size="11" fill="${INK_SOFT}">W ←── Line of Travel ──→ E (South = viewer)</text>
  <line x1="42" y1="64" x2="${W - 42}" y2="64" stroke="${PAPER_LINE}" stroke-dasharray="4 4"/>
  <line x1="42" y1="126" x2="${W - 42}" y2="126" stroke="${PAPER_LINE}" stroke-dasharray="4 4"/>
  <line x1="42" y1="188" x2="${W - 42}" y2="188" stroke="${PAPER_LINE}" stroke-dasharray="4 4"/>
  <text x="20" y="68" font-family="Alegreya Sans, sans-serif" font-size="10" fill="${INK_SOFT}">1–7</text>
  <text x="20" y="130" font-family="Alegreya Sans, sans-serif" font-size="10" fill="${INK_SOFT}">8–14</text>
  <text x="16" y="192" font-family="Alegreya Sans, sans-serif" font-size="10" fill="${INK_SOFT}">15–24</text>
  ${seg(1, 7, RIGHT_COL)}
  <path d="M${f1(coords[6].x)},64 C${f1(coords[6].x + 28)},85 ${f1(coords[7].x + 28)},105 ${f1(coords[7].x)},126" fill="none" stroke="${RED}" stroke-width="1.5" stroke-dasharray="3 3"/>
  ${seg(8, 14, LEFT_COL)}
  <path d="M${f1(coords[13].x)},126 C${f1(coords[13].x + 26)},148 ${f1(coords[14].x + 26)},168 ${f1(coords[14].x)},188" fill="none" stroke="${RED}" stroke-width="1.5" stroke-dasharray="3 3"/>
  ${seg(15, 24, RIGHT_COL)}
  ${dots.join('\n  ')}
  <text x="18" y="${H - 14}" font-family="Alegreya Sans, sans-serif" font-size="10.5" fill="${INK_SOFT}">
    <tspan fill="${RED}" font-weight="700">● Key turns:</tspan> 1 Commence (S) · 8 Turn West · 9 Return East · 15 Turn West · 21 Turn East · 23–24 Close (S)
  </text>
</svg>`;
}

/** Plate 2: The Four Official Yang 24 Stances (步型图) — hand-drawn ink schematics with angles & weight splits. */
export function stancesPlate(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 248" class="manual-svg" role="img" aria-label="Official Yang 24 stances: Bow Stance, Empty Stance, Crouching Stance, and One-Legged Stance">
  <rect width="640" height="248" rx="6" fill="${PAPER}"/>
  <rect x="6" y="6" width="628" height="236" rx="4" fill="none" stroke="${PAPER_LINE}" stroke-width="1"/>
  <text x="18" y="25" font-family="Alegreya Sans, sans-serif" font-size="12" font-weight="700" fill="${INK_SOFT}" letter-spacing="0.04em">PLATE 2 · THE FOUR OFFICIAL STANCES (步型图)</text>

  <!-- 1. Bow Stance -->
  <g transform="translate(18,40)">
    <rect width="144" height="192" rx="4" fill="none" stroke="${PAPER_LINE}"/>
    <text x="72" y="18" text-anchor="middle" font-family="Alegreya Sans, sans-serif" font-size="12" font-weight="700" fill="${INK}">Bow Stance · 弓步</text>
    <!-- Side ink figure -->
    <line x1="16" y1="116" x2="128" y2="116" stroke="${PAPER_LINE}"/>
    <line x1="94" y1="74" x2="94" y2="116" stroke="${RED}" stroke-width="1" stroke-dasharray="2.5 2.5"/>
    <circle cx="72" cy="40" r="8" fill="#f2d8c0" stroke="${INK}" stroke-width="1.5"/>
    <path d="M64,50 L80,50 L82,78 L62,78 Z" fill="${CLOTH_TOP}" stroke="${INK}" stroke-width="1.5"/>
    <path d="M77,78 L95,93 L94,115" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M67,78 L46,115" fill="none" stroke="${INK}" stroke-width="5.2" stroke-linecap="round"/>
    <path d="M77,78 L95,93 L94,115" fill="none" stroke="${CLOTH_PANT}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M67,78 L46,115" fill="none" stroke="${CLOTH_PANT}" stroke-width="2.8" stroke-linecap="round"/>
    <text x="108" y="88" font-family="Alegreya Sans, sans-serif" font-size="9.5" fill="${RED}">knee ≤ toes</text>
    <!-- Overhead footprint guide -->
    <g transform="translate(72,146)">
      <line x1="-44" y1="-10" x2="44" y2="-10" stroke="${PAPER_LINE}" stroke-dasharray="3 2"/>
      <line x1="-44" y1="10" x2="44" y2="10" stroke="${PAPER_LINE}" stroke-dasharray="3 2"/>
      <ellipse cx="24" cy="-10" rx="11" ry="4.2" fill="rgb(166 118 28 / 0.25)" stroke="${LEFT_COL}" stroke-width="1.4"/>
      <ellipse cx="-22" cy="10" rx="11" ry="4.2" transform="rotate(48 -22 10)" fill="rgb(30 113 102 / 0.25)" stroke="${RIGHT_COL}" stroke-width="1.4"/>
      <text x="-40" y="24" font-family="Alegreya Sans, sans-serif" font-size="9" fill="${RIGHT_COL}">45°–60°</text>
      <text x="12" y="-17" font-family="Alegreya Sans, sans-serif" font-size="9" fill="${LEFT_COL}">0°</text>
      <text x="38" y="3" font-family="Alegreya Sans, sans-serif" font-size="8.5" fill="${INK_SOFT}">~30 cm</text>
    </g>
    <text x="72" y="182" text-anchor="middle" font-family="Alegreya Sans, sans-serif" font-size="10" fill="${INK_SOFT}">70% front · 30% rear</text>
  </g>

  <!-- 2. Empty Stance -->
  <g transform="translate(172,40)">
    <rect width="144" height="192" rx="4" fill="none" stroke="${PAPER_LINE}"/>
    <text x="72" y="18" text-anchor="middle" font-family="Alegreya Sans, sans-serif" font-size="12" font-weight="700" fill="${INK}">Empty Stance · 虚步</text>
    <line x1="16" y1="116" x2="128" y2="116" stroke="${PAPER_LINE}"/>
    <line x1="56" y1="48" x2="56" y2="116" stroke="${RED}" stroke-width="1" stroke-dasharray="2.5 2.5"/>
    <circle cx="56" cy="40" r="8" fill="#f2d8c0" stroke="${INK}" stroke-width="1.5"/>
    <path d="M48,50 L64,50 L65,79 L47,79 Z" fill="${CLOTH_TOP}" stroke="${INK}" stroke-width="1.5"/>
    <path d="M52,79 L62,98 L54,115" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M61,79 L84,96 L96,115" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M52,79 L62,98 L54,115" fill="none" stroke="${CLOTH_PANT}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M61,79 L84,96 L96,115" fill="none" stroke="${CLOTH_PANT}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="98" y="109" font-family="Alegreya Sans, sans-serif" font-size="9.5" fill="${RED}">toe or heel</text>
    <g transform="translate(72,146)">
      <ellipse cx="22" cy="-6" rx="9" ry="3.8" fill="none" stroke="${LEFT_COL}" stroke-width="1.4" stroke-dasharray="3 2"/>
      <ellipse cx="-18" cy="8" rx="11" ry="4.2" transform="rotate(45 -18 8)" fill="rgb(30 113 102 / 0.35)" stroke="${RIGHT_COL}" stroke-width="1.4"/>
      <text x="-38" y="23" font-family="Alegreya Sans, sans-serif" font-size="9" fill="${RIGHT_COL}">45° full</text>
      <text x="12" y="-13" font-family="Alegreya Sans, sans-serif" font-size="9" fill="${LEFT_COL}">empty</text>
    </g>
    <text x="72" y="182" text-anchor="middle" font-family="Alegreya Sans, sans-serif" font-size="10" fill="${INK_SOFT}">~90% rear · ~10% front</text>
  </g>

  <!-- 3. Crouching Stance -->
  <g transform="translate(326,40)">
    <rect width="144" height="192" rx="4" fill="none" stroke="${PAPER_LINE}"/>
    <text x="72" y="18" text-anchor="middle" font-family="Alegreya Sans, sans-serif" font-size="12" font-weight="700" fill="${INK}">Crouching · 仆步</text>
    <line x1="14" y1="116" x2="130" y2="116" stroke="${PAPER_LINE}"/>
    <circle cx="50" cy="64" r="7.5" fill="#f2d8c0" stroke="${INK}" stroke-width="1.5"/>
    <path d="M43,73 L59,74 L60,96 L42,96 Z" fill="${CLOTH_TOP}" stroke="${INK}" stroke-width="1.5"/>
    <path d="M46,96 L36,105 L45,115" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M58,96 L114,115" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
    <path d="M46,96 L36,105 L45,115" fill="none" stroke="${CLOTH_PANT}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M58,96 L114,115" fill="none" stroke="${CLOTH_PANT}" stroke-width="2.6" stroke-linecap="round"/>
    <text x="84" y="96" font-family="Alegreya Sans, sans-serif" font-size="9.5" fill="${RED}">sole flat</text>
    <g transform="translate(72,146)">
      <ellipse cx="30" cy="0" rx="11" ry="4.2" transform="rotate(-12 30 0)" fill="rgb(166 118 28 / 0.25)" stroke="${LEFT_COL}" stroke-width="1.4"/>
      <ellipse cx="-26" cy="4" rx="11" ry="4.2" transform="rotate(65 -26 4)" fill="rgb(30 113 102 / 0.35)" stroke="${RIGHT_COL}" stroke-width="1.4"/>
      <text x="-44" y="23" font-family="Alegreya Sans, sans-serif" font-size="9" fill="${RIGHT_COL}">knee over toes</text>
    </g>
    <text x="72" y="182" text-anchor="middle" font-family="Alegreya Sans, sans-serif" font-size="10" fill="${INK_SOFT}">Spine open, never hunched</text>
  </g>

  <!-- 4. One-Legged Stance -->
  <g transform="translate(480,40)">
    <rect width="142" height="192" rx="4" fill="none" stroke="${PAPER_LINE}"/>
    <text x="71" y="18" text-anchor="middle" font-family="Alegreya Sans, sans-serif" font-size="12" font-weight="700" fill="${INK}">One-Legged · 独立步</text>
    <line x1="16" y1="116" x2="126" y2="116" stroke="${PAPER_LINE}"/>
    <line x1="65" y1="32" x2="65" y2="116" stroke="${RED}" stroke-width="1" stroke-dasharray="2.5 2.5"/>
    <circle cx="65" cy="36" r="7.5" fill="#f2d8c0" stroke="${INK}" stroke-width="1.5"/>
    <path d="M57,45 L73,45 L74,75 L56,75 Z" fill="${CLOTH_TOP}" stroke="${INK}" stroke-width="1.5"/>
    <path d="M63,75 L66,95 L64,115" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M70,75 L92,73 L90,97" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M63,75 L66,95 L64,115" fill="none" stroke="${CLOTH_PANT}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M70,75 L92,73 L90,97" fill="none" stroke="${CLOTH_PANT}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="94" y="64" font-family="Alegreya Sans, sans-serif" font-size="9.5" fill="${RED}">toes down</text>
    <g transform="translate(71,146)">
      <ellipse cx="-6" cy="2" rx="11" ry="4.4" fill="rgb(30 113 102 / 0.35)" stroke="${RIGHT_COL}" stroke-width="1.4"/>
      <text x="0" y="23" text-anchor="middle" font-family="Alegreya Sans, sans-serif" font-size="9" fill="${INK_SOFT}">standing knee soft</text>
    </g>
    <text x="71" y="182" text-anchor="middle" font-family="Alegreya Sans, sans-serif" font-size="10" fill="${INK_SOFT}">100% standing leg</text>
  </g>
</svg>`;
}

/** Plate 3: The Three Official Yang 24 Hand Shapes (手型图) — ink anatomical reference drawings. */
export function handsPlate(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 215" class="manual-svg" role="img" aria-label="Official Yang 24 hand shapes: Seated Palm, Hook Hand, and Hollow Fist">
  <rect width="640" height="215" rx="6" fill="${PAPER}"/>
  <rect x="6" y="6" width="628" height="203" rx="4" fill="none" stroke="${PAPER_LINE}" stroke-width="1"/>
  <text x="18" y="25" font-family="Alegreya Sans, sans-serif" font-size="12" font-weight="700" fill="${INK_SOFT}" letter-spacing="0.04em">PLATE 3 · THE THREE OFFICIAL HAND SHAPES (手型图)</text>

  <!-- 1. Seated Palm -->
  <g transform="translate(18,38)">
    <rect width="194" height="162" rx="4" fill="none" stroke="${PAPER_LINE}"/>
    <text x="97" y="19" text-anchor="middle" font-family="Alegreya Sans, sans-serif" font-size="12.5" font-weight="700" fill="${INK}">Seated Palm · 掌 (Zhǎng)</text>
    <g transform="translate(36,34)">
      <path d="M10,74 L38,70 Q48,68 50,55 L50,24 Q50,18 55,18 Q59,18 59,25 L59,46 L63,16 Q64,10 68,11 Q72,12 72,18 L70,45 L75,18 Q76,12 80,13 Q84,14 83,21 L79,48 L85,26 Q87,21 90,23 Q93,25 91,32 L84,65 Q78,84 54,84 L10,88 Z" fill="#f2d8c0" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M48,54 Q36,42 30,36 Q26,33 30,29 Q34,26 40,32 L50,46" fill="#f2d8c0" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>
      <circle cx="67" cy="60" r="9" fill="none" stroke="${RED}" stroke-width="1.1" stroke-dasharray="2.5 2"/>
      <path d="M36,78 Q46,72 52,65" fill="none" stroke="${RIGHT_COL}" stroke-width="1.4"/>
      <text x="94" y="63" font-family="Alegreya Sans, sans-serif" font-size="9.5" fill="${RED}">hollow palm</text>
      <text x="0" y="25" font-family="Alegreya Sans, sans-serif" font-size="9.5" fill="${INK_SOFT}">tiger’s mouth</text>
      <text x="4" y="99" font-family="Alegreya Sans, sans-serif" font-size="9.5" fill="${RIGHT_COL}">seated wrist (坐腕)</text>
    </g>
    <text x="97" y="151" text-anchor="middle" font-family="Alegreya Sans, sans-serif" font-size="10" fill="${INK_SOFT}">Fingers soft &amp; slightly curved, never stiff</text>
  </g>

  <!-- 2. Hook Hand -->
  <g transform="translate(223,38)">
    <rect width="194" height="162" rx="4" fill="none" stroke="${PAPER_LINE}"/>
    <text x="97" y="19" text-anchor="middle" font-family="Alegreya Sans, sans-serif" font-size="12.5" font-weight="700" fill="${INK}">Hook Hand · 勾手 (Gōushǒu)</text>
    <g transform="translate(30,38)">
      <path d="M8,32 L52,24 Q74,20 82,34 Q90,48 84,74 Q82,80 76,78 Q72,76 74,66 Q75,52 67,46 L62,72 Q60,78 55,75 Q52,72 56,56 Q58,44 48,42 L8,48 Z" fill="#f2d8c0" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M74,66 Q66,76 62,72" fill="none" stroke="${INK}" stroke-width="1.3"/>
      <path d="M62,22 Q86,20 88,46" fill="none" stroke="${RED}" stroke-width="1.3" stroke-dasharray="3 2"/>
      <circle cx="71" cy="76" r="8" fill="none" stroke="${LEFT_COL}" stroke-width="1.2" stroke-dasharray="2.5 2"/>
      <text x="94" y="42" font-family="Alegreya Sans, sans-serif" font-size="9.5" fill="${RED}">bent wrist</text>
      <text x="84" y="84" font-family="Alegreya Sans, sans-serif" font-size="9.5" fill="${LEFT_COL}">5 tips meet</text>
    </g>
    <text x="97" y="151" text-anchor="middle" font-family="Alegreya Sans, sans-serif" font-size="10" fill="${INK_SOFT}">All five fingertips touch lightly, pointing down</text>
  </g>

  <!-- 3. Hollow Fist -->
  <g transform="translate(428,38)">
    <rect width="194" height="162" rx="4" fill="none" stroke="${PAPER_LINE}"/>
    <text x="97" y="19" text-anchor="middle" font-family="Alegreya Sans, sans-serif" font-size="12.5" font-weight="700" fill="${INK}">Hollow Fist · 拳 (Quán)</text>
    <g transform="translate(34,38)">
      <path d="M8,44 L48,40 Q52,24 68,24 L86,26 Q98,28 98,42 L96,62 Q94,74 78,74 L52,72 L8,64 Z" fill="#f2d8c0" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M66,24 L66,54 M77,25 L77,55 M88,28 L87,56" stroke="${INK}" stroke-width="1.2"/>
      <path d="M48,50 Q66,46 84,52 Q86,58 78,61 L50,59" fill="#edd0b4" stroke="${INK}" stroke-width="1.4"/>
      <line x1="12" y1="36" x2="72" y2="20" stroke="${RIGHT_COL}" stroke-width="1.3" stroke-dasharray="3 2"/>
      <text x="12" y="20" font-family="Alegreya Sans, sans-serif" font-size="9.5" fill="${RIGHT_COL}">flat wrist</text>
      <text x="58" y="88" font-family="Alegreya Sans, sans-serif" font-size="9.5" fill="${RED}">thumb across middle joint</text>
    </g>
    <text x="97" y="151" text-anchor="middle" font-family="Alegreya Sans, sans-serif" font-size="10" fill="${INK_SOFT}">Loose hollow centre, never clenched tight</text>
  </g>
</svg>`;
}
