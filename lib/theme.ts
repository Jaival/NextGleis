import type { TextStyle } from 'react-native';
import type { ColorFamily, ColorStrength, FontPair, Skin } from '@/types';
import { contrastRatio, ensureContrast, mix } from './contrast';
import { colorSet, type Palette, type ProductColors, type Status } from './palettes';

// Tokens still follow shadcn/ui's convention: every surface token has a
// matching `*Foreground` for the text and icons drawn on it. The colour family
// and strength give the values for those tokens (lib/palettes.ts); the skin
// decides how they map, plus a type rule and a shape rule (below). Components
// only ever name a role (`muted`, `sign`, `highlight`), so adding or changing
// a colour family never touches a component.

export type ThemeColors = Palette &
  Status & {
    product: ProductColors;
    skeleton: string;
  };

// High contrast sharpens whichever skin is picked rather than replacing it:
// text moves to 7:1 (WCAG AAA) against every surface it sits on, and borders
// darken until a card's edge is visible without its shadow.
const AAA = 7;

function highContrast(colors: ThemeColors, isDark: boolean): ThemeColors {
  const ink = isDark ? '#FFFFFF' : '#000000';
  const surfaces = [colors.background, colors.card, colors.muted];
  // On a badge it is the fill that moves, away from its text: toward black under
  // white text, toward white under dark text.
  const isLight = (color: string) =>
    contrastRatio(color, '#000000') > contrastRatio(color, '#FFFFFF');
  const product = Object.fromEntries(
    Object.entries(colors.product).map(([key, { bg, fg }]) => [
      key,
      { bg: ensureContrast(bg, [fg], AAA, isLight(fg) ? '#000000' : '#FFFFFF'), fg },
    ]),
  ) as ThemeColors['product'];
  // Header, sign and highlight text can be light on dark or dark on light in
  // any mode, so each pair moves toward whichever pole its own text is nearer.
  const pair = (text: string, bg: string) =>
    ensureContrast(text, [bg], AAA, isLight(text) ? '#FFFFFF' : '#000000');
  // White on the Trains 1986 bar has nowhere to go, so the bar moves as well.
  const headerForeground = pair(colors.headerForeground, colors.header);

  return {
    ...colors,
    foreground: ink,
    mutedForeground: ensureContrast(colors.mutedForeground, surfaces, AAA, ink),
    border: mix(colors.border, ink, 0.35),
    input: mix(colors.input, ink, 0.45),
    primary: ensureContrast(colors.primary, [colors.primaryForeground, colors.card], AAA, ink),
    accentForeground: ensureContrast(colors.accentForeground, [colors.accent], AAA, ink),
    header: ensureContrast(
      colors.header,
      [headerForeground],
      AAA,
      isLight(headerForeground) ? '#000000' : '#FFFFFF',
    ),
    headerForeground,
    signForeground: pair(colors.signForeground, colors.sign),
    highlightForeground: pair(colors.highlightForeground, colors.highlight),
    onTime: ensureContrast(colors.onTime, [...surfaces, colors.onTimeSoft], AAA, ink),
    delay: ensureContrast(colors.delay, [...surfaces, colors.delaySoft], AAA, ink),
    cancelled: ensureContrast(colors.cancelled, [...surfaces, colors.cancelledSoft], AAA, ink),
    product,
  };
}

export type Look = {
  skin: Skin;
  colorFamily: ColorFamily;
  colorStrength: ColorStrength;
};

function buildColors(look: Look, isDark: boolean, contrast: boolean): ThemeColors {
  const { palette, status, product } = colorSet(
    look.skin,
    look.colorFamily,
    look.colorStrength,
    isDark,
  );
  const colors = { ...palette, ...status, product, skeleton: palette.border };
  return contrast ? highContrast(colors, isDark) : colors;
}

// The swatch shown for each colour family in Settings, in the skin and strength
// picked now.
export function familySwatch(look: Look, isDark: boolean) {
  const { palette, product } = colorSet(look.skin, look.colorFamily, look.colorStrength, isDark);
  return {
    background: palette.background,
    sign: palette.sign,
    line: product.suburban.bg,
    highlight: palette.highlight,
  };
}

