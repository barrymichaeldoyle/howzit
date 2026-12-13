import { useRouter } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useDismissLifestylePrompt } from '@/hooks/use-profile'

/**
 * Points someone who set up before the sleep and habit questions existed
 * at them, once. Either button retires the card.
 */
export function LifestylePrompt() {
  const router = useRouter()
  const dismiss = useDismissLifestylePrompt()
  const answer = () => {
    void dismiss({})
    router.push('/onboarding?edit=1&step=sleep')
  }
  return (
    <Card style={styles.card}>
      <ThemedText type="label">Two new questions for you</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        How you sleep, and whether you drink or smoke. With the answers my
        advice fits your days better. Skip either one if you would rather not
        say.
      </ThemedText>
      <View style={styles.row}>
        <Button label="Answer them" onPress={answer} />
        <Button kind="quiet" label="Not now" onPress={() => void dismiss({})} />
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
