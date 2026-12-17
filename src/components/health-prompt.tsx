import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import {
  useConnectHealth,
  useDismissHealthPrompt,
  useHealthPrompt,
} from '@/hooks/use-health'
import { healthAvailable } from '@/lib/health'
import { problemText } from '@/lib/problem'

/**
 * The offer to connect Apple Health, for someone who skipped it. The
 * server decides when: not in the first days, and a few times at most.
 */
export function HealthPrompt({ today }: { today: string }) {
  const offered = useHealthPrompt(today)
  const connect = useConnectHealth()
  const dismiss = useDismissHealthPrompt()
  const [error, setError] = useState<string | null>(null)
  if (offered !== true || !healthAvailable()) {
    return null
  }
  const accept = async () => {
    setError(null)
    try {
      await connect()
    } catch (caught) {
      setError(problemText(caught, 'That did not work. Try again.'))
    }
  }
  return (
    <Card style={styles.card}>
      <ThemedText type="label">Let me see how you slept</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Connect Apple Health and your sleep, steps and workouts arrive without
        you logging them. They are sent to our server and to Anthropic’s Claude,
        the AI model that writes my replies. Howzit never writes to Apple
        Health.
      </ThemedText>
      <View style={styles.row}>
        <Button label="Connect Apple Health" onPress={() => void accept()} />
        <Button
          kind="quiet"
          label="Not now"
          onPress={() => void dismiss({ day: today })}
        />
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
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
})
