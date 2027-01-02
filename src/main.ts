import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-ext-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-ext-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import './style.css';
import { SRGBColorSpace, TextureLoader } from 'three';
import type { ClothMeta } from './cloth';
import { OFFICIAL_SOURCES, TEN_ESSENTIALS } from './content/manual';
import { footworkDiagram, fullRouteDiagram, handsPlate, postureDiagram, stancesPlate } from './diagrams';
import { Figure, restMatrices, type FigureMeta } from './figure';
import { FilmPlayer } from './film';
import { Motion } from './motion';
import { Narrator } from './narrator';
import { Stage, type Overlay, type View } from './stage';
import { buildTimeline, locate, toForm, toSource, type TimedPhase } from './timeline';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) => {
  const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e;
};

const nextPaint = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));

function makeLoader() {
  const bar = $('loader-bar'), wrap = $('loader-bar-wrap'), bytesEl = $('loader-bytes'), pctEl = $('loader-pct'), statusEl = $('status');
  const item = (k: string) => document.querySelector<HTMLLIElement>(`#loader-items li[data-k="${k}"]`);
  const setProgress = (pct: number, stepText: string, bytesText?: string) => {
    const p = Math.min(100, Math.max(0, Math.round(pct)));
    bar.style.width = `${Math.max(2, p)}%`;
    wrap.setAttribute('aria-valuenow', String(p));
    pctEl.textContent = `${p}%`;
    statusEl.textContent = stepText;
    if (bytesText !== undefined) bytesEl.textContent = bytesText;
  };
  const mark = (k: string, state: 'active' | 'ready') => {
    const li = item(k);
    if (!li) return;
    li.classList.toggle('active', state === 'active');
    li.classList.toggle('ready', state === 'ready');
  };
  const finish = () => {
    setProgress(100, '');
    document.body.classList.remove('loading');
    const loader = $('loader');
    loader.classList.add('done');
    window.setTimeout(() => { loader.hidden = true; }, 320);
  };
  const fail = (msg: string) => {
    statusEl.classList.add('error');
    statusEl.textContent = msg;
    bytesEl.textContent = 'Load interrupted';
  };
  return { setProgress, mark, finish, fail };
}

async function fetchBinaryWithProgress(
  url: string,
  fallbackBytes: number,
  onDelta: (loaded: number, total: number) => void,
): Promise<ArrayBuffer> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const hdr = Number(r.headers.get('content-length')) || 0;
  const total = hdr > 0 ? hdr : fallbackBytes;
  if (!r.body) {
    const buf = await r.arrayBuffer();
    onDelta(buf.byteLength, Math.max(total, buf.byteLength));
    return buf;
  }
  const reader = r.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    onDelta(loaded, Math.max(total, loaded));
  }
  const out = new Uint8Array(loaded);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.byteLength; }
  return out.buffer;
}

async function load(ui: ReturnType<typeof makeLoader>) {
  // Exact uncompressed fallback byte counts in case CDN omits Content-Length (e.g. gzipped chunked transfer)
  const expected = { motion: 714444, figure: 1498520, cloth: 2374960 };
  const got = { motion: 0, figure: 0, cloth: 0 };
  const totals = { ...expected };
  const mb = (n: number) => (n / (1024 * 1024)).toFixed(1);

  const updateDownload = () => {
    const sumGot = got.motion + got.figure + got.cloth;
    const sumTot = totals.motion + totals.figure + totals.cloth;
    const frac = Math.min(1, sumGot / Math.max(1, sumTot));
    const active: string[] = [];
    if (got.motion < totals.motion) active.push('motion');
    if (got.figure < totals.figure) active.push('figure');
    if (got.cloth < totals.cloth) active.push('silk drape');
    const label = active.length ? `Downloading ${active.join(', ')}…` : 'Downloads complete…';
    ui.setProgress(frac * 74, label, `${mb(sumGot)} / ${mb(sumTot)} MB`);
  };

  ui.mark('motion', 'active'); ui.mark('figure', 'active'); ui.mark('cloth', 'active');
  ui.setProgress(3, 'Downloading 3D motion, figure & silk drape…', `0.0 / ${mb(expected.motion + expected.figure + expected.cloth)} MB`);

  const url = (f: string) => `${import.meta.env.BASE_URL}data/${f}?v=4`;
  const json = async <T>(f: string) => { const r = await fetch(url(f)); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json() as Promise<T>; };
  const track = (key: 'motion' | 'figure' | 'cloth', file: string) =>
    fetchBinaryWithProgress(url(file), expected[key], (loaded, total) => {
      got[key] = loaded; totals[key] = total; updateDownload();
    }).then((buf) => { got[key] = totals[key]; ui.mark(key, 'ready'); updateDownload(); return buf; });

  // Load fonts in parallel with data so they never block downloading
  const fontReady = document.fonts.load('500 64px "Noto Serif SC"', '南').catch(() => undefined);
  const [mm, mbuf, fm, fbuf, cm, cbuf, face] = await Promise.all([
    json<Motion['meta']>('motion.json'),
    track('motion', 'motion.bin'),
    json<FigureMeta>('figure.json'),
    track('figure', 'figure.bin'),
    json<ClothMeta>('cloth.json'),
    track('cloth', 'cloth.bin'),
    new TextureLoader().loadAsync(url('face.jpg')),
  ]);
  await fontReady;

  face.colorSpace = SRGBColorSpace; face.anisotropy = 4;
  ui.mark('stage', 'active');
  ui.setProgress(80, 'Preparing 3D skeleton & simulated silk…', 'Unpacking geometry');
  await nextPaint();
  const rest = restMatrices(fm);
  const motion = new Motion(mm, mbuf, rest);
  const figure = new Figure(fm, fbuf, cm, cbuf, face, mm.bones);
  return { motion, figure };
}

