import type { ColorFamily, ColorStrength, Skin } from '@/types';
import { ensureContrast, mix } from './contrast.ts';

// Type-only imports from `@/` and a `.ts` extension on the value import:
// test/palettes.test.ts imports this file under Node, which cannot resolve
// aliases or extensionless paths.
//
// Tokens follow shadcn/ui's convention: every surface token has a matching
// `*Foreground` for the text and icons drawn on it. Components only ever name
// a role, so a colour family never needs a component change.
//
// Every pair is contrast-checked at WCAG AA (4.5:1) in test/palettes.test.ts,
// for each skin, family, strength and mode.

export const SKINS: Skin[] = ['netzplan', 'anzeiger'];
export const COLOR_FAMILIES: ColorFamily[] = ['ocean', 'blue', 'trains'];
export const COLOR_STRENGTHS: ColorStrength[] = ['full', 'muted'];

export type Palette = {
  background: string;
  foreground: string;
  // Raised surfaces: cards, list rows, sheets.
  card: string;
  // Inert fills (chips, icon wells) and the text that sits on them or anywhere
  // else as secondary copy.
  muted: string;
  mutedForeground: string;
  border: string;
  // Stronger outline for form controls, switch tracks.
  input: string;
  primary: string;
  primaryForeground: string;
  // Selected and highlighted: active filter chips, pressed rows.
  accent: string;
  accentForeground: string;
  // Focus outline for keyboard and web.
  ring: string;
  // The top band of a screen and the native stack header.
  header: string;
  headerForeground: string;
  // The platform tile (the station sign).
  sign: string;
  signForeground: string;
  // The step the rider is on now; one per screen at most.
  highlight: string;
  highlightForeground: string;
};

// Colours that carry meaning. Every `*Soft` value is a tint meant to sit
// *behind* its matching foreground.
export type Status = {
  onTime: string;
  onTimeSoft: string;
  delay: string;
  delaySoft: string;
  cancelled: string;
  cancelledSoft: string;
  // The "DB" service pill (components/ServicePill.tsx). DB's brand red in every
  // family — it's a logo colour, not a status — and always a solid fill, so it
  // can't be mistaken for the text-only red of a cancellation.
  serviceDb: string;
  serviceDbOn: string;
};

export type ProductColors = Record<
  'highSpeed' | 'longDistance' | 'regional' | 'suburban' | 'metro' | 'tram' | 'bus' | 'other',
  { bg: string; fg: string }
>;

export type ColorSet = { palette: Palette; status: Status; product: ProductColors };

type Lines = Record<'suburban' | 'regional' | 'tram' | 'bus' | 'long', string>;

// The values the owner picked, copied from docs/design/palettes.md. The names
// are the ones in that file: `line1` to `line3` go from faint to strong.
type Board = Record<
  | 'background'
  | 'raised'
  | 'tile'
  | 'line1'
  | 'line2'
  | 'line3'
  | 'text'
  | 'dim'
  | 'accent'
  | 'onAccent'
  | 'tag'
  | 'tagText'
  | 'platform'
  | 'platformText'
  | 'delay'
  | 'onTime',
  string
> & {
  // Without `lines` every product wears the one tag colour, as on a real board.
  lines?: Lines;
};

type Paper = Lines &
  Record<
    | 'paper'
    | 'ink'
    | 'dim'
    | 'rule'
    | 'dot'
    | 'here'
    | 'delay'
    | 'onTime'
    | 'bar'
    | 'barText'
    | 'onLine',
    string
  >;