// Named steps for every (fontSize, fontWeight) pair actually in use across the
// app, so screens/components reference a token instead of a raw pair. Large
// steps carry negative tracking — at display sizes the system font's default
// tracking reads loose and dated.
const baseType = {
  largeTitle: { fontSize: 32, fontWeight: '800', letterSpacing: -0.8 },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.6 },
  display: { fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  headline: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  headlineMedium: { fontSize: 16, fontWeight: '600', letterSpacing: -0.2 },
  input: { fontSize: 16, fontWeight: '400' },
  subheadBold: { fontSize: 15, fontWeight: '700' },
  subheadMedium: { fontSize: 15, fontWeight: '600' },
  subhead: { fontSize: 15, fontWeight: '500' },
  calloutBold: { fontSize: 14, fontWeight: '700' },
  calloutMedium: { fontSize: 14, fontWeight: '600' },
  body: { fontSize: 14, fontWeight: '400' },
  footnoteBold: { fontSize: 13, fontWeight: '700' },
  footnoteMedium: { fontSize: 13, fontWeight: '600' },
  footnote: { fontSize: 13, fontWeight: '400' },
  captionBold: { fontSize: 12, fontWeight: '700' },
  caption: { fontSize: 12, fontWeight: '400' },
  microBold: { fontSize: 11, fontWeight: '700' },
  micro: { fontSize: 11, fontWeight: '400' },
  // Section headers: small, wide-tracked, uppercase.
  overline: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  // Departure times. Tabular figures stop the minute digits from shifting the
  // column width between rows.
  time: { fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  timeSmall: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
} as const satisfies Record<string, TextStyle>;

type TypeKey = keyof typeof baseType;
export type TypeScale = Record<TypeKey, TextStyle>;

// Font files loaded in app/_layout.tsx. A custom font carries one weight per
// file, so each weight maps to its own family and `fontWeight` is dropped —
// left in, Android would fake a bolder cut on top of the real one.
export const FONT_FILES = {
  BarlowSemiCondensed_400Regular: require('@expo-google-fonts/barlow-semi-condensed/400Regular/BarlowSemiCondensed_400Regular.ttf'),
  BarlowSemiCondensed_500Medium: require('@expo-google-fonts/barlow-semi-condensed/500Medium/BarlowSemiCondensed_500Medium.ttf'),
  BarlowSemiCondensed_600SemiBold: require('@expo-google-fonts/barlow-semi-condensed/600SemiBold/BarlowSemiCondensed_600SemiBold.ttf'),
  BarlowSemiCondensed_700Bold: require('@expo-google-fonts/barlow-semi-condensed/700Bold/BarlowSemiCondensed_700Bold.ttf'),
  Jost_400Regular: require('@expo-google-fonts/jost/400Regular/Jost_400Regular.ttf'),
  Jost_500Medium: require('@expo-google-fonts/jost/500Medium/Jost_500Medium.ttf'),
  Jost_600SemiBold: require('@expo-google-fonts/jost/600SemiBold/Jost_600SemiBold.ttf'),
  Jost_700Bold: require('@expo-google-fonts/jost/700Bold/Jost_700Bold.ttf'),
  OverpassMono_400Regular: require('@expo-google-fonts/overpass-mono/400Regular/OverpassMono_400Regular.ttf'),
  OverpassMono_500Medium: require('@expo-google-fonts/overpass-mono/500Medium/OverpassMono_500Medium.ttf'),
  OverpassMono_600SemiBold: require('@expo-google-fonts/overpass-mono/600SemiBold/OverpassMono_600SemiBold.ttf'),
  OverpassMono_700Bold: require('@expo-google-fonts/overpass-mono/700Bold/OverpassMono_700Bold.ttf'),
  Overpass_400Regular: require('@expo-google-fonts/overpass/400Regular/Overpass_400Regular.ttf'),
  Overpass_500Medium: require('@expo-google-fonts/overpass/500Medium/Overpass_500Medium.ttf'),
  Overpass_600SemiBold: require('@expo-google-fonts/overpass/600SemiBold/Overpass_600SemiBold.ttf'),
  Overpass_700Bold: require('@expo-google-fonts/overpass/700Bold/Overpass_700Bold.ttf'),
};

type FontFamily = 'BarlowSemiCondensed' | 'Jost' | 'OverpassMono' | 'Overpass';

export const FONT_PAIRS: FontPair[] = ['station', 'road'];

const FONTS: Record<FontPair, Record<Skin, FontFamily>> = {
  station: { anzeiger: 'BarlowSemiCondensed', netzplan: 'Jost' },
  road: { anzeiger: 'OverpassMono', netzplan: 'Overpass' },
};

// None of the families is loaded in 800: those tokens use 700.
const FONT_CUT: Record<string, string> = {
  '400': '400Regular',
  '500': '500Medium',
  '600': '600SemiBold',
  '700': '700Bold',
  '800': '700Bold',
};

// The name the regular weight is registered under; useTheme asks `isLoaded`
// for it.
export const fontProbe = (skin: Skin, fontPair: FontPair) =>
  `${FONTS[fontPair][skin]}_${FONT_CUT['400']}`;

// Points added to every size from 14 up, so that a row holds about as much text
// in each family: Barlow Semi Condensed is narrow, Overpass Mono is wide.
const SIZE_STEP: Record<FontFamily, number> = {
  BarlowSemiCondensed: 1,
  Jost: 0,
  OverpassMono: -1,
  Overpass: 0,
};

// Until the font files are in (or if loading failed), the type rules still
// apply but the text stays in the system font, rather than naming a family the
// platform can't find.
function buildType(skin: Skin, fontPair: FontPair, fontsLoaded: boolean): TypeScale {
  const family = FONTS[fontPair][skin];
  const entries = Object.entries(baseType).map(([key, token]) => {
    const { fontWeight, ...rest } = token as TextStyle & { fontSize: number; fontWeight: string };
    const style: TextStyle = fontsLoaded
      ? { ...rest, fontFamily: `${family}_${FONT_CUT[fontWeight]}` }
      : { ...rest, fontWeight: fontWeight as TextStyle['fontWeight'] };
    if (rest.fontSize >= 14) style.fontSize = rest.fontSize + SIZE_STEP[family];
    if (skin === 'anzeiger') {
      // Board lettering is evenly spaced. Only section labels are in capitals:
      // the other tokens also set stop names, and "ß" has no capital in Barlow.
      if (key === 'overline') style.textTransform = 'uppercase';
      else delete style.letterSpacing;
    } else if (key === 'largeTitle') {
      style.letterSpacing = -1.2;
    } else if (key === 'title') {
      style.letterSpacing = -0.9;
    }
    return [key, style];
  });
  return Object.fromEntries(entries) as TypeScale;
}

// `round` is for things that must stay a circle in every skin (dots on a stop
// rail, the spinner well). `pill` may be square (Anzeiger).
function buildRadii(skin: Skin) {
  switch (skin) {
    case 'anzeiger':
      return { sm: 0, md: 0, lg: 0, xl: 0, pill: 0, round: 999 };
    case 'netzplan':
      return { sm: 3, md: 4, lg: 6, xl: 8, pill: 999, round: 999 };
  }
}

export type Radii = ReturnType<typeof buildRadii>;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export type Theme = {
  skin: Skin;
  isDark: boolean;
  colors: ThemeColors;
  type: TypeScale;
  radii: Radii;
  // Icon colour for the status bar over the header band.
  statusBarStyle: 'light' | 'dark';
};

export function buildTheme(
  options: Look & {
    fontPair: FontPair;
    isDark: boolean;
    highContrast: boolean;
    fontsLoaded: boolean;
  },
): Theme {
  const { skin, fontPair, highContrast: contrast, fontsLoaded } = options;
  // Anzeiger has one appearance, whatever the system or the user picked.
  const isDark = skin === 'anzeiger' ? true : options.isDark;
  const colors = buildColors(options, isDark, contrast);
  return {
    skin,
    isDark,
    colors,
    type: buildType(skin, fontPair, fontsLoaded),
    radii: buildRadii(skin),
    statusBarStyle: contrastRatio(colors.header, '#FFFFFF') >= 3 ? 'light' : 'dark',
  };
}
