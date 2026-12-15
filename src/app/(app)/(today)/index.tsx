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
import { Icon, type IconName } from '@/components/icon'
import { MAX_WAITING, waitingBehind } from '@/convex/lib/chat'
import { CoachNote } from '@/components/coach-note'
import { Composer, type Starter } from '@/components/composer'
import { LogList } from '@/components/log-list'
import { NutrientTiles } from '@/components/nutrient-tiles'
import { PlanList, type PlanItem } from '@/components/plan-list'
import { openMeals } from '@/lib/meals'
import { HealthPrompt } from '@/components/health-prompt'
import { HideKeyboard } from '@/components/hide-keyboard'
import { LifestylePrompt } from '@/components/lifestyle-prompt'
import { offersLifestyle } from '@/convex/lib/person'
import { HealthTiles } from '@/components/health-tiles'
import { explainBlocked } from '@/components/reminders-card'
import { Ring } from '@/components/ring'
import { Screen } from '@/components/screen'
import { ThemedText } from '@/components/themed-text'
import { WinsCard } from '@/components/wins'
import { Spacing, type ThemeColor } from '@/constants/theme'
import { daysBetween, shiftDay } from '@/convex/lib/day'
import { countdown } from '@/convex/lib/event'
import { LOAD_TEXT } from '@/convex/lib/dayTarget'
import { dayWins } from '@/convex/lib/game'
import { isEvening } from '@/convex/lib/greeting'
import { liftText } from '@/convex/lib/coach'
import { bodyWeightText, unitOf } from '@/convex/lib/weight'
import { formatEnergy, kjToKcal, type EnergyUnit } from '@/convex/lib/energy'
import { useMessages, useSendMessage, type Photo } from '@/hooks/use-coach'
import { useDay } from '@/hooks/use-day'
import { useEvents, useRemoveEvent } from '@/hooks/use-events'
import { useGame } from '@/hooks/use-game'
import { useKeyboardVisible } from '@/hooks/use-keyboard-visible'
import {
  useRemoveEntry,
  useRemoveLift,
  useRemoveWorkout,
} from '@/hooks/use-log'
import { usePlans } from '@/hooks/use-plans'
import { useProfile } from '@/hooks/use-profile'
import {
  allowNotifications,
  DEFAULT_REMINDERS,
  NO_REMINDERS,
  useSetReminders,
} from '@/hooks/use-reminders'
import { useTheme } from '@/hooks/use-theme'
import { useHour, useToday } from '@/hooks/use-today'
import { dayLabel, longDay } from '@/lib/format'
import { foodEmoji } from '@/lib/food-icon'
import { problemText } from '@/lib/problem'

type GaugeProps = {
  label: string
  icon: IconName
  eaten: number
  target: number | undefined
  unit: string
  color: ThemeColor
  // What the meals still planned for the day add. Said in words under the
  // ring, never drawn on it, so the ring only ever shows food eaten.
  planned?: number | undefined
  // The span around the target that counts as on target, when there is one.
  range?: { min: number; max: number } | undefined
}

/**
 * A ring showing how much of a daily target is eaten. The large figure is
 * eaten out of the target. Meals still planned are only ever words under
 * it: drawn on the ring they read as food already eaten. With a range, a
 * day inside it reads as on target, and "over" counts from the top of it.
 */
function Gauge({
  label,
  icon,
  eaten,
  target,
  unit,
  color,
  planned = 0,
  range,
}: GaugeProps) {
  const theme = useTheme()
  const ate = Math.round(eaten)
  const ahead = Math.round(planned)
  // The quiet line adds only what the figure cannot: being on target or
  // over, and where the day ends if the plan is eaten too.
  const status = standing(eaten, target, range)
  const withIt = ahead > 0 ? standing(eaten + planned, target, range) : ''
  return (
    <View
      style={styles.gauge}
      accessible
      accessibilityLabel={[
        `${label}: ${ate}${target === undefined ? '' : ` of ${Math.round(target)}`} ${unit} eaten`,
        ...(status === '' ? [] : [status]),
        ...(ahead > 0 ? [`${ahead} more planned`] : []),
        ...(withIt === '' ? [] : [`with it, ${withIt}`]),
      ].join(', ')}
    >
      <Ring
        size={132}
        stroke={14}
        progress={target === undefined ? 0 : eaten / target}
        color={theme[color]}
      >
        <View
          style={[
            styles.medallion,
            {
              backgroundColor: theme.raised,
              borderColor: theme.separator,
            },
          ]}
        >
          <Icon name={icon} color={theme[color]} size={36} />
        </View>
      </Ring>
      <ThemedText type="label" style={styles.centred}>
        {label}
      </ThemedText>
      <ThemedText style={styles.centred} maxFontSizeMultiplier={1.6}>
        <ThemedText type="figure" style={{ color: theme[color] }}>
          {ate}
        </ThemedText>
        <ThemedText type="label" themeColor="textSecondary">
          {target === undefined
            ? ` ${unit}`
            : ` / ${Math.round(target)} ${unit}`}
        </ThemedText>
      </ThemedText>
      {ahead > 0 ? (
        <View style={styles.quiet}>
          <View style={[styles.plan, { borderColor: theme.separator }]}>
            <ThemedText type="small" themeColor="textSecondary" numeric>
              {`+ ${ahead} planned`}
            </ThemedText>
          </View>
          {withIt !== '' && (
            <ThemedText
              type="small"
              themeColor="textSecondary"
              style={styles.centred}
            >
              {`With it: ${withIt}`}
            </ThemedText>
          )}
        </View>
      ) : (
        // Under the target, the figure already says how much is left.
        status !== '' &&
        !status.endsWith('left') && (
          <ThemedText
            type="small"
            themeColor="textSecondary"
            style={styles.centred}
          >
            {status.charAt(0).toUpperCase() + status.slice(1)}
          </ThemedText>
        )
      )}
    </View>
  )
}