async function start({ motion, figure }: Awaited<ReturnType<typeof load>>, ui: ReturnType<typeof makeLoader>) {
  ui.setProgress(88, 'Building clearing, footsteps & lighting…', 'Preparing 3D stage');
  await nextPaint();
  const canvas = $<HTMLCanvasElement>('stage');
  const stage = new Stage(canvas, figure, motion);
  const map = motion.meta.timeMap, tl = buildTimeline(map, motion.duration);
  const allPrints = motion.footprints();
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  stage.calm = calm.matches;

  let t = 0, playing = false, speed = 1, repeat = false, phase: TimedPhase | null = null, snap = true;
  let film: FilmPlayer | null = null;
  const narrow = matchMedia('(max-width: 900px)');
  const diagramCache = new Map<number, { posture: string; footwork: string }>();
  const movement = () => tl[phase?.movement ?? 0];

  const getDiagrams = (i: number) => {
    let cached = diagramCache.get(i);
    if (!cached) {
      const m = tl[i];
      cached = {
        posture: postureDiagram(motion, m, map),
        footwork: footworkDiagram(motion, m, allPrints),
      };
      diagramCache.set(i, cached);
    }
    return cached;
  };

  // ---- voice coach ("Read out" mode)
  const narrator = new Narrator({
    onCaption(text, speaking, waiting) {
      const cap = $('caption');
      cap.classList.toggle('waiting', waiting);
      cap.hidden = !text || !(speaking || waiting);
      cap.textContent = text;
    },
    onSpeechDone() {
      // Nothing extra required: frame() resumes automatically once narrator.speaking clears
    },
  });

  const voiceSelect = $<HTMLSelectElement>('voice-select');
  const populateVoices = () => {
    const voices = narrator.availableVoices();
    $('voice-pick').hidden = voices.length <= 1;
    if (voices.length <= 1) return;
    const current = narrator.currentVoiceName();
    voiceSelect.replaceChildren(...voices.map((v) => {
      const opt = el('option', { value: v.name }, v.name.replace(/^Microsoft\s+|Online\s*\(Natural\)\s*/gi, '').trim());
      if (v.name === current) opt.selected = true;
      return opt;
    }));
  };
  populateVoices();
  if (narrator.supported) speechSynthesis.addEventListener?.('voiceschanged', populateVoices);
  voiceSelect.onchange = () => narrator.setVoiceByName(voiceSelect.value);

  // ---- diagrams & panel
  const pages = ['steps', 'details', 'diagrams'] as const;
  let page: (typeof pages)[number] = 'steps';
  function renderDiagrams() {
    const m = movement(), d = getDiagrams(m.n - 1);
    $('diagram-notes').replaceChildren(...m.diagramNotes.map((n) => el('li', {}, n))); $('facing').textContent = m.facing;
    $('diagram-posture').innerHTML = d.posture; $('diagram-footwork').innerHTML = d.footwork;
  }
  function showPage(p: typeof page) {
    page = p;
    for (const k of pages) { $(k).hidden = k !== p; const tab = $('tab-' + k); tab.setAttribute('aria-selected', String(k === p)); tab.tabIndex = k === p ? 0 : -1; }
    if (p === 'diagrams') renderDiagrams();
  }
  for (const k of pages) {
    $('tab-' + k).onclick = () => showPage(k);
    $('tab-' + k).onkeydown = (e) => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
      e.preventDefault(); e.stopPropagation(); const to = pages[(pages.indexOf(k) + d + 3) % 3]; showPage(to); $('tab-' + to).focus();
    };
  }

  function showMovement(i: number) {
    const m = tl[i];
    $('hanzi').textContent = m.hanzi; $('count').textContent = `${m.n} of 24`; $('name').textContent = m.name;
    $('pinyin').textContent = m.pinyin; $('summary').textContent = m.summary; $('purpose').textContent = m.purpose; $('mistake').textContent = m.mistake;
    $('spec-stance').textContent = m.stance; $('spec-energy').textContent = m.energy; $('spec-gaze').textContent = m.gaze;
    $('also').textContent = m.also ? `Also called ${m.also}` : '';
    $('notice').replaceChildren(...m.notice.map((n) => el('li', {}, n)));
    const breath = (p: TimedPhase) => el('span', { className: 'breath' }, p.breath === 'in' ? 'breathe in' : 'breathe out');
    // every instruction sits in the same cell, so the block is as tall as the longest and nothing below it moves
    $('now').replaceChildren(...m.phases.map((p) => el('div', {}, el('h3', {}, p.name), breath(p), el('p', {}, p.text))));
    $('phases').replaceChildren(...m.phases.map((p) => el('li', {}, el('button', { type: 'button', onclick: () => seek(p.t0) }, p.name, breath(p)))));
    for (const k of pages) $(k).scrollTop = 0;
    document.querySelectorAll('#index-list button').forEach((b, k) => b.toggleAttribute('aria-current', k === i));
    [...$('chapters').children].forEach((c, k) => c.classList.toggle('on', k === i));
    history.replaceState(null, '', `#${m.n}`);
  }
  function showPhase(p: TimedPhase, announce = false) {
    if (!phase || phase.movement !== p.movement) showMovement(p.movement);
    const moved = phase?.movement !== p.movement;
    phase = p;
    if (moved && page === 'diagrams') renderDiagrams();
    [...$('now').children].forEach((c, k) => c.classList.toggle('on', k === p.index));
    document.querySelectorAll('#phases button').forEach((b, k) => { if (k === p.index) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    $<HTMLAnchorElement>('film-link').href = `https://youtu.be/YdFtOzwMwAY?t=${Math.floor(toSource(map, p.t0))}`;
    if (playing && !narrow.matches) $('phases').children[p.index]?.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
    if (announce && playing && narrator.enabled) narrator.onEnterPhase(tl[p.movement], p);
  }

  // ---- time
  function seek(to: number, keepFilm = false) {
    if (!keepFilm) {
      snap = true;
      if (narrator.enabled) { narrator.stop(); narrator.resetTracking(); }
    }
    t = Math.min(Math.max(to, 0), motion.duration);
    const p = locate(tl, t);
    if (p !== phase) showPhase(p, keepFilm);
    else if (!keepFilm && playing && narrator.enabled) narrator.onEnterPhase(tl[p.movement], p, true);
    if (!keepFilm) film?.seek(toSource(map, t));
  }
  function setPlaying(on: boolean) {
    if (on && t >= motion.duration - 0.05) seek(0);
    playing = on;
    $('play').classList.toggle('playing', on); $('play').setAttribute('aria-label', on ? 'Pause' : 'Play');
    film?.play(on);
    if (on && narrator.enabled && phase) narrator.onEnterPhase(movement(), phase, true);
    if (!on) narrator.stop();
  }
  const step = (d: number) => {
    const all = tl.flatMap((m) => m.phases), i = all.indexOf(phase!);
    seek((d < 0 && t - phase!.t0 > 1 ? all[i] : all[Math.min(Math.max(i + d, 0), all.length - 1)]).t0);
    if (playing && narrator.enabled && phase) narrator.onEnterPhase(movement(), phase, true);
  };
  const jump = (d: number) => {
    seek((d < 0 && t - movement().t0 > 1.5 ? movement() : tl[Math.min(Math.max(phase!.movement + d, 0), 23)]).t0);
    if (playing && narrator.enabled && phase) narrator.onEnterPhase(movement(), phase, true);
  };

  // ---- controls
  const toggles = <T extends string>(host: string, items: [T, string][], on: (v: T, b: HTMLButtonElement) => void) => {
    const bs = items.map(([v, label]) => { const b = el('button', { type: 'button' }, label); b.dataset.v = v; b.setAttribute('aria-pressed', 'false'); b.onclick = () => on(v, b); return b; });
    $(host).append(...bs); return bs;
  };
  const press = (bs: HTMLButtonElement[], v: string) => bs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
  /** A button that opens a panel of choices. It closes on Escape, or on a press anywhere else. */
  const menus = [...document.querySelectorAll<HTMLElement>('.menu')].map((host) => {
    const button = host.querySelector('button')!, pop = host.querySelector<HTMLElement>('.pop')!;
    const open = (on: boolean) => { pop.hidden = !on; button.setAttribute('aria-expanded', String(on)); };
    button.onclick = () => { const on = !!pop.hidden; menus.forEach((m) => m.open(false)); open(on); };
    host.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.hidden) { open(false); button.focus(); } });
    return { host, open };
  });
  document.addEventListener('pointerdown', (e) => menus.forEach((m) => { if (!m.host.contains(e.target as Node)) m.open(false); }));
  const choices = <T extends string>(host: string, type: 'radio' | 'checkbox', items: [T, string, string][], on: (v: T, checked: boolean) => void) =>
    Object.fromEntries(items.map(([v, label, about]) => {
      const input = document.createElement('input'); input.type = type; input.name = host; input.value = v; input.onchange = () => on(v, input.checked);
      $(host).append(el('label', {}, input, el('span', {}, label, el('small', {}, about))));
      return [v, input];
    })) as Record<T, HTMLInputElement>;

  const cameras: [Exclude<View, 'free'>, string, string][] = [
    ['film', 'As filmed', 'The same angle as the original film'], ['guided', 'Guided', 'Moves to the best angle for each step'], ['behind', 'From behind', 'Follow along with her'], ['face', 'Front', 'Always facing her'],
    ['side', 'Side', 'Depth and balance'], ['above', 'Above', 'Floor pattern and turns'], ['hands', 'Hands', 'Close up'], ['feet', 'Feet', 'Close up'],
  ];
  const views = choices('camera-menu', 'radio', cameras, (v) => { setView(v); if (narrow.matches) menus[0].open(false); });
  const setView = (v: Exclude<View, 'free'>) => { stage.setView(v); views[v].checked = true; $('camera-name').textContent = cameras.find((c) => c[0] === v)![1]; };
  stage.onUserOrbit = () => { for (const i of Object.values(views)) i.checked = false; $('camera-name').textContent = 'Your own angle'; };

  const shows = choices<Overlay | 'mirror' | 'film'>('show-menu', 'checkbox', [
    ['film', 'Original film', 'Play it beside her, in time'], ['weight', 'Weight', 'How much is on each foot'], ['prints', 'Footprints', 'Where each step lands'],
    ['paths', 'Hand paths', 'The line each hand draws'], ['turn', 'Waist and hips', 'Which way each one faces'], ['mirror', 'Mirror image', 'Copy her as if in a mirror'],
  ], (v, on) => {
    if (v === 'mirror') stage.setMirror(on);
    else if (v === 'film') {
      $('film').hidden = !on;
      if (on && !film) { film = new FilmPlayer($('player'), (p) => { playing = p; $('play').classList.toggle('playing', p); $('play').setAttribute('aria-label', p ? 'Pause' : 'Play'); }); film.seek(toSource(map, t)); film.rate(speed); film.play(playing); }
      else if (!on) { film?.destroy(); film = null; $('film').replaceChildren(el('div', { id: 'player' })); }
    } else { stage.setOverlay(v, on); if (v === 'weight') $('weight').hidden = !on; }
    legend();
  });
  const legend = () => {
    const on = (v: keyof typeof shows) => shows[v].checked, count = Object.values(shows).filter((i) => i.checked).length;
    $('show-count').textContent = count ? String(count) : '';
    const rows: [string, string][] = [];
    if (on('weight') || on('prints') || on('paths')) rows.push(['--straw', 'Left'], ['--jade', 'Right']);
    if (on('turn')) rows.push(['--silk', 'Waist faces'], ['--mist', 'Hips face']);
    $('legend').replaceChildren(...rows.map(([c, txt]) => { const li = el('li', {}, txt); li.style.setProperty('--c', `var(${c})`); return li; }));
  };
  const speeds = toggles<'0.25' | '0.5' | '1'>('speeds', [['0.25', '¼×'], ['0.5', '½×'], ['1', '1×']], (v) => setSpeed(v));
  const setSpeed = (v: '0.25' | '0.5' | '1') => { speed = Number(v); press(speeds, v); film?.rate(speed); };
  $('play').onclick = () => setPlaying(!playing);
  $('prev').onclick = () => jump(-1); $('next').onclick = () => jump(1);
  const loop = $('loop'); loop.onclick = () => { repeat = !repeat; loop.setAttribute('aria-pressed', String(repeat)); };

  // Read-Out controls
  const readout = $<HTMLInputElement>('readout'), wait = $<HTMLInputElement>('coach-wait'), detail = $<HTMLInputElement>('coach-detail');
  const setReadout = (on: boolean) => {
    narrator.setEnabled(on);
    readout.checked = on; $('voice-state').textContent = on ? 'on' : 'off'; $('voice-button').classList.toggle('on', on);
    if (!on) $('caption').hidden = true;
    if (on) {
      populateVoices();
      if (phase) {
        if (playing) narrator.onEnterPhase(movement(), phase, true);
        else narrator.speakNow(movement(), phase);
      }
    }
  };
  readout.onchange = () => setReadout(readout.checked);
  wait.checked = narrator.waitForVoice;
  wait.onchange = () => { narrator.waitForVoice = wait.checked; if (!wait.checked) narrator.setWaiting(false); };
  detail.onchange = () => { narrator.detail = detail.checked ? 'full' : 'steps'; };
  $('coach-now').onclick = () => { if (phase) narrator.speakNow(movement(), phase); };

  const plateModal = $<HTMLDialogElement>('plate-modal');
  const openPlate = () => {
    const m = movement(), d = getDiagrams(m.n - 1);
    $('plate-title').textContent = `${m.n}. ${m.name}`;
    $('plate-subtitle').textContent = `${m.hanzi} ${m.pinyin} · ${m.stance}`;
    $('plate-grid').innerHTML = `<figure>${d.posture}</figure><figure>${d.footwork}</figure>`;
    plateModal.showModal();
  };
  $('diagram-posture').onclick = $('diagram-footwork').onclick = openPlate;

  // Manual & Principles reference dialog (built lazily on first open)
  const manualDialog = $<HTMLDialogElement>('manual');
  let manualBuilt = false;
  const openManual = () => {
    if (!manualBuilt) {
      manualBuilt = true;
      $('manual-plates').innerHTML = [fullRouteDiagram(motion, tl), stancesPlate(), handsPlate()].map((s) => `<figure>${s}</figure>`).join('');
      $('essentials-list').replaceChildren(...TEN_ESSENTIALS.map((e) => el('li', {},
        el('strong', {}, `${e.title} `),
        el('span', { className: 'han-inline', lang: 'zh-Hans' }, e.hanzi),
        el('em', {}, ` (${e.pinyin}) — `),
        e.text,
      )));
      $('sources-list').replaceChildren(...OFFICIAL_SOURCES.map((s) => el('li', {}, el('strong', {}, `${s.title}: `), s.detail)));
    }
    manualDialog.showModal();
  };
  $('open-manual').onclick = openManual;
  $('plate-to-manual').onclick = () => { plateModal.close(); openManual(); };

  const bar = $<HTMLInputElement>('seek'); bar.max = String(motion.duration);
  bar.oninput = () => seek(Number(bar.value));
  const fills = tl.map((m) => {
    const d = el('div', {}, el('i')); d.style.flex = `${m.t1 - m.t0} 1 0`; d.title = `${m.n}. ${m.name}`;
    for (const p of m.phases.slice(1)) { const b = el('b'); b.style.left = `${((p.t0 - m.t0) / (m.t1 - m.t0)) * 100}%`; d.append(b); }
    $('chapters').append(d); return d.firstChild as HTMLElement;
  });
  const list = $<HTMLDialogElement>('index'), about = $<HTMLDialogElement>('about');
  $('index-list').append(...tl.map((m) => el('li', {}, el('button', { type: 'button', onclick: () => { list.close(); seek(m.t0); } }, el('i', {}, String(m.n)), m.name, el('small', {}, el('span', { lang: 'zh-Hans' }, m.hanzi), ` ${m.pinyin}`)))));
  $('open-index').onclick = () => list.showModal(); $('open-about').onclick = () => about.showModal();
  for (const d of [list, about, manualDialog, plateModal]) d.addEventListener('click', (e) => { if (e.target === d) d.close(); });

  addEventListener('keydown', (e) => {
    if (list.open || about.open || manualDialog.open || plateModal.open || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'SELECT' || (tag === 'INPUT' && e.target !== bar)) return;
    if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'A') { e.preventDefault(); setPlaying(!playing); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const d = e.key === 'ArrowRight' ? 1 : -1; if (e.shiftKey) jump(d); else step(d); }
    else if (e.key === '1' || e.key === '2' || e.key === '3') setSpeed((['0.25', '0.5', '1'] as const)[Number(e.key) - 1]);
    else if (e.key.toLowerCase() === 'r') loop.click();
    else if (e.key.toLowerCase() === 'm') shows.mirror.click();
    else if (e.key.toLowerCase() === 'v') setReadout(!narrator.enabled);
  });

  // ---- layout and loop
  const layout = () => { stage.setHeadroom(narrow.matches ? 48 : 0); snap = true; };
  new ResizeObserver(layout).observe(canvas); narrow.addEventListener('change', layout);

  const fromHash = () => { const n = Number(location.hash.slice(1)); if (n >= 1 && n <= 24 && tl[n - 1] !== movement()) seek(tl[n - 1].t0); };
  const asked = Number(location.hash.slice(1));
  seek(asked >= 1 && asked <= 24 ? tl[asked - 1].t0 : 0);
  addEventListener('hashchange', fromHash);
  setSpeed('1'); setView('film'); legend(); showPage('steps'); layout();

  ui.setProgress(95, 'Compiling shaders & rendering first pose…', 'Almost ready');
  await nextPaint();
  // Render the very first 3D frame synchronously before revealing the stage so shaders compile cleanly
  stage.update(t, 0, phase!, movement(), true); snap = false;
  ui.mark('stage', 'ready');
  ui.finish();

  let last = performance.now();
  if (import.meta.env.DEV) Object.assign(window, { form: { seek, source: (s: number) => seek(toForm(map, s)), setView, stage, motion, narrator } });
  const frame = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    if (playing) {
      const m = movement();
      const filmAt = film?.time();
      let to = filmAt != null ? toForm(map, filmAt) : t + dt * speed;
      // Coach pace: hold calmly at the completed posture of this step until the voice finishes
      const holdForVoice = !film && narrator.enabled && narrator.waitForVoice && narrator.speaking && phase && to >= phase.t1 - 0.04;
      if (holdForVoice && phase) {
        to = Math.max(t, phase.t1 - 0.04);
        narrator.setWaiting(true);
      } else {
        narrator.setWaiting(false);
        if (repeat && to >= m.t1 - 0.02) { to = m.t0; film?.seek(toSource(map, to)); narrator.resetTracking(); }
        if (to >= motion.duration) { to = motion.duration; setPlaying(false); }
      }
      seek(to, true);
    }
    stage.update(t, dt, phase!, movement(), snap); snap = false;
    bar.value = String(t); bar.setAttribute('aria-valuetext', `${clock(t)}, ${movement().name}, ${phase!.name}`);
    $('time').textContent = `${clock(t)} / ${clock(motion.duration)}`;
    tl.forEach((m, i) => { fills[i].style.transform = `scaleX(${Math.min(1, Math.max(0, (t - m.t0) / (m.t1 - m.t0)))})`; });
    if (!$('weight').hidden) { const w = Math.round(motion.weightLeft * 20) * 5; $('wl').textContent = `${w}%`; $('wr').textContent = `${100 - w}%`; $('wbar').style.width = `${w}%`; }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

const loaderUI = makeLoader();
load(loaderUI).then((assets) => start(assets, loaderUI)).catch((e: unknown) => {
  console.error(e);
  loaderUI.fail(e instanceof Error && /webgl/i.test(e.message) ? 'This page needs WebGL, which this browser has turned off.' : 'The form could not be loaded. Check your connection and reload the page.');
});
