import { afterEach, expect, it, vi } from 'vitest';
import { download } from './data';

const file = Uint8Array.from({ length: 1000 }, (_, i) => i % 251);
afterEach(() => vi.unstubAllGlobals());

it('carries on from where a stalled download stopped', async () => {
  const asked: (string | undefined)[] = [];
  vi.stubGlobal('fetch', async (_: string, { signal, headers }: { signal: AbortSignal; headers: Record<string, string> }) => {
    asked.push(headers.Range);
    const from = Number(headers.Range?.match(/\d+/)?.[0] ?? 0), stalls = !headers.Range;
    return new Response(new ReadableStream({
      start(c) {
        c.enqueue(file.slice(from, stalls ? 400 : undefined));
        if (!stalls) c.close(); else signal.addEventListener('abort', () => c.error(new Error('aborted')));
      },
    }), { status: headers.Range ? 206 : 200 });
  });
  expect(await download('x', 1000, () => {}, 50)).toEqual(file);
  expect(asked).toEqual([undefined, 'bytes=400-']);
});

it('starts again if the server ignores the request for the rest', async () => {
  let n = 0;
  vi.stubGlobal('fetch', async () => new Response(n++ ? file : file.slice(0, 300), { status: 200 }));
  expect(await download('x', 1000, () => {}, 50)).toEqual(file);
});
