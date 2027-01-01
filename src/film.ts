/** The source film, played beside the figure. While it is open, its clock drives the form. */
interface YTPlayer { seekTo(s: number, allow: boolean): void; playVideo(): void; pauseVideo(): void; setPlaybackRate(r: number): void; getCurrentTime(): number; destroy(): void }
interface YT { Player: new (el: HTMLElement, o: object) => YTPlayer }
declare global { interface Window { YT?: YT; onYouTubeIframeAPIReady?: () => void } }

const FILM = 'YdFtOzwMwAY';
let api: Promise<YT> | null = null;
const loadApi = () => (api ??= new Promise((ok, fail) => {
  if (window.YT?.Player) return ok(window.YT);
  window.onYouTubeIframeAPIReady = () => ok(window.YT!);
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { api = null; fail(new Error('The film could not be loaded.')); };
  document.head.append(s);
}));

export class FilmPlayer {
  private p: YTPlayer | null = null;
  private want = { at: 0, play: false, rate: 1 };
  private dead = false; private started = false;
  private base = 0; private stamp = 0; private running = false; private pending = 0;

  constructor(host: HTMLElement, onState: (playing: boolean) => void) {
    loadApi().then((yt) => {
      if (this.dead) return;
      const p = new yt.Player(host, {
        host: 'https://www.youtube-nocookie.com', videoId: FILM, playerVars: { playsinline: 1, mute: 1, rel: 0, controls: 0 },
        events: {
          onReady: () => { this.p = p; if (this.want.play) p.playVideo(); },
          onStateChange: (e: { data: number }) => { this.running = e.data === 1; if (this.running && !this.started) { this.started = true; p.setPlaybackRate(this.want.rate); this.seek(this.want.at); } if (e.data === 1 || e.data === 2) onState(e.data === 1); },
        },
      });
    }).catch((e: Error) => { host.textContent = e.message; });
  }
  /** Seconds into the film, or null while it is not moving: a blocked or slow film must not hold the figure. */
  time(): number | null {
    if (!this.p || !this.started) return null;
    const now = performance.now();
    if (now < this.pending) return this.want.at;
    const v = this.p.getCurrentTime();
    // the player reports in coarse steps: run our own clock between them
    if (v !== this.base) { this.base = v; this.stamp = now; }
    if (this.want.play && now - this.stamp > 2000) return null;
    return this.running ? v + Math.min(0.4, ((now - this.stamp) / 1000) * this.want.rate) : v;
  }
  // playback stalls if it has to begin partway, so the film starts at zero and jumps once it is running
  seek(s: number) { this.want.at = s; this.stamp = performance.now(); this.pending = this.stamp + 350; if (this.started) this.p?.seekTo(s, true); }
  play(on: boolean) { this.want.play = on; this.stamp = performance.now(); if (on) this.p?.playVideo(); else this.p?.pauseVideo(); }
  rate(r: number) { this.want.rate = r; this.p?.setPlaybackRate(r); }
  destroy() { this.dead = true; this.p?.destroy(); this.p = null; }
}
