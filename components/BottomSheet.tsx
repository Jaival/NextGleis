import { useEffect, useEffectEvent, useMemo, useState, type ReactNode } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressableScale } from '@/components/PressableScale';
import { useT } from '@/lib/i18n';
import { curve, duration } from '@/lib/motion';
import { spacing, type Theme } from '@/lib/theme';
import { useTheme } from '@/lib/useTheme';

type Props = {
  visible: boolean;
  title: string;
  // A text button opposite the title, e.g. "Now" or "Show all".
  action?: { label: string; onPress: () => void; accessibilityLabel?: string };
  // The full-width button at the bottom; closes the sheet when omitted.
  onDone?: () => void;
  doneLabel?: string;
  onClose: () => void;
  // The sheet has left the screen. iOS can't show another one before that.
  onClosed?: () => void;
  children: ReactNode;
};

// A panel over the bottom of the screen, for a short choice that belongs to
// the screen underneath. Tapping outside or the back button closes it. It slides up
// from the edge while the screen dims; with Reduce motion both only fade.
export function BottomSheet({
  visible,
  title,
  action,
  onDone,
  doneLabel,
  onClose,
  onClosed,
  children,
}: Props) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const insets = useSafeAreaInsets();
  const t = useT();
  const reduced = useReducedMotion();

  // The modal outlives `visible` until the sheet has left, and the sheet waits for
  // the modal's window, or the first frames of the slide would play unseen.
  const [mounted, setMounted] = useState(visible);
  const [ready, setReady] = useState(false);
  if (visible && !mounted) setMounted(true);
  const open = visible && ready;

  const leaveMs = reduced ? duration.fast : duration.base;
  const closed = useEffectEvent(() => onClosed?.());
  useEffect(() => {
    if (visible || !mounted) return;
    const timer = setTimeout(() => {
      setMounted(false);
      setReady(false);
      // iOS is still dismissing the modal here; its onDismiss tells when it's gone.
      if (Platform.OS !== 'ios') closed();
    }, leaveMs);
    return () => clearTimeout(timer);
  }, [visible, mounted, leaveMs]);

  const motion = {
    transitionDuration: open && !reduced ? duration.slow : leaveMs,
    transitionTimingFunction: curve.out,
  };
  const fade = { opacity: open ? 1 : 0, transitionProperty: 'opacity' as const, ...motion };
  const slide = {
    // Android's first frames of the window can show the sheet partly up, so it's hidden till then.
    opacity: ready ? 1 : 0,
    transform: [{ translateY: open ? '0%' : '100%' } as const],
    transitionProperty: 'transform' as const,
    ...motion,
  };

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      onShow={() => setReady(true)}
      onDismiss={Platform.OS === 'ios' ? onClosed : undefined}
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {/* No second tap on a sheet that is on its way out. */}
      <View style={styles.root} pointerEvents={visible ? 'auto' : 'none'}>
        <Animated.View style={[styles.backdrop, fade]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel')}
          />
        </Animated.View>
        <Animated.View
          style={[
            styles.sheet,
            { paddingBottom: spacing.lg + insets.bottom },
            reduced ? fade : slide,
          ]}
        >
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
              {title}
            </Text>
            {action ? (
              <Pressable
                onPress={action.onPress}
                accessibilityRole="button"
                accessibilityLabel={action.accessibilityLabel}
                hitSlop={12}
              >
                <Text style={styles.action}>{action.label}</Text>
              </Pressable>
            ) : null}
          </View>

          {children}

          <PressableScale
            onPress={onDone ?? onClose}
            accessibilityRole="button"
            haptic="light"
            style={styles.done}
          >
            <Text style={styles.doneText}>{doneLabel ?? t('common.done')}</Text>
          </PressableScale>
        </Animated.View>
      </View>
    </Modal>
  );
}

function createStyles({ colors, type, radii }: Theme) {
  return StyleSheet.create({
    root: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0, 0, 0, 0.4)' },
    sheet: {
      backgroundColor: colors.card,
      borderTopLeftRadius: radii.xl,
      borderTopRightRadius: radii.xl,
      borderCurve: 'continuous',
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.lg,
      gap: spacing.lg,
      maxHeight: '85%',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    title: { ...type.display, color: colors.foreground, flexShrink: 1 },
    action: { ...type.calloutMedium, color: colors.primary },
    done: {
      backgroundColor: colors.primary,
      borderRadius: radii.pill,
      paddingVertical: spacing.md,
      alignItems: 'center',
    },
    doneText: { ...type.headline, color: colors.primaryForeground },
  });
}
