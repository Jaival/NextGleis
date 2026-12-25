import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { router, Stack } from 'expo-router';
import { useMemo, type ComponentProps, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChangeTimeControl } from '@/components/ChangeTimeControl';
import { ScreenContainer } from '@/components/ScreenContainer';
import { SegmentedControl } from '@/components/SegmentedControl';
import { PRIVACY_POLICY_URL } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { useLocationPermission } from '@/lib/location';
import { useSettingsStore } from '@/lib/settingsStore';
import { COLOR_FAMILIES, COLOR_STRENGTHS, SKINS } from '@/lib/palettes';
import { familySwatch, FONT_PAIRS, spacing, type Theme, type ThemeColors } from '@/lib/theme';
import { useTheme } from '@/lib/useTheme';
import type { PlaceKind } from '@/types';

type Styles = ReturnType<typeof createStyles>;
type IconName = ComponentProps<typeof Ionicons>['name'];

// Mirrors NETWORKS in backend/lib/hafas/networks.ts.
const HAFAS_NETWORKS =
  'RMV, NVV, VBB, VBN, VOS, VSN, NAH.SH, INSA, VMT, RSAG, AVV, Saarfahrplan, S-Bahn München and INVG';
// Mirrors EFA_NETWORKS in backend/lib/efa/networks.ts.
const EFA_NETWORKS = 'VVS, KVV, MVV and VGN';

function Card({
  icon,
  title,
  children,
  styles,
  colors,
}: {
  icon: IconName;
  title: string;
  children: ReactNode;
  styles: Styles;
  colors: ThemeColors;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.cardIcon}>
          <Ionicons name={icon} size={15} color={colors.primary} />
        </View>
        <Text accessibilityRole="header" style={styles.cardTitle}>
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}

function LinkRow({
  label,
  url,
  styles,
  colors,
}: {
  label: string;
  url: string;
  styles: Styles;
  colors: ThemeColors;
}) {
  return (
    <Pressable
      onPress={() => Linking.openURL(url)}
      accessibilityRole="link"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.linkRow, pressed && styles.linkRowPressed]}
    >
      <Text style={styles.linkText}>{label}</Text>
      <Ionicons name="open-outline" size={16} color={colors.primary} />
    </Pressable>
  );
}

function PlaceRow({
  kind,
  icon,
  styles,
  colors,
}: {
  kind: PlaceKind;
  icon: IconName;
  styles: Styles;
  colors: ThemeColors;
}) {
  const t = useT();
  const stop = useSettingsStore((s) => s[kind]);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/place', params: { kind } })}
      accessibilityRole="button"
      style={({ pressed }) => [styles.linkRow, pressed && styles.linkRowPressed]}
    >
      <Ionicons name={icon} size={18} color={colors.primary} />
      <Text style={styles.switchLabel}>{t(`places.${kind}`)}</Text>
      <Text style={styles.placeName} numberOfLines={2}>
        {stop?.name ?? t('places.notSet')}
      </Text>
      <Ionicons name="chevron-forward" size={16} color={colors.mutedForeground} />
    </Pressable>
  );
}

