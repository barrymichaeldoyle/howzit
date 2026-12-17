import { useRouter } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import type { Later } from '@/convex/lib/person'
import { useSnoozeLater } from '@/hooks/use-profile'

const ASKS: Record<Later, { title: string; why: string }> = {
  usual: {
    title: 'What do you usually eat?',
    why: 'Tell me your regular meals and “my usual breakfast” is enough to log one.',
  },
  moves: {
    title: 'How do you like to move?',
    why: 'Walks, the gym, a sport, or not much at all. It shapes the training I suggest.',
  },
  sleep: {
    title: 'How are you sleeping?',
    why: 'A rough night changes what I suggest the next day. Skip it if you would rather not say.',
  },
  habits: {
    title: 'Do you drink or smoke?',
    why: 'Only so my advice fits your days. Skip it if you would rather not say.',
  },
}

/**
 * One of the questions onboarding leaves for later, asked a day at a time
 * once the person has started logging. "Not now" waits until tomorrow.
 */
export function LaterPrompt({
  question,
  today,
}: {
  question: Later
  today: string
}) {
  const router = useRouter()
  const snooze = useSnoozeLater()
  const { title, why } = ASKS[question]
  return (
    <Card style={styles.card}>
      <ThemedText type="label">{title}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {why}
      </ThemedText>
      <View style={styles.row}>
        <Button
          label="Answer"
          onPress={() =>
            router.push(`/onboarding?edit=1&later=1&step=${question}`)
          }
        />
        <Button
          kind="quiet"
          label="Not now"
          onPress={() => void snooze({ day: today })}
        />
      </View>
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
