import { Stack, useRouter } from 'expo-router'
import { useHeaderHeight } from 'expo-router/react-navigation'
import { type ComponentRef, useRef, useState } from 'react'
import {
  Alert,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { Icon } from '@/components/icon'
import { MAX_WAITING, waitingBehind } from '@/convex/lib/chat'
import { CoachNote } from '@/components/coach-note'
import { Composer, type Starter } from '@/components/composer'
import { LogList } from '@/components/log-list'
import { ActiveWorkout } from '@/components/active-workout'
import { PlanList, type PlanItem } from '@/components/plan-list'
import { openMeals } from '@/lib/meals'
import { FIBRE_AIM_G } from '@/lib/nutrients'
import { dayFigure, FinerBars } from '@/components/finer-bars'
import { GLASS_ML, WATER_TARGET_ML, type Tracking } from '@/convex/lib/tracking'
import { useAddWater, useRemoveLastWater } from '@/hooks/use-water'
import { planName } from '@/lib/standing'
import { HealthPrompt } from '@/components/health-prompt'
import { HideKeyboard } from '@/components/hide-keyboard'
import { LaterPrompt } from '@/components/later-prompt'
import { laterQuestion } from '@/convex/lib/person'
import { HealthTiles } from '@/components/health-tiles'
import { explainBlocked } from '@/components/reminders-card'
import { Screen } from '@/components/screen'
import { TargetBar } from '@/components/target-bar'
import { ThemedText } from '@/components/themed-text'
import { WinsCard } from '@/components/wins'
import { Spacing } from '@/constants/theme'
import { daysBetween, localDay, shiftDay } from '@/convex/lib/day'
import { countdown } from '@/convex/lib/event'
import { LOAD_TEXT } from '@/convex/lib/dayTarget'
import { dayWins, WIN_KEYS } from '@/convex/lib/game'
import { isEvening } from '@/convex/lib/greeting'
import { liftText } from '@/convex/lib/coach'
import { bodyWeightText, unitOf } from '@/convex/lib/weight'
import { formatEnergy, inUnit, type EnergyUnit } from '@/convex/lib/energy'
import { foodGrams } from '@/convex/lib/grams'
import {
  useRecentMessages,
  useSendMessage,
  type Photo,
} from '@/hooks/use-coach'
import { useDay } from '@/hooks/use-day'
import { useEvents, useRemoveEvent } from '@/hooks/use-events'
import { useGame } from '@/hooks/use-game'
import { useKeyboardVisible } from '@/hooks/use-keyboard-visible'
import { useRemoveLift, useRemoveWorkout } from '@/hooks/use-log'
import { usePlans } from '@/hooks/use-plans'
import { useProfile, useTracking } from '@/hooks/use-profile'
import {
  allowNotifications,
  DEFAULT_REMINDERS,
  NO_REMINDERS,
  useSetReminders,
} from '@/hooks/use-reminders'
import { useTheme } from '@/hooks/use-theme'
import { useHour, useToday } from '@/hooks/use-today'
import { clockLabel, dayLabel, longDay } from '@/lib/format'
import { foodEmoji } from '@/lib/food-icon'
import { problemText } from '@/lib/problem'
import { sessionLines } from '@/convex/lib/exercises'

// How far ahead the screen goes, to show what is planned.
const DAYS_AHEAD = 7

const PLAN_ASKS = [
  'Plan my training for this week',
  "Plan tomorrow's meals",
  'I have entered an event',
]

const PLAN_TOMORROW: Starter = { label: 'Plan tomorrow…', text: 'Tomorrow ' }

// A day that starts empty is usually one where food happened before the
// app was opened, most of all on someone's first day.
const SO_FAR: Starter = {
  label: 'So far today…',
  text: "So far today I've had ",
}

// Offered once fibre is well short by the afternoon, so seeing a low
// figure comes with a way to do something about it.
const MORE_FIBRE: Starter = {
  label: 'More fibre ideas…',
  text: 'Give me easy ways to get more fibre in today',
}

// From this hour, with fibre this far short of the aim, the ideas lead.
const FIBRE_NUDGE_HOUR = 14
const FIBRE_NUDGE_GAP_G = 8

const STARTERS: Starter[] = [
  { label: 'I just ate…', text: 'I just ate ' },
  { label: "I'm about to eat…", text: "I'm about to eat " },
  { label: 'I trained…', text: 'I trained: ' },
  { label: 'Plan a meal…', text: 'Help me plan ' },
]

/**
 * The box for telling the coach something from the dashboard. Once the
 * message lands it opens the chat, so the person watches the reply come in
 * rather than wondering whether anything happened.
 */
function HomeComposer({
  onSend,
  tomorrowFirst,
  catchUp,
  fibreShort,
}: {
  onSend: () => void
  // Late in a day with nothing logged, planning tomorrow is offered first.
  tomorrowFirst: boolean
  // Earlier in a day with nothing logged, catching up on it is.
  catchUp: boolean
  // An afternoon with fibre well short offers ideas for more.
  fibreShort: boolean
}) {
  const router = useRouter()
  const messages = useRecentMessages()
  const sendMessage = useSendMessage()
  const keyboardVisible = useKeyboardVisible()
  const [error, setError] = useState<string | null>(null)
  const send = async (text: string, photo: Photo | null) => {
    setError(null)
    // Out of the way at once, so the reply and the rings are in view.
    Keyboard.dismiss()
    onSend()
    // Straight to the chat, where the message already shows, as it would
    // in any chat app.
    router.navigate('/coach')
    try {
      await sendMessage(text, photo)
    } catch (caught) {
      const problem = problemText(
        caught,
        'That did not send. Check your connection and try again.',
      )
      // Here for when they come back, where the message waits in the box.
      setError(problem)
      Alert.alert(
        'That did not send',
        `${problem}\n\nIt is back in the box on Today.`,
      )
      return false
    }
    return true
  }
  return (
    <>
      {error !== null && (
        <ThemedText
          type="label"
          themeColor="accent"
          style={styles.sendError}
          accessibilityRole="alert"
        >
          {error}
        </ThemedText>
      )}
      <Composer
        disabled={(waitingBehind(messages ?? []) ?? 0) >= MAX_WAITING}
        suggest={!keyboardVisible}
        starters={
          tomorrowFirst
            ? [PLAN_TOMORROW, ...STARTERS]
            : catchUp
              ? [SO_FAR, ...STARTERS]
              : fibreShort
                ? [MORE_FIBRE, ...STARTERS]
                : STARTERS
        }
        placeholder="Tell the coach"
        onSend={send}
      />
    </>
  )
}

const NO_MEALS = { energyKj: 0, proteinG: 0, titles: [] }

/**
 * The finer figures the person chose to track, smaller than energy and
 * protein since the coach does not lead with them. A day whose food was
 * logged before fibre and saturated fat were estimated shows neither.
 */
function Extras({
  tracking,
  day,
  today,
}: {
  tracking: Tracking
  day: {
    entries: unknown[]
    fibreG: number | null
    satFatG: number | null
    waterMl?: number
  }
  // Set when the day shown is today, the only day water is added to.
  today: string | null
}) {
  const theme = useTheme()
  const fibre = dayFigure(day.fibreG, day.entries.length)
  const satFat = dayFigure(day.satFatG, day.entries.length)
  const shown =
    (tracking.fibre && fibre !== null) || (tracking.satFat && satFat !== null)
  if (!shown && !tracking.water) {
    return null
  }
  return (
    <View style={[styles.extras, { borderTopColor: theme.separator }]}>
      <FinerBars tracking={tracking} fibreG={fibre} satFatG={satFat} />
      {tracking.water && <Water ml={day.waterMl ?? 0} today={today} />}
    </View>
  )
}

/** Water in glasses, with a tap to add one on today. */
function Water({ ml, today }: { ml: number; today: string | null }) {
  const theme = useTheme()
  const addWater = useAddWater()
  const removeLastWater = useRemoveLastWater()
  const [problem, setProblem] = useState<string | null>(null)
  const run = async (change: () => Promise<null>) => {
    setProblem(null)
    try {
      await change()
    } catch (caught) {
      setProblem(problemText(caught, 'That did not save. Try again.'))
    }
  }
  return (
    <View style={styles.water}>
      <TargetBar
        compact
        label="Water"
        goal="floor"
        eaten={ml / GLASS_ML}
        target={WATER_TARGET_ML / GLASS_ML}
        unit="glasses"
        tallyWord="so far"
        color="training"
      />
      {today !== null && (
        <View style={styles.waterButtons}>
          {ml > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Take off the last water"
              hitSlop={8}
              onPress={() => void run(() => removeLastWater({ day: today }))}
              style={({ pressed }) => [
                styles.waterButton,
                { backgroundColor: theme.raised },
                pressed && styles.pressed,
              ]}
            >
              <Icon name="minus" color={theme.text} size={16} />
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Add a glass of water, ${GLASS_ML} millilitres`}
            onPress={() =>
              void run(() => addWater({ day: today, ml: GLASS_ML }))
            }
            style={({ pressed }) => [
              styles.waterButton,
              styles.addGlass,
              { backgroundColor: theme.training },
              pressed && styles.pressed,
            ]}
          >
            <Icon name="drop" color={theme.onAccent} size={16} />
            <ThemedText type="small" style={{ color: theme.onAccent }}>
              Glass
            </ThemedText>
          </Pressable>
        </View>
      )}
      {problem !== null && (
        <ThemedText type="small" themeColor="danger" accessibilityRole="alert">
          {problem}
        </ThemedText>
      )}
    </View>
  )
}

/** What a later day's planned meals add up to. */
function PlannedTotals({
  plans,
  unit,
}: {
  plans: PlanItem[]
  unit: EnergyUnit
}) {
  const meals = plans.filter((plan) => plan.kind === 'meal')
  if (meals.length === 0) {
    return null
  }
  let energyKj = 0
  let proteinG = 0
  for (const meal of meals) {
    energyKj += meal.energyKj
    proteinG += meal.proteinG
  }
  return (
    <Card>
      <ThemedText type="label">Planned meals</ThemedText>
      <ThemedText type="figure">{formatEnergy(energyKj, unit)}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {Math.round(proteinG)} g protein across {meals.length} meal
        {meals.length === 1 ? '' : 's'}
      </ThemedText>
    </Card>
  )
}

const TOMORROW_ASKS = ["Plan tomorrow's meals", "Plan tomorrow's training"]

/**
 * The main thing on offer late in a day with nothing logged: tomorrow.
 * Today is still one tap away in the message box under it.
 */
function TomorrowCard({
  planned,
  onSee,
}: {
  // How many things tomorrow already holds.
  planned: number
  onSee: () => void
}) {
  const router = useRouter()
  const theme = useTheme()
  return (
    <Card style={styles.prompt}>
      <ThemedText type="heading">Tomorrow</ThemedText>
      {planned > 0 ? (
        <>
          <ThemedText themeColor="textSecondary">
            {`${planned} ${planned === 1 ? 'thing is' : 'things are'} lined up for tomorrow.`}
          </ThemedText>
          <View style={styles.promptRow}>
            <Button label="See tomorrow" onPress={onSee} />
          </View>
        </>
      ) : (
        <>
          <ThemedText themeColor="textSecondary">
            Line up tomorrow now and the day starts easier.
          </ThemedText>
          <View style={styles.asks}>
            {TOMORROW_ASKS.map((ask) => (
              <Pressable
                key={ask}
                accessibilityRole="button"
                onPress={() =>
                  router.navigate({ pathname: '/coach', params: { ask } })
                }
                style={[styles.ask, { backgroundColor: theme.raised }]}
              >
                <ThemedText type="label">{ask}</ThemedText>
              </Pressable>
            ))}
          </View>
        </>
      )}
      <ThemedText type="small" themeColor="textSecondary">
        Anything to add for today? Tell the coach below.
      </ThemedText>
    </Card>
  )
}

/** What is planned and not done yet, under the things already logged. */
function PlannedGroup({
  title,
  plans,
  unit,
  today,
}: {
  title: string
  plans: PlanItem[]
  unit: EnergyUnit
  today: string
}) {
  return (
    <View style={styles.planned}>
      <ThemedText type="label" themeColor="textSecondary">
        {title}
      </ThemedText>
      <PlanList plans={plans} unit={unit} today={today} future={false} />
    </View>
  )
}

/** Asked once, on the dashboard, until the person answers either way. */
function ReminderPrompt() {
  const setReminders = useSetReminders()
  const accept = async () => {
    const allowed = await allowNotifications()
    await setReminders({
      reminders: allowed ? DEFAULT_REMINDERS : NO_REMINDERS,
    })
    if (!allowed) {
      explainBlocked()
    }
  }
  return (
    <Card style={styles.prompt}>
      <ThemedText type="label">Want a nudge?</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        An evening reminder on days you have not logged, and a morning note when
        something is planned. You can change this in Profile.
      </ThemedText>
      <View style={styles.promptRow}>
        <Button label="Turn on reminders" onPress={() => void accept()} />
        <Button
          kind="quiet"
          label="Not now"
          onPress={() => void setReminders({ reminders: NO_REMINDERS })}
        />
      </View>
    </Card>
  )
}

function confirmRemove(name: string, remove: () => Promise<null>) {
  Alert.alert(`Remove ${name}?`, undefined, [
    { text: 'Remove', style: 'destructive', onPress: () => void remove() },
    { text: 'Cancel', style: 'cancel' },
  ])
}

/** A workout's energy and source. A watch measured its own, so no "about". */
function workoutDetail(
  workout: {
    energyKj: number
    fromHealth?: boolean
    fromGarmin?: boolean
    garminDevice?: string
  },
  unit: EnergyUnit,
): string {
  const measured = workout.fromHealth === true
  // Garmin's terms ask for "Garmin" and the device with its data.
  const source =
    workout.fromGarmin === true
      ? `Garmin${workout.garminDevice === undefined ? '' : ` ${workout.garminDevice}`}`
      : 'from Apple Health'
  return [
    ...(measured ? [source] : []),
    ...(workout.energyKj > 0
      ? [
          `${measured ? '' : 'about '}${formatEnergy(workout.energyKj, unit)} burned`,
        ]
      : []),
  ].join(', ')
}

// Navigation calls headerRight as a plain function, so this builds one per
// render from the screen's state rather than defining a component inline.
function dayArrows({
  keyboardVisible,
  back,
  setBack,
  color,
}: {
  keyboardVisible: boolean
  back: number
  setBack: (back: number) => void
  color: string
}) {
  return () =>
    // While typing, the day arrows give way to a way out of the
    // keyboard.
    keyboardVisible ? (
      <HideKeyboard />
    ) : (
      <View style={styles.arrows}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous day"
          onPress={() => setBack(back + 1)}
          hitSlop={8}
          style={styles.arrow}
        >
          <Icon name="back" color={color} size={22} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next day"
          accessibilityState={{ disabled: back === -DAYS_AHEAD }}
          disabled={back === -DAYS_AHEAD}
          onPress={() => setBack(back - 1)}
          hitSlop={8}
          style={[styles.arrow, back === -DAYS_AHEAD && styles.dimmed]}
        >
          <Icon name="forward" color={color} size={22} />
        </Pressable>
      </View>
    )
}

export default function TodayScreen() {
  const theme = useTheme()
  const router = useRouter()
  const profile = useProfile()
  const tracking = useTracking()
  const today = useToday()
  const hour = useHour()
  // Days back from today, so the screen follows the date over midnight.
  // Negative for the days ahead, which show what is planned.
  const [back, setBack] = useState(0)
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  const headerHeight = useHeaderHeight()
  const shown = shiftDay(today, -back)
  const future = back < 0
  const day = useDay(shown)
  const game = useGame(today)
  const planned = usePlans(shown, 1)?.[0]?.plans
  const tomorrow = usePlans(shiftDay(today, 1), 1)?.[0]?.plans
  const removeWorkout = useRemoveWorkout()
  const removeLift = useRemoveLift()
  const events = useEvents(today)
  const removeEvent = useRemoveEvent()
  const keyboardVisible = useKeyboardVisible()

  if (profile === undefined || profile === null) {
    return <Screen titled>{null}</Screen>
  }
  const unit = profile.energyUnit
  const loggedToday = game?.days.today ?? false
  // Onboarding's later questions start the day after signing up, once
  // something is logged, so the first look at Today stays about food.
  const later =
    loggedToday &&
    profile.onboardedAt !== undefined &&
    localDay(new Date(profile.onboardedAt)) < today
      ? laterQuestion(profile, today)
      : null
  // Late in a day with nothing logged, the screen leans towards tomorrow.
  const lookAhead =
    back === 0 &&
    game !== undefined &&
    game !== null &&
    !loggedToday &&
    isEvening(hour)
  const catchUp =
    back === 0 &&
    game !== undefined &&
    game !== null &&
    !loggedToday &&
    !isEvening(hour)
  const lastActive = game?.days.last ?? null
  const fibreShort =
    back === 0 &&
    tracking?.fibre === true &&
    hour >= FIBRE_NUDGE_HOUR &&
    day !== undefined &&
    day !== null &&
    day.fibreG !== null &&
    day.fibreG < FIBRE_AIM_G - FIBRE_NUDGE_GAP_G
  // The day's own target and range. A backend from before day targets
  // sends none, and the ring then counts towards the average.
  const energyTarget = day?.target ?? null
  // Meals planned for today and not eaten yet. Past days show none, since
  // a plan left open there was never eaten.
  const still = back === 0 ? openMeals(planned ?? []) : NO_MEALS
  // Plans for this day not done yet, shown under what is logged. A done
  // plan is already in the log above it.
  const open = future ? [] : (planned ?? []).filter((plan) => !plan.done)
  const mealsAhead = open.filter((plan) => plan.kind === 'meal')
  const trainingAhead = open.filter((plan) => plan.kind === 'workout')
  // A planned gym session has its own Log sets. A run or a class does
  // not, so a gym visit on that day still needs a way in.
  const gymPlanned = trainingAhead.some(
    (plan) => sessionLines(plan.details).length > 0,
  )

  const wins =
    day === undefined || day === null
      ? null
      : back === 0 && game !== undefined && game !== null
        ? game.today
        : dayWins({
            day: shown,
            energyKj: day.energyKj,
            proteinG: day.proteinG,
            entries: day.entries.length,
            workouts: day.workouts.length,
            minutes: day.minutes,
            weighed: day.weightKg !== null,
            ...(energyTarget === null
              ? {}
              : {
                  targetEnergyKj: energyTarget.energyKj,
                  energyMinKj: energyTarget.minKj,
                  energyMaxKj: energyTarget.maxKj,
                }),
            ...(profile.targetProteinG === undefined
              ? {}
              : { targetProteinG: profile.targetProteinG }),
          })

  return (
    <Screen
      titled
      scrollRef={scroll}
      // Back to today and to the top, where the coach answers and the
      // rings move.
      footer={
        <HomeComposer
          tomorrowFirst={lookAhead}
          catchUp={catchUp}
          fibreShort={fibreShort}
          onSend={() => {
            setBack(0)
            // The page starts under the header, so its top is that far
            // above zero.
            scroll.current?.scrollTo({ y: -headerHeight, animated: true })
          }}
        />
      }
    >
      <Stack.Screen
        options={{
          title:
            back === 0
              ? 'Today'
              : back === 1
                ? 'Yesterday'
                : back === -1
                  ? 'Tomorrow'
                  : dayLabel(shown),
          headerRight: dayArrows({
            keyboardVisible,
            back,
            setBack,
            color: theme.text,
          }),
        }}
      />
      {Math.abs(back) <= 1 && (
        <ThemedText themeColor="textSecondary" style={styles.date}>
          {longDay(shown)}
        </ThemedText>
      )}

      {back === 0 && (
        <CoachNote
          today={today}
          name={profile.name}
          hour={hour}
          logged={loggedToday}
          daysAway={lastActive === null ? null : daysBetween(lastActive, today)}
          sleepMinutes={day?.health?.sleepMinutes ?? null}
          {...(profile.sleep === undefined ? {} : { sleep: profile.sleep })}
        />
      )}

      {lookAhead && tomorrow !== undefined && (
        <TomorrowCard planned={tomorrow.length} onSee={() => setBack(-1)} />
      )}

      {back === 0 && <ActiveWorkout />}

      {back === 0 && profile.reminders === undefined && <ReminderPrompt />}

      {/* One offer at a time. */}
      {back === 0 &&
        profile.reminders !== undefined &&
        (later !== null ? (
          <LaterPrompt question={later} today={today} />
        ) : (
          <HealthPrompt today={today} />
        ))}

      {future && planned !== undefined && (
        <PlannedTotals plans={planned} unit={unit} />
      )}

      {day !== undefined && day !== null && !future && (
        <>
          <Card style={styles.gauges}>
            <TargetBar
              label="Energy"
              planned={inUnit(still.energyKj, unit)}
              plannedAs={planName(still.titles)}
              eaten={inUnit(day.energyKj, unit)}
              target={
                energyTarget !== null
                  ? inUnit(energyTarget.energyKj, unit)
                  : profile.targetEnergyKj === undefined
                    ? undefined
                    : inUnit(profile.targetEnergyKj, unit)
              }
              range={
                energyTarget === null
                  ? undefined
                  : {
                      min: inUnit(energyTarget.minKj, unit),
                      max: inUnit(energyTarget.maxKj, unit),
                    }
              }
              unit={unit}
              color="energy"
            />
            <TargetBar
              label="Protein"
              goal="floor"
              planned={still.proteinG}
              plannedAs={planName(still.titles)}
              eaten={day.proteinG}
              target={profile.targetProteinG}
              unit="g"
              color="protein"
            />
            {tracking !== undefined && (
              <Extras
                tracking={tracking}
                day={day}
                today={back === 0 ? today : null}
              />
            )}
          </Card>
          {energyTarget !== null &&
            // Why today's energy target differs from yesterday's, said once
            // under both rings instead of squeezed under one. A day with no
            // training is not called a rest day: the person may still be
            // going to train, so today and the days ahead say how to count
            // it, and a past day says nothing.
            ((energyTarget.creditKj ?? 0) > 0 || back <= 0) && (
              <ThemedText
                type="small"
                themeColor="textSecondary"
                style={styles.dayKind}
              >
                {(energyTarget.creditKj ?? 0) > 0
                  ? `${LOAD_TEXT[energyTarget.load]}: ${Math.round(inUnit(energyTarget.creditKj ?? 0, unit))} ${unit} added to ${back === 0 ? "today's" : 'the'} target`
                  : `Training you plan or log adds to ${back === 0 ? "today's" : 'the'} target`}
              </ThemedText>
            )}

          {day.health !== null && (
            <HealthTiles
              health={day.health}
              unit={unit}
              lastNight={back === 0}
            />
          )}

          <View style={styles.section}>
            <ThemedText type="heading" accessibilityRole="header">
              Food
            </ThemedText>
            {day.entries.length === 0 && mealsAhead.length > 0 ? null : day
                .entries.length === 0 ? (
              <ThemedText themeColor="textSecondary">
                {lookAhead
                  ? 'Anything you ate today can still go in. Tell the coach below.'
                  : back === 0
                    ? 'Nothing logged yet today. Tell the coach below what you ate.'
                    : 'Nothing was logged for this day.'}
              </ThemedText>
            ) : (
              <LogList
                rows={day.entries.map((entry) => ({
                  key: entry._id,
                  icon: 'meal' as const,
                  emoji: foodEmoji(entry.description),
                  hue: theme.energy,
                  title: entry.description,
                  figure: formatEnergy(entry.energyKj, unit),
                  detail: `${entry.time === undefined ? '' : `${clockLabel(entry.time)}, `}${foodGrams(entry.proteinG, entry.source)} protein${entry.source === 'estimate' ? ', estimated' : ', from the label'}`,
                  hint: 'Opens this food to change or remove it',
                  onPress: () =>
                    router.push({
                      pathname: '/entry',
                      params: { id: entry._id, day: entry.day },
                    }),
                }))}
              />
            )}
            {mealsAhead.length > 0 && (
              <PlannedGroup
                title="Planned meals"
                plans={mealsAhead}
                unit={unit}
                today={today}
              />
            )}
          </View>

          {(day.workouts.length > 0 ||
            day.lifts.length > 0 ||
            day.weightKg !== null ||
            trainingAhead.length > 0 ||
            back === 0) && (
            <View style={styles.section}>
              <ThemedText type="heading" accessibilityRole="header">
                {day.weightKg === null ? 'Training' : 'Training and weight'}
              </ThemedText>
              {(day.workouts.length > 0 ||
                day.lifts.length > 0 ||
                day.weightKg !== null) && (
                <LogList
                  rows={[
                    ...day.workouts.map((workout) => ({
                      key: workout._id,
                      icon: 'dumbbell' as const,
                      hue: theme.training,
                      title: workout.description,
                      ...(workout.minutes > 0
                        ? { figure: `${Math.round(workout.minutes)} min` }
                        : {}),
                      detail: workoutDetail(workout, unit),
                      // A watch measured its own, so there is nothing to
                      // correct.
                      ...(workout.fromHealth === true
                        ? {
                            hint: 'Removes this workout after asking',
                            onPress: () =>
                              confirmRemove(workout.description, () =>
                                removeWorkout({ workoutId: workout._id }),
                              ),
                          }
                        : {
                            hint: 'Opens this workout to change or remove it',
                            onPress: () =>
                              router.push({
                                pathname: '/workout',
                                params: { id: workout._id, day: workout.day },
                              }),
                          }),
                    })),
                    ...day.lifts.map((lift) => ({
                      key: lift._id,
                      icon: 'dumbbell' as const,
                      hue: theme.training,
                      title: lift.exercise,
                      detail: liftText(lift, unitOf(profile)),
                      hint: 'Shows the exercise, or removes it',
                      onPress: () =>
                        Alert.alert(
                          lift.exercise,
                          liftText(lift, unitOf(profile)),
                          [
                            {
                              text: 'How to do it, and your sets',
                              onPress: () =>
                                router.push({
                                  pathname: '/exercise',
                                  params: { name: lift.exercise },
                                }),
                            },
                            {
                              text: 'Remove',
                              style: 'destructive',
                              onPress: () =>
                                void removeLift({ liftId: lift._id }),
                            },
                            { text: 'Cancel', style: 'cancel' },
                          ],
                        ),
                    })),
                    ...(day.weightKg === null
                      ? []
                      : [
                          {
                            key: 'weight',
                            icon: 'scale' as const,
                            hue: theme.weighed,
                            title: 'Weighed in',
                            figure: bodyWeightText(
                              day.weightKg,
                              unitOf(profile),
                            ),
                            detail: '',
                          },
                        ]),
                  ]}
                />
              )}
              {trainingAhead.length > 0 && (
                <PlannedGroup
                  title="Planned training"
                  plans={trainingAhead}
                  unit={unit}
                  today={today}
                />
              )}
              {back === 0 && !gymPlanned && (
                <Button
                  kind="quiet"
                  label="Log a gym session"
                  accessibilityHint="Add exercises and tick off sets as you go"
                  onPress={() => router.push('/gym')}
                />
              )}
            </View>
          )}
        </>
      )}

      {back === 0 && events !== undefined && events.length > 0 && (
        <View style={styles.section}>
          <ThemedText type="heading" accessibilityRole="header">
            Coming up
          </ThemedText>
          <LogList
            rows={events.map((event) => ({
              key: event._id,
              icon: 'flag' as const,
              hue: theme.planned,
              title: event.title,
              detail: [
                `${dayLabel(event.day)}, ${countdown(today, event.day)}`,
                ...(event.details === '' ? [] : [event.details]),
              ].join(' · '),
              hint: 'Removes this event after asking',
              onPress: () =>
                confirmRemove(event.title, () =>
                  removeEvent({ eventId: event._id }),
                ),
            }))}
          />
        </View>
      )}

      {planned !== undefined &&
        // A plan for today or a past day sits in the Food and Training
        // sections. This section is for a later day, or for the offer to
        // plan when nothing is planned today.
        (future || (back === 0 && planned.length === 0)) &&
        // The Tomorrow card stands in for an empty plan late in the day.
        !(lookAhead && planned.length === 0) && (
          <View style={styles.section}>
            <ThemedText type="heading" accessibilityRole="header">
              Plan
            </ThemedText>
            {planned.length === 0 ? (
              <>
                <ThemedText themeColor="textSecondary">
                  Nothing planned for {back === 0 ? 'today' : 'this day'}. The
                  coach can plan your training or your meals with you.
                </ThemedText>
                <View style={styles.asks}>
                  {PLAN_ASKS.map((ask) => (
                    <Pressable
                      key={ask}
                      accessibilityRole="button"
                      onPress={() =>
                        router.navigate({ pathname: '/coach', params: { ask } })
                      }
                      style={[
                        styles.ask,
                        { backgroundColor: theme.backgroundElement },
                      ]}
                    >
                      <ThemedText type="label">{ask}</ThemedText>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : (
              <PlanList
                plans={planned}
                unit={unit}
                today={today}
                future={future}
              />
            )}
          </View>
        )}

      {wins !== null &&
        !future &&
        // An empty row is something to fill in the morning, and a telling
        // off once the day is over, so it only shows then with a win in it.
        (WIN_KEYS.some((key) => wins[key]) || (back === 0 && !lookAhead)) && (
          <WinsCard wins={wins} live={back === 0} />
        )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  // Tucked up under the large title, as its second line.
  date: { marginTop: -Spacing.one },
  arrows: { flexDirection: 'row' },
  arrow: {
    width: 40,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimmed: { opacity: 0.35 },
  gauges: { gap: Spacing.four, paddingVertical: Spacing.four },
  water: { gap: Spacing.two },
  waterButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.two,
  },
  waterButton: {
    minHeight: 36,
    minWidth: 44,
    borderRadius: 18,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addGlass: { flexDirection: 'row', gap: Spacing.one },
  pressed: { opacity: 0.6 },
  extras: {
    gap: Spacing.three,
    paddingTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  dayKind: { textAlign: 'center', marginTop: -Spacing.one },
  section: { gap: Spacing.two },
  planned: { gap: Spacing.two, marginTop: Spacing.two },
  prompt: { gap: Spacing.two },
  promptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  sendError: { paddingHorizontal: Spacing.three },
  asks: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  ask: {
    minHeight: 44,
    borderRadius: 22,
    paddingHorizontal: Spacing.three,
    justifyContent: 'center',
  },
})
