import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// What is in each data file, so the page knows when its saved copy is still right.
const DATA = Object.fromEntries(readdirSync('public/data').map((f) => {
  const b = readFileSync(`public/data/${f}`);
  return [f, { hash: createHash('sha256').update(b).digest('hex').slice(0, 12), size: b.length }];
}));

// Relative base: the build works from any folder, including GitHub Pages.
export default defineConfig({ base: './', define: { __DATA__: JSON.stringify(DATA) }, build: { chunkSizeWarningLimit: 900 } });
