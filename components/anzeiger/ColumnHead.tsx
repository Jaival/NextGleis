import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PLATFORM_WIDTH } from './PlatformCell';
import { TIME_WIDTH } from '../TimeCell';
import { useT } from '@/lib/i18n';
import { spacing, type Theme } from '@/lib/theme';
import { useTheme } from '@/lib/useTheme';

// Lines are padded to this, so the places after them start in one column.
export const LINE_WIDTH = 64;

// The head of a table: what each column under it holds. Every row says the same
// in its own label, so screen readers skip this.
export function ColumnHead({ place, line }: { place: 'to' | 'from' | 'stop'; line: boolean }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();

  return (
    <View
      style={styles.row}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text style={[styles.text, styles.time]} numberOfLines={1}>
        {t('column.time')}
      </Text>
      {line ? (
        <Text style={[styles.text, styles.line]} numberOfLines={1}>
          {t('column.line')}
        </Text>
      ) : null}
      <Text style={[styles.text, styles.place]} numberOfLines={1}>
        {t(`column.${place}`)}
      </Text>
      <Text style={[styles.text, styles.platform]} numberOfLines={1}>
        {t('column.platform')}
      </Text>
    </View>
  );
}

function createStyles({ colors, type }: Theme) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.xs,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
      backgroundColor: colors.background,
    },
    text: { ...type.micro, color: colors.mutedForeground, textTransform: 'uppercase' },
    time: { width: TIME_WIDTH },
    line: { width: LINE_WIDTH },
    place: { flex: 1 },
    platform: { width: PLATFORM_WIDTH, textAlign: 'center' },
  });
}
