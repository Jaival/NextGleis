/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { contrastRatio } from '../lib/contrast.ts';
import { COLOR_FAMILIES, COLOR_STRENGTHS, colorSet, SKINS } from '../lib/palettes.ts';

// WCAG AA for small text.
const AA = 4.5;

function pairsOf(set: ReturnType<typeof colorSet>): [string, string, string][] {
  const { palette: p, status: s, product } = set;
  return [
    ['foreground/background', p.foreground, p.background],
    ['foreground/card', p.foreground, p.card],
    ['foreground/muted', p.foreground, p.muted],
    ['mutedForeground/background', p.mutedForeground, p.background],
    ['mutedForeground/card', p.mutedForeground, p.card],
    ['mutedForeground/muted', p.mutedForeground, p.muted],
    ['primary/background', p.primary, p.background],
    ['primary/card', p.primary, p.card],
    ['primaryForeground/primary', p.primaryForeground, p.primary],
    ['accentForeground/accent', p.accentForeground, p.accent],
    ['headerForeground/header', p.headerForeground, p.header],
    ['signForeground/sign', p.signForeground, p.sign],
    ['highlightForeground/highlight', p.highlightForeground, p.highlight],
    ['onTime/background', s.onTime, p.background],
    ['onTime/card', s.onTime, p.card],
    ['onTime/onTimeSoft', s.onTime, s.onTimeSoft],
    ['delay/background', s.delay, p.background],
    ['delay/card', s.delay, p.card],
    ['delay/delaySoft', s.delay, s.delaySoft],
    ['cancelled/background', s.cancelled, p.background],
    ['cancelled/card', s.cancelled, p.card],
    ['cancelled/cancelledSoft', s.cancelled, s.cancelledSoft],
    ...Object.entries(product).map(([kind, { bg, fg }]): [string, string, string] => [
      `product ${kind}`,
      fg,
      bg,
    ]),
  ];
}

describe('colour sets', () => {
  for (const skin of SKINS) {
    for (const family of COLOR_FAMILIES) {
      for (const strength of COLOR_STRENGTHS) {
        // Anzeiger has one appearance.
        for (const mode of skin === 'anzeiger' ? ['dark'] : ['light', 'dark']) {
          it(`${skin} ${family} ${strength} ${mode}: every text pair >= ${AA}`, () => {
            const low = pairsOf(colorSet(skin, family, strength, mode === 'dark'))
              .map(([name, fg, bg]) => ({ name, fg, bg, ratio: contrastRatio(fg, bg) }))
              .filter(({ ratio }) => ratio < AA)
              .map(({ name, fg, bg, ratio }) => `${name}: ${fg} on ${bg} is ${ratio.toFixed(2)}`);
            assert.deepEqual(low, []);
          });
        }
      }
    }
  }
});
