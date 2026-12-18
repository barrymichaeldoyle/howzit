import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native'
import { Card } from '@/components/card'
import { Icon } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import type { Id } from '@/convex/_generated/dataModel'
import { sessionLines } from '@/convex/lib/exercises'
import { formatEnergy, type EnergyUnit } from '@/convex/lib/energy'
import { useActiveWorkout } from '@/hooks/use-lifts'
import { useCompletePlan, useRemovePlan } from '@/hooks/use-plans'
import { useTheme } from '@/hooks/use-theme'
import { foodEmoji } from '@/lib/food-icon'
import { problemText } from '@/lib/problem'

export type PlanItem = {
  _id: Id<'plans'>
  kind: 'workout' | 'meal'
  title: string
  details: string
  minutes: number
  energyKj: number
  proteinG: number
  done: boolean
  repeats: boolean
}

type PlanListProps = {
  plans: PlanItem[]
  unit: EnergyUnit
  today: string
  // Plans for a later day can be read and removed, not ticked off.
  future: boolean
}

// Only a workout with exercises in it opens the set by set screen. A run
// or a class is ticked off whole.
function loggable(plan: PlanItem, future: boolean): boolean {
  return (
    plan.kind === 'workout' &&
    !plan.done &&
    !future &&
    sessionLines(plan.details).length > 0
  )
}

function figures(plan: PlanItem, unit: EnergyUnit): string {
  const weekly = plan.repeats ? ' · Every week' : ''
  if (plan.kind === 'workout') {
    const length =
      plan.minutes > 0 ? `${Math.round(plan.minutes)} min` : 'Training'
    return `${length}${weekly}`
  }
  return `About ${formatEnergy(plan.energyKj, unit)}, ${Math.round(plan.proteinG)} g protein${weekly}`
}

/**
 * Planned workouts and meals for one day. Tapping the circle ticks an item
 * off and logs it as planned. Tapping a workout opens it, with the
 * muscles it works. Tapping a meal offers to remove it.
 */
export function PlanList({ plans, unit, today, future }: PlanListProps) {
  const theme = useTheme()
  const complete = useCompletePlan()
  const remove = useRemovePlan()
  // The workout bar already leads back to an open session.
  const active = useActiveWorkout()

  const tick = async (plan: PlanItem) => {
    try {
      await complete({ planId: plan._id, today })
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    } catch (caught) {
      Alert.alert(problemText(caught, 'That did not save. Try again.'))
    }
  }
  const confirmRemove = (plan: PlanItem) => {
    Alert.alert(
      `Remove ${plan.title} from the plan?`,
      plan.done
        ? 'It stays in your log.'
        : plan.repeats
          ? 'Only this one goes. To stop it repeating, ask the coach.'
          : undefined,
      [
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => void remove({ planId: plan._id }),
        },
        { text: 'Cancel', style: 'cancel' },
      ],
    )
  }

  return (
    <>
      {plans.map((plan) => (
        <Card key={plan._id} style={styles.item}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={`${plan.title}, done`}
            accessibilityState={{ checked: plan.done, disabled: future }}
            disabled={plan.done || future}
            onPress={() => void tick(plan)}
            hitSlop={10}
            style={[
              styles.tick,
              plan.done
                ? { backgroundColor: theme.medal }
                : { borderWidth: 2, borderColor: theme.textSecondary },
              future && styles.dimmed,
            ]}
          >
            {plan.done && <Icon name="check" color={theme.onMedal} size={18} />}
          </Pressable>
          <View style={styles.text}>
            <Pressable
              accessibilityRole="button"
              accessibilityHint={
                plan.kind === 'workout'
                  ? 'Shows the session and the muscles it works'
                  : 'Removes this from the plan after asking'
              }
              onPress={() =>
                plan.kind === 'workout'
                  ? router.push({
                      pathname: '/session',
                      params: { planId: plan._id },
                    })
                  : confirmRemove(plan)
              }
              style={styles.body}
            >
              <View style={styles.title}>
                {plan.kind === 'workout' ? (
                  <Icon name="dumbbell" color={theme.textSecondary} size={18} />
                ) : (
                  <Text
                    style={styles.emoji}
                    allowFontScaling={false}
                    accessibilityElementsHidden
                    importantForAccessibility="no"
                  >
                    {foodEmoji(plan.title)}
                  </Text>
                )}
                <ThemedText
                  style={[styles.grow, plan.done && styles.struck]}
                  themeColor={plan.done ? 'textSecondary' : 'text'}
                >
                  {plan.title}
                </ThemedText>
              </View>
              {plan.details !== '' && (
                <ThemedText type="small" themeColor="textSecondary">
                  {plan.details}
                </ThemedText>
              )}
              <ThemedText type="small" themeColor="textSecondary">
                {figures(plan, unit)}
              </ThemedText>
            </Pressable>
            {loggable(plan, future) && active?.planId !== plan._id && (
              <Pressable
                accessibilityRole="button"
                accessibilityHint="Tick off sets as you go. You can leave and come back."
                onPress={() =>
                  router.push({
                    pathname: '/gym',
                    params: { planId: plan._id },
                  })
                }
                hitSlop={8}
                style={[styles.log, { backgroundColor: theme.training }]}
              >
                <Icon name="dumbbell" color={theme.background} size={14} />
                <ThemedText type="label" style={{ color: theme.background }}>
                  Log sets
                </ThemedText>
              </Pressable>
            )}
          </View>
        </Card>
      ))}
    </>
  )
}

const styles = StyleSheet.create({
  emoji: { fontSize: 16, lineHeight: 20 },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three },
  tick: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  text: { flex: 1, gap: Spacing.two },
  body: { gap: 2 },
  log: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
    borderRadius: 999,
  },
  title: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  grow: { flex: 1 },
  struck: { textDecorationLine: 'line-through' },
  dimmed: { opacity: 0.35 },
})
