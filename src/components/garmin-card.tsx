import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Alert } from 'react-native'
import { SettingsGroup, SettingsRow } from '@/components/settings'
import { ThemedText } from '@/components/themed-text'
import {
  useConnectGarmin,
  useDisconnectGarmin,
  useGarminStatus,
} from '@/hooks/use-garmin'
import { problemText } from '@/lib/problem'

/**
 * Garmin's terms ask for the person's explicit agreement before their data
 * reaches an AI model. Asked the same way wherever Garmin is connected.
 */
export function askGarminConsent(onAgree: () => void) {
  Alert.alert(
    'Share your Garmin data with the coach?',
    'Howzit will receive your daily steps, active energy, sleep, resting heart rate, HRV, workouts and weigh-ins from Garmin Connect. They are stored on our server and sent to Anthropic’s Claude, the AI model that writes the coach’s replies, so it can advise you. They are never used to train AI. You can disconnect at any time, which deletes the daily figures.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Agree and connect', onPress: onAgree },
    ],
  )
}

/**
 * Connects Garmin Connect. Garmin's terms ask for the person's explicit
 * agreement before their data reaches an AI model, so connecting starts
 * with a question that says so, and disconnecting withdraws it.
 */
export function GarminGroup() {
  const router = useRouter()
  const status = useGarminStatus()
  const connect = useConnectGarmin()
  const disconnect = useDisconnectGarmin()
  // Which of the two is running. `status` flips before either finishes, so
  // it cannot say.
  const [busy, setBusy] = useState<'connecting' | 'disconnecting' | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (status === undefined || status === null) {
    return null
  }

  const run = async (
    doing: 'connecting' | 'disconnecting',
    action: () => Promise<unknown>,
  ) => {
    setError(null)
    setNote(null)
    setBusy(doing)
    try {
      await action()
    } catch (caught) {
      setError(problemText(caught, 'That did not work. Try again.'))
    } finally {
      setBusy(null)
    }
  }
  const connectNow = () =>
    run('connecting', async () => {
      const result = await connect()
      if (result === 'failed') {
        setError('Garmin did not finish connecting. Try again.')
      } else if (result === 'connected') {
        setNote(
          'Connected. New figures and workouts arrive each time your watch syncs with Garmin Connect.',
        )
      }
    })
  const askToConnect = () => askGarminConsent(() => void connectNow())
  const confirmDisconnect = () => {
    Alert.alert(
      'Disconnect Garmin?',
      'The coach stops seeing your Garmin data, the daily figures already stored are deleted and Garmin stops sending more. Workouts and weigh-ins already in your log stay until you remove them.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Disconnect',
          style: 'destructive',
          onPress: () => void run('disconnecting', disconnect),
        },
      ],
    )
  }

  const limited =
    status.connected && (!status.sharesHealth || !status.sharesActivities)

  return (
    <SettingsGroup
      title="Garmin Connect"
      footer={
        <>
          {!status.connected && (
            <ThemedText type="small" themeColor="textSecondary">
              Lets the coach see your sleep, steps, active energy, resting heart
              rate and HRV from your Garmin watch, and adds your workouts and
              weigh-ins to your log. Howzit only writes to Garmin when you send
              a planned workout to your watch.
            </ThemedText>
          )}
          {limited && (
            <ThemedText type="small" themeColor="textSecondary">
              {status.sharesHealth
                ? 'You are not sharing activities, so workouts do not arrive. Change this in Garmin Connect, under Connected Apps.'
                : 'You are not sharing health data, so sleep, steps and heart rate do not arrive. Change this in Garmin Connect, under Connected Apps.'}
            </ThemedText>
          )}
          {status.connected && !limited && !status.takesWorkouts && (
            <ThemedText type="small" themeColor="textSecondary">
              To send planned workouts to your watch, allow workout import for
              Howzit in Garmin Connect, under Connected Apps.
            </ThemedText>
          )}
          {note !== null && (
            <ThemedText type="small" themeColor="textSecondary">
              {note}
            </ThemedText>
          )}
          {error !== null && (
            <ThemedText
              type="small"
              themeColor="danger"
              accessibilityRole="alert"
            >
              {error}
            </ThemedText>
          )}
        </>
      }
    >
      {status.connected && (
        <SettingsRow
          icon="pulse"
          hue="training"
          label="What is shared"
          value={status.hasSent ? 'Connected' : 'Nothing yet'}
          onPress={() => router.push('/profile/garmin')}
        />
      )}
      {busy === 'disconnecting' || (busy === null && status.connected) ? (
        <SettingsRow
          icon="exit"
          label={busy === null ? 'Disconnect Garmin' : 'Disconnecting…'}
          tone="danger"
          onPress={busy === null ? confirmDisconnect : () => {}}
        />
      ) : (
        <SettingsRow
          icon="pulse"
          hue="training"
          label={busy === null ? 'Connect Garmin' : 'Connecting…'}
          tone="accent"
          onPress={busy === null ? askToConnect : () => {}}
        />
      )}
    </SettingsGroup>
  )
}
