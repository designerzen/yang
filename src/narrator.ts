/**
 * Guided "Read out" voice coach using the browser's Web Speech API (speechSynthesis).
 *
 * Designed for practicing hands-free:
 * - Speaks calm, second-person step-by-step instructions (`phase.cue`) synchronized to playback.
 * - Supports "Coach pace" (holds gently at the end of a phase until the spoken instruction finishes,
 *   then resumes automatically) as well as continuous "In time" mode.
 * - Includes a safety watchdog so playback never stalls if a browser drops an `onend` event.
 */
import type { TimedMovement, TimedPhase } from './timeline';

export type CoachDetail = 'steps' | 'full';

export interface NarratorCallbacks {
  onCaption: (text: string, speaking: boolean, waiting: boolean) => void;
  onSpeechDone: () => void;
}

/** Build the natural spoken text for a phase (plain English, no raw Hanzi that garbles TTS). */
export function buildSpokenText(
  movement: TimedMovement,
  phase: TimedPhase,
  includeHeader: boolean,
  detail: CoachDetail,
): string {
  const parts: string[] = [];
  if (includeHeader) {
    parts.push(`Movement ${movement.n}: ${movement.name}.`);
    if (detail === 'full') parts.push(movement.summary);
  }
  parts.push(phase.cue);
  if (detail === 'full' && phase.index === movement.phases.length - 1) {
    const tip = movement.notice[0];
    if (tip) parts.push(`Key detail: ${cleanForSpeech(tip)}`);
  }
  return parts.join(' ');
}

/** Strip parenthetical pinyin/hanzi or technical symbols so English TTS reads smoothly. */
export function cleanForSpeech(text: string): string {
  return text
    .replace(/\([^)]*[\u3000-\u9fffāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ][^)]*\)/g, '')
    .replace(/[\u3000-\u9fff]+/g, '')
    .replace(/~(\d+)/g, 'about $1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Pick the calmest, most natural English voice available in the browser. */
function pickVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const en = voices.filter((v) => /^en\b/i.test(v.lang));
  if (!en.length) return voices[0] ?? null;
  const score = (v: SpeechSynthesisVoice) => {
    const n = v.name.toLowerCase();
    let s = 0;
    if (/natural|neural|online|enhanced|premium/.test(n)) s += 50;
    if (/aria|jenny|sonia|libby|samantha|ava|serena|daniel|google us english|google uk english/.test(n)) s += 30;
    if (/female|woman/.test(n)) s += 5;
    if (v.localService) s += 8;
    if (/en-gb|en-us/i.test(v.lang)) s += 10;
    return s;
  };
  return [...en].sort((a, b) => score(b) - score(a))[0];
}

export class Narrator {
  readonly supported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  enabled = false;
  waitForVoice = true;
  detail: CoachDetail = 'steps';
  rate = 0.94;
  speaking = false;
  waiting = false;

  private voice: SpeechSynthesisVoice | null = null;
  private voices: SpeechSynthesisVoice[] = [];
  private seq = 0;
  private timer: number | null = null;
  private lastSpokenKey = '';
  private currentText = '';

  constructor(private cb: NarratorCallbacks) {
    if (this.supported) {
      const refresh = () => {
        this.voices = speechSynthesis.getVoices();
        if (!this.voice || !this.voices.includes(this.voice)) this.voice = pickVoice(this.voices);
      };
      refresh();
      speechSynthesis.addEventListener?.('voiceschanged', refresh);
    }
  }

  availableVoices(): SpeechSynthesisVoice[] {
    if (!this.supported) return [];
    const list = speechSynthesis.getVoices();
    if (list.length) this.voices = list;
    return this.voices.filter((v) => /^en\b/i.test(v.lang));
  }

  setVoiceByName(name: string) {
    const found = this.availableVoices().find((v) => v.name === name);
    if (found) this.voice = found;
  }

  currentVoiceName(): string {
    return this.voice?.name ?? '';
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (!on) {
      this.stop();
      this.lastSpokenKey = '';
      this.cb.onCaption('', false, false);
    }
  }

  setWaiting(waiting: boolean) {
    if (this.waiting === waiting) return;
    this.waiting = waiting;
    this.cb.onCaption(this.currentText, this.speaking, this.waiting);
  }

  /** Speak a phase automatically when entering it during playback. */
  onEnterPhase(movement: TimedMovement, phase: TimedPhase, force = false) {
    if (!this.enabled) return;
    const key = `${movement.n}:${phase.index}:${this.detail}`;
    if (!force && key === this.lastSpokenKey) return;
    this.lastSpokenKey = key;
    const text = buildSpokenText(movement, phase, phase.index === 0 || force, this.detail);
    this.speak(text);
  }

  /** Immediately read the current movement and phase (even while paused). */
  speakNow(movement: TimedMovement, phase: TimedPhase) {
    const text = buildSpokenText(movement, phase, true, this.detail);
    this.lastSpokenKey = `${movement.n}:${phase.index}:${this.detail}`;
    this.speak(text);
  }

  resetTracking() {
    this.lastSpokenKey = '';
  }

  speak(text: string) {
    this.clearTimer();
    this.seq++;
    const token = this.seq;
    this.currentText = text;

    if (!this.supported) {
      // Fallback: show readable coaching caption for a proportional reading duration
      this.speaking = true;
      this.cb.onCaption(text, true, this.waiting);
      const words = text.split(/\s+/).length;
      this.timer = window.setTimeout(() => {
        if (token !== this.seq) return;
        this.speaking = false;
        this.waiting = false;
        this.cb.onCaption(this.currentText, false, false);
        this.cb.onSpeechDone();
      }, Math.max(2000, (words / 2.6) * 1000));
      return;
    }

    try {
      speechSynthesis.cancel();
    } catch {
      // ignore browser quirks
    }

    const u = new SpeechSynthesisUtterance(text);
    if (!this.voice) this.voice = pickVoice(speechSynthesis.getVoices());
    if (this.voice) u.voice = this.voice;
    u.lang = this.voice?.lang || 'en-US';
    u.rate = this.rate;
    u.pitch = 1.0;

    const finish = () => {
      if (token !== this.seq) return;
      this.clearTimer();
      this.speaking = false;
      this.waiting = false;
      this.cb.onCaption(this.currentText, false, false);
      this.cb.onSpeechDone();
    };

    u.onend = () => {
      if (token !== this.seq) return;
      // Gentle breath beat after finishing an utterance before advancing in Coach pace
      this.clearTimer();
      this.timer = window.setTimeout(finish, 320);
    };
    u.onerror = finish;

    this.speaking = true;
    this.cb.onCaption(text, true, this.waiting);

    // Watchdog in case the browser drops onend on a long utterance
    const words = text.split(/\s+/).length;
    const maxMs = Math.max(6000, Math.round((words / 1.45) * 1000) + 3000);
    this.timer = window.setTimeout(finish, maxMs);

    try {
      speechSynthesis.speak(u);
    } catch {
      finish();
    }
  }

  stop() {
    this.seq++;
    this.clearTimer();
    this.speaking = false;
    this.waiting = false;
    if (this.supported) {
      try {
        speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    this.cb.onCaption(this.enabled ? this.currentText : '', false, false);
  }

  private clearTimer() {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