const BOARD: Record<ColorFamily, Record<ColorStrength, Board>> = {
  blue: {
    full: {
      background: '#132A60',
      raised: '#1A336F',
      tile: '#264384',
      line1: '#1F3976',
      line2: '#2F4A8C',
      line3: '#7089C6',
      text: '#F2F5FC',
      dim: '#B4C2E4',
      accent: '#A9C5FF',
      onAccent: '#132A60',
      tag: '#2F58AC',
      tagText: '#FFFFFF',
      platform: '#D5E1F8',
      platformText: '#132A60',
      delay: '#FFD257',
      onTime: '#B4E0C0',
    },
    muted: {
      background: '#1B2340',
      raised: '#212A4A',
      tile: '#2C3659',
      line1: '#262F50',
      line2: '#344066',
      line3: '#56638F',
      text: '#DDE2EF',
      dim: '#A3ADCA',
      accent: '#B3C0E2',
      onAccent: '#1B2340',
      tag: '#38446C',
      tagText: '#E3E8F4',
      platform: '#B3C0E2',
      platformText: '#1B2340',
      delay: '#E3B57C',
      onTime: '#A9C9B2',
    },
  },
  ocean: {
    full: {
      background: '#07303D',
      raised: '#0B3A49',
      tile: '#124B5C',
      line1: '#0F4150',
      line2: '#1C5667',
      line3: '#4A7F8F',
      text: '#F6E9CB',
      dim: '#A9C0BF',
      accent: '#FF8B45',
      onAccent: '#07232C',
      tag: '#F6E9CB',
      tagText: '#07303D',
      platform: '#F6E9CB',
      platformText: '#07303D',
      delay: '#FFD84F',
      onTime: '#A8DCB8',
    },
    muted: {
      background: '#17292F',
      raised: '#1D3138',
      tile: '#283F47',
      line1: '#22383F',
      line2: '#304A53',
      line3: '#547079',
      text: '#DDD4BF',
      dim: '#9FADAC',
      accent: '#D7A17C',
      onAccent: '#17292F',
      tag: '#2F4851',
      tagText: '#E6DFCD',
      platform: '#CDBF9F',
      platformText: '#17292F',
      delay: '#E3C777',
      onTime: '#A3C3AB',
    },
  },
  trains: {
    full: {
      background: '#161819',
      raised: '#1D2021',
      tile: '#2A2E2F',
      line1: '#252829',
      line2: '#34393A',
      line3: '#596061',
      text: '#F1F4F2',
      dim: '#A5ADAB',
      accent: '#5CC4B5',
      onAccent: '#161819',
      tag: '#F1F4F2',
      tagText: '#161819',
      platform: '#DFE5E1',
      platformText: '#161819',
      delay: '#FAD201',
      onTime: '#8FD6A6',
      lines: {
        suburban: '#1F776C',
        regional: '#C24A26',
        tram: '#8C5791',
        bus: '#41669F',
        long: '#B32834',
      },
    },
    muted: {
      background: '#1E2122',
      raised: '#242829',
      tile: '#313637',
      line1: '#2B2F30',
      line2: '#3A4041',
      line3: '#5B6364',
      text: '#D9DEDB',
      dim: '#9BA3A1',
      accent: '#8FBCBB',
      onAccent: '#1E2122',
      tag: '#3A4041',
      tagText: '#E4E8E5',
      platform: '#B9C6C2',
      platformText: '#1E2122',
      delay: '#E2C069',
      onTime: '#A0C4AC',
      lines: {
        suburban: '#3F7770',
        regional: '#A65A45',
        tram: '#7F6775',
        bus: '#4D668E',
        long: '#9A4A4D',
      },
    },
  },
};

