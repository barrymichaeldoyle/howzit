import { useState } from 'react'
import { Alert, StyleSheet, View } from 'react-native'
import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useConnectHealth, useDisconnectHealth } from '@/hooks/use-health'
import { healthAvailable } from '@/lib/health'
import { problemText } from '@/lib/problem'

/**
 * Connects Apple Health. The copy says where the figures go before the
 * person agrees, because they leave the phone and reach the coach's model.
 */
export function HealthCard({ connected }: { connected: boolean }) {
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
      'The coach stops seeing these figures, and the ones already stored are deleted.',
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
    <Card style={styles.card}>
      <ThemedText type="heading">Apple Health</ThemedText>
      <ThemedText themeColor="textSecondary">
        {connected
          ? 'Connected. The coach sees your active energy, steps, sleep, resting heart rate and HRV for today and yesterday.'
          : 'Let the coach see your active energy, steps, sleep, resting heart rate and HRV for today and yesterday. These figures are sent to our server and to the AI model that writes the coach’s replies. Howzit never writes to Apple Health.'}
      </ThemedText>
      <View style={styles.row}>
        {connected ? (
          <Button kind="quiet" label="Disconnect" onPress={confirmDisconnect} />
        ) : (
          <Button
            kind="quiet"
            label="Connect Apple Health"
            onPress={() => void run(connect)}
          />
        )}
      </View>
      {error !== null && (
        <ThemedText type="label" themeColor="accent" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.two },
  row: { flexDirection: 'row', gap: Spacing.three },
})
