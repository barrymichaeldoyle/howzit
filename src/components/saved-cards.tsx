import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Svg, { Circle, Polyline } from 'react-native-svg'
import {
  CardAction,
  CardChip,
  CardGone,
  CardList,
  CardRow,
  ChatCard,
  DayTile,
} from '@/components/chat-card'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import type { Id } from '@/convex/_generated/dataModel'
import { dayCreditKj } from '@/convex/lib/dayTarget'
import { formatEnergy } from '@/convex/lib/energy'
import {
  bodyWeight,
  bodyWeightText,
  type WeightUnit,
} from '@/convex/lib/weight'
import { useWeights } from '@/hooks/use-day'
import { useRemoveWorkout } from '@/hooks/use-log'
import { useCompletePlan, useRemovePlan } from '@/hooks/use-plans'
import { useProfile, useWeightUnit } from '@/hooks/use-profile'
import { useTheme } from '@/hooks/use-theme'
import { useToday } from '@/hooks/use-today'
import { dayLabel } from '@/lib/format'
import { problemText } from '@/lib/problem'

const FAILED = 'That did not work. Try again.'

/** Runs a change from a card and keeps what went wrong, to show under it. */
function useCardAction() {
  const [error, setError] = useState<string | null>(null)
  const run = async (action: () => Promise<unknown>) => {
    setError(null)
    try {
      await action()
    } catch (caught) {
      setError(problemText(caught, FAILED))
    }
  }
  return { error, run }
}

function CardError({ children }: { children: string | null }) {
  return children === null ? null : (
    <ThemedText type="small" themeColor="accent" accessibilityRole="alert">
      {children}
    </ThemedText>
  )
}

type Workout = {
  _id: Id<'workouts'>
  day: string
  description: string
  minutes: number
  energyKj: number
}

/** The training a reply logged, and what it adds to that day's target. */
export function WorkoutCard({ workouts }: { workouts: Workout[] }) {
  const theme = useTheme()
  const profile = useProfile()
  const removeWorkout = useRemoveWorkout()
  const { error, run } = useCardAction()
  const unit = profile?.energyUnit ?? 'kJ'
  if (workouts.length === 0) {
    return <CardGone>Removed from your log.</CardGone>
  }
  return (
    <ChatCard heading="Training logged" hue={theme.training} icon="dumbbell">
      <CardList>
        {workouts.map((workout) => {
          const added =
            profile?.targetEnergyKj === undefined
              ? 0
              : dayCreditKj([workout], {
                  averageKj: profile.targetEnergyKj,
                  weightKg: profile.weightKg,
                })
          return (
            <CardRow
              key={workout._id}
              title={workout.description}
              chips={
                <>
                  {workout.minutes > 0 && (
                    <CardChip icon="dumbbell" hue={theme.training}>
                      {`${workout.minutes} min`}
                    </CardChip>
                  )}
                  {workout.energyKj > 0 && (
                    <CardChip icon="flame" hue={theme.energy}>
                      {`About ${formatEnergy(workout.energyKj, unit)}`}
                    </CardChip>
                  )}
                  {added > 0 && (
                    <CardChip icon="plus" hue={theme.protein}>
                      {`${formatEnergy(added, unit)} to the day's target`}
                    </CardChip>
                  )}
                </>
              }
            >
              <CardAction
                label="Change"
                hint={`Change the length or energy of ${workout.description}`}
                onPress={() =>
                  router.push({
                    pathname: '/workout',
                    params: { id: workout._id, day: workout.day },
                  })
                }
              />
              <CardAction
                quiet
                label="Remove"
                hint={`Remove ${workout.description} from your log`}
                onPress={() =>
                  void run(() => removeWorkout({ workoutId: workout._id }))
                }
              />
            </CardRow>
          )
        })}
      </CardList>
      <CardError>{error}</CardError>
    </ChatCard>
  )
}

type Plan = {
  _id: Id<'plans'>
  day: string
  kind: 'workout' | 'meal'
  title: string
  minutes: number
  energyKj: number
  proteinG: number
  done: boolean
  loggable: boolean
}

// With more than this a card of buttons is a wall, so a long plan is
// listed to read and Today is where it is ticked off.
const PLANS_WITH_ACTIONS = 4

