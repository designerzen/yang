/**
 * The data files, kept on the visitor's device. GitHub Pages lets browsers keep a file for only ten minutes and
 * marks every file as new on each publish, so the page looks after its own copies. Each is saved under a hash of
 * its contents: an unchanged file is never downloaded twice, and a changed one is never mistaken for the old.
 */
declare const __DATA__: Record<string, { hash: string; size: number }>;

const STORE = 'yang-data';
const STALL = 12000, TRIES = 5;

export const sizeOf = (file: string) => __DATA__[file].size;
const urlOf = (file: string) => new URL(`${import.meta.env.BASE_URL}data/${file}?v=${__DATA__[file].hash}`, location.href).href;
// Storage can be missing or refused, as in some private windows. The page then simply downloads.
const store = () => (typeof caches === 'undefined' ? Promise.resolve(null) : caches.open(STORE).catch(() => null));

/** Download a file. If the connection stalls, pick up from where it stopped. */
export async function download(url: string, size: number, onProgress: (bytes: number) => void, stall = STALL): Promise<Uint8Array<ArrayBuffer>> {
  const out = new Uint8Array(size);
  let got = 0, last: unknown;
  for (let n = 0; n < TRIES; n++) {
    const stop = new AbortController();
    let timer = setTimeout(() => stop.abort(), stall);
    try {
      const r = await fetch(url, { signal: stop.signal, headers: got ? { Range: `bytes=${got}-` } : {} });
      if (!r.ok || !r.body) throw new Error(`${url}: ${r.status}`);
      if (r.status !== 206) got = 0; // the server sent the whole file again
      const reader = r.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        clearTimeout(timer);
        if (done) break;
        if (got + value.length > size) throw new Error(`${url}: longer than expected`);
        out.set(value, got); got += value.length; onProgress(got);
        timer = setTimeout(() => stop.abort(), stall);
      }
      if (got === size) return out;
      last = new Error(`${url}: ended early`);
    } catch (e) { last = e; } finally { clearTimeout(timer); stop.abort(); }
    if (got >= size) got = 0;
    await new Promise((ok) => setTimeout(ok, 400 * (n + 1)));
  }
  throw last;
}

/** A data file, from this device if it is here. */
export async function getData(file: string, onProgress: (bytes: number, saved: boolean) => void = () => {}): Promise<ArrayBuffer> {
  const url = urlOf(file), { size } = __DATA__[file], kept = await store();
  const copy = await kept?.match(url).then((r) => r?.arrayBuffer()).catch(() => undefined);
  if (copy?.byteLength === size) { onProgress(size, true); return copy; }
  const bytes = await download(url, size, (n) => onProgress(n, false));
  // saving is a courtesy to the next visit: it must not delay or break this one
  void kept?.put(url, new Response(bytes.slice(), { headers: { 'Content-Length': String(size) } })).catch(() => undefined);
  return bytes.buffer;
}

/** Remove copies of files that have since changed. */
export async function tidy() {
  const kept = await store(), wanted = new Set(Object.keys(__DATA__).map(urlOf));
  for (const r of (await kept?.keys().catch(() => [])) ?? []) if (!wanted.has(r.url)) await kept!.delete(r).catch(() => false);
}
