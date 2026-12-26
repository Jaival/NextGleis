import { useMemo } from 'react';
import { StyleSheet, Text } from 'react-native';
import { BottomSheet } from '@/components/BottomSheet';
import { useLanguage, useT } from '@/lib/i18n';
import { upcomingReminder } from '@/lib/savedTrips';
import { useSavedTripsStore } from '@/lib/savedTripsStore';
import type { Theme } from '@/lib/theme';
import { formatTime, formatWallDay } from '@/lib/time';
import { useTheme } from '@/lib/useTheme';
import type { SavedTrip } from '@/types';

type Props = {
  visible: boolean;
  // The trip the rider searched away from.
  old: SavedTrip;
  now: string;
  onKeep: () => void;
};

// Asks what happens to the old trip once its replacement is saved.
export function ReplaceTripSheet({ visible, old, now, onKeep }: Props) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const language = useLanguage();
  const { departure, legs } = old.journey;
  const ends = t('trips.ends', legs[0]?.origin ?? '', legs.at(-1)?.destination ?? '');

  return (
    <BottomSheet
      visible={visible}
      title={t('journey.replaceTitle')}
      action={{ label: t('journey.keepBoth'), onPress: onKeep }}
      doneLabel={t('journey.replace')}
      onDone={() => void useSavedTripsStore.getState().removeTrip(old.id)}
      onClose={onKeep}
    >
      <Text style={styles.text}>
        {[
          t(
            'journey.replaceMessage',
            ends,
            formatWallDay(departure, language, t),
            formatTime(departure),
          ),
          upcomingReminder(old, now) ? t('journey.replaceReminder') : null,
        ]
          .filter(Boolean)
          .join(' ')}
      </Text>
    </BottomSheet>
  );
}

function createStyles({ colors, type }: Theme) {
  return StyleSheet.create({
    text: { ...type.subheadMedium, color: colors.foreground },
  });
}
