import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FORM } from './content/form';
import { OFFICIAL_SOURCES, TEN_ESSENTIALS } from './content/manual';
import { footworkDiagram, fullRouteDiagram, handsPlate, postureDiagram, stancesPlate } from './diagrams';
import { restMatrices } from './figure';
import { Motion } from './motion';
import { buildSpokenText, cleanForSpeech } from './narrator';
import { buildTimeline, type TimeMap } from './timeline';

const data = (name: string) => readFileSync('public/data/' + name);
const meta = JSON.parse(data('motion.json').toString()) as Motion['meta'] & { timeMap: TimeMap };
const rest = restMatrices(JSON.parse(data('figure.json').toString()));
const motion = new Motion(meta, Uint8Array.from(data('motion.bin')).buffer, rest);
const tl = buildTimeline(meta.timeMap, meta.duration);
const prints = motion.footprints();

describe('official Yang 24 content & spoken cues', () => {
  it('includes complete official specs, gaze, and non-shorthand phases for all 24 movements', () => {
    expect(TEN_ESSENTIALS).toHaveLength(10);
    expect(OFFICIAL_SOURCES.length).toBeGreaterThanOrEqual(4);
    for (const m of FORM) {
      expect(m.stance.length, `movement ${m.n} stance`).toBeGreaterThan(15);
      expect(m.energy.length, `movement ${m.n} energy`).toBeGreaterThan(10);
      expect(m.gaze.length, `movement ${m.n} gaze`).toBeGreaterThan(15);
      expect(m.diagramAt, `movement ${m.n} diagramAt`).toBeGreaterThanOrEqual(m.start);
      expect(m.diagramAt, `movement ${m.n} diagramAt`).toBeLessThanOrEqual(m.end);
      expect(m.diagramNotes.length, `movement ${m.n} diagramNotes`).toBeGreaterThanOrEqual(2);
      expect(m.purpose).not.toMatch(/^As movement/i);
      for (const p of m.phases) {
        expect(p.text.length, `${m.n} ${p.name} text`).toBeGreaterThan(40);
        expect(p.cue.length, `${m.n} ${p.name} cue`).toBeGreaterThan(25);
        // Spoken cues should never contain raw Hanzi characters that garble English TTS
        expect(p.cue, `${m.n} ${p.name} cue`).not.toMatch(/[\u3000-\u9fff]/);
      }
    }
  });

  it('builds clean spoken Read-Out scripts for both steps and full coaching modes', () => {
    const m7 = tl[6];
    const intro = buildSpokenText(m7, m7.phases[0], true, 'steps');
    expect(intro).toContain('Movement 7');
    expect(intro).toContain(m7.name);
    expect(intro).not.toMatch(/[\u3000-\u9fff]/);

    const fullEnd = buildSpokenText(m7, m7.phases[m7.phases.length - 1], false, 'full');
    expect(fullEnd).toContain('Key detail:');
    expect(fullEnd).not.toMatch(/[\u3000-\u9fff]/);
    expect(cleanForSpeech('Relax hip creases (sōng kuà 胯) ~30 cm')).toBe('Relax hip creases about 30 cm');
  });
});

describe('drawn manual diagrams', () => {
  it('generates valid posture and overhead footwork SVG diagrams for every movement', () => {
    for (const m of tl) {
      const posture = postureDiagram(motion, m, meta.timeMap);
      expect(posture, `posture ${m.n}`).toMatch(/^<svg[\s\S]+<\/svg>$/);
      expect(posture, `posture ${m.n}`).not.toContain('NaN');
      expect(posture, `posture ${m.n}`).toContain('POSTURE &amp; HAND PATHS');

      const foot = footworkDiagram(motion, m, prints);
      expect(foot, `footwork ${m.n}`).toMatch(/^<svg[\s\S]+<\/svg>$/);
      expect(foot, `footwork ${m.n}`).not.toContain('NaN');
      expect(foot, `footwork ${m.n}`).toContain('OVERHEAD FOOTWORK PLAN');
    }
  });

  it('generates the three official reference plates (route, stances, hand shapes)', () => {
    for (const svg of [fullRouteDiagram(motion, tl), stancesPlate(), handsPlate()]) {
      expect(svg).toMatch(/^<svg[\s\S]+<\/svg>$/);
      expect(svg).not.toContain('NaN');
    }
  });
});
