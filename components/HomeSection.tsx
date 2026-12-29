import { Ionicons } from '@expo/vector-icons';
import { useMemo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { LayoutAnimationConfig, useReducedMotion } from 'react-native-reanimated';
import { tap } from '@/lib/haptics';
import { curve, duration } from '@/lib/motion';
import { useSettingsStore } from '@/lib/settingsStore';
import { spacing, type Theme } from '@/lib/theme';
import { useTheme } from '@/lib/useTheme';
import type { NowSection } from '@/types';

// A titled block on the Now tab. With `section`, a tap on the heading closes and
// opens it. A closed section renders no children, so nothing in it asks for data.
export function HomeSection({
  section,
  title,
  count = 0,
  children,
}: {
  section?: NowSection;
  title: string;
  count?: number;
  children: ReactNode;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const closed = useSettingsStore((s) => !!section && s.closedSections.includes(section));
  const toggleSection = useSettingsStore((s) => s.toggleSection);
  const reduced = useReducedMotion();

  const pill =
    count > 0 ? (
      <View style={styles.countPill}>
        <Text style={styles.countText}>{count}</Text>
      </View>
    ) : null;

  return (
    // Not collapsable: a flattened section makes the cards' position relative to the
    // whole page, so anything that changes height above them starts their layout
    // animation. One interrupted at launch left the cards over the section above.
    <View collapsable={false} style={[styles.section, section && styles.closableSection]}>
      {section ? (
        <>
          <Pressable
            onPress={() => {
              tap.selection();
              void toggleSection(section);
            }}
            accessibilityRole="button"
            accessibilityState={{ expanded: !closed }}
            style={({ pressed }) => [
              styles.sectionHeader,
              styles.closableHeader,
              pressed && styles.headerPressed,
            ]}
          >
            <Text style={styles.sectionTitle}>{title}</Text>
            {pill}
            <Animated.View
              style={[
                styles.chevron,
                {
                  transform: [{ rotate: closed ? '0deg' : '180deg' }],
                  transitionProperty: 'transform',
                  transitionDuration: reduced ? 0 : duration.fast,
                  transitionTimingFunction: curve.inOut,
                },
              ]}
            >
              <Ionicons name="chevron-down" size={16} color={theme.colors.mutedForeground} />
            </Animated.View>
          </Pressable>
          {closed ? null : (
            // Closing skips the cards' fade out: they would lie over the section
            // that moves up. The View keeps the fade when a single card is removed.
            <LayoutAnimationConfig skipExiting>
              <View collapsable={false}>{children}</View>
            </LayoutAnimationConfig>
          )}
        </>
      ) : (
        <>
          <View style={styles.sectionHeader}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              {title}
            </Text>
            {pill}
          </View>
          {children}
        </>
      )}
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
    // The heading is a full touch target; pulling the section up keeps the gap to
    // the one above about the same as without it.
    closableSection: { marginTop: -spacing.sm },
    closableHeader: { minHeight: 48, marginBottom: 0, paddingVertical: spacing.xs },
    headerPressed: { opacity: 0.6 },
    chevron: { marginLeft: 'auto' },
    sectionTitle: {
      flexShrink: 1,
      ...(anzeiger
        ? { ...type.overline, color: colors.primary, textTransform: 'uppercase' }
        : { ...type.subheadBold, color: colors.foreground }),
    },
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
