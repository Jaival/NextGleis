import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut, css, useReducedMotion } from 'react-native-reanimated';
import { mix } from '@/lib/contrast';
import { duration as durations, curve, easing } from '@/lib/motion';
import { useT } from '@/lib/i18n';
import { spacing, type Theme } from '@/lib/theme';
import { useTheme } from '@/lib/useTheme';

type Props = {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  accessibilityLabel: string;
  autoFocus?: boolean;
  // 'header' is for a field that sits on the screen's header band.
  tone?: 'default' | 'header';
};

const focusRing = css.create({
  base: {
    transitionProperty: 'borderColor',
    transitionDuration: durations.fast,
    transitionTimingFunction: curve.out,
  },
});

const CLEAR_IN = FadeIn.duration(durations.fast).easing(easing.out);
const CLEAR_OUT = FadeOut.duration(durations.press).easing(easing.out);

export function SearchField({
  value,
  onChangeText,
  placeholder,
  accessibilityLabel,
  autoFocus,
  tone = 'default',
}: Props) {
  const theme = useTheme();
  const { colors } = theme;
  const t = useT();
  const styles = useMemo(() => createStyles(theme, tone), [theme, tone]);
  const [focused, setFocused] = useState(false);
  const reduced = useReducedMotion();
  // On the header band the field's own colours would clash: text and icons
  // follow the band's foreground instead.
  const onHeader = tone === 'header';
  const iconColor = onHeader ? colors.headerForeground : colors.mutedForeground;

  return (
    <Animated.View
      style={[styles.field, focused && styles.fieldFocused, !reduced && focusRing.base]}
    >
      <Ionicons
        name="search"
        size={18}
        color={focused && !onHeader ? colors.primary : iconColor}
        style={styles.icon}
      />
      <View style={styles.inputSlot}>
        <TextInput
          // Android keeps the typeface a TextInput had after a switch to another
          // font. A new key per family mounts a fresh input.
          key={theme.type.input.fontFamily ?? 'system'}
          style={styles.input}
          // The native hint wraps to a second line at a large font and is cut, so
          // it stays transparent (screen readers still read it) and the visible
          // placeholder below is one line that ends in an ellipsis.
          placeholder={placeholder}
          placeholderTextColor="transparent"
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoCapitalize="words"
          autoCorrect={false}
          accessibilityLabel={accessibilityLabel}
          autoFocus={autoFocus}
          returnKeyType="search"
          selectionColor={onHeader ? colors.headerForeground : colors.primary}
        />
        {value.length === 0 ? (
          <View style={styles.placeholderBox} importantForAccessibility="no-hide-descendants">
            <Text style={[styles.input, styles.placeholder]} numberOfLines={1}>
              {placeholder}
            </Text>
          </View>
        ) : null}
      </View>
      {/* Fixed-width slot: the button fades in and out without ever resizing
          the input, which would otherwise nudge the caret on the first keystroke. */}
      <View style={styles.clearSlot}>
        {value.length > 0 ? (
          <Animated.View entering={CLEAR_IN} exiting={CLEAR_OUT}>
            <Pressable
              onPress={() => onChangeText('')}
              accessibilityRole="button"
              accessibilityLabel={t('search.clear')}
              hitSlop={12}
            >
              <Ionicons name="close-circle" size={18} color={iconColor} />
            </Pressable>
          </Animated.View>
        ) : null}
      </View>
    </Animated.View>
  );
}

function createStyles({ skin, colors, type }: Theme, tone: 'default' | 'header') {
  const onHeader = tone === 'header';
  // A box in Anzeiger, a thick underline like a line of the map in Netzplan. Both
  // are there at rest, so the field does not change size on focus.
  const underline = skin === 'netzplan';
  const ink = onHeader ? colors.headerForeground : colors.primary;
  const resting = onHeader
    ? mix(colors.header, colors.headerForeground, 0.5)
    : underline
      ? colors.foreground
      : colors.input;
  return StyleSheet.create({
    field: {
      flexDirection: 'row',
      alignItems: 'center',
      // All four sides by name, never `borderWidth`: Android sets a side that is
      // dropped from the style to 0, so the box lost its bottom line after a switch
      // from Netzplan.
      borderTopWidth: underline ? 0 : 1,
      borderLeftWidth: underline ? 0 : 1,
      borderRightWidth: underline ? 0 : 1,
      borderBottomWidth: underline ? 3 : 1,
      paddingHorizontal: underline ? 0 : spacing.md,
      borderColor: resting,
      // minHeight, not height: a large system font grows the text past 46pt.
      minHeight: 46,
    },
    fieldFocused: { borderColor: ink },
    icon: { marginRight: spacing.md },
    inputSlot: { flex: 1, justifyContent: 'center' },
    input: {
      ...type.input,
      color: onHeader ? colors.headerForeground : colors.foreground,
      // Android's TextInput ships vertical padding that breaks the row's centring.
      paddingVertical: 0,
      // Zero on both axes, so the typed text and the placeholder overlay start at
      // the same x (Android adds a few dp of its own to an EditText).
      paddingHorizontal: 0,
    },
    placeholderBox: { ...StyleSheet.absoluteFill, justifyContent: 'center', pointerEvents: 'none' },
    placeholder: {
      // The last glyph can overhang its measured width by a few px and was cut.
      paddingEnd: spacing.xs,
      color: onHeader ? mix(colors.header, colors.headerForeground, 0.7) : colors.mutedForeground,
    },
    clearSlot: { width: 22, alignItems: 'flex-end' },
  });
}
