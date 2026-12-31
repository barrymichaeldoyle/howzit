import { Stack } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { Card } from '@/components/card'
import { Icon, type IconName } from '@/components/icon'
import { Screen } from '@/components/screen'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { localDay, localTime } from '@/convex/lib/day'
import { useGarminShared } from '@/hooks/use-garmin'
import { useTheme } from '@/hooks/use-theme'
import { clockLabel, dayLabel } from '@/lib/format'

type Shared = NonNullable<ReturnType<typeof useGarminShared>>

const KINDS: {
  kind: keyof Shared['latest']
  icon: IconName
  label: string
}[] = [
  { kind: 'sleep', icon: 'moon', label: 'Sleep' },
  { kind: 'steps', icon: 'walk', label: 'Steps' },
  { kind: 'active', icon: 'flame', label: 'Active energy' },
  { kind: 'restingHr', icon: 'heart', label: 'Resting heart rate' },
  { kind: 'hrv', icon: 'pulse', label: 'Heart rate variability' },
  { kind: 'workouts', icon: 'dumbbell', label: 'Workouts' },
]

/** "Mon 28 Dec, 09:14" on this phone's clock. */
function momentLabel(at: number): string {
  const date = new Date(at)
  return `${dayLabel(localDay(date))}, ${clockLabel(localTime(date))}`
}

function statusOf(shared: Shared, kind: keyof Shared['latest']): string {
  const allowed =
    kind === 'workouts' ? shared.sharesActivities : shared.sharesHealth
  if (!allowed) {
    return 'Not shared'
  }
  const day = shared.latest[kind]
  return day === null ? 'Nothing yet' : `Last for ${dayLabel(day)}`
}

/**
 * What Garmin lets Howzit read and whether any of it is arriving. Garmin
 * sends to our server and not to the phone, so without this screen a
 * connection that delivers nothing looks the same as one that works.
 */
export default function GarminSharedScreen() {
  const theme = useTheme()
  const shared = useGarminShared()

  return (
    <Screen titled>
      <Stack.Screen
        options={{ title: 'Garmin Connect', headerLargeTitle: false }}
      />
      {shared === undefined && (
        <ThemedText themeColor="textSecondary">Checking</ThemedText>
      )}
      {shared === null && (
        <ThemedText themeColor="textSecondary">
          Garmin is not connected. Connect it from Profile.
        </ThemedText>
      )}
      {shared !== undefined && shared !== null && (
        <>
          <Card style={styles.card}>
            <ThemedText type="label">
              {shared.lastPushAt === null
                ? 'Nothing has arrived from Garmin yet'
                : `Garmin last sent data ${momentLabel(shared.lastPushAt)}`}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Connected {momentLabel(shared.connectedAt)}. Garmin sends new data
              after your watch syncs with the Garmin Connect app.
            </ThemedText>
            {shared.lastPushAt === null && (
              <>
                <ThemedText type="small" themeColor="textSecondary">
                  Open Garmin Connect and let your watch sync. Data from before
                  you connected may not arrive.
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Still nothing an hour after a sync? Howzit may be linked to a
                  different Garmin account from the one your watch uses. Check
                  the email in the Garmin Connect app, then sign in to
                  connect.garmin.com in your browser with the same one.
                  Disconnect Garmin in Profile and connect it again.
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  If the account is right, tell us with Send feedback in
                  Profile.
                </ThemedText>
              </>
            )}
          </Card>

          <Card style={styles.list}>
            {KINDS.map(({ kind, icon, label }, index) => {
              const status = statusOf(shared, kind)
              return (
                <View
                  key={kind}
                  accessible
                  accessibilityLabel={`${label}. ${status}`}
                  style={[
                    styles.kind,
                    index > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: theme.separator,
                    },
                  ]}
                >
                  <View
                    style={[styles.badge, { backgroundColor: theme.raised }]}
                  >
                    <Icon name={icon} color={theme.textSecondary} size={18} />
                  </View>
                  <View style={styles.text}>
                    <ThemedText type="label">{label}</ThemedText>
                    <ThemedText
                      type="small"
                      themeColor={
                        shared.latest[kind] === null
                          ? 'textSecondary'
                          : 'accent'
                      }
                    >
                      {status}
                    </ThemedText>
                  </View>
                </View>
              )
            })}
          </Card>

          <ThemedText type="small" themeColor="textSecondary">
            Statuses look at the last 30 days. Some watches do not record heart
            rate variability. Weigh-ins from Garmin join your weight history. To
            change what you share, open Garmin Connect and find Howzit under
            Connected Apps.
          </ThemedText>
        </>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.two },
  list: { paddingVertical: Spacing.one },
  kind: {
    flexDirection: 'row',
    alignItems: 'center',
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
})
