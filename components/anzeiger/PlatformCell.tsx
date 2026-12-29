import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Flap } from './Flap';
import { spacing, type Theme } from '@/lib/theme';
import { useTheme } from '@/lib/useTheme';

export const PLATFORM_WIDTH = 48;

type Props = {
  platform?: string;
  // Set only when the platform changed.
  plannedPlatform?: string;
  // 'quiet' is for getting off: the platform to board from is the one to find.
  tone?: 'sign' | 'quiet';
  large?: boolean;
};

// The platform column of a table row. A stop without platforms leaves it blank,
// so the column still lines up. The row carries the accessibility label.
export function PlatformCell({ platform, plannedPlatform, tone = 'sign', large = false }: Props) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { colors, type } = theme;

  if (!platform) return <View style={styles.column} />;

  // A changed platform overrides the tone: it is the one thing on the row the
  // rider must not miss.
  const changed = Boolean(plannedPlatform) && plannedPlatform !== platform;
  const fill = changed
    ? { bg: colors.delaySoft, fg: colors.delay }
    : tone === 'sign'
      ? { bg: colors.sign, fg: colors.signForeground }
      : { bg: colors.muted, fg: colors.foreground };

  return (
    <Flap
      value={platform}
      style={[styles.column, styles.tile, large && styles.large, { backgroundColor: fill.bg }]}
    >
      <Text
        style={[large ? type.largeTitle : type.time, { color: fill.fg }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.4}
      >
        {platform}
      </Text>
      {changed ? (
        <Text style={[styles.planned, { color: fill.fg }]} numberOfLines={1}>
          {plannedPlatform}
        </Text>
      ) : null}
    </Flap>
  );
}

function createStyles({ type }: Theme) {
  return StyleSheet.create({
    column: { width: PLATFORM_WIDTH },
    tile: {
      minHeight: 32,
      paddingHorizontal: spacing.xs,
      alignItems: 'center',
      justifyContent: 'center',
    },
    large: { width: 72, minHeight: 56 },
    planned: { ...type.micro, textDecorationLine: 'line-through' },
  });
}
