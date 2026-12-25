import { SegmentedControl } from '@/components/SegmentedControl';
import { CHANGE_TIMES } from '@/lib/changeTimes';
import { useT } from '@/lib/i18n';
import { useSettingsStore } from '@/lib/settingsStore';

// The least time to change trains. One value for the whole app: Plan and
// Settings both show it, and every route search uses it.
export function ChangeTimeControl() {
  const t = useT();
  const minChange = useSettingsStore((s) => s.minChange);
  const setMinChange = useSettingsStore((s) => s.setMinChange);

  return (
    <SegmentedControl
      accessibilityLabel={t('routes.changeTime')}
      value={String(minChange)}
      onChange={(value) => {
        const picked = CHANGE_TIMES.find((minutes) => String(minutes) === value);
        if (picked !== undefined) void setMinChange(picked);
      }}
      options={CHANGE_TIMES.map((minutes) => ({
        value: String(minutes),
        label: minutes === 0 ? t('routes.changeAny') : t('common.minutes', minutes),
      }))}
    />
  );
}