export default function SettingsScreen() {
  const theme = useTheme();
  const { colors } = theme;
  const styles = useMemo(() => createStyles(theme), [theme]);
  const themeMode = useSettingsStore((s) => s.themeMode);
  const setThemeMode = useSettingsStore((s) => s.setThemeMode);
  const skin = useSettingsStore((s) => s.skin);
  const setSkin = useSettingsStore((s) => s.setSkin);
  const colorFamily = useSettingsStore((s) => s.colorFamily);
  const setColorFamily = useSettingsStore((s) => s.setColorFamily);
  const colorStrength = useSettingsStore((s) => s.colorStrength);
  const setColorStrength = useSettingsStore((s) => s.setColorStrength);
  const fontPair = useSettingsStore((s) => s.fontPair);
  const setFontPair = useSettingsStore((s) => s.setFontPair);
  const highContrast = useSettingsStore((s) => s.highContrast);
  const setHighContrast = useSettingsStore((s) => s.setHighContrast);
  const language = useSettingsStore((s) => s.language);
  const setLanguage = useSettingsStore((s) => s.setLanguage);
  const deutschlandticket = useSettingsStore((s) => s.deutschlandticket);
  const setDeutschlandticket = useSettingsStore((s) => s.setDeutschlandticket);
  const locationEnabled = useSettingsStore((s) => s.locationEnabled);
  const setLocationEnabled = useSettingsStore((s) => s.setLocationEnabled);
  const diagnosticsEnabled = useSettingsStore((s) => s.diagnosticsEnabled);
  const setDiagnosticsEnabled = useSettingsStore((s) => s.setDiagnosticsEnabled);
  const { permission, request: requestPermission } = useLocationPermission();
  const t = useT();
  const insets = useSafeAreaInsets();
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const locationBlocked = permission?.granted === false && !permission.canAskAgain;

  // Turning location on is the moment the user expects to be asked, so the
  // system prompt follows straight away rather than waiting for a screen to
  // need it.
  const toggleLocation = async (enabled: boolean) => {
    await setLocationEnabled(enabled);
    if (!enabled || permission?.granted) return;
    if (locationBlocked) Linking.openSettings();
    else await requestPermission();
  };

  return (
    <ScreenContainer edges={[]}>
      <Stack.Screen options={{ title: t('settings.title') }} />
      <ScrollView
        contentContainerStyle={[styles.container, { paddingBottom: insets.bottom + spacing.xxl }]}
        showsVerticalScrollIndicator={false}
      >
        <Card
          icon="contrast-outline"
          title={t('settings.appearance')}
          styles={styles}
          colors={colors}
        >
          <View style={styles.cardBody}>
            <Text style={styles.fieldLabel}>{t('settings.skin')}</Text>
            <SegmentedControl
              accessibilityLabel={t('settings.skin')}
              value={skin}
              onChange={setSkin}
              options={SKINS.map((value) => ({ value, label: t(`settings.skin.${value}`) }))}
            />
            <Text style={styles.paragraph}>{t(`settings.skin.${skin}Text`)}</Text>

            <Text style={styles.fieldLabel}>{t('settings.colors')}</Text>
            <View style={styles.swatches} accessibilityRole="radiogroup">
              {COLOR_FAMILIES.map((name) => {
                const swatch = familySwatch(
                  { skin, colorFamily: name, colorStrength },
                  theme.isDark,
                );
                const selected = name === colorFamily;
                return (
                  <Pressable
                    key={name}
                    onPress={() => setColorFamily(name)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected, checked: selected }}
                    accessibilityLabel={t(`settings.colors.${name}`)}
                    style={styles.swatchItem}
                  >
                    {/* Each swatch is a miniature of its family: page colour
                        behind, the platform sign, a line and the highlight. */}
                    <View style={[styles.swatchRing, selected && { borderColor: colors.primary }]}>
                      <View style={[styles.swatch, { backgroundColor: swatch.background }]}>
                        <View style={[styles.swatchSign, { backgroundColor: swatch.sign }]} />
                        <View style={[styles.swatchDot, { backgroundColor: swatch.line }]} />
                        <View style={[styles.swatchDot, { backgroundColor: swatch.highlight }]} />
                      </View>
                    </View>
                    <Text
                      style={[styles.swatchLabel, selected && styles.swatchLabelSelected]}
                      numberOfLines={1}
                    >
                      {t(`settings.colors.${name}`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <SegmentedControl
              accessibilityLabel={t('settings.strength')}
              value={colorStrength}
              onChange={setColorStrength}
              options={COLOR_STRENGTHS.map((value) => ({
                value,
                label: t(`settings.strength.${value}`),
              }))}
            />

            <Text style={styles.fieldLabel}>{t('settings.fonts')}</Text>
            <SegmentedControl
              accessibilityLabel={t('settings.fonts')}
              value={fontPair}
              onChange={setFontPair}
              options={FONT_PAIRS.map((value) => ({ value, label: t(`settings.fonts.${value}`) }))}
            />

            <Text style={styles.fieldLabel}>{t('settings.brightness')}</Text>
            {skin === 'anzeiger' ? (
              <Text style={styles.paragraph}>{t('settings.skinDarkOnly')}</Text>
            ) : (
              <SegmentedControl
                accessibilityLabel={t('settings.brightness')}
                value={themeMode}
                onChange={setThemeMode}
                options={[
                  { value: 'system', label: t('settings.themeSystem') },
                  { value: 'light', label: t('settings.themeLight') },
                  { value: 'dark', label: t('settings.themeDark') },
                ]}
              />
            )}

            <View style={[styles.switchRow, styles.switchRowSpaced]}>
              <View style={styles.switchText}>
                <Text style={styles.switchLabel}>{t('settings.highContrast')}</Text>
                <Text style={styles.paragraph}>{t('settings.highContrastText')}</Text>
              </View>
              <Switch
                value={highContrast}
                onValueChange={setHighContrast}
                accessibilityLabel={t('settings.highContrast')}
                trackColor={{ false: colors.input, true: colors.primary }}
                thumbColor={highContrast ? colors.card : colors.mutedForeground}
              />
            </View>
          </View>
        </Card>

        <Card
          icon="language-outline"
          title={t('settings.language')}
          styles={styles}
          colors={colors}
        >
          <View style={styles.cardBody}>
            {/* Language names stay in their own language, so someone stuck in
                the wrong one can still find theirs. */}
            <SegmentedControl
              accessibilityLabel={t('settings.language')}
              value={language}
              onChange={setLanguage}
              options={[
                { value: 'system', label: t('settings.languageSystem') },
                { value: 'de', label: 'Deutsch' },
                { value: 'en', label: 'English' },
              ]}
            />
          </View>
        </Card>

        <Card icon="ticket-outline" title={t('settings.tickets')} styles={styles} colors={colors}>
          <View style={[styles.cardBody, styles.switchRow]}>
            <View style={styles.switchText}>
              <Text style={styles.switchLabel}>{t('settings.deutschlandticket')}</Text>
              <Text style={styles.paragraph}>{t('settings.deutschlandticketText')}</Text>
            </View>
            <Switch
              value={deutschlandticket}
              onValueChange={setDeutschlandticket}
              accessibilityLabel={t('settings.deutschlandticket')}
              trackColor={{ false: colors.input, true: colors.primary }}
              thumbColor={deutschlandticket ? colors.card : colors.mutedForeground}
            />
          </View>
        </Card>

        <Card icon="swap-horizontal" title={t('routes.changeTime')} styles={styles} colors={colors}>
          <View style={styles.cardBody}>
            <Text style={styles.paragraph}>{t('routes.changeTimeText')}</Text>
            <ChangeTimeControl />
          </View>
        </Card>

        <Card icon="pin-outline" title={t('places.title')} styles={styles} colors={colors}>
          <View style={styles.cardBody}>
            <Text style={styles.paragraph}>{t('places.text')}</Text>
          </View>
          <PlaceRow kind="home" icon="home-outline" styles={styles} colors={colors} />
          <PlaceRow kind="work" icon="briefcase-outline" styles={styles} colors={colors} />
        </Card>

        <Card
          icon="navigate-outline"
          title={t('settings.location')}
          styles={styles}
          colors={colors}
        >
          <View style={[styles.cardBody, styles.switchRow]}>
            <View style={styles.switchText}>
              <Text style={styles.switchLabel}>{t('settings.useLocation')}</Text>
              <Text style={styles.paragraph}>{t('settings.useLocationText')}</Text>
            </View>
            <Switch
              value={locationEnabled}
              onValueChange={toggleLocation}
              accessibilityLabel={t('settings.useLocation')}
              trackColor={{ false: colors.input, true: colors.primary }}
              thumbColor={locationEnabled ? colors.card : colors.mutedForeground}
            />
          </View>
          {locationEnabled && locationBlocked ? (
            <Pressable
              onPress={() => Linking.openSettings()}
              accessibilityRole="button"
              style={({ pressed }) => [styles.linkRow, pressed && styles.linkRowPressed]}
            >
              <Text style={[styles.paragraph, styles.fill]}>{t('settings.locationBlocked')}</Text>
              <Text style={styles.linkText}>{t('nearby.openSettings')}</Text>
            </Pressable>
          ) : null}
        </Card>

        <Card
          icon="server-outline"
          title={t('settings.dataSources')}
          styles={styles}
          colors={colors}
        >
          <View style={styles.cardBody}>
            <Text style={styles.paragraph}>{t('settings.dataSourcesHafas', HAFAS_NETWORKS)}</Text>
            <Text style={styles.paragraph}>{t('settings.dataSourcesEfa', EFA_NETWORKS)}</Text>
            <Text style={styles.paragraph}>{t('settings.dataSourcesDb')}</Text>
          </View>
          <LinkRow
            label="hafas-client"
            url="https://github.com/public-transport/hafas-client"
            styles={styles}
            colors={colors}
          />
          <LinkRow
            label={t('settings.license')}
            url="https://creativecommons.org/licenses/by/4.0/"
            styles={styles}
            colors={colors}
          />
          <LinkRow
            label={t('settings.dbTerms')}
            url="https://data.deutschebahn.com/nutzungsbedingungen.html"
            styles={styles}
            colors={colors}
          />
        </Card>

        <Card
          icon="lock-closed-outline"
          title={t('settings.privacy')}
          styles={styles}
          colors={colors}
        >
          <View style={styles.cardBody}>
            <Text style={styles.paragraph}>{t('settings.privacyText')}</Text>
          </View>
          <View style={[styles.cardBody, styles.switchRow]}>
            <View style={styles.switchText}>
              <Text style={styles.switchLabel}>{t('settings.diagnostics')}</Text>
              <Text style={styles.paragraph}>{t('settings.diagnosticsText')}</Text>
            </View>
            <Switch
              value={diagnosticsEnabled}
              onValueChange={setDiagnosticsEnabled}
              accessibilityLabel={t('settings.diagnostics')}
              trackColor={{ false: colors.input, true: colors.primary }}
              thumbColor={diagnosticsEnabled ? colors.card : colors.mutedForeground}
            />
          </View>
          <LinkRow
            label={t('settings.privacyPolicy')}
            url={PRIVACY_POLICY_URL}
            styles={styles}
            colors={colors}
          />
        </Card>

        <Text style={styles.version}>NextGleis {version}</Text>
      </ScrollView>
    </ScreenContainer>
  );
}

function createStyles({ colors, type, radii }: Theme) {
  return StyleSheet.create({
    container: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.lg,
      gap: spacing.md,
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: radii.lg,
      borderCurve: 'continuous',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingTop: spacing.md,
      paddingBottom: spacing.sm,
    },
    cardIcon: {
      width: 26,
      height: 26,
      borderRadius: radii.pill,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardTitle: { ...type.headline, color: colors.foreground },
    cardBody: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: spacing.sm },
    paragraph: { ...type.body, color: colors.mutedForeground, lineHeight: 20 },
    fill: { flex: 1 },
    switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    switchText: { flex: 1, gap: spacing.xs },
    switchLabel: { ...type.subheadMedium, color: colors.foreground },
    switchRowSpaced: { marginTop: spacing.sm },
    fieldLabel: {
      ...type.footnoteMedium,
      color: colors.mutedForeground,
      marginTop: spacing.sm,
    },
    swatches: { flexDirection: 'row', justifyContent: 'space-between' },
    // Wider than the swatch so each one is a full-size touch target.
    swatchItem: { minWidth: 88, alignItems: 'center', gap: spacing.xs },
    swatchRing: {
      padding: 3,
      borderRadius: radii.lg,
      borderWidth: 2,
      borderColor: 'transparent',
    },
    swatch: {
      width: 64,
      height: 40,
      borderRadius: radii.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.input,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
    },
    swatchSign: { width: 22, height: 22, borderRadius: radii.sm },
    swatchDot: { width: 12, height: 12, borderRadius: radii.round },
    swatchLabel: { ...type.micro, color: colors.mutedForeground },
    swatchLabelSelected: { ...type.microBold, color: colors.foreground },
    linkRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    placeName: { ...type.body, color: colors.mutedForeground, flex: 1, textAlign: 'right' },
    linkRowPressed: { backgroundColor: colors.muted },
    linkText: { ...type.calloutMedium, color: colors.primary },
    version: {
      ...type.caption,
      color: colors.mutedForeground,
      textAlign: 'center',
      marginTop: spacing.sm,
    },
  });
}
