import * as Haptics from 'expo-haptics'
import * as Notifications from 'expo-notifications'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import {
  Alert,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button } from '@/components/button'
import { Icon } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import type { Id } from '@/convex/_generated/dataModel'
import { localDay } from '@/convex/lib/day'
import { sessionLines } from '@/convex/lib/exercises'
import { useFinishSession, useLiftHistory } from '@/hooks/use-lifts'
import { usePlan } from '@/hooks/use-plans'
import { useTheme } from '@/hooks/use-theme'
import {
  clock,
  liftsDone,
  restFor,
  startingExercise,
  type GymExercise,
} from '@/lib/gym'
import { exerciseHistories } from '@/lib/strength'
import { liftWeight, toKg } from '@/convex/lib/weight'
import { useWeightUnit } from '@/hooks/use-profile'

// The smallest jump most gyms have in each unit.
const WEIGHT_STEP = { kg: 2.5, lb: 5 } as const
const REST_STEP = 15

type Rest = { endsAt: number; next: string }

/**
 * Gym mode: the planned session as sets to tick off, with a rest timer
 * between them. Weights start from the plan or last time. Finishing saves
 * what was ticked and marks the plan done.
 */
export default function GymScreen() {
  const theme = useTheme()
  const unit = useWeightUnit()
  const insets = useSafeAreaInsets()
  const { planId } = useLocalSearchParams<{ planId: Id<'plans'> }>()
  const plan = usePlan(planId)
  const history = useLiftHistory()
  const finish = useFinishSession()
  const [startedAt] = useState(() => Date.now())
  const [now, setNow] = useState(() => Date.now())
  const [exercises, setExercises] = useState<GymExercise[] | null>(null)
  const [rest, setRest] = useState<Rest | null>(null)
  const [saving, setSaving] = useState(false)
  const reminder = useRef<string | null>(null)

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  // The sets are built once, when the plan and history have both loaded,
  // so later changes on the server do not wipe what has been ticked.
  if (exercises === null && plan != null && history !== undefined) {
    const last = new Map(
      exerciseHistories(history).map((found) => [found.key, found.sessions[0]]),
    )
    setExercises(
      sessionLines(plan.details).map((line) =>
        startingExercise(
          line,
          last.get(line.exercise?.id ?? line.name.trim().toLowerCase()),
        ),
      ),
    )
  }

  const left = rest === null ? 0 : (rest.endsAt - now) / 1000
  useEffect(() => {
    if (rest === null) {
      return
    }
    const timer = setTimeout(
      () => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
        setRest(null)
      },
      Math.max(0, rest.endsAt - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [rest])

  // A rest that ends while the phone is in a pocket still says so.
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      const pending = reminder.current
      if (state === 'active' && pending !== null) {
        reminder.current = null
        void Notifications.cancelScheduledNotificationAsync(pending)
      }
      if (state === 'background' && rest !== null && rest.endsAt > Date.now()) {
        void Notifications.getPermissionsAsync().then(async (permission) => {
          if (permission.granted) {
            reminder.current = await Notifications.scheduleNotificationAsync({
              content: { title: 'Rest over', body: `Next: ${rest.next}` },
              trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: rest.endsAt,
              },
            })
          }
          return null
        })
      }
    })
    return () => listener.remove()
  }, [rest])

  if (plan === null) {
    return (
      <View
        style={[
          styles.fill,
          styles.gone,
          { backgroundColor: theme.background, paddingTop: insets.top },
        ]}
      >
        <ThemedText themeColor="textSecondary">
          This is no longer in your plan.
        </ThemedText>
        <Button label="Close" onPress={() => router.back()} />
      </View>
    )
  }
  if (plan === undefined || exercises === null) {
    return <View style={[styles.fill, { backgroundColor: theme.background }]} />
  }

  const change = (
    index: number,
    next: (exercise: GymExercise) => GymExercise,
  ) =>
    setExercises((all) =>
      all === null
        ? all
        : all.map((one, at) => (at === index ? next(one) : one)),
    )

  const tick = (index: number, setIndex: number) => {
    const exercise = exercises[index]
    const set = exercise?.sets[setIndex]
    if (exercise === undefined || set === undefined) {
      return
    }
    change(index, (one) => ({
      ...one,
      sets: one.sets.map((item, at) =>
        at === setIndex ? { ...item, done: !item.done } : item,
      ),
    }))
    if (set.done) {
      return
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
    const lastSet = exercise.sets.every(
      (item, at) => at === setIndex || item.done,
    )
    const next = lastSet ? exercises[index + 1]?.name : exercise.name
    if (next !== undefined) {
      setRest({ endsAt: Date.now() + restFor(exercise) * 1000, next })
    }
  }

  const done = liftsDone(exercises)
  const minutes = (now - startedAt) / 60_000

  const save = async () => {
    setSaving(true)
    try {
      await finish({
        today: localDay(new Date()),
        planId: plan._id,
        minutes,
        lifts: done,
      })
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      router.dismissAll()
    } catch (error) {
      setSaving(false)
      Alert.alert(
        'Not saved',
        error instanceof Error ? error.message : 'Try again in a moment.',
      )
    }
  }

  const confirmFinish = () => {
    if (done.length === 0) {
      Alert.alert('Nothing ticked off yet', 'Tick each set as you finish it.')
      return
    }
    const sets = done.reduce((sum, lift) => sum + lift.reps.length, 0)
    Alert.alert(
      'Finish the session?',
      `${sets} ${sets === 1 ? 'set' : 'sets'} across ${done.length} ${done.length === 1 ? 'exercise' : 'exercises'} go into your log, and ${plan.title} is ticked off.`,
      [
        { text: 'Finish', onPress: () => void save() },
        { text: 'Keep going', style: 'cancel' },
      ],
    )
  }

  const confirmLeave = () => {
    if (
      exercises.every((exercise) => exercise.sets.every((set) => !set.done))
    ) {
      router.back()
      return
    }
    Alert.alert('Leave without saving?', 'The sets you ticked are lost.', [
      { text: 'Leave', style: 'destructive', onPress: () => router.back() },
      { text: 'Stay', style: 'cancel' },
    ])
  }

  return (
    <View style={[styles.fill, { backgroundColor: theme.background }]}>
      <View style={[styles.bar, { paddingTop: insets.top + Spacing.two }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Leave gym mode"
          hitSlop={12}
          onPress={confirmLeave}
          style={[styles.round, { backgroundColor: theme.raised }]}
        >
          <Icon name="close" color={theme.text} size={18} />
        </Pressable>
        <ThemedText
          type="figure"
          accessibilityLabel={`${Math.floor(minutes)} minutes in`}
        >
          {clock((now - startedAt) / 1000)}
        </ThemedText>
        <Pressable
          accessibilityRole="button"
          disabled={saving}
          onPress={confirmFinish}
          style={[styles.finish, { backgroundColor: theme.accent }]}
        >
          <ThemedText type="label" themeColor="onAccent">
            Finish
          </ThemedText>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.page,
          {
            paddingBottom: insets.bottom + (rest === null ? Spacing.five : 140),
          },
        ]}
      >
        <View style={styles.words}>
          <ThemedText type="label" themeColor="training">
            Gym mode
          </ThemedText>
          <ThemedText type="title" accessibilityRole="header">
            {plan.title}
          </ThemedText>
        </View>

        {exercises.map((exercise, index) => (
          <View
            key={`${exercise.name}${String(index)}`}
            style={[styles.card, { backgroundColor: theme.backgroundElement }]}
          >
            <Pressable
              accessibilityRole="link"
              accessibilityHint="Shows how to do it and your past sets"
              onPress={() =>
                router.push({
                  pathname: '/exercise',
                  params: { name: exercise.name },
                })
              }
              style={styles.cardHead}
            >
              <View style={styles.cardTitle}>
                <ThemedText type="heading">{exercise.name}</ThemedText>
                {exercise.plan !== '' && (
                  <ThemedText type="small" themeColor="textSecondary">
                    {exercise.plan}
                  </ThemedText>
                )}
              </View>
              <Icon name="forward" color={theme.textSecondary} size={16} />
            </Pressable>

            <View style={styles.weight}>
              <ThemedText themeColor="textSecondary" style={styles.setName}>
                Weight
              </ThemedText>
              <Stepper
                label="Weight"
                value={liftWeight(exercise.weightKg, unit)}
                text={
                  exercise.weightKg > 0
                    ? `${liftWeight(exercise.weightKg, unit)} ${unit}`
                    : 'Bodyweight'
                }
                onChange={(value) =>
                  change(index, (one) => ({
                    ...one,
                    weightKg: Math.max(0, toKg(value, unit)),
                  }))
                }
                step={WEIGHT_STEP[unit]}
              />
              <View style={styles.tickSpace} />
            </View>

            {exercise.sets.map((set, setIndex) => (
              <View
                key={set.id}
                style={[styles.set, { borderTopColor: theme.separator }]}
              >
                <ThemedText themeColor="textSecondary" style={styles.setName}>
                  Set {setIndex + 1}
                </ThemedText>
                <Stepper
                  label={`Set ${String(setIndex + 1)} reps`}
                  value={set.reps}
                  text={`${String(set.reps)} reps`}
                  onChange={(value) =>
                    change(index, (one) => ({
                      ...one,
                      sets: one.sets.map((item, at) =>
                        at === setIndex
                          ? { ...item, reps: Math.max(1, value) }
                          : item,
                      ),
                    }))
                  }
                  step={1}
                />
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel={`Set ${String(setIndex + 1)} done`}
                  accessibilityState={{ checked: set.done }}
                  hitSlop={8}
                  onPress={() => tick(index, setIndex)}
                  style={[
                    styles.tick,
                    set.done
                      ? { backgroundColor: theme.training }
                      : { borderColor: theme.separator, borderWidth: 2 },
                  ]}
                >
                  {set.done && (
                    <Icon name="check" color={theme.background} size={18} />
                  )}
                </Pressable>
              </View>
            ))}

            <Button
              kind="quiet"
              label="Add a set"
              onPress={() =>
                change(index, (one) => ({
                  ...one,
                  sets: [
                    ...one.sets,
                    {
                      id: one.sets.length,
                      reps: one.sets.at(-1)?.reps ?? 10,
                      done: false,
                    },
                  ],
                }))
              }
            />
          </View>
        ))}
      </ScrollView>

      {rest !== null && (
        <View
          accessibilityLiveRegion="polite"
          style={[
            styles.rest,
            {
              backgroundColor: theme.backgroundElement,
              borderColor: theme.separator,
              bottom: insets.bottom + Spacing.three,
            },
          ]}
        >
          <View style={styles.restWords}>
            <ThemedText type="small" themeColor="textSecondary">
              Rest, then {rest.next}
            </ThemedText>
            <ThemedText type="figure" themeColor="training">
              {clock(left)}
            </ThemedText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Rest 15 seconds longer"
            onPress={() =>
              setRest((current) =>
                current === null
                  ? current
                  : { ...current, endsAt: current.endsAt + REST_STEP * 1000 },
              )
            }
            style={[styles.pill, { backgroundColor: theme.raised }]}
          >
            <ThemedText type="label">+15 s</ThemedText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setRest(null)}
            style={[styles.pill, { backgroundColor: theme.raised }]}
          >
            <ThemedText type="label">Skip</ThemedText>
          </Pressable>
        </View>
      )}
    </View>
  )
}