const MAP: Record<ColorFamily, Record<ColorStrength, { light: Paper; dark: Paper }>> = {
  blue: {
    full: {
      light: {
        paper: '#F6F8FC',
        ink: '#1C2B5A',
        dim: '#505C82',
        rule: '#D3DBEB',
        dot: '#FFFFFF',
        here: '#F5C93D',
        delay: '#A83C0C',
        onTime: '#1C6A42',
        bar: '#DBE5F6',
        barText: '#1C2B5A',
        onLine: '#FFFFFF',
        suburban: '#2B63B3',
        regional: '#26794A',
        tram: '#BD3B4B',
        bus: '#7D4B9C',
        long: '#33457F',
      },
      dark: {
        paper: '#111A33',
        ink: '#E9EEFA',
        dim: '#A6B1D0',
        rule: '#2A3761',
        dot: '#111A33',
        here: '#F5C93D',
        delay: '#FFA66B',
        onTime: '#84D29A',
        bar: '#1B2748',
        barText: '#E9EEFA',
        onLine: '#FFFFFF',
        suburban: '#3A6FBD',
        regional: '#2B7A4D',
        tram: '#C24A59',
        bus: '#8A5CAF',
        long: '#6171B3',
      },
    },
    muted: {
      light: {
        paper: '#EEF1F5',
        ink: '#2A3350',
        dim: '#555F7B',
        rule: '#D2D8E3',
        dot: '#F9FAFC',
        here: '#E2C56F',
        delay: '#8F4A24',
        onTime: '#3D6B50',
        bar: '#DDE3EE',
        barText: '#2A3350',
        onLine: '#FFFFFF',
        suburban: '#4A6B9C',
        regional: '#477660',
        tram: '#A0555E',
        bus: '#7A6391',
        long: '#3C486E',
      },
      dark: {
        paper: '#181E33',
        ink: '#DBE0EC',
        dim: '#A0A9C2',
        rule: '#2F3854',
        dot: '#181E33',
        here: '#D8BD6E',
        delay: '#E0A37A',
        onTime: '#98C4A5',
        bar: '#20284A',
        barText: '#DBE0EC',
        onLine: '#FFFFFF',
        suburban: '#53739F',
        regional: '#4D7A65',
        tram: '#A45D67',
        bus: '#7F6A99',
        long: '#636F9C',
      },
    },
  },
  ocean: {
    full: {
      light: {
        paper: '#F5E9CB',
        ink: '#0B4151',
        dim: '#4B6466',
        rule: '#DCCFAE',
        dot: '#FFFAF0',
        here: '#FF9A3D',
        delay: '#A8321A',
        onTime: '#23633F',
        bar: '#0B4151',
        barText: '#F6E9CB',
        onLine: '#FFFFFF',
        suburban: '#0F6079',
        regional: '#C24A08',
        tram: '#8A1C36',
        bus: '#6C6640',
        long: '#072F3B',
      },
      dark: {
        paper: '#08262F',
        ink: '#F6E9CB',
        dim: '#A8BCBA',
        rule: '#1D4550',
        dot: '#08262F',
        here: '#FF9A3D',
        delay: '#FFD84F',
        onTime: '#A0D8B0',
        bar: '#0F3A47',
        barText: '#F6E9CB',
        onLine: '#08262F',
        suburban: '#5FB6D0',
        regional: '#FF8B45',
        tram: '#E88A9C',
        bus: '#B9B07C',
        long: '#F6E9CB',
      },
    },
    muted: {
      light: {
        paper: '#EBE7DB',
        ink: '#26454E',
        dim: '#56676A',
        rule: '#D5D0C0',
        dot: '#F8F6EF',
        here: '#DFAE7C',
        delay: '#8F4A24',
        onTime: '#3F6A4C',
        bar: '#D8D8CD',
        barText: '#26454E',
        onLine: '#FFFFFF',
        suburban: '#45707D',
        regional: '#A05E3C',
        tram: '#85525C',
        bus: '#6F6B55',
        long: '#2C4D57',
      },
      dark: {
        paper: '#192A30',
        ink: '#DDD4BF',
        dim: '#9DABAA',
        rule: '#2E444C',
        dot: '#192A30',
        here: '#D7A17C',
        delay: '#E3C777',
        onTime: '#A3C3AB',
        bar: '#20353C',
        barText: '#DDD4BF',
        onLine: '#192A30',
        suburban: '#8DB4C0',
        regional: '#D3A081',
        tram: '#C79AA2',
        bus: '#B3AD92',
        long: '#DDD4BF',
      },
    },
  },
  trains: {
    full: {
      light: {
        paper: '#E4E8E5',
        ink: '#1C2221',
        dim: '#505957',
        rule: '#C9D0CC',
        dot: '#FBFCFB',
        here: '#FAD201',
        delay: '#A33414',
        onTime: '#22653A',
        bar: '#1F7268',
        barText: '#FFFFFF',
        onLine: '#FFFFFF',
        suburban: '#1F7268',
        regional: '#BD4619',
        tram: '#85508B',
        bus: '#3A5F96',
        long: '#A3202A',
      },
      dark: {
        paper: '#171A1A',
        ink: '#EEF2EF',
        dim: '#A3ADAA',
        rule: '#333938',
        dot: '#171A1A',
        here: '#FAD201',
        delay: '#FFA07A',
        onTime: '#8FD6A6',
        bar: '#1F2F2D',
        barText: '#EEF2EF',
        onLine: '#FFFFFF',
        suburban: '#267D72',
        regional: '#C24F26',
        tram: '#93609A',
        bus: '#4A70A8',
        long: '#BA3A45',
      },
    },
    muted: {
      light: {
        paper: '#DDE2DF',
        ink: '#2B3231',
        dim: '#505856',
        rule: '#C5CCC8',
        dot: '#F4F6F5',
        here: '#E0C676',
        delay: '#86401F',
        onTime: '#38634A',
        bar: '#C6D6D2',
        barText: '#2B3231',
        onLine: '#FFFFFF',
        suburban: '#3F7770',
        regional: '#A65A45',
        tram: '#7F6775',
        bus: '#4D668E',
        long: '#9A4649',
      },
      dark: {
        paper: '#1E2222',
        ink: '#D9DEDB',
        dim: '#9CA5A2',
        rule: '#363D3C',
        dot: '#1E2222',
        here: '#D3BB6D',
        delay: '#E0A37A',
        onTime: '#A0C4AC',
        bar: '#283331',
        barText: '#D9DEDB',
        onLine: '#FFFFFF',
        suburban: '#447B74',
        regional: '#AA604B',
        tram: '#856D7B',
        bus: '#58719A',
        long: '#A7575B',
      },
    },
  },
};

