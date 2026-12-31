import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Alert } from 'react-native'
import { SettingsGroup, SettingsRow } from '@/components/settings'
import { ThemedText } from '@/components/themed-text'
import { useConnectHealth, useDisconnectHealth } from '@/hooks/use-health'
import { healthAvailable } from '@/lib/health'
import { problemText } from '@/lib/problem'

/**
 * Connects Apple Health. The copy says where the figures go before the
 * person agrees, because they leave the phone and reach the coach's model.
 */
export function HealthGroup({ connected }: { connected: boolean }) {
  const router = useRouter()
  const connect = useConnectHealth()
  const disconnect = useDisconnectHealth()
  const [error, setError] = useState<string | null>(null)
  if (!healthAvailable()) {
    return null
  }

  const run = async (action: () => Promise<unknown>) => {
    setError(null)
    try {
      await action()
    } catch (caught) {
      setError(problemText(caught, 'That did not work. Try again.'))
    }
  }
  const confirmDisconnect = () => {
    Alert.alert(
      'Disconnect Apple Health?',
      'The coach stops seeing your figures, and the daily ones already stored are deleted. Workouts and weigh-ins already in your log stay until you remove them.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Disconnect',
          style: 'destructive',
          onPress: () => void run(disconnect),
        },
      ],
    )
  }

  return (
    <SettingsGroup
      title="Apple Health"
      footer={
        <>
          {!connected && (
            <ThemedText type="small" themeColor="textSecondary">
              Lets the coach see your sleep, steps, active energy, resting heart
              rate and HRV, and adds your workouts and weigh-ins to your log.
              These go to our server and to Anthropic’s Claude, the AI model
              that writes the coach’s replies. Howzit never writes to Apple
              Health.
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
      {connected ? (
        <SettingsRow
          icon="heart"
          hue="danger"
          label="What is shared"
          value="Connected"
          onPress={() => router.push('/profile/health')}
        />
      ) : (
        <SettingsRow
          icon="heart"
          hue="danger"
          label="Continue to Apple Health"
          tone="accent"
          onPress={() => void run(connect)}
        />
      )}
      {connected && (
        <SettingsRow
          icon="exit"
          label="Disconnect"
          tone="danger"
          onPress={confirmDisconnect}
        />
      )}
    </SettingsGroup>
  )
}
