import { StyleSheet, Text } from 'react-native';
import { useT } from '@/lib/i18n';
import { useTheme } from '@/lib/useTheme';

// "Pl. 11", or "Pl. 7 → 9" in the delay colour once the platform has moved.
export function PlatformText({
  platform,
  plannedPlatform,
}: {
  platform?: string;
  plannedPlatform?: string;
}) {
  const { colors, type } = useTheme();
  const t = useT();
  if (!platform) return null;

  const changed = Boolean(plannedPlatform) && plannedPlatform !== platform;
  return (
    <Text
      style={[
        type.footnoteBold,
        styles.text,
        { color: changed ? colors.delay : colors.foreground },
      ]}
    >
      {changed && plannedPlatform
        ? t('departure.platformMoved', plannedPlatform, platform)
        : t('departure.platformShort', platform)}
    </Text>
  );
}

const styles = StyleSheet.create({ text: { flexShrink: 0 } });
