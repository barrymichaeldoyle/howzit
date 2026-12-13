import { Alert, Pressable, StyleSheet, Switch, View } from 'react-native'
import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import type { Reminders } from '@/convex/lib/person'
import {
  allowNotifications,
  NO_REMINDERS,
  sendTestReminder,
  useSetReminders,
} from '@/hooks/use-reminders'
import { useTheme } from '@/hooks/use-theme'

const TIMES = ['18:30', '19:30', '20:30', '21:30'] as const

const TOGGLES = [
  {
    key: 'log',
    label: 'Evening nudge',
    detail: 'Only on days with nothing logged yet.',
  },
  {
    key: 'plan',
    label: 'Morning plan',
    detail: 'At 07:00 on days with something planned.',
  },
  {
    key: 'weighIn',
    label: 'Weekly weigh-in',
    detail: 'A week after your last one.',
  },
] as const

export function explainBlocked() {
  Alert.alert(
    'Notifications are off',
    'Allow notifications for Howzit in Settings, then turn reminders on here.',
  )
}

/** Which nudges the phone sends, and when the evening one arrives. */
export function RemindersCard({ reminders }: { reminders?: Reminders }) {
  const theme = useTheme()
  const setReminders = useSetReminders()
  const current = reminders ?? NO_REMINDERS

  const change = async (next: Reminders) => {
    const turningOn =
      (next.log && !current.log) ||
      (next.plan && !current.plan) ||
      (next.weighIn && !current.weighIn)
    if (turningOn && !(await allowNotifications())) {
      explainBlocked()
      return
    }
    await setReminders({ reminders: next })
  }

  const test = async () => {
    if (!(await sendTestReminder())) {
      explainBlocked()
    }
  }

  return (
    <Card style={styles.card}>
      <ThemedText type="heading">Reminders</ThemedText>
      {TOGGLES.map(({ key, label, detail }) => (
        <View key={key} style={styles.row}>
          <View style={styles.text}>
            <ThemedText>{label}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {detail}
            </ThemedText>
          </View>
          <Switch
            accessibilityLabel={label}
            value={current[key]}
            onValueChange={(value) => void change({ ...current, [key]: value })}
            trackColor={{ true: theme.accent }}
          />
        </View>
      ))}
      {current.log && (
        <View style={styles.times}>
          {TIMES.map((time) => {
            const selected = current.logTime === time
            return (
              <Pressable
                key={time}
                accessibilityRole="radio"
                accessibilityLabel={`Evening nudge at ${time}`}
                accessibilityState={{ selected }}
                onPress={() => void change({ ...current, logTime: time })}
                style={[
                  styles.time,
                  {
                    backgroundColor: selected ? theme.accent : theme.raised,
                  },
                ]}
              >
                <ThemedText
                  type="label"
                  numeric
                  numberOfLines={1}
                  themeColor={selected ? 'onAccent' : 'text'}
                >
                  {time}
                </ThemedText>
              </Pressable>
            )
          })}
        </View>
      )}
      <ThemedText type="small" themeColor="textSecondary">
        Reminders are set on this phone and follow what you have logged.
      </ThemedText>
      <View style={styles.row}>
        <Button
          kind="quiet"
          label="Send a test reminder"
          onPress={() => void test()}
        />
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1 },
  // Four across at ordinary text sizes. A time never breaks in two, so
  // at large sizes the chips wrap onto a second row.
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  time: {
    flexGrow: 1,
    paddingHorizontal: Spacing.three,
    minHeight: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
