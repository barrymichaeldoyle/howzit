import * as Haptics from 'expo-haptics'
import * as Notifications from 'expo-notifications'
import { router, useLocalSearchParams } from 'expo-router'
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ComponentRef,
} from 'react'
import {
  Alert,
  AppState,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button } from '@/components/button'
import { editExerciseNote } from '@/components/exercise-note'
import { Icon } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import type { Id } from '@/convex/_generated/dataModel'
import { EXERCISES, exerciseFor } from '@/convex/lib/exercises'
import { liftWeight, toKg, type WeightUnit } from '@/convex/lib/weight'
import { useKeyboardVisible } from '@/hooks/use-keyboard-visible'
import { useWatchRecords } from '@/hooks/use-health'
import { useRemoveWorkout } from '@/hooks/use-log'
import {
  useFinishFree,
  useFinishSession,
  useExerciseNotes,
  useSetExerciseNote,
  useLiftHistory,
  useLogCardio,
  useLogSets,
  useTickCardio,
} from '@/hooks/use-lifts'
import { useCurrentGym } from '@/hooks/use-gyms'
import { usePlan } from '@/hooks/use-plans'
import { useWeightUnit } from '@/hooks/use-profile'
import { useTheme } from '@/hooks/use-theme'
import { useToday } from '@/hooks/use-today'
import {
  addedItem,
  anyDone,
  clock,
  itemKey,
  progress,
  restFor,
  savedLift,
  typedNumber,
  withoutLastSet,
  withoutSet,
  withReps,
  withSet,
  withWeight,
  workoutItems,
  newBest,
  type Best,
  nextUp,
  sessionMinutes,
  startFor,
  tickedAt,
  followServer,
  liftSignature,
  todaySignatures,
  type CardioItem,
  type GymItem,
  type SetsItem,
} from '@/convex/lib/gym'
import { problemText } from '@/lib/problem'
import { exerciseKey, setsText } from '@/convex/lib/strength'
import {
  changeDraft,
  draftKey,
  dropDraft,
  patchDraft,
  useDrafts,
  type Draft,
} from '@/lib/workout-draft'

const REST_STEP = 15

/**
 * Logging a workout as it happens: each exercise's sets to tick off, each
 * with its own weight and reps, and a rest timer between them. Every tick
 * is saved at once, so the screen can be left to look something up or ask
 * the coach and picked up again. With a plan it starts from the plan;
 * without, exercises are added as they come.
 */
