import { useMemo, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { spacing, type Theme } from '@/lib/theme';
import { useTheme } from '@/lib/useTheme';

// A titled block on the Now tab.
export function HomeSection({
  title,
  count = 0,
  children,
}: {
  title: string;
  count?: number;
  children: ReactNode;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    // Not collapsable: a flattened section makes the cards' position relative to the
    // whole page, so anything that changes height above them starts their layout
    // animation. One interrupted at launch left the cards over the section above.
    <View collapsable={false} style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          {title}
        </Text>
        {count > 0 ? (
          <View style={styles.countPill}>
            <Text style={styles.countText}>{count}</Text>
          </View>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function createStyles({ skin, colors, type, radii }: Theme) {
  const anzeiger = skin === 'anzeiger';
  return StyleSheet.create({
    // Edge to edge in Anzeiger, like the lines of a display.
    section: { paddingHorizontal: anzeiger ? 0 : spacing.lg, marginBottom: spacing.xl },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      ...(anzeiger
        ? {
            paddingHorizontal: spacing.lg,
            paddingBottom: spacing.xs,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.border,
          }
        : { marginBottom: spacing.sm }),
    },
    sectionTitle: anzeiger
      ? { ...type.overline, color: colors.primary, textTransform: 'uppercase' }
      : { ...type.subheadBold, color: colors.foreground },
    countPill: {
      minWidth: 20,
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: radii.pill,
      backgroundColor: colors.muted,
      alignItems: 'center',
    },
    countText: { ...type.microBold, color: colors.mutedForeground },
  });
}
