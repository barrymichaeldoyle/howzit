import { Stack } from 'expo-router'
import { useEffect, useState } from 'react'
import { AppState, Linking, StyleSheet, View } from 'react-native'
import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { Icon, type IconName } from '@/components/icon'
import { Screen } from '@/components/screen'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { localDay } from '@/convex/lib/day'
import { useTheme } from '@/hooks/use-theme'
import {
  askForHealth,
  healthNeedsAsking,
  readHealthStatus,
  type HealthKind,
} from '@/lib/health'

const KINDS: {
  kind: HealthKind
  icon: IconName
  label: string
  use: string
}[] = [
  {
    kind: 'sleep',
    icon: 'moon',
    label: 'Sleep',
    use: 'A short night changes appetite and how hard to train. Shown on Today.',
  },
  {
    kind: 'steps',
    icon: 'walk',
    label: 'Steps',
    use: 'How much you moved outside of training.',
  },
  {
    kind: 'active',
    icon: 'flame',
    label: 'Active energy',
    use: 'What the day burned, as context for the coach. It does not change your target.',
  },
  {
    kind: 'restingHr',
    icon: 'heart',
    label: 'Resting heart rate',
    use: 'A sign of recovery, read alongside sleep.',
  },
  {
    kind: 'hrv',
    icon: 'pulse',
    label: 'Heart rate variability',
    use: 'Another sign of recovery, when a watch records it.',
  },
  {
    kind: 'workouts',
    icon: 'dumbbell',
    label: 'Workouts',
    use: "Added to your log with no typing. What a session burned raises that day's energy target.",
  },
  {
    kind: 'weight',
    icon: 'scale',
    label: 'Weight',
    use: 'Weigh-ins from a smart scale or another app join your weight history.',
  },
]

const STEPS = [
  'On Summary, tap your picture at the top right.',
  'Under Privacy, tap Apps.',
  'Tap Howzit and switch each kind on or off.',
]

// The Health app opens wherever it was last left. Apple gives no link to
// the list of apps, which is why the steps are spelled out.
async function openHealth() {
  try {
    await Linking.openURL('x-apple-health://')
  } catch {
    await Linking.openSettings()
  }
}

/**
 * What Howzit reads from Apple Health and whether any of it is arriving.
 * Apple does not tell an app what was allowed, so the status is only ever
 * "data came back" or "none did".
 */
export default function HealthPermissionsScreen() {
  const theme = useTheme()
  const [status, setStatus] = useState<Record<HealthKind, boolean> | null>(null)
  const [canAsk, setCanAsk] = useState(false)

  useEffect(() => {
    let current = true
    const refresh = async () => {
      const [found, asking] = [
        await readHealthStatus(localDay(new Date())),
        await healthNeedsAsking(),
      ]
      if (current) {
        setStatus(found)
        setCanAsk(asking)
      }
    }
    void refresh()
    // Back from Settings, where access may have changed.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refresh()
      }
    })
    return () => {
      current = false
      subscription.remove()
    }
  }, [])

  const ask = async () => {
    try {
      await askForHealth()
    } catch {
      // The statuses below say what came of it either way.
    }
    setStatus(await readHealthStatus(localDay(new Date())))
    setCanAsk(await healthNeedsAsking())
  }

  return (
    <Screen titled>
      <Stack.Screen
        options={{ title: 'Apple Health', headerLargeTitle: false }}
      />
      <ThemedText themeColor="textSecondary">
        What Howzit reads, and what it is for. Howzit never writes to Apple
        Health.
      </ThemedText>

      {canAsk && (
        <Card style={styles.card}>
          <ThemedText type="label">There is more Howzit can read</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            This version reads data you have not been asked about yet. Apple
            shows the list and you choose.
          </ThemedText>
          <View style={styles.row}>
            <Button label="Review access" onPress={() => void ask()} />
          </View>
        </Card>
      )}

      <Card style={styles.card}>
        <ThemedText type="label">Turn a kind of data on or off</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Apple keeps these switches in the Health app, so no app can show them
          itself.
        </ThemedText>
        <View style={styles.steps}>
          {STEPS.map((step, index) => (
            <ThemedText key={step} type="small">
              {index + 1}. {step}
            </ThemedText>
          ))}
        </View>
        <View style={styles.row}>
          <Button
            label="Open the Health app"
            onPress={() => void openHealth()}
          />
        </View>
      </Card>

      <Card style={styles.list}>
        {KINDS.map(({ kind, icon, label, use }, index) => {
          const found = status?.[kind]
          return (
            <View
              key={kind}
              accessible
              accessibilityLabel={`${label}. ${found === undefined ? 'Checking' : found ? 'Receiving data' : 'No data found'}. ${use}`}
              style={[
                styles.kind,
                index > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: theme.separator,
                },
              ]}
            >
              <View style={[styles.badge, { backgroundColor: theme.raised }]}>
                <Icon name={icon} color={theme.textSecondary} size={18} />
              </View>
              <View style={styles.text}>
                <View style={styles.heading}>
                  <ThemedText type="label" style={styles.name}>
                    {label}
                  </ThemedText>
                  <ThemedText
                    type="small"
                    themeColor={found === true ? 'accent' : 'textSecondary'}
                  >
                    {found === undefined
                      ? 'Checking'
                      : found
                        ? 'Receiving data'
                        : 'No data found'}
                  </ThemedText>
                </View>
                <ThemedText type="small" themeColor="textSecondary">
                  {use}
                </ThemedText>
              </View>
            </View>
          )
        })}
      </Card>

      <ThemedText type="small" themeColor="textSecondary">
        Statuses look at the last 30 days. Apple does not tell apps what you
        allowed, so "No data found" can mean access is off or that nothing was
        recorded. Height, date of birth and sex are read once, to fill in your
        details when you connect.
      </ThemedText>
    </Screen>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.two },
  row: { flexDirection: 'row' },
  steps: { gap: 2 },
  list: { paddingVertical: Spacing.one },
  kind: {
    flexDirection: 'row',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
  },
  badge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  heading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  name: { flexShrink: 1 },
})