/** What a reply planned, a row a day, to tick off or take out. */
export function PlanCard({ plans }: { plans: Plan[] }) {
  const theme = useTheme()
  const today = useToday()
  const unit = useProfile()?.energyUnit ?? 'kJ'
  const complete = useCompletePlan()
  const remove = useRemovePlan()
  const { error, run } = useCardAction()
  if (plans.length === 0) {
    return <CardGone>Taken out of your plan.</CardGone>
  }
  const acts = plans.length <= PLANS_WITH_ACTIONS
  // Copied and sorted in place: the app's JavaScript engine has no
  // `toSorted`.
  // oxlint-disable-next-line unicorn/no-array-sort
  const ordered = [...plans].sort((a, b) => a.day.localeCompare(b.day))
  return (
    <ChatCard heading="In your plan" hue={theme.planned} icon="calendar">
      <CardList>
        {ordered.map((plan) => {
          const [weekday = '', date = ''] = dayLabel(plan.day).split(' ')
          const when = plan.day === today ? 'Today' : dayLabel(plan.day)
          const loggable = plan.loggable && !plan.done && plan.day <= today
          return (
            <CardRow
              key={plan._id}
              title={plan.title}
              lead={
                <DayTile weekday={weekday} date={date} hue={theme.planned} />
              }
              detail={plan.done ? `${when}, done` : when}
              chips={
                plan.kind === 'workout' ? (
                  plan.minutes > 0 && (
                    <CardChip icon="dumbbell" hue={theme.training}>
                      {`${plan.minutes} min`}
                    </CardChip>
                  )
                ) : (
                  <>
                    {plan.energyKj > 0 && (
                      <CardChip icon="flame" hue={theme.energy}>
                        {`About ${formatEnergy(plan.energyKj, unit)}`}
                      </CardChip>
                    )}
                    {plan.proteinG > 0 && (
                      <CardChip icon="protein" hue={theme.protein}>
                        {`${Math.round(plan.proteinG)} g protein`}
                      </CardChip>
                    )}
                  </>
                )
              }
            >
              {plan.kind === 'workout' && (
                // A session it can lay out opens straight to its sets,
                // which shows the whole plan anyway.
                <CardAction
                  label={loggable ? 'Log sets' : 'Open'}
                  hint={
                    loggable
                      ? 'Tick off sets as you go. You can leave and come back.'
                      : `Shows ${plan.title}`
                  }
                  onPress={() =>
                    router.push({
                      pathname: loggable ? '/gym' : '/session',
                      params: { planId: plan._id },
                    })
                  }
                />
              )}
              {acts && !plan.done && plan.day <= today && (
                <CardAction
                  label="Done"
                  hint={`Tick off ${plan.title} and log it`}
                  onPress={() =>
                    void run(async () => {
                      await complete({ planId: plan._id, today })
                      void Haptics.notificationAsync(
                        Haptics.NotificationFeedbackType.Success,
                      )
                    })
                  }
                />
              )}
              {acts && (
                <CardAction
                  quiet
                  label="Remove"
                  hint={`Remove ${plan.title} from your plan`}
                  onPress={() => void run(() => remove({ planId: plan._id }))}
                />
              )}
            </CardRow>
          )
        })}
      </CardList>
      {!acts && (
        <ThemedText type="small" themeColor="textSecondary">
          Tick these off or remove them on Today.
        </ThemedText>
      )}
      <CardError>{error}</CardError>
    </ChatCard>
  )
}

type Weight = {
  _id: Id<'weights'>
  day: string
  kg: number
  before: { day: string; kg: number } | null
}

const TREND = { width: 132, height: 36, pad: 4, points: 12 }

/** The line of the last weigh-ins up to `day`, with that one marked. */
function Trend({ day }: { day: string }) {
  const theme = useTheme()
  const weights = (useWeights() ?? [])
    .filter((weight) => weight.day <= day)
    .slice(-TREND.points)
  if (weights.length < 3) {
    return null
  }
  const low = Math.min(...weights.map((weight) => weight.kg))
  const high = Math.max(...weights.map((weight) => weight.kg))
  const span = high - low
  const points = weights.map((weight, index) => ({
    x:
      TREND.pad +
      (index / (weights.length - 1)) * (TREND.width - TREND.pad * 2),
    // A flat run sits in the middle, not on the floor.
    y:
      span === 0
        ? TREND.height / 2
        : TREND.pad +
          (1 - (weight.kg - low) / span) * (TREND.height - TREND.pad * 2),
  }))
  const last = points.at(-1)
  return (
    <Svg width={TREND.width} height={TREND.height}>
      <Polyline
        points={points.map(({ x, y }) => `${x},${y}`).join(' ')}
        stroke={theme.weighed}
        strokeWidth={2.5}
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
      />
      {last !== undefined && (
        <Circle cx={last.x} cy={last.y} r={4} fill={theme.weighed} />
      )}
    </Svg>
  )
}

function change(weight: Weight, unit: WeightUnit): string {
  if (weight.before === null) {
    return 'Your first weigh-in'
  }
  const moved =
    Math.round(
      (bodyWeight(weight.kg, unit) - bodyWeight(weight.before.kg, unit)) * 10,
    ) / 10
  const since = `since ${dayLabel(weight.before.day)}`
  return moved === 0
    ? `No change ${since}`
    : `${moved < 0 ? 'Down' : 'Up'} ${Math.abs(moved)} ${unit} ${since}`
}

/** A weigh-in a reply logged, with how it sits against the ones before. */
export function WeightCard({ weights }: { weights: Weight[] }) {
  const theme = useTheme()
  const unit = useWeightUnit()
  return (
    <ChatCard heading="Weigh-in" hue={theme.weighed} icon="scale">
      <CardList>
        {weights.map((weight) => (
          <View
            key={weight._id}
            style={styles.weight}
            accessible
            accessibilityLabel={`${bodyWeight(weight.kg, unit)} ${unit === 'kg' ? 'kilograms' : 'pounds'} on ${dayLabel(weight.day)}. ${change(weight, unit)}`}
          >
            <View style={styles.reading}>
              <ThemedText type="heading" numeric>
                {bodyWeightText(weight.kg, unit)}
              </ThemedText>
              <CardChip icon="scale" hue={theme.weighed}>
                {change(weight, unit)}
              </CardChip>
            </View>
            <Trend day={weight.day} />
          </View>
        ))}
      </CardList>
    </ChatCard>
  )
}

const styles = StyleSheet.create({
  weight: {
    paddingHorizontal: Spacing.three - 4,
    paddingVertical: Spacing.two + 2,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  reading: { gap: Spacing.one, flexShrink: 1, alignItems: 'flex-start' },
})