type StepperProps = {
  label: string
  value: number
  text: string
  step: number
  onChange: (value: number) => void
}

/** A number with minus and plus either side. VoiceOver swipes it up and down. */
function Stepper({ label, value, text, step, onChange }: StepperProps) {
  const theme = useTheme()
  const button = (icon: 'minus' | 'plus', by: number) => (
    <Pressable
      accessibilityElementsHidden
      importantForAccessibility="no"
      hitSlop={6}
      onPress={() => {
        void Haptics.selectionAsync()
        onChange(Math.round((value + by) * 10) / 10)
      }}
      style={[styles.round, { backgroundColor: theme.raised }]}
    >
      <Icon name={icon} color={theme.text} size={16} />
    </Pressable>
  )
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) =>
        onChange(
          value + (event.nativeEvent.actionName === 'increment' ? step : -step),
        )
      }
      style={styles.stepper}
    >
      {button('minus', -step)}
      <ThemedText type="label" style={styles.stepperText}>
        {text}
      </ThemedText>
      {button('plus', step)}
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gone: { padding: Spacing.five, gap: Spacing.four },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.two,
  },
  finish: {
    minHeight: 40,
    paddingHorizontal: Spacing.three,
    borderRadius: 20,
    justifyContent: 'center',
  },
  page: { padding: Spacing.three, gap: Spacing.three },
  words: { gap: Spacing.one, paddingHorizontal: Spacing.one },
  card: {
    borderRadius: 24,
    borderCurve: 'continuous',
    padding: Spacing.three,
    gap: Spacing.two,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  cardTitle: { flex: 1, gap: 2 },
  set: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingTop: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  setName: { width: 56 },
  weight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  tickSpace: { width: 40 },
  tick: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  stepperText: {
    minWidth: 92,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  round: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rest: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  restWords: { flex: 1 },
  pill: {
    minHeight: 40,
    paddingHorizontal: Spacing.three,
    borderRadius: 20,
    justifyContent: 'center',
  },
})
