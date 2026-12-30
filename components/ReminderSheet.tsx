import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, {
  DateTimePickerAndroid,
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { useEffect, useMemo, useState } from 'react';
import {
  AppState,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BottomSheet } from '@/components/BottomSheet';
import { tap } from '@/lib/haptics';
import { useLanguage, useT } from '@/lib/i18n';
import {
  openExactAlarmSettings,
  reminderAccess,
  requestReminderAccess,
  type ReminderAccess,
} from '@/lib/reminders';
import {
  firstRide,
  minutesBeforeDeparture,
  rideDeparture,
  upcomingReminder,
} from '@/lib/savedTrips';
import { useSavedTripsStore } from '@/lib/savedTripsStore';
import { spacing, type Theme } from '@/lib/theme';
import {
  addMinutes,
  berlinInstant,
  berlinNow,
  berlinWall,
  formatDuration,
  formatTime,
  formatWallDay,
  TRANSIT_TIME_ZONE,
} from '@/lib/time';
import { useTheme } from '@/lib/useTheme';
import type { Journey } from '@/types';

const FIXED_MINUTES = [5, 10, 15, 30];

type Props = {
  visible: boolean;
  journey: Journey;
  // What the connection is called in Trips, saved or not.
  tripId: string;
  now: string;
  onClose: () => void;
  onClosed: () => void;
};

// When to remind the rider to leave: a fixed time before the first train or a
// clock time. Each tap counts at once; Done only closes the sheet.
export function ReminderSheet({ visible, journey, tripId, now, onClose, onClosed }: Props) {
  const theme = useTheme();
  const { colors, isDark } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const language = useLanguage();
  const trip = useSavedTripsStore((s) => s.trips.find((saved) => saved.id === tripId));

  const [access, setAccess] = useState<ReminderAccess | null>(null);
  const [problem, setProblem] = useState<'past' | 'denied' | null>(null);
  useEffect(() => {
    if (!visible) return;
    const check = () => void reminderAccess().then(setAccess);
    check();
    // The rider comes back from the system settings.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => subscription.remove();
  }, [visible]);

  const ride = firstRide(journey);
  if (!ride) return null;
  const departure = rideDeparture(ride);
  const at = trip && upcomingReminder(trip, now);
  const minutes = at ? trip.reminderMinutes : undefined;

  const set = async (picked: number) => {
    if (addMinutes(departure, -picked) <= berlinNow()) {
      setProblem('past');
      return;
    }
    const granted = await requestReminderAccess();
    setAccess(granted);
    setProblem(granted.notifications ? null : 'denied');
    if (!granted.notifications) return;
    await useSavedTripsStore.getState().setReminder(tripId, journey, picked, berlinNow());
  };

  const close = () => {
    setProblem(null);
    onClose();
  };

  // Where the clock starts: the reminder there is, or a time that makes sense.
  const usual = addMinutes(departure, -20);
  const shown = berlinInstant(at ?? (usual > now ? usual : now));
  const pick = (event: DateTimePickerEvent, date?: Date) => {
    if (event.type !== 'set' || !date) return;
    void set(minutesBeforeDeparture(departure, formatTime(berlinWall(date))));
  };
  const openAndroid = () =>
    DateTimePickerAndroid.open({
      value: shown,
      mode: 'time',
      is24Hour: true,
      timeZoneName: TRANSIT_TIME_ZONE,
      onChange: pick,
    });

  const denied = access?.notifications === false && (problem === 'denied' || at !== undefined);

  return (
    <BottomSheet
      visible={visible}
      title={t('remind.title')}
      action={
        at
          ? {
              label: t('remind.remove'),
              accessibilityLabel: t('remind.removeLabel'),
              onPress: () => {
                tap.light();
                setProblem(null);
                void useSavedTripsStore.getState().removeReminder(tripId);
              },
            }
          : undefined
      }
      onClose={close}
      onClosed={onClosed}
    >
      {/* With large text and a warning it is taller than the sheet may be. */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        alwaysBounceVertical={false}
      >
        <Text style={styles.text}>
          {[ride.line, ride.origin, formatTime(departure)].filter(Boolean).join(' · ')}
        </Text>

        <View style={styles.group}>
          <Text style={styles.label}>{t('remind.before')}</Text>
          <View style={styles.options}>
            {FIXED_MINUTES.map((option) => {
              const active = option === minutes;
              const disabled = addMinutes(departure, -option) <= now;
              return (
                <Pressable
                  key={option}
                  disabled={disabled}
                  onPress={() => {
                    tap.selection();
                    void set(option);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={t('remind.beforeLabel', option)}
                  accessibilityState={{ selected: active, disabled }}
                  style={({ pressed }) => [
                    styles.option,
                    pressed && styles.pressed,
                    active && styles.optionActive,
                    disabled && styles.disabled,
                  ]}
                >
                  <Text style={[styles.optionText, active && styles.optionTextActive]}>
                    {t('common.minutes', option)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {Platform.OS === 'ios' ? (
            <View style={styles.own}>
              <Text style={styles.ownLabel}>{t('remind.ownTime')}</Text>
              <DateTimePicker
                value={shown}
                mode="time"
                display="compact"
                timeZoneName={TRANSIT_TIME_ZONE}
                locale={language === 'de' ? 'de-DE' : 'en-GB'}
                themeVariant={isDark ? 'dark' : 'light'}
                onChange={pick}
              />
            </View>
          ) : (
            <Pressable
              onPress={openAndroid}
              accessibilityRole="button"
              accessibilityLabel={t('remind.ownTime')}
              style={({ pressed }) => [styles.own, pressed && styles.pressed]}
            >
              <Text style={styles.ownLabel}>{t('remind.ownTime')}</Text>
              <Text style={styles.ownValue}>
                {at && !FIXED_MINUTES.includes(minutes!) ? formatTime(at) : t('remind.pickTime')}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
            </Pressable>
          )}
        </View>

        <View style={styles.group} accessibilityLiveRegion="polite">
          <Text style={at && !problem ? styles.set : styles.text}>
            {problem === 'past'
              ? t('remind.past')
              : at
                ? t(
                    'remind.set',
                    formatWallDay(at, language, t),
                    formatTime(at),
                    formatDuration(minutes!, t),
                  )
                : t('remind.none')}
          </Text>
          {at ? <Text style={styles.hint}>{t('remind.delay')}</Text> : null}
        </View>

        {denied ? (
          <Warning
            text={t('remind.denied')}
            button={t('nearby.openSettings')}
            onPress={() => void Linking.openSettings()}
            styles={styles}
          />
        ) : at && access?.onTime === false ? (
          <Warning
            text={t('remind.inexact')}
            button={t('remind.allow')}
            onPress={openExactAlarmSettings}
            styles={styles}
          />
        ) : null}
      </ScrollView>
    </BottomSheet>
  );
}

// What stands in the way of the reminder, and the way to the setting for it.
function Warning({
  text,
  button,
  onPress,
  styles,
}: {
  text: string;
  button: string;
  onPress: () => void;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={styles.warning}>
      <Text style={styles.warningText}>{text}</Text>
      <Pressable onPress={onPress} accessibilityRole="button" style={styles.warningButton}>
        <Text style={styles.warningButtonText}>{button}</Text>
      </Pressable>
    </View>
  );
}

function createStyles({ colors, type, radii }: Theme) {
  return StyleSheet.create({
    text: { ...type.subhead, color: colors.mutedForeground },
    scroll: { flexGrow: 0, flexShrink: 1 },
    content: { gap: spacing.lg },
    group: { gap: spacing.sm },
    label: { ...type.footnoteMedium, color: colors.mutedForeground },
    options: { flexDirection: 'row', gap: spacing.sm },
    option: {
      flex: 1,
      minHeight: 48,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radii.md,
      borderCurve: 'continuous',
      borderWidth: 1,
      borderColor: colors.input,
    },
    optionActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    pressed: { backgroundColor: colors.muted },
    disabled: { opacity: 0.4 },
    optionText: { ...type.calloutBold, color: colors.foreground, textAlign: 'center' },
    optionTextActive: { color: colors.primaryForeground },
    own: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48 },
    ownLabel: { ...type.subheadMedium, color: colors.foreground, flex: 1 },
    ownValue: { ...type.subheadBold, color: colors.primary, fontVariant: ['tabular-nums'] },
    set: { ...type.subheadBold, color: colors.primary, fontVariant: ['tabular-nums'] },
    hint: { ...type.footnote, color: colors.mutedForeground },
    warning: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.md,
      backgroundColor: colors.muted,
      borderRadius: radii.md,
      borderCurve: 'continuous',
    },
    warningText: {
      ...type.footnote,
      color: colors.foreground,
      flex: 1,
      paddingVertical: spacing.sm,
    },
    warningButton: { minHeight: 48, justifyContent: 'center' },
    warningButtonText: { ...type.calloutMedium, color: colors.primary },
  });
}
