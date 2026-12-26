import { Host } from '@expo/ui';
import {
  HorizontalFloatingToolbar,
  Icon,
  IconButton,
  Text,
  TextButton,
} from '@expo/ui/jetpack-compose';
import { padding, semantics } from '@expo/ui/jetpack-compose/modifiers';
import { StyleSheet, useWindowDimensions, View, type ImageSourcePropType } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ConnectionToolbarProps } from './ConnectionToolbar';
import { useT } from '@/lib/i18n';
import { spacing } from '@/lib/theme';
import { useTheme } from '@/lib/useTheme';
import bell from '@/assets/icons/bell.xml';
import bellFilled from '@/assets/icons/bell_filled.xml';
import bookmark from '@/assets/icons/bookmark.xml';
import bookmarkFilled from '@/assets/icons/bookmark_filled.xml';
import shareIcon from '@/assets/icons/share.xml';

const HEIGHT = 64;

// The toolbar is as wide as its labels and never wraps. Above this font scale the
// German labels would run off a 360 dp screen.
const MAX_FONT_SCALE = 1.3;

// What the screen leaves free under its content, so the end of it scrolls clear
// of the toolbar.
export const toolbarSpace = (bottomInset: number) => bottomInset + HEIGHT + spacing.lg;

// What the rider can do with a connection: Material's floating toolbar over the
// bottom of the screen.
export function ConnectionToolbar({
  saved,
  onToggleSaved,
  onRemind,
  reminder,
  onShare,
}: ConnectionToolbarProps) {
  const { colors, type } = useTheme();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const t = useT();

  const action = (icon: ImageSourcePropType, text: string, label: string, onClick: () => void) => (
    <TextButton
      onClick={onClick}
      colors={{ contentColor: colors.primaryForeground }}
      modifiers={[semantics({ contentDescription: label })]}
    >
      <Icon source={icon} size={20} />
      <Text
        modifiers={[padding(spacing.sm, 0, 0, 0)]}
        style={{
          fontFamily: type.calloutBold.fontFamily,
          fontSize: type.calloutBold.fontSize! * Math.min(1, MAX_FONT_SCALE / fontScale),
        }}
      >
        {text}
      </Text>
    </TextButton>
  );

  return (
    <View style={[styles.overlay, { bottom: insets.bottom + spacing.lg }]}>
      <Host matchContents>
        <HorizontalFloatingToolbar
          colors={{
            toolbarContainerColor: colors.primary,
            toolbarContentColor: colors.primaryForeground,
          }}
        >
          {action(
            saved ? bookmarkFilled : bookmark,
            saved ? t('journey.saved') : t('journey.saveShort'),
            saved ? t('journey.unsave') : t('journey.save'),
            onToggleSaved,
          )}
          {onRemind
            ? action(
                reminder ? bellFilled : bell,
                reminder ?? t('remind.short'),
                reminder ? t('remind.change', reminder) : t('remind.open'),
                onRemind,
              )
            : null}
          {/* Icon only: three labels are too wide for a 360 dp screen. */}
          {onShare ? (
            <IconButton
              onClick={onShare}
              colors={{ contentColor: colors.primaryForeground }}
              modifiers={[semantics({ contentDescription: t('journey.share') })]}
            >
              <Icon source={shareIcon} size={20} />
            </IconButton>
          ) : null}
        </HorizontalFloatingToolbar>
      </Host>
    </View>
  );
}

const styles = StyleSheet.create({
  // Only the toolbar itself takes touches; the page scrolls beside it.
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
});
