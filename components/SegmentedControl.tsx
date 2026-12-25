import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { tap } from '@/lib/haptics';
import { curve, duration } from '@/lib/motion';
import { spacing, type Theme } from '@/lib/theme';
import { useTheme } from '@/lib/useTheme';

const PAD = 3;

type Option<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
};

type Rect = { x: number; width: number };

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: Props<T>) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const reduced = useReducedMotion();

  // Measured once per segment with onLayout, never per frame.
  const [rects, setRects] = useState<Record<string, Rect>>({});
  const rect = rects[value];

  // A CSS transition, so React always holds the thumb's real position. With an
  // animated style Reanimated copies the end state back half a second later, and
  // a theme change in between could leave the thumb at zero width.
  // The sanctioned width animation: the thumb is absolutely positioned with no
  // children, so nothing re-lays-out, and its corner radius survives — scaleX
  // would smear the pill into an oval.
  const thumbMotion = {
    transitionProperty: ['transform', 'width'] as ('transform' | 'width')[],
    transitionDuration: reduced ? 0 : duration.base,
    transitionTimingFunction: curve.inOut,
  };

  return (
    <View
      style={styles.container}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
    >
      {/* Mounted in place once its segment is measured, so it doesn't slide in. */}
      {rect ? (
        <Animated.View
          style={[
            styles.thumb,
            { width: rect.width, transform: [{ translateX: rect.x }] },
            thumbMotion,
          ]}
        />
      ) : null}
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => {
              if (active) return;
              tap.selection();
              onChange(option.value);
            }}
            onLayout={({ nativeEvent: { layout } }) =>
              setRects((prev) =>
                prev[option.value]?.x === layout.x && prev[option.value]?.width === layout.width
                  ? prev
                  : { ...prev, [option.value]: { x: layout.x, width: layout.width } },
              )
            }
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={option.label}
            style={styles.segment}
          >
            <Text style={[styles.text, active && styles.textActive]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function createStyles({ colors, type, radii }: Theme) {
  return StyleSheet.create({
    container: {
      flexDirection: 'row',
      backgroundColor: colors.muted,
      borderRadius: radii.md,
      borderCurve: 'continuous',
      padding: PAD,
    },
    thumb: {
      position: 'absolute',
      // The thumb sits over the segments; taps must fall through to them.
      pointerEvents: 'none',
      top: PAD,
      bottom: PAD,
      left: 0,
      borderRadius: radii.sm,
      borderCurve: 'continuous',
      // Not the card colour: in dark colour sets that is darker than the track.
      backgroundColor: colors.primary,
    },
    segment: {
      flex: 1,
      paddingVertical: spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    text: { ...type.footnoteMedium, color: colors.mutedForeground },
    textActive: { color: colors.primaryForeground },
  });
}
