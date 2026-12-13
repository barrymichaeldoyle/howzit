import { useRouter } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { MESSAGES_PER_DAY } from '@/convex/lib/access'
import { usePlan } from '@/hooks/use-plan'

type Status = NonNullable<ReturnType<typeof usePlan>>

const daysText = (count: number) => (count === 1 ? '1 day' : `${count} days`)

function summary(status: Status): { name: string; detail: string } {
  if (status.plan === 'plus') {
    return { name: 'Plus', detail: 'The full coach, with no weekly limit.' }
  }
  if (status.plan === 'trial') {
    return {
      name: 'Free trial',
      detail: `${daysText(status.trialDaysLeft)} left with everything in Plus. After that, logging stays free.`,
    }
  }
  return {
    name: 'Free plan',
    detail: `Logging is free, up to ${MESSAGES_PER_DAY.free} messages a day. ${status.coachLeft ?? 0} of ${status.coachPerWeek} coach replies left this week.`,
  }
}

/** The plan the person is on, and the way to Plus. */
export function PlanCard() {
  const router = useRouter()
  const status = usePlan()
  if (status === undefined || status === null) {
    return null
  }
  const { name, detail } = summary(status)
  return (
    <Card style={styles.card}>
      <ThemedText type="heading">{name}</ThemedText>
      <ThemedText>{detail}</ThemedText>
      {status.plan !== 'plus' && (
        <View style={styles.row}>
          <Button
            kind="quiet"
            label="See Plus"
            onPress={() => router.push('/plus')}
          />
        </View>
      )}
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.two },
  row: { flexDirection: 'row' },
})