function status(card: string, delay: string, onTime: string, cancelled: string): Status {
  const soft = (color: string) => mix(card, color, 0.1);
  return {
    onTime,
    onTimeSoft: soft(onTime),
    delay,
    delaySoft: soft(delay),
    cancelled,
    cancelledSoft: soft(cancelled),
    serviceDb: '#EC0016',
    serviceDbOn: '#FFFFFF',
  };
}

// S-Bahn and U-Bahn share a colour, and so do all long-distance trains: the
// label on the badge ("S 3", "U 6", "ICE 596") tells them apart.
function products(lines: Lines, fg: string, other: { bg: string; fg: string }): ProductColors {
  return {
    highSpeed: { bg: lines.long, fg },
    longDistance: { bg: lines.long, fg },
    regional: { bg: lines.regional, fg },
    suburban: { bg: lines.suburban, fg },
    metro: { bg: lines.suburban, fg },
    tram: { bg: lines.tram, fg },
    bus: { bg: lines.bus, fg },
    other,
  };
}

function boardColors(b: Board, strength: ColorStrength): ColorSet {
  const tag = { bg: b.tag, fg: b.tagText };
  const oneTag: Lines = { suburban: b.tag, regional: b.tag, tram: b.tag, bus: b.tag, long: b.tag };
  return {
    palette: {
      background: b.background,
      foreground: b.text,
      card: b.raised,
      muted: b.tile,
      mutedForeground: b.dim,
      border: b.line1,
      input: b.line3,
      primary: b.accent,
      primaryForeground: b.onAccent,
      accent: b.line2,
      accentForeground: b.text,
      ring: b.accent,
      header: b.background,
      headerForeground: b.accent,
      sign: b.platform,
      signForeground: b.platformText,
      highlight: b.accent,
      highlightForeground: b.onAccent,
    },
    status: status(b.raised, b.delay, b.onTime, strength === 'full' ? '#FFA3A3' : '#E8AAA8'),
    product: b.lines ? products(b.lines, '#FFFFFF', tag) : products(oneTag, b.tagText, tag),
  };
}

function mapColors(p: Paper, strength: ColorStrength, isDark: boolean): ColorSet {
  // On dark paper the stop dot has the colour of the paper, so cards take a
  // small step toward the ink instead.
  const card = isDark ? mix(p.paper, p.ink, 0.05) : p.dot;
  const tint = mix(p.paper, p.ink, isDark ? 0.1 : 0.07);
  // The dim ink is chosen for bare paper; on the tint two light sets fall just
  // under AA, so it moves a step toward the ink there.
  const dim = ensureContrast(p.dim, [tint], 4.5, p.ink);
  const cancelled = {
    full: { light: '#A81735', dark: '#FF9FAA' },
    muted: { light: '#8C3040', dark: '#E3A4AC' },
  }[strength][isDark ? 'dark' : 'light'];
  return {
    palette: {
      background: p.paper,
      foreground: p.ink,
      card,
      muted: tint,
      mutedForeground: dim,
      border: p.rule,
      input: mix(p.paper, p.ink, 0.35),
      primary: p.ink,
      primaryForeground: p.paper,
      accent: tint,
      accentForeground: p.ink,
      ring: p.dim,
      header: p.bar,
      headerForeground: p.barText,
      sign: p.ink,
      signForeground: p.paper,
      highlight: p.here,
      highlightForeground: isDark ? p.paper : p.ink,
    },
    status: status(card, p.delay, p.onTime, cancelled),
    product: products(p, p.onLine, { bg: p.dim, fg: p.paper }),
  };
}

// Anzeiger has one appearance, so its light and dark are the same.
export function colorSet(
  skin: Skin,
  family: ColorFamily,
  strength: ColorStrength,
  isDark: boolean,
): ColorSet {
  return skin === 'anzeiger'
    ? boardColors(BOARD[family][strength], strength)
    : mapColors(MAP[family][strength][isDark ? 'dark' : 'light'], strength, isDark);
}
