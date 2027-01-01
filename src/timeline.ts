import { FORM, type Movement, type Phase } from './content/form';

/** Pairs of [spliced seconds, source-video seconds]. Between clips the source runs on and the form waits. */
export type TimeMap = [number, number][];

export function toForm(map: TimeMap, source: number): number {
  if (source <= map[0][1]) return map[0][0];
  for (let i = 1; i < map.length; i++) {
    const [f0, s0] = map[i - 1], [f1, s1] = map[i];
    if (source <= s1) return f0 + ((source - s0) / (s1 - s0)) * (f1 - f0);
  }
  return map[map.length - 1][0];
}

export function toSource(map: TimeMap, form: number): number {
  if (form <= map[0][0]) return map[0][1];
  for (let i = 1; i < map.length; i++) {
    const [f0, s0] = map[i - 1], [f1, s1] = map[i];
    if (form <= f1) return s0 + ((form - f0) / (f1 - f0)) * (s1 - s0);
  }
  return map[map.length - 1][1];
}

export interface TimedPhase extends Phase { t0: number; t1: number; movement: number; index: number }
export interface TimedMovement extends Omit<Movement, 'phases'> { t0: number; t1: number; phases: TimedPhase[] }

export function buildTimeline(map: TimeMap, duration: number): TimedMovement[] {
  return FORM.map((m, mi) => {
    const t0 = mi === 0 ? 0 : toForm(map, m.start);
    const t1 = mi === FORM.length - 1 ? duration : toForm(map, m.end);
    const phases = m.phases.map((p, i) => ({
      ...p, movement: mi, index: i,
      t0: i === 0 ? t0 : toForm(map, p.at),
      t1: i === m.phases.length - 1 ? t1 : toForm(map, m.phases[i + 1].at),
    }));
    return { ...m, t0, t1, phases };
  });
}

export function locate(tl: TimedMovement[], t: number): TimedPhase {
  let m = tl[0];
  for (const c of tl) if (t >= c.t0 - 1e-6) m = c;
  let p = m.phases[0];
  for (const c of m.phases) if (t >= c.t0 - 1e-6) p = c;
  return p;
}
