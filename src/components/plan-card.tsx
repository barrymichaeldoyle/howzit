import { useRouter } from 'expo-router'
import { SettingsGroup, SettingsRow } from '@/components/settings'
import { MESSAGES_PER_DAY } from '@/convex/lib/access'
import { usePlan } from '@/hooks/use-plan'

type Status = NonNullable<ReturnType<typeof usePlan>>

const daysText = (count: number) => (count === 1 ? '1 day' : `${count} days`)

function summary(status: Status): { name: string; detail: string } {
  if (status.plan === 'plus') {
    return {
      name: 'Howzit Plus',
      detail: 'The full coach, with no weekly limit.',
    }
  }
  if (status.plan === 'trial') {
    return {
      name: 'Free trial',
      detail: `${daysText(status.trialDaysLeft)} left with everything in Plus. Logging stays free after.`,
    }
  }
  return {
    name: 'Free plan',
    detail: `Logging is free, up to ${MESSAGES_PER_DAY.free} messages a day. ${status.coachLeft ?? 0} of ${status.coachPerWeek} coach replies left this week.`,
  }
}

/** The plan the person is on, and the way to Plus. */
export function PlanGroup() {
  const router = useRouter()
  const status = usePlan()
  if (status === undefined || status === null) {
    return null
  }
  const { name, detail } = summary(status)
  return (
    <SettingsGroup title="Plan">
      <SettingsRow
        icon="star"
        hue="gold"
        label={name}
        detail={detail}
        {...(status.plan === 'plus'
          ? {}
          : { onPress: () => router.push('/plus') })}
      />
    </SettingsGroup>
  )
}