export default function GymScreen() {
  const theme = useTheme()
  const unit = useWeightUnit()
  const insets = useSafeAreaInsets()
  const today = useToday()
  const params = useLocalSearchParams<{ planId?: string }>()
  const planId =
    params.planId === undefined || params.planId === ''
      ? null
      : (params.planId as Id<'plans'>)
  const plan = usePlan(planId)
  const history = useLiftHistory()
  // A planned weight the gym lacks starts at the nearest it has.
  const gym = useCurrentGym()
  const logSets = useLogSets()
  const tickCardio = useTickCardio()
  const logCardio = useLogCardio()
  const removeWorkout = useRemoveWorkout()
  const finishPlanned = useFinishSession()
  const finishFree = useFinishFree()
  // Their watch times the session, so the screen does not.
  const watched = useWatchRecords()
  const key = draftKey(planId, today)
  const kept = useDrafts().get(key)
  const [now, setNow] = useState(() => Date.now())
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const reminder = useRef<string | null>(null)
  const typing = useKeyboardVisible()
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null)

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  const loaded = history !== undefined && (planId === null || plan != null)
  // Until something changes, the workout follows the server, so a set told
  // to the coach meanwhile shows up here.
  const draft: Draft | null =
    kept ??
    (loaded
      ? {
          planId,
          day: today,
          items: workoutItems({
            details: plan?.details ?? '',
            cardioDone: plan?.cardioDone ?? [],
            lifts: history,
            today,
            ...(plan == null ? {} : { since: plan.startedAt ?? now }),
            gym,
          }),
          rest: null,
          startedAt: plan?.startedAt ?? null,
          cardioWorkouts: {},
          seen: todaySignatures(history, today),
        }
      : null)

  // Sets told to the coach while this was open come in, here or when
  // coming back to it.
  useEffect(() => {
    if (history === undefined) {
      return
    }
    patchDraft(key, (current) => {
      const next = followServer(current, history, today)
      return next === null ? current : { ...current, ...next }
    })
  }, [history, key, today])

  const rest = draft?.rest ?? null
  useEffect(() => {
    if (rest === null) {
      return
    }
    const timer = setTimeout(
      () => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
        patchDraft(key, (current) => ({ ...current, rest: null }))
      },
      Math.max(0, rest.endsAt - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [rest, key])

  // Worked out again as sets change, so it never names an exercise that
  // was finished meanwhile, here or through the coach.
  const upNext =
    rest === null || draft === null
      ? undefined
      : nextUp(
          draft.items,
          draft.items.findIndex((item) => item.name === rest.next),
        )

  const hold = draft?.hold ?? null
  const heldItem = hold === null ? undefined : draft?.items[hold.index]
  const heldSeconds =
    heldItem?.kind === 'sets'
      ? (heldItem.sets.find((set) => set.id === hold?.setId)?.reps ?? 0)
      : 0
  const holdEndsAt = hold === null ? 0 : hold.startedAt + heldSeconds * 1000
  // Time's up on a hold: it is ticked off like any set, which starts the
  // rest after it.
  const failed = (caught: unknown) =>
    setProblem(problemText(caught, 'That did not save. Check your connection.'))

  const save = (item: SetsItem) => {
    const lift = savedLift(item)
    const sentKey = itemKey(item.name)
    const signature = liftSignature(lift ?? undefined)
    patchDraft(key, (current) => ({
      ...current,
      sent: {
        ...current.sent,
        [sentKey]: [...(current.sent?.[sentKey] ?? []).slice(-4), signature],
      },
    }))
    logSets({
      today,
      exercise: item.name,
      sets:
        lift === null
          ? []
          : lift.reps.map((reps, index) => ({
              reps,
              weightKg: lift.setWeightsKg?.[index] ?? lift.weightKg,
            })),
      ...(item.timed ? { timed: true } : {}),
      ...(planId === null ? {} : { planId }),
    }).catch(failed)
  }
  const holdOver = useEffectEvent((over: NonNullable<typeof hold>) => {
    let held = null as SetsItem | null
    patchDraft(key, (current) => {
      const item = current.items[over.index]
      if (item?.kind !== 'sets') {
        return { ...current, hold: null }
      }
      const next: SetsItem = {
        ...item,
        sets: item.sets.map((one) =>
          one.id === over.setId ? { ...one, done: true } : one,
        ),
      }
      held = next
      const items = current.items.map((one, at) =>
        at === over.index ? next : one,
      )
      const after = nextUp(items, over.index)
      return {
        ...current,
        hold: null,
        items,
        startedAt: current.startedAt ?? startFor(next, Date.now()),
        lastAt: tickedAt(current.lastAt, Date.now()),
        ticked: current.ticked?.includes(itemKey(next.name))
          ? current.ticked
          : [...(current.ticked ?? []), itemKey(next.name)],
        rest:
          after === undefined
            ? null
            : { endsAt: Date.now() + restFor(next) * 1000, next: after },
      }
    })
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    if (held !== null) {
      save(held)
    }
  })
  useEffect(() => {
    if (hold === null) {
      return
    }
    const timer = setTimeout(
      () => holdOver(hold),
      Math.max(0, holdEndsAt - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [hold, holdEndsAt])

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
              content: {
                title: 'Rest over',
                body:
                  upNext === undefined ? 'Time to finish' : `Next: ${upNext}`,
              },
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
  }, [rest, upNext])

  function setDraft(change: (current: Draft) => Draft) {
    if (draft !== null) {
      changeDraft(key, draft, change)
    }
  }

  if (planId !== null && plan === null) {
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
  if (draft === null) {
    return <View style={[styles.fill, { backgroundColor: theme.background }]} />
  }

  const items = draft.items
  const startedAt = draft.startedAt
  const minutes = sessionMinutes(startedAt, draft.lastAt, now)
  const counts = progress([...items])
  // Blank, not a stand-in name, while a plan's own is still loading.
  const title = plan?.title ?? (planId === null ? 'Gym session' : '')

  // Changes one item from the store's latest copy, never this render's,
  // so a tick and a weight typed just before it both land. Gives back
  // the item as it now is.
  const update = (
    index: number,
    change: (item: GymItem) => GymItem,
    started = false,
  ): GymItem | undefined => {
    setProblem(null)
    let changed: GymItem | undefined
    setDraft((current) => ({
      ...current,
      items: current.items.map((one, at) => {
        if (at !== index) {
          return one
        }
        changed = change(one)
        return changed
      }),
      startedAt:
        started && current.startedAt === null && changed !== undefined
          ? startFor(changed, Date.now())
          : current.startedAt,
      ...(started ? { lastAt: tickedAt(current.lastAt, Date.now()) } : {}),
    }))
    return changed
  }

  const updateSets = (
    index: number,
    change: (item: SetsItem) => SetsItem,
    started = false,
  ): SetsItem | null => {
    const next = update(
      index,
      (item) => (item.kind === 'sets' ? change(item) : item),
      started,
    )
    return next?.kind === 'sets' ? next : null
  }

  // Saves the exercise when the set changed was already done, so the log
  // matches what the screen shows.
  const edit = (
    index: number,
    setId: number,
    change: (item: SetsItem) => SetsItem,
  ) => {
    const next = updateSets(index, change)
    if (next?.sets.find((set) => set.id === setId)?.done === true) {
      save(next)
    }
  }

  const tick = (index: number, setId: number) => {
    Keyboard.dismiss()
    let ticked = false
    const next = updateSets(
      index,
      (item) => {
        ticked = item.sets.find((one) => one.id === setId)?.done === false
        return {
          ...item,
          sets: item.sets.map((one) =>
            one.id === setId ? { ...one, done: !one.done } : one,
          ),
        }
      },
      true,
    )
    if (next === null) {
      return
    }
    save(next)
    if (!ticked) {
      // Taking a tick back is a correction, so the rest it started goes.
      // A free session nothing is left ticked in has not started yet.
      setDraft((current) => {
        const list = current.items.map((one, at) => (at === index ? next : one))
        const stillTicked = list.some(
          (one) =>
            current.ticked?.includes(itemKey(one.name)) === true &&
            (one.kind === 'sets' ? one.sets.some((set) => set.done) : one.done),
        )
        return current.planId === null && !stillTicked
          ? { ...current, rest: null, startedAt: null, ticked: [] }
          : { ...current, rest: null }
      })
      return
    }
    setDraft((current) =>
      current.ticked?.includes(itemKey(next.name)) === true
        ? current
        : {
            ...current,
            ticked: [...(current.ticked ?? []), itemKey(next.name)],
          },
    )
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
    const after = nextUp(
      items.map((one, at) => (at === index ? next : one)),
      index,
    )
    if (after !== undefined) {
      setDraft((current) => ({
        ...current,
        rest: { endsAt: Date.now() + restFor(next) * 1000, next: after },
      }))
    }
  }

  const tickPart = async (index: number) => {
    const item = items[index]
    if (item?.kind !== 'cardio') {
      return
    }
    Keyboard.dismiss()
    const done = !item.done
    update(index, (one) => ({ ...one, done }), done)
    if (done) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
    }
    try {
      if (planId !== null) {
        await tickCardio({
          today,
          planId,
          name: item.name,
          minutes: item.minutes,
          done,
        })
        return
      }
      const logged = draft.cardioWorkouts[itemKey(item.name)]
      if (done) {
        const id = await logCardio({
          today,
          name: item.name,
          minutes: item.minutes,
        })
        setDraft((current) => ({
          ...current,
          cardioWorkouts: {
            ...current.cardioWorkouts,
            [itemKey(item.name)]: id,
          },
        }))
      } else if (logged !== undefined) {
        await removeWorkout({ workoutId: logged as Id<'workouts'> })
      }
    } catch (caught) {
      update(index, (one) => ({ ...one, done: !done }))
      failed(caught)
    }
  }

  const startHold = (index: number, setId: number) => {
    const item = items[index]
    const set =
      item?.kind === 'sets'
        ? item.sets.find((one) => one.id === setId)
        : undefined
    if (item === undefined || set === undefined) {
      return
    }
    Keyboard.dismiss()
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    setDraft((current) => ({
      ...current,
      rest: null,
      hold: {
        index,
        setId,
        startedAt: Date.now(),
        name: item.name,
      },
    }))
  }

  // Takes an exercise off the screen. Only offered while nothing in it is
  // done, so nothing saved goes with it.
  const remove = (index: number) => {
    setDraft((current) => ({
      ...current,
      items: current.items.filter((_, at) => at !== index),
      hold: null,
    }))
  }

  const add = (name: string) => {
    setDraft((current) => ({
      ...current,
      items: [...current.items, addedItem(name, history ?? [], today)],
    }))
  }

  const finished = () => {
    dropDraft(key)
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    router.back()
  }

  const finish = async () => {
    setSaving(true)
    try {
      if (planId === null) {
        await finishFree({
          today,
          minutes,
          exercises: items
            .filter(
              (item) =>
                item.kind === 'sets' &&
                anyDone([item]) &&
                draft.ticked?.includes(itemKey(item.name)) === true,
            )
            .map((item) => item.name),
        })
      } else {
        await finishPlanned({ today, planId, minutes })
      }
      finished()
    } catch (caught) {
      setSaving(false)
      Alert.alert('Not finished', problemText(caught, 'Try again in a moment.'))
    }
  }

  // A session with no plan only counts once something was ticked in it,
  // so sets already in today's log do not become a second workout.
  const underway = planId !== null || startedAt !== null
  // Finish only stands out once there is something to finish.
  const finishable = underway && counts.done > 0

  const confirmFinish = () => {
    Keyboard.dismiss()
    if (counts.done === 0 || !underway) {
      Alert.alert(
        counts.done === 0 ? 'Nothing ticked off yet' : 'Nothing new to finish',
        counts.done === 0
          ? 'Tick each set as you finish it. It is saved straight away.'
          : 'These sets are already in today’s log. Tick a new set to start a session.',
      )
      return
    }
    const sets = items.reduce(
      (sum, item) =>
        sum +
        (item.kind === 'sets' ? item.sets.filter((set) => set.done).length : 0),
      0,
    )
    const spent = Math.max(1, Math.round(minutes))
    const spentText = `${spent} ${spent === 1 ? 'minute' : 'minutes'}`
    const tickedText = `${sets} ${sets === 1 ? 'set' : 'sets'}`
    Alert.alert(
      'Finish the session?',
      watched
        ? // The watch may not have been worn, so this says what is logged
          // now and what changes if it was.
          `${planId === null ? `It goes into your log as ${spentText} of training for now.` : `${title} is ticked off as ${spentText} of training for now, with the ${tickedText} you ticked.`} If your watch recorded the session, its time and energy take over when it syncs.`
        : planId === null
          ? `It goes into your log as ${spentText} of training.`
          : `${title} is ticked off as ${spentText} of training, with the ${tickedText} you ticked.`,
      [
        { text: 'Finish', onPress: () => void finish() },
        { text: 'Keep going', style: 'cancel' },
      ],
    )
  }

  return (
    <View style={[styles.fill, { backgroundColor: theme.background }]}>
      <View style={[styles.bar, { paddingTop: insets.top + Spacing.two }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          accessibilityHint="Your sets are saved. Come back from Today or the chat."
          hitSlop={12}
          onPress={() => {
            Keyboard.dismiss()
            router.back()
          }}
          style={[styles.round, { backgroundColor: theme.raised }]}
        >
          <Icon name="close" color={theme.text} size={18} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ask the coach"
          accessibilityHint="Opens the chat. Your sets are saved."
          hitSlop={12}
          onPress={toCoach}
          style={[styles.round, { backgroundColor: theme.raised }]}
        >
          <Icon name="chat" color={theme.text} size={18} />
        </Pressable>
        <View style={styles.clock}>
          {startedAt !== null && !watched && (
            // One line however large the text: a wrapped clock reads as
            // two numbers.
            <ThemedText
              type="figure"
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1.5}
              accessibilityLabel={`${Math.floor(minutes)} ${Math.floor(minutes) === 1 ? 'minute' : 'minutes'} in`}
            >
              {clock(minutes * 60)}
            </ThemedText>
          )}
        </View>
        {typing ? (
          // The number pad has no key to put it away, so the header has.
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Hide keyboard"
            onPress={() => Keyboard.dismiss()}
            style={[styles.finish, { backgroundColor: theme.raised }]}
          >
            <ThemedText type="label">Done</ThemedText>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            disabled={saving}
            onPress={confirmFinish}
            style={[
              styles.finish,
              { backgroundColor: finishable ? theme.accent : theme.raised },
            ]}
          >
            <ThemedText
              type="label"
              themeColor={finishable ? 'onAccent' : 'textSecondary'}
            >
              Finish
            </ThemedText>
          </Pressable>
        )}
      </View>

      <ScrollView
        ref={scroller}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[
          styles.page,
          {
            paddingBottom:
              insets.bottom +
              (rest === null && hold === null ? Spacing.five : 140),
          },
        ]}
      >
        <View style={styles.words}>
          <ThemedText type="label" themeColor="training">
            {counts.total === 0
              ? 'Log as you go'
              : `${counts.done} of ${counts.total} done`}
          </ThemedText>
          <ThemedText type="title" accessibilityRole="header">
            {title}
          </ThemedText>
          {items.length === 0 && (
            <ThemedText themeColor="textSecondary">
              Add each exercise as you get to it. Every set you tick is saved
              straight away.
            </ThemedText>
          )}
        </View>

        {problem !== null && (
          <ThemedText themeColor="accent" accessibilityRole="alert">
            {problem}
          </ThemedText>
        )}

        {items.map((item, index) =>
          item.kind === 'cardio' ? (
            <CardioCard
              key={`${itemKey(item.name)}${String(index)}`}
              item={item}
              onMinutes={(value) => {
                update(index, (one) =>
                  one.kind === 'cardio' ? { ...one, minutes: value } : one,
                )
                // A done part of a plan keeps the plan's record right.
                if (item.done && planId !== null) {
                  tickCardio({
                    today,
                    planId,
                    name: item.name,
                    minutes: value,
                    done: true,
                  }).catch(failed)
                }
              }}
              onTick={() => void tickPart(index)}
              onRemove={() => remove(index)}
            />
          ) : (
            <SetsCard
              key={`${itemKey(item.name)}${String(index)}`}
              item={item}
              unit={unit}
              last={lastText(item.name, history ?? [], today, unit)}
              best={bestText(newBest(item, history ?? [], today), unit)}
              onWeight={(setId, kg) =>
                edit(index, setId, (one) => withWeight(one, setId, kg))
              }
              onReps={(setId, reps) =>
                edit(index, setId, (one) => withReps(one, setId, reps))
              }
              onTick={(setId) => tick(index, setId)}
              onMore={() => updateSets(index, withSet)}
              onFewer={() => updateSets(index, withoutLastSet)}
              onDropSet={(setId) => {
                const wasDone =
                  item.sets.find((one) => one.id === setId)?.done === true
                const next = updateSets(index, (one) => withoutSet(one, setId))
                // A done set was saved, so the saved lift loses it too.
                if (next !== null && wasDone) {
                  save(next)
                }
              }}
              onHold={(setId) => startHold(index, setId)}
              holding={
                hold !== null && hold.index === index ? hold.setId : null
              }
              onRemove={() => remove(index)}
            />
          ),
        )}

        {underway && counts.total > 0 && counts.done === counts.total && (
          <View style={styles.allDone}>
            <ThemedText type="label">Every set is ticked off.</ThemedText>
            <Button label="Finish the session" onPress={confirmFinish} />
          </View>
        )}

        <AddExercise
          known={knownNames(history ?? [])}
          taken={items.map((item) => itemKey(item.name))}
          onAdd={add}
          first={items.length === 0}
          onGrow={() =>
            // Once the list or new card has laid out, above the keyboard.
            setTimeout(
              () => scroller.current?.scrollToEnd({ animated: true }),
              80,
            )
          }
        />
        {items.some((item) => item.kind === 'sets' && item.sets.length > 1) && (
          // Said once for the screen rather than on every card.
          <ThemedText
            type="small"
            themeColor="textSecondary"
            style={styles.hint}
          >
            Hold a set's number to take that set off.
          </ThemedText>
        )}
      </ScrollView>

      {hold !== null && (
        <View
          accessibilityLiveRegion="polite"
          style={[
            styles.rest,
            {
              backgroundColor: theme.backgroundElement,
              borderColor: theme.training,
              paddingBottom: insets.bottom + Spacing.three,
            },
          ]}
        >
          <View style={styles.restWords}>
            <ThemedText type="small" themeColor="textSecondary">
              Hold, {hold.name}
            </ThemedText>
            <ThemedText type="figure" themeColor="training">
              {clock((holdEndsAt - now) / 1000)}
            </ThemedText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Stop the timer without ticking the set"
            onPress={() => setDraft((current) => ({ ...current, hold: null }))}
            style={[styles.pill, { backgroundColor: theme.raised }]}
          >
            <ThemedText type="label">Stop</ThemedText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Done, tick the set now"
            onPress={() => {
              setDraft((current) => ({ ...current, hold: null }))
              tick(hold.index, hold.setId)
            }}
            style={[styles.pill, { backgroundColor: theme.training }]}
          >
            <ThemedText type="label" style={{ color: theme.background }}>
              Done
            </ThemedText>
          </Pressable>
        </View>
      )}

      {rest !== null && hold === null && (
        <View
          accessibilityLiveRegion="polite"
          style={[
            styles.rest,
            {
              backgroundColor: theme.backgroundElement,
              borderColor: theme.separator,
              paddingBottom: insets.bottom + Spacing.three,
            },
          ]}
        >
          <View style={styles.restWords}>
            <ThemedText type="small" themeColor="textSecondary">
              {upNext === undefined ? 'Rest' : `Rest, then ${upNext}`}
            </ThemedText>
            <ThemedText type="figure" themeColor="training">
              {clock((rest.endsAt - now) / 1000)}
            </ThemedText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Rest 15 seconds longer"
            onPress={() =>
              setDraft((current) =>
                current.rest === null
                  ? current
                  : {
                      ...current,
                      rest: {
                        ...current.rest,
                        endsAt: current.rest.endsAt + REST_STEP * 1000,
                      },
                    },
              )
            }
            style={[styles.pill, { backgroundColor: theme.raised }]}
          >
            <ThemedText type="label">+15 s</ThemedText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setDraft((current) => ({ ...current, rest: null }))}
            style={[styles.pill, { backgroundColor: theme.raised }]}
          >
            <ThemedText type="label">Skip</ThemedText>
          </Pressable>
        </View>
      )}
    </View>
  )
}

/** Leaves for the chat. Everything done so far is already saved. */
function toCoach() {
  Keyboard.dismiss()
  router.back()
  router.navigate('/coach')
}

function askCoach(question: string) {
  Keyboard.dismiss()
  router.back()
  router.navigate({ pathname: '/coach', params: { ask: question } })
}

/** "Last time 12 kg, 12/12/10", from before today. Null when never done. */
function lastText(
  name: string,
  lifts: readonly {
    day: string
    exercise: string
    weightKg: number
    reps: number[]
    setWeightsKg?: number[]
    timed?: boolean
  }[],
  today: string,
  unit: WeightUnit,
): string | null {
  const found = lifts.find(
    (lift) => lift.day < today && itemKey(lift.exercise) === itemKey(name),
  )
  return found === undefined ? null : setsText(found, unit)
}

function bestText(best: Best | null, unit: WeightUnit): string | null {
  if (best === null) {
    return null
  }
  if (best.kind === 'kg') {
    return `${liftWeight(best.value, unit)} ${unit}`
  }
  return best.kind === 'seconds'
    ? `${best.value} s held`
    : `${best.value} ${best.value === 1 ? 'rep' : 'reps'}`
}

/** Exercise names to offer when adding: the person's own, then the library. */
function knownNames(lifts: readonly { exercise: string }[]): string[] {
  const seen = new Set<string>()
  const names: string[] = []
  for (const name of [
    ...lifts.map((lift) => lift.exercise),
    ...EXERCISES.map((exercise) => exercise.name),
  ]) {
    if (!seen.has(itemKey(name))) {
      seen.add(itemKey(name))
      names.push(name.trim())
    }
  }
  return names
}

type SetsCardProps = {
  item: SetsItem
  unit: WeightUnit
  last: string | null
  // What today beat from every session before, such as "14 kg".
  best: string | null
  onWeight: (setId: number, kg: number) => void
  onReps: (setId: number, reps: number) => void
  onTick: (setId: number) => void
  onMore: () => void
  onFewer: () => void
  // Takes out one set, after asking.
  onDropSet: (setId: number) => void
  onHold: (setId: number) => void
  // The set being timed, if one in this exercise is.
  holding: number | null
  onRemove: () => void
}

/** One exercise: its sets as rows of weight, reps and a tick. */
function SetsCard({
  item,
  unit,
  last,
  best,
  onWeight,
  onReps,
  onTick,
  onMore,
  onFewer,
  onDropSet,
  onHold,
  holding,
  onRemove,
}: SetsCardProps) {
  const theme = useTheme()
  const what = item.timed ? 'Seconds' : 'Reps'
  // A plank has no weight to write down, unless one was given.
  const weighted = !item.timed || item.sets.some((set) => set.weightKg > 0)
  const canDrop = item.sets.length > 1 && item.sets.at(-1)?.done === false
  const next = item.sets.find((set) => !set.done)
  const untouched = item.sets.every((set) => !set.done)
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <CardHead
        name={item.name}
        plan={item.plan}
        last={last}
        best={best}
        moved={
          item.plannedKg === undefined
            ? null
            : `The plan says ${liftWeight(item.plannedKg, unit)} ${unit}, which this gym doesn’t have, so it starts at the nearest.`
        }
      />

      <View
        style={styles.setRow}
        importantForAccessibility="no-hide-descendants"
      >
        <ThemedText
          type="small"
          themeColor="textSecondary"
          numberOfLines={1}
          adjustsFontSizeToFit
          style={styles.setNumber}
        >
          Set
        </ThemedText>
        {weighted && (
          <ThemedText
            type="small"
            themeColor="textSecondary"
            style={styles.cellHead}
          >
            {unit}
          </ThemedText>
        )}
        <ThemedText
          type="small"
          themeColor="textSecondary"
          style={styles.cellHead}
        >
          {what}
        </ThemedText>
        <View style={styles.tickSpace} />
      </View>

      {item.sets.map((set, index) => {
        const name = `Set ${String(index + 1)}`
        return (
          <View
            key={set.id}
            style={[
              styles.setRow,
              set.done && { backgroundColor: `${theme.training}1F` },
              holding === set.id && {
                borderWidth: 2,
                borderColor: theme.training,
              },
              styles.setRowBox,
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={name}
              accessibilityHint={
                item.sets.length > 1 ? 'Hold to remove this set' : undefined
              }
              disabled={item.sets.length === 1}
              onLongPress={() =>
                Alert.alert(`Remove ${name.toLowerCase()}?`, undefined, [
                  {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: () => onDropSet(set.id),
                  },
                  { text: 'Cancel', style: 'cancel' },
                ])
              }
              style={[styles.setNumber, styles.setNumberBox]}
            >
              <ThemedText type="label">{index + 1}</ThemedText>
            </Pressable>
            {weighted && (
              <NumberCell
                label={`${name} weight in ${unit === 'kg' ? 'kilograms' : 'pounds'}`}
                value={set.weightKg > 0 ? liftWeight(set.weightKg, unit) : null}
                empty="–"
                decimals
                onCommit={(value) => onWeight(set.id, toKg(value, unit))}
              />
            )}
            <NumberCell
              label={`${name} ${item.timed ? 'seconds' : 'reps'}`}
              value={set.reps}
              empty="0"
              decimals={false}
              onCommit={(value) =>
                onReps(set.id, Math.max(1, Math.round(value)))
              }
            />
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={`${name} done`}
              accessibilityState={{ checked: set.done }}
              hitSlop={8}
              onPress={() => onTick(set.id)}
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
        )
      })}

      <View style={styles.cardFoot}>
        {item.timed && next !== undefined && holding === null && (
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Counts down the set, then ticks it off"
            onPress={() => onHold(next.id)}
            hitSlop={6}
            style={[styles.pill, { backgroundColor: theme.training }]}
          >
            <ThemedText type="label" style={{ color: theme.background }}>
              {`Time set ${String(item.sets.indexOf(next) + 1)}`}
            </ThemedText>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          onPress={onMore}
          hitSlop={6}
          style={[styles.pill, { backgroundColor: theme.raised }]}
        >
          <ThemedText type="label">Add a set</ThemedText>
        </Pressable>
        {canDrop && (
          <Pressable
            accessibilityRole="button"
            onPress={onFewer}
            hitSlop={6}
            style={styles.pill}
          >
            <ThemedText type="label" themeColor="textSecondary">
              One fewer
            </ThemedText>
          </Pressable>
        )}
        {untouched && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${item.name}`}
            onPress={onRemove}
            hitSlop={6}
            style={[styles.pill, styles.end]}
          >
            <ThemedText type="label" themeColor="textSecondary">
              Remove
            </ThemedText>
          </Pressable>
        )}
      </View>
    </View>
  )
}

/** Cardio done in one go: the minutes, and a tick for when it is done. */
function CardioCard({
  item,
  onMinutes,
  onTick,
  onRemove,
}: {
  item: CardioItem
  onMinutes: (minutes: number) => void
  onTick: () => void
  onRemove: () => void
}) {
  const theme = useTheme()
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <CardHead
        name={item.name}
        plan={item.plan}
        last={null}
        best={null}
        moved={null}
      />
      <View
        style={[
          styles.setRow,
          styles.setRowBox,
          item.done && { backgroundColor: `${theme.training}1F` },
        ]}
      >
        <NumberCell
          label={`${item.name} minutes`}
          value={item.minutes}
          empty="0"
          decimals={false}
          onCommit={(value) => onMinutes(Math.max(1, Math.round(value)))}
        />
        <ThemedText themeColor="textSecondary" style={styles.cellHead}>
          minutes
        </ThemedText>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={`${item.name} done`}
          accessibilityState={{ checked: item.done }}
          hitSlop={8}
          onPress={onTick}
          style={[
            styles.tick,
            item.done
              ? { backgroundColor: theme.training }
              : { borderColor: theme.separator, borderWidth: 2 },
          ]}
        >
          {item.done && (
            <Icon name="check" color={theme.background} size={18} />
          )}
        </Pressable>
      </View>
      {!item.done && (
        <View style={styles.cardFoot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${item.name}`}
            onPress={onRemove}
            hitSlop={6}
            style={[styles.pill, styles.end]}
          >
            <ThemedText type="label" themeColor="textSecondary">
              Remove
            </ThemedText>
          </Pressable>
        </View>
      )}
    </View>
  )
}

/** The exercise's name, which opens how to do it, and what was planned. */
function CardHead({
  name,
  plan,
  last,
  best,
  moved,
}: {
  name: string
  plan: string
  last: string | null
  best: string | null
  // Why the sets start at another weight than the plan's.
  moved: string | null
}) {
  const theme = useTheme()
  // Open in the card, so checking form mid-set never leaves the workout.
  const [open, setOpen] = useState(false)
  const cues = exerciseFor(name)?.cues ?? []
  const note = useExerciseNotes().get(exerciseKey(name)) ?? null
  const setNote = useSetExerciseNote()
  const more = () => {
    Keyboard.dismiss()
    router.push({ pathname: '/exercise', params: { name } })
  }
  const editNote = () => editExerciseNote(name, note, setNote)
  return (
    <View style={styles.cardHeadWrap}>
      <View style={styles.cardHead}>
        <View style={styles.cardTitle}>
          <ThemedText type="heading">{name}</ThemedText>
          {plan !== '' && (
            <ThemedText type="small" themeColor="training">
              {plan}
            </ThemedText>
          )}
          {moved !== null && (
            <ThemedText type="small" themeColor="textSecondary">
              {moved}
            </ThemedText>
          )}
          {last !== null && (
            <ThemedText type="small" themeColor="textSecondary">
              Last time {last}
            </ThemedText>
          )}
          {best !== null && (
            <ThemedText type="small" themeColor="gold">
              New best: {best}
            </ThemedText>
          )}
          {note !== null && (
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Changes your note"
              onPress={editNote}
              hitSlop={6}
            >
              <ThemedText type="small" themeColor="textSecondary">
                Your note: {note}
              </ThemedText>
            </Pressable>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`How to do ${name}`}
          accessibilityState={{ expanded: open }}
          hitSlop={8}
          onPress={() => setOpen(!open)}
          style={[styles.how, { backgroundColor: theme.raised }]}
        >
          <ThemedText type="small">How to</ThemedText>
          <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
            <Icon name="forward" color={theme.textSecondary} size={12} />
          </View>
        </Pressable>
      </View>
      {open && (
        <View style={styles.cues}>
          {cues.map((cue) => (
            <View key={cue} style={styles.cue}>
              <View
                style={[styles.cueDot, { backgroundColor: theme.training }]}
              />
              <ThemedText type="small" style={styles.cueText}>
                {cue}
              </ThemedText>
            </View>
          ))}
          {cues.length === 0 && (
            // Not in the library, so the coach is the one who can explain it.
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Opens the chat and asks. Your sets are saved."
              onPress={() => askCoach(`How do I do ${name}?`)}
              hitSlop={8}
            >
              <ThemedText type="small" themeColor="training">
                Ask the coach how to do it
              </ThemedText>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" onPress={editNote} hitSlop={8}>
            <ThemedText type="small" themeColor="training">
              {note === null ? 'Add a note for next time' : 'Change your note'}
            </ThemedText>
          </Pressable>
          <Pressable accessibilityRole="link" onPress={more} hitSlop={8}>
            <ThemedText type="small" themeColor="training">
              {cues.length > 0
                ? 'Muscles worked and your past sets'
                : 'Your past sets'}
            </ThemedText>
          </Pressable>
        </View>
      )}
    </View>
  )
}

type NumberCellProps = {
  label: string
  value: number | null
  // Shown when there is no value, such as for bodyweight.
  empty: string
  decimals: boolean
  onCommit: (value: number) => void
}

/**
 * A number typed straight in, such as 12 kg on a rack that goes up in
 * twos. What is typed only counts once the field is left, and anything
 * that is not a number puts the old value back.
 */
function NumberCell({
  label,
  value,
  empty,
  decimals,
  onCommit,
}: NumberCellProps) {
  const theme = useTheme()
  const shown = value === null ? '' : String(value)
  const [text, setText] = useState(shown)
  const [focused, setFocused] = useState(false)
  // Follows the value while not being typed in, such as when an earlier
  // set's new weight carries down to this one.
  if (!focused && text !== shown) {
    setText(shown)
  }
  return (
    <TextInput
      accessibilityLabel={label}
      value={text}
      placeholder={empty}
      placeholderTextColor={theme.textSecondary}
      onChangeText={setText}
      onFocus={() => setFocused(true)}
      onEndEditing={() => {
        setFocused(false)
        const typed = typedNumber(text)
        if (typed === null) {
          // A cleared weight means bodyweight.
          if (decimals && text.trim() === '') {
            onCommit(0)
          } else {
            setText(shown)
          }
          return
        }
        if (typed !== value) {
          onCommit(typed)
        }
      }}
      keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
      selectTextOnFocus
      maxLength={6}
      style={[
        styles.cell,
        {
          color: theme.text,
          backgroundColor: theme.raised,
          borderColor: focused ? theme.training : 'transparent',
        },
      ]}
    />
  )
}

const SUGGESTIONS = 6

/** Finds an exercise by name, or takes one typed in, and adds it. */
function AddExercise({
  known,
  taken,
  onAdd,
  first,
  onGrow,
}: {
  known: string[]
  taken: string[]
  onAdd: (name: string) => void
  first: boolean
  // Brings the search, or the exercise just added, into view.
  onGrow: () => void
}) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const typed = query.trim()
  const words = typed.toLowerCase()
  const matches =
    words === ''
      ? []
      : known
          .filter(
            (name) =>
              name.toLowerCase().includes(words) &&
              !taken.includes(itemKey(name)),
          )
          .slice(0, SUGGESTIONS)
  const exact = matches.some((name) => itemKey(name) === itemKey(typed))

  const pick = (name: string) => {
    onAdd(name)
    setQuery('')
    setOpen(false)
    Keyboard.dismiss()
    onGrow()
  }

  if (!open) {
    return (
      <Button
        kind={first ? 'primary' : 'quiet'}
        label="Add an exercise"
        onPress={() => setOpen(true)}
      />
    )
  }
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
      <TextInput
        accessibilityLabel="Exercise name"
        autoFocus
        value={query}
        onChangeText={(text) => {
          setQuery(text)
          onGrow()
        }}
        onFocus={onGrow}
        placeholder="Search, or type its name"
        placeholderTextColor={theme.textSecondary}
        returnKeyType="done"
        onSubmitEditing={() => {
          if (typed !== '') {
            pick(matches[0] ?? typed)
          }
        }}
        autoCapitalize="sentences"
        style={[
          styles.search,
          { color: theme.text, backgroundColor: theme.raised },
        ]}
      />
      {matches.map((name) => (
        <Pressable
          key={name}
          accessibilityRole="button"
          onPress={() => pick(name)}
          style={[styles.match, { borderTopColor: theme.separator }]}
        >
          <ThemedText>{name}</ThemedText>
        </Pressable>
      ))}
      {typed !== '' && !exact && (
        <Pressable
          accessibilityRole="button"
          onPress={() => pick(typed)}
          style={[styles.match, { borderTopColor: theme.separator }]}
        >
          <ThemedText themeColor="accent">{`Add “${typed}”`}</ThemedText>
        </Pressable>
      )}
      <Button
        kind="quiet"
        label="Cancel"
        onPress={() => {
          setOpen(false)
          setQuery('')
          Keyboard.dismiss()
        }}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  cardHeadWrap: { gap: Spacing.two },
  cues: { gap: Spacing.one + 2 },
  cue: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  cueDot: { width: 6, height: 6, borderRadius: 3, marginTop: 6 },
  cueText: { flex: 1 },
  allDone: { gap: Spacing.two, alignItems: 'stretch' },
  fill: { flex: 1 },
  gone: { padding: Spacing.five, gap: Spacing.four },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.two,
  },
  clock: { flex: 1, alignItems: 'center' },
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
  cardHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  cardTitle: { flex: 1, gap: 2 },
  how: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderRadius: 12,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  setRowBox: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.one,
    borderRadius: 14,
    borderCurve: 'continuous',
  },
  setNumber: { width: 32, textAlign: 'center' },
  setNumberBox: { alignItems: 'center', justifyContent: 'center' },
  hint: { textAlign: 'center' },
  cellHead: { flex: 1, textAlign: 'center' },
  cell: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: 2,
    textAlign: 'center',
    fontSize: 18,
    fontFamily: Platform.select({ ios: 'ui-rounded', default: undefined }),
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  tickSpace: { width: 44 },
  tick: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardFoot: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    paddingTop: Spacing.one,
  },
  end: { marginLeft: 'auto' },
  round: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // A tray on the bottom edge, running under the home indicator, so it
  // reads as part of the screen rather than a card left floating.
  rest: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingTop: Spacing.three,
    paddingHorizontal: Spacing.three + Spacing.one,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderCurve: 'continuous',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  restWords: { flex: 1 },
  pill: {
    minHeight: 36,
    paddingHorizontal: Spacing.three,
    borderRadius: 18,
    justifyContent: 'center',
  },
  search: {
    height: 44,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    fontSize: 17,
  },
  match: {
    paddingVertical: Spacing.two + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
})
