import { BackSide, CanvasTexture, CylinderGeometry, Mesh, MeshBasicMaterial, RepeatWrapping, SRGBColorSpace } from 'three';

// Seamless value noise. Both the lawn and distant foliage stay fixed in world space.
function noise(seed: number) {
  const grid = Float32Array.from({ length: 65536 }, () => (seed = seed * 16807 % 2147483647) / 2147483647);
  const at = (x: number, y: number) => grid[((y & 255) << 8) + (x & 255)];
  return (x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y);
    let u = x - i, v = y - j;
    u *= u * (3 - 2 * u); v *= v * (3 - 2 * v);
    return (at(i,j) * (1-u) + at(i+1,j) * u) * (1-v) + (at(i,j+1) * (1-u) + at(i+1,j+1) * u) * v;
  };
}

export function landscape(woods: boolean) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = woods ? 512 : 1024;
  const ctx = c.getContext('2d')!, pixels = ctx.createImageData(c.width, c.height);
  const sample = noise(woods ? 371 : 53);
  // Blend the wrap boundary at each octave.
  const n = (x: number, y: number, size: number) => {
    const u = Math.max(0, (x - 960) / 64), v = Math.max(0, (y - 960) / 64);
    if (!u && !v) return sample(x/size, y/size);
    const row = (py: number) => sample(x/size, py/size) * (1-u) + sample((x-1024)/size, py/size) * u;
    return row(y) * (1-v) + row(y-1024) * v;
  };
  for (let y = 0, i = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const broad = n(x,y,64), mid = n(x,y,16), fine = n(x,y,4), grain = sample(x,y);
    if (woods) {
      const light = Math.max(0, broad*.54 + mid*.29 + fine*.17 - .36);
      const leaves = light * (72 + fine*55 + grain*28);
      const shade = Math.min(1, (512-y)/86);
      pixels.data[i++] = 12 + leaves*.76*shade;
      pixels.data[i++] = 25 + (12+leaves)*shade;
      pixels.data[i++] = 17 + leaves*.43*shade;
      pixels.data[i++] = Math.min(255, (475-y + 65*(mid-.5) + 20*fine)*5);
    } else {
      const grass = broad*.62 + mid*.38;
      const l = 32*(mid-.5) + 27*(fine-.5) + 42*(grain-.5);
      pixels.data[i++] = 165 - grass*47 + l;
      pixels.data[i++] = 120 + grass*9 + l;
      pixels.data[i++] = 93 - grass*18 + l;
      pixels.data[i++] = 255;
    }
  }
  ctx.putImageData(pixels,0,0);
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace; map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(woods ? 5 : 4, woods ? 1 : 4); map.anisotropy = 8;
  return map;
}

export function treeline() {
  const trees = new Mesh(new CylinderGeometry(13, 13, 9, 96, 1, true),
    new MeshBasicMaterial({ map: landscape(true), side: BackSide, transparent: true, depthWrite: false, toneMapped: false }));
  trees.position.set(2.2, 4.08, -.4);
  return trees;
}
