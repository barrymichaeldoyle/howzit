import { Alert, Pressable, StyleSheet, Switch, View } from 'react-native'
import {
  SettingsBlock,
  SettingsGroup,
  SettingsRow,
} from '@/components/settings'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import type { Reminders } from '@/convex/lib/person'
import {
  allowNotifications,
  NO_REMINDERS,
  sendTestReminder,
  useLateReminders,
  useSetReminders,
  useSetReplyPreview,
} from '@/hooks/use-reminders'
import { useTheme } from '@/hooks/use-theme'

const TIMES = ['18:30', '19:30', '20:30', '21:30'] as const

const TOGGLES = [
  {
    key: 'log',
    icon: 'moon',
    hue: 'planned',
    label: 'Evening nudge',
    detail: 'Only on days with nothing logged yet.',
  },
  {
    key: 'plan',
    icon: 'calendar',
    hue: 'training',
    label: 'Morning plan',
    detail: 'At 07:00 on days with something planned.',
  },
  {
    key: 'weighIn',
    icon: 'scale',
    hue: 'weighed',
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

async function sendTest() {
  if (!(await sendTestReminder())) {
    explainBlocked()
  }
}

/** Which nudges the phone sends, and when the evening one arrives. */
export function RemindersGroup({
  reminders,
  replyPreview,
}: {
  reminders?: Reminders
  replyPreview: boolean
}) {
  const theme = useTheme()
  const setReminders = useSetReminders()
  const setReplyPreview = useSetReplyPreview()
  const { late, allowExact } = useLateReminders()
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

  const changePreview = async (show: boolean) => {
    if (show && !(await allowNotifications())) {
      explainBlocked()
      return
    }
    await setReplyPreview({ show })
  }

  return (
    <SettingsGroup
      title="Reminders"
      footer="Reminders are set on this phone and follow what you have logged."
    >
      {TOGGLES.map(({ key, icon, hue, label, detail }) => (
        <SettingsRow
          key={key}
          icon={icon}
          hue={hue}
          label={label}
          detail={detail}
          accessory={
            <Switch
              accessibilityLabel={label}
              value={current[key]}
              onValueChange={(value) =>
                void change({ ...current, [key]: value })
              }
              trackColor={{ true: theme.accent }}
            />
          }
        />
      ))}
      {current.log && (
        <SettingsBlock>
          <ThemedText type="small" themeColor="textSecondary">
            Evening nudge time
          </ThemedText>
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
        </SettingsBlock>
      )}
      <SettingsRow
        icon="chat"
        label="Show coach replies"
        detail="What the coach said, in the notification. It can show on your lock screen, and passes through Expo and Apple or Google."
        accessory={
          <Switch
            accessibilityLabel="Show coach replies in notifications"
            value={replyPreview}
            onValueChange={(value) => void changePreview(value)}
            trackColor={{ true: theme.accent }}
          />
        }
      />
      {late && (
        <SettingsRow
          icon="target"
          label="Arrive on time"
          detail="Android can hold reminders and rest timers back by up to an hour. Allow alarms for Howzit to stop that."
          onPress={() => void allowExact().catch(() => {})}
        />
      )}
      <SettingsRow
        icon="bell"
        label="Send a test reminder"
        tone="accent"
        onPress={() => void sendTest()}
      />
    </SettingsGroup>
  )
}

const styles = StyleSheet.create({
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
