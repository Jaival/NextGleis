import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { css, useReducedMotion } from 'react-native-reanimated';
import { PLATFORM_WIDTH } from './anzeiger/PlatformCell';
import { TIME_WIDTH } from './TimeCell';
import { useT } from '@/lib/i18n';
import { spacing, type Theme } from '@/lib/theme';
import { useTheme } from '@/lib/useTheme';
import type { Skin } from '@/types';

const ROWS = 6;

// A loop with no state driving it, so it's a CSS animation rather than a
// shared value — it runs entirely on the UI thread and keeps running while the
// board request ties up JS.
const pulse = css.keyframes({
  from: { opacity: 0.45 },
  '50%': { opacity: 1 },
  to: { opacity: 0.45 },
});

const shimmer = css.create({
  bar: {
    animationName: pulse,
    animationDuration: '1400ms',
    animationTimingFunction: 'ease-in-out',
    animationIterationCount: 'infinite',
  },
});

// Mirrors the rows of the design in use — the same columns in Anzeiger, a line
// with its axis in Netzplan — so real departures replace the placeholders
// without the list shifting under the user.
function SkeletonRow({
  index,
  skin,
  styles,
}: {
  index: number;
  skin: Skin;
  styles: ReturnType<typeof createStyles>;
}) {
  const reduced = useReducedMotion();
  // Staggering the loop turns six synchronised blinks into one wave down the list.
  const anim = reduced ? null : [shimmer.bar, { animationDelay: index * 90 }];

  if (skin === 'netzplan') {
    return (
      <View style={styles.lineRow}>
        <View style={styles.titleRow}>
          <Animated.View style={[styles.lineBadge, anim]} />
          <Animated.View style={[styles.bar, styles.directionBar, anim]} />
        </View>
        <Animated.View style={[styles.bar, styles.axisBar, anim]} />
        <Animated.View style={[styles.bar, styles.metaBar, anim]} />
      </View>
    );
  }
  return (
    <View style={styles.row}>
      <Animated.View style={[styles.bar, styles.time, anim]} />
      <View style={styles.middle}>
        <View style={styles.titleRow}>
          <Animated.View style={[styles.lineBadge, anim]} />
          <Animated.View style={[styles.bar, styles.directionBar, anim]} />
        </View>
        <Animated.View style={[styles.bar, styles.metaBar, anim]} />
      </View>
      <Animated.View style={[styles.platform, anim]} />
    </View>
  );
}

export function BoardSkeleton({ label }: { label?: string } = {}) {
  const theme = useTheme();
  const t = useT();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View accessible accessibilityLabel={label ?? t('board.loading')}>
      {Array.from({ length: ROWS }).map((_, i) => (
        <SkeletonRow key={i} index={i} skin={theme.skin} styles={styles} />
      ))}
    </View>
  );
}

function createStyles({ colors, radii }: Theme) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 56,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.lg,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    lineRow: {
      gap: spacing.sm,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.lg,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    lineBadge: {
      width: 48,
      height: 24,
      borderRadius: radii.sm,
      borderCurve: 'continuous',
      backgroundColor: colors.skeleton,
    },
    middle: { flex: 1, gap: spacing.xs },
    bar: { height: 12, borderRadius: radii.pill, backgroundColor: colors.skeleton },
    time: { width: TIME_WIDTH - spacing.sm, height: 18, marginRight: spacing.sm },
    directionBar: { flex: 1, maxWidth: '70%' },
    metaBar: { width: '45%', height: 14 },
    axisBar: { height: 6, marginVertical: 14 },
    platform: { width: PLATFORM_WIDTH, height: 32, backgroundColor: colors.skeleton },
  });
}
