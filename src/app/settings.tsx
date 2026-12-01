import { useState } from 'react';
import { Linking, Platform, Share, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { Lane } from '../content/schemas';
import {
  formatReminderTime,
  normalizeReminderPreferences,
  type ReminderPreferences,
} from '../domain/reminders';
import { effectivePreferredProvider, PROVIDERS, PROVIDER_LABELS, type Provider } from '../lib/links';
import { clearLessonReminders, requestLessonReminderPermission } from '../services/lesson-reminders';
import { useFamilyStore } from '../stores/family-store';
import { Button, Card, Chip, Kicker, Rule, Screen } from '../ui/primitives';
import { RoadDivider, SignPanel } from '../ui/signage';
import { LANE_INFO } from '../ui/lanes';
import { colors, space, type } from '../ui/theme';

/**
 * Caregiver settings: lane, providers, export, delete.
 * A caregiver PIN for this screen is planned for Phase 2.
 */
export default function SettingsScreen() {
  const settings = useFamilyStore((s) => s.settings)!;
  const saveSettings = useFamilyStore((s) => s.saveSettings);
  const exportAll = useFamilyStore((s) => s.exportAll);
  const deleteAll = useFamilyStore((s) => s.deleteAll);
  const [confirming, setConfirming] = useState(false);
  const [reminderStatus, setReminderStatus] = useState<string | null>(null);
  const [savingReminders, setSavingReminders] = useState(false);

  if (!settings) return null;

  const setLane = (lane: Lane) => saveSettings({ ...settings, lane });
  const reminders = normalizeReminderPreferences(settings.reminders);
  const toggleProvider = (p: Provider) => {
    const next = settings.providers.includes(p) ? settings.providers.filter((x) => x !== p) : [...settings.providers, p];
    if (!next.length) return;
    const preferredProvider = effectivePreferredProvider(next, settings.preferredProvider);
    void saveSettings({ ...settings, providers: next, preferredProvider });
  };
  const setPreferredProvider = (p: Provider | null) => void saveSettings({ ...settings, preferredProvider: p });

  const onExport = async () => {
    const data = await exportAll();
    await Share.share({ message: JSON.stringify(data, null, 2) });
  };

  const onDelete = async () => {
    await clearLessonReminders();
    await deleteAll();
    router.replace('/welcome');
  };

  const saveReminders = async (next: ReminderPreferences, permissionPromptedAt?: string) => {
    await saveSettings({
      ...settings,
      reminders: next,
      reminderPermissionPromptedAt: permissionPromptedAt ?? settings.reminderPermissionPromptedAt,
    });
    const status = [
      next.inactivityEnabled ? '24-hour inactivity nudge on.' : null,
      next.scheduledEnabled
        ? `Scheduled for ${formatReminderTime(next.hour, next.minute)} on the selected days.`
        : null,
    ].filter(Boolean).join(' ');
    setReminderStatus(status || 'Device reminders are off.');
  };

  const enableReminder = async (key: 'inactivityEnabled' | 'scheduledEnabled') => {
    setSavingReminders(true);
    setReminderStatus(null);
    const permission = await requestLessonReminderPermission();
    const permissionPromptedAt = new Date().toISOString();
    if (permission === 'granted') {
      await saveReminders({ ...reminders, [key]: true }, permissionPromptedAt);
    } else if (permission === 'denied') {
      await saveSettings({ ...settings, reminderPermissionPromptedAt: permissionPromptedAt });
      setReminderStatus('Notifications are blocked for this app. Allow them in device settings, then try again.');
    } else {
      setReminderStatus(
        Platform.OS === 'web'
          ? 'Device reminders are available in the installed iOS or Android app.'
          : 'This build does not include reminders yet. Install a fresh development or release build and try again.'
      );
    }
    setSavingReminders(false);
  };

  const toggleInactivityNudge = async () => {
    if (reminders.inactivityEnabled) {
      await saveReminders({ ...reminders, inactivityEnabled: false });
      return;
    }
    await enableReminder('inactivityEnabled');
  };

  const toggleScheduledReminders = async () => {
    if (reminders.scheduledEnabled) {
      await saveReminders({ ...reminders, scheduledEnabled: false });
      return;
    }
    await enableReminder('scheduledEnabled');
  };

  const toggleReminderDay = (weekday: number) => {
    const selected = reminders.weekdays.includes(weekday);
    if (selected && reminders.weekdays.length === 1) {
      setReminderStatus('Keep at least one reminder day selected.');
      return;
    }
    const weekdays = selected
      ? reminders.weekdays.filter((day) => day !== weekday)
      : [...reminders.weekdays, weekday].sort((a, b) => a - b);
    void saveReminders({ ...reminders, weekdays });
  };

  const setReminderTime = (hour: number, minute: number) => {
    void saveReminders({ ...reminders, hour, minute });
  };

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Kicker color={colors.ink}>Caregiver controls</Kicker>
        <Text style={[type.display, { color: colors.ink }]}>Settings</Text>
      </View>
      <RoadDivider />
      <View style={{ gap: space.sm }}>
        <Kicker>Listening lane</Kicker>
        {(Object.keys(LANE_INFO) as Lane[]).map((l) => (
          <Card key={l} tone={settings.lane === l ? 'gold' : 'paper'}>
            <Chip label={LANE_INFO[l].label} selected={settings.lane === l} onPress={() => setLane(l)} />
            <Text style={[type.small, { color: colors.ink }]}>{LANE_INFO[l].description}</Text>
          </Card>
        ))}
      </View>

      <View style={{ gap: space.sm }}>
        <Kicker>Music services</Kicker>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {PROVIDERS.map((p) => (
            <Chip key={p} label={PROVIDER_LABELS[p]} selected={settings.providers.includes(p)} onPress={() => toggleProvider(p)} />
          ))}
        </View>
        <Text style={[type.small, { color: colors.muted }]}>Searches open outside the app. YouTube and YouTube Music are separate choices. Keep at least one turned on.</Text>
      </View>

      <View style={{ gap: space.sm }}>
        <Kicker>Preferred service</Kicker>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          <Chip
            label="Ask each time"
            selected={!settings.preferredProvider}
            onPress={() => setPreferredProvider(null)}
          />
          {settings.providers.map((p) => (
            <Chip
              key={p}
              label={PROVIDER_LABELS[p]}
              selected={settings.preferredProvider === p}
              onPress={() => setPreferredProvider(p)}
            />
          ))}
        </View>
        <Text style={[type.small, { color: colors.muted }]}>
          When a service is picked here, Play opens it directly instead of asking which turned-on
          service to use. Turning a service off clears it as the preferred choice.
        </Text>
      </View>

      <Button label="Edit nickname & avatar" variant="secondary" onPress={() => router.push('/welcome')} />

      <Rule />
      <View style={{ gap: space.sm }}>
        <Kicker>Connected Families</Kicker>
        <Text style={[type.small, { color: colors.ink }]}>
          Optional: let one grown-up approve lessons for a child on their own device. Your local family
          keeps working without an account either way.
        </Text>
        <Button label="Connect family devices" variant="secondary" onPress={() => router.push('/connect')} />
      </View>

      <Rule />
      <View style={{ gap: space.sm }}>
        <Kicker>Lesson reminders</Kicker>
        <SignPanel title="Keep the route moving">
          <Text style={[type.small, { color: colors.ink }]}>The 24-hour inactivity nudge is on by default. After your family marks its first lesson explored, the device will ask once for notification permission. You can turn the nudge off without changing scheduled reminders.</Text>
          <Button
            label={reminders.inactivityEnabled ? 'Turn 24-hour nudge off' : 'Turn 24-hour nudge on'}
            variant={reminders.inactivityEnabled ? 'secondary' : 'primary'}
            disabled={savingReminders}
            onPress={() => void toggleInactivityNudge()}
          />
          <View style={{ gap: space.xs }}>
            <Text style={[type.small, { color: colors.ink, fontWeight: '800' }]}>Scheduled reminders</Text>
            <Text style={[type.small, { color: colors.muted }]}>Optional reminders on the days and time your family chooses.</Text>
          </View>
          <Button
            label={reminders.scheduledEnabled ? 'Turn scheduled reminders off' : 'Set up scheduled reminders'}
            variant={reminders.scheduledEnabled ? 'secondary' : 'primary'}
            disabled={savingReminders}
            onPress={() => void toggleScheduledReminders()}
          />
          {reminders.scheduledEnabled ? (
            <>
              <View style={{ gap: space.xs }}>
                <Text style={[type.small, { color: colors.ink, fontWeight: '800' }]}>Reminder days</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                  {REMINDER_DAYS.map((day) => (
                    <Chip
                      key={day.value}
                      label={day.label}
                      selected={reminders.weekdays.includes(day.value)}
                      onPress={() => toggleReminderDay(day.value)}
                    />
                  ))}
                </View>
              </View>
              <View style={{ gap: space.xs }}>
                <Text style={[type.small, { color: colors.ink, fontWeight: '800' }]}>Reminder time</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                  {REMINDER_TIMES.map((time) => (
                    <Chip
                      key={time.label}
                      label={`${time.label} · ${formatReminderTime(time.hour, time.minute)}`}
                      selected={reminders.hour === time.hour && reminders.minute === time.minute}
                      onPress={() => setReminderTime(time.hour, time.minute)}
                    />
                  ))}
                </View>
              </View>
            </>
          ) : null}
          {reminderStatus ? (
            <Text accessibilityRole="alert" style={[type.small, { color: colors.ink, fontWeight: '700' }]}>
              {reminderStatus}
            </Text>
          ) : null}
          {reminderStatus?.startsWith('Notifications are blocked') ? (
            <Button label="Open device settings" variant="secondary" onPress={() => void Linking.openSettings()} />
          ) : null}
          <Text style={[type.small, { color: colors.muted }]}>Reminders stay on this device and never upload listening activity.</Text>
        </SignPanel>
      </View>

      <Rule />
      <View style={{ gap: space.sm }}>
        <Kicker>Your family’s data</Kicker>
        <Text style={[type.small, { color: colors.ink }]}>
          Everything is stored only on this device: settings, crate, saved thoughts and progress. Nothing is uploaded.
        </Text>
        <Button label="Export a copy" variant="secondary" onPress={onExport} />
        {confirming ? (
          <SignPanel tone="warning" title="Delete family data">
            <Text style={[type.body, { color: colors.ink, fontWeight: '700' }]}>
              Delete everything on this device? This can’t be undone.
            </Text>
            <Button label="Yes, delete everything" variant="danger" onPress={onDelete} />
            <Button label="Cancel" variant="ghost" onPress={() => setConfirming(false)} />
          </SignPanel>
        ) : (
          <Button label="Delete all family data" variant="danger" onPress={() => setConfirming(true)} />
        )}
      </View>
    </Screen>
  );
}

const REMINDER_DAYS = [
  { value: 2, label: 'Mon' },
  { value: 3, label: 'Tue' },
  { value: 4, label: 'Wed' },
  { value: 5, label: 'Thu' },
  { value: 6, label: 'Fri' },
  { value: 7, label: 'Sat' },
  { value: 1, label: 'Sun' },
];

const REMINDER_TIMES = [
  { label: 'Morning', hour: 9, minute: 0 },
  { label: 'Afternoon', hour: 16, minute: 0 },
  { label: 'Evening', hour: 19, minute: 0 },
];