/**
 * Where an amount leaves the day against its target: "on target", "N
 * over", or "N left". Empty with no target.
 */
function standing(
  amount: number,
  target: number | undefined,
  range: { min: number; max: number } | undefined,
): string {
  if (target === undefined) {
    return ''
  }
  const top = range?.max ?? target
  if (range !== undefined && amount >= range.min && amount <= range.max) {
    return 'on target'
  }
  if (amount > top) {
    return `${Math.round(amount - top)} over`
  }
  return `${Math.round(target - amount)} left`
}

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

const STARTERS: Starter[] = [
  { label: 'I just ate…', text: 'I just ate ' },
  { label: "I'm about to eat…", text: "I'm about to eat " },
  { label: 'I trained…', text: 'I trained: ' },
  { label: 'Plan a meal…', text: 'Help me plan ' },
]

/**
 * The box for telling the coach something without leaving the dashboard.
 * The reply shows in the coach's note at the top, and the numbers follow.
 */
function HomeComposer({
  onSend,
  tomorrowFirst,
  catchUp,
}: {
  onSend: () => void
  // Late in a day with nothing logged, planning tomorrow is offered first.
  tomorrowFirst: boolean
  // Earlier in a day with nothing logged, catching up on it is.
  catchUp: boolean
}) {
  const messages = useMessages()
  const sendMessage = useSendMessage()
  const keyboardVisible = useKeyboardVisible()
  const [error, setError] = useState<string | null>(null)
  const send = async (text: string, photo: Photo | null) => {
    setError(null)
    // Out of the way at once, so the reply and the rings are in view.
    Keyboard.dismiss()
    onSend()
    try {
      await sendMessage(text, photo)
    } catch (caught) {
      setError(
        problemText(
          caught,
          'That did not send. Check your connection and try again.',
        ),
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
              : STARTERS
        }
        placeholder="Tell the coach"
        onSend={send}
      />
    </>
  )
}

const NO_MEALS = { energyKj: 0, proteinG: 0 }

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

function inUnit(kj: number, unit: EnergyUnit): number {
  return unit === 'kJ' ? kj : kjToKcal(kj)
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

export default function TodayScreen() {
  const theme = useTheme()
  const router = useRouter()
  const profile = useProfile()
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
  const removeEntry = useRemoveEntry()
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
          headerRight: () =>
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
                  <Icon name="back" color={theme.text} size={22} />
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
                  <Icon name="forward" color={theme.text} size={22} />
                </Pressable>
              </View>
            ),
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

      {back === 0 && profile.reminders === undefined && <ReminderPrompt />}

      {/* One offer at a time. */}
      {back === 0 &&
        profile.reminders !== undefined &&
        (offersLifestyle(profile) ? (
          <LifestylePrompt />
        ) : (
          <HealthPrompt today={today} />
        ))}

      {future && planned !== undefined && (
        <PlannedTotals plans={planned} unit={unit} />
      )}

      {day !== undefined && day !== null && !future && (
        <>
          <Card style={styles.gauges}>
            <Gauge
              label="Energy"
              icon="flame"
              planned={inUnit(still.energyKj, unit)}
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
            <Gauge
              label="Protein"
              icon="protein"
              planned={still.proteinG}
              eaten={day.proteinG}
              target={profile.targetProteinG}
              unit="g"
              color="protein"
            />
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
                  detail: `${Math.round(entry.proteinG)} g protein${entry.source === 'estimate' ? ', estimated' : ', from the label'}`,
                  hint: 'Removes this food after asking',
                  onPress: () =>
                    confirmRemove(entry.description, () =>
                      removeEntry({ entryId: entry._id }),
                    ),
                }))}
              />
            )}
            {day.satFatG !== null && day.fibreG !== null && (
              <NutrientTiles satFatG={day.satFatG} fibreG={day.fibreG} />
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
            trainingAhead.length > 0) && (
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
                      hint: 'Removes this workout after asking',
                      onPress: () =>
                        confirmRemove(workout.description, () =>
                          removeWorkout({ workoutId: workout._id }),
                        ),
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

      {wins !== null && !future && <WinsCard wins={wins} live={back === 0} />}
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
  gauges: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: Spacing.four,
  },
  // Equal halves, so a long caption wraps inside its own column.
  gauge: { alignItems: 'center', gap: Spacing.one, flex: 1 },
  centred: { textAlign: 'center' },
  quiet: { alignItems: 'center', gap: Spacing.one },
  plan: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: Spacing.two,
    paddingVertical: 1,
  },
  dayKind: { textAlign: 'center', marginTop: -Spacing.one },
  // The centre of the ring, a raised disc holding the icon.
  medallion: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
