import {
  exerciseFor,
  sessionLines,
  type Exercise,
  type SessionLine,
} from './exercises'
import { exerciseHistories, exerciseKey } from './strength'
import {
  implementOf,
  missingWeights,
  snapLoad,
  type Equipment,
} from './equipment'
import type { WeightUnit } from './weight'

// What a planned line asks for: "4 x 8 at 60 kg, rest 90 s". Each part is
// null when the line does not say.
export type Prescription = {
  sets: number | null
  // The low end of a range, so "8-12" starts at 8. Seconds when `timed`.
  reps: number | null
  // "3 x 45 seconds": each set is held for a time, not counted.
  timed: boolean
  weightKg: number | null
  restSeconds: number | null
  // "5 min easy": how long, for something done in one go.
  minutes: number | null
}

const SETS_REPS =
  /(\d+)\s*(?:[x×]|sets?\s+of)\s*(\d+)(?:\s*[-–]\s*\d+)?\s*(s\b|secs?\b|seconds?\b)?/i
const WEIGHT = /(\d+(?:[.,]\d+)?)\s*(kg|lb|lbs)\b/i
const REST =
  /rest\D{0,12}?(\d+(?:[.,]\d+)?)\s*(?:[-–to]+\s*\d+\s*)?(s\b|sec|seconds?|min|minutes?|m\b)/i
const MINUTES = /(\d+(?:[.,]\d+)?)\s*(?:[-–]\s*\d+\s*)?(?:min|mins|minutes?)\b/i
const HOLD = /(\d+)\s*(?:s|secs?|seconds?)\b/i

const number = (text: string) => Number(text.replace(',', '.'))

/** Reads the sets, reps, weight, rest and time out of a planned line. */
export function prescription(text: string): Prescription {
  const rest = REST.exec(text)
  // The rest is not part of the work, so "rest 2 min" is not two minutes
  // on the rower.
  const work = rest === null ? text : text.replace(rest[0], '')
  const setsReps = SETS_REPS.exec(work)
  const weight = WEIGHT.exec(work)
  const minutes = MINUTES.exec(work)
  let weightKg: number | null = null
  if (weight !== null) {
    const value = number(weight[1] ?? '')
    weightKg = /^lb/i.test(weight[2] ?? '')
      ? Math.round(value * 0.453592 * 10) / 10
      : value
  }
  let restSeconds: number | null = null
  if (rest !== null) {
    const value = number(rest[1] ?? '')
    restSeconds = /^m/i.test(rest[2] ?? '') ? value * 60 : value
  }
  // "Hold 45 s" with no sets is one timed set.
  const hold = setsReps === null ? HOLD.exec(work) : null
  return {
    sets: setsReps === null ? (hold === null ? null : 1) : Number(setsReps[1]),
    reps:
      setsReps === null
        ? hold === null
          ? null
          : Number(hold[1])
        : Number(setsReps[2]),
    timed: setsReps?.[3] !== undefined || hold !== null,
    weightKg,
    restSeconds,
    minutes:
      setsReps === null && hold === null && minutes !== null
        ? number(minutes[1] ?? '')
        : null,
  }
}

// What the coach is told to do about a planned weight the gym lacks.
export const GYM_FIX = {
  plan: 'Replace it with remove_plan and add_plan using weights the gym has, and tell them the options.',
  routine:
    'Replace it with remove_routine, with remove_upcoming true, and add_routine using weights the gym has, and tell them the options.',
}

/**
 * The planned weights a gym does not have, as sentences for the coach to
 * correct the plan by. The details stay as written, since the coach may
 * have a reason. Empty when every weight is there.
 */
export function gymPlanNote(
  details: string,
  gym: (Equipment & { name: string; unit: WeightUnit }) | null,
  fix: string,
): string {
  if (gym === null) {
    return ''
  }
  const missing = missingWeights(
    sessionLines(details).map((line) => ({
      name: line.name,
      weightKg: prescription(line.rest).weightKg,
    })),
    gym,
    gym.unit,
  )
  return missing.length === 0
    ? ''
    : ` ${gym.name} does not have every weight in it. ${missing.join('. ')}. ${fix}`
}

// Sets are only ever added to the end, so a set's place when it is made
// stays its id for the whole session.
type GymSet = {
  id: number
  weightKg: number
  // Seconds held when the exercise is timed.
  reps: number
  done: boolean
}

type ItemBase = {
  // The exercise's name as written, which is also what it is saved as.
  name: string
  // The planned line after the name, shown as a reminder.
  plan: string
}

export type SetsItem = ItemBase & {
  kind: 'sets'
  // Each set is held for a number of seconds, such as a plank.
  timed: boolean
  sets: GymSet[]
  // The plan's weight when the gym does not have it, so the sets start
  // at the nearest it does and the screen can say so.
  plannedKg?: number
}

// Something done in one go and measured in minutes, such as the rower.
export type CardioItem = ItemBase & {
  kind: 'cardio'
  minutes: number
  done: boolean
}

export type GymItem = SetsItem | CardioItem

// A lift as the server keeps it: one row per exercise per day.
export type SavedLift = {
  exercise: string
  weightKg: number
  reps: number[]
  setWeightsKg?: number[]
  timed?: boolean
}

const DEFAULT_SETS = 3
const DEFAULT_REPS = 10
const DEFAULT_SECONDS = 30
const DEFAULT_MINUTES = 10
const MAX_SETS = 10

/** The weight of one set of a saved lift. */
function setWeight(
  lift: Pick<SavedLift, 'weightKg' | 'setWeightsKg'>,
  index: number,
): number {
  return lift.setWeightsKg?.[index] ?? lift.weightKg
}

/** The key two spellings of one exercise in a workout share. */
export function itemKey(name: string): string {
  return name.trim().toLowerCase()
}

/**
 * What to start an exercise with. The plan's numbers win, then the last
 * time it was done, then three sets of ten. Sets already saved today come
 * back ticked, so leaving and coming back carries on where it was.
 */
export function startingItem(
  line: Pick<SessionLine, 'name' | 'rest'> & {
    exercise: Pick<Exercise, 'kind'> | null
  },
  last: SavedLift | undefined,
  saved?: SavedLift,
  // The gym they are at, whose weights a planned one is moved to.
  gym?: Equipment | null,
): GymItem {
  const planned = prescription(line.rest)
  const snapped =
    planned.weightKg === null
      ? null
      : snapLoad(planned.weightKg, gym, implementOf(line.name))
  const adjusted =
    snapped === null || snapped.exact || planned.weightKg === null
      ? {}
      : { plannedKg: planned.weightKg }
  const base = { name: line.name, plan: line.rest }
  const cardio =
    line.exercise?.kind === 'cardio' ||
    (line.exercise === null && planned.minutes !== null)
  if (cardio) {
    return {
      ...base,
      kind: 'cardio',
      minutes: planned.minutes ?? DEFAULT_MINUTES,
      done: false,
    }
  }
  const timed =
    planned.timed ||
    line.exercise?.kind === 'hold' ||
    (planned.sets === null && last?.timed === true)
  const count = Math.min(
    planned.sets ?? last?.reps.length ?? DEFAULT_SETS,
    MAX_SETS,
  )
  const plannedSets: GymSet[] = Array.from({ length: count }, (_, index) => ({
    id: index,
    weightKg:
      snapped?.kg ??
      (last === undefined
        ? 0
        : setWeight(last, Math.min(index, last.reps.length - 1))),
    reps:
      planned.reps ??
      last?.reps[index] ??
      last?.reps.at(-1) ??
      (timed ? DEFAULT_SECONDS : DEFAULT_REPS),
    done: false,
  }))
  if (saved === undefined || saved.reps.length === 0) {
    return { ...base, kind: 'sets', timed, sets: plannedSets, ...adjusted }
  }
  const done: GymSet[] = saved.reps.map((reps, index) => ({
    id: index,
    weightKg: setWeight(saved, index),
    reps,
    done: true,
  }))
  // The sets still to do carry on at the weight they were last lifting.
  const current = done.at(-1)?.weightKg ?? 0
  const left = plannedSets.slice(done.length).map((set, index) => ({
    ...set,
    id: done.length + index,
    weightKg: current,
  }))
  return {
    ...base,
    kind: 'sets',
    timed: timed || saved.timed === true,
    sets: [...done, ...left],
    ...adjusted,
  }
}

/**
 * A new weight for one set. The sets after it that are not done yet and
 * were at the same weight follow, since a change of dumbbells usually
 * sticks, but a set already done keeps what it was.
 */
export function withWeight(
  item: SetsItem,
  id: number,
  weightKg: number,
): SetsItem {
  const at = item.sets.findIndex((set) => set.id === id)
  const before = item.sets[at]?.weightKg
  return {
    ...item,
    sets: item.sets.map((set, index) =>
      index === at || (index > at && !set.done && set.weightKg === before)
        ? { ...set, weightKg }
        : set,
    ),
  }
}

/**
 * New reps, or seconds. A set already done is a correction to that set
 * alone. A set still to come is a new target, so later sets that shared
 * the old one follow it.
 */
export function withReps(item: SetsItem, id: number, reps: number): SetsItem {
  const at = item.sets.findIndex((set) => set.id === id)
  const edited = item.sets[at]
  return {
    ...item,
    sets: item.sets.map((set, index) =>
      index === at ||
      (edited !== undefined &&
        !edited.done &&
        index > at &&
        !set.done &&
        set.reps === edited.reps)
        ? { ...set, reps }
        : set,
    ),
  }
}

/** One more set, like the last one. */
export function withSet(item: SetsItem): SetsItem {
  const last = item.sets.at(-1)
  return {
    ...item,
    sets: [
      ...item.sets,
      {
        id: (last?.id ?? -1) + 1,
        weightKg: last?.weightKg ?? 0,
        reps: last?.reps ?? (item.timed ? DEFAULT_SECONDS : DEFAULT_REPS),
        done: false,
      },
    ],
  }
}

/** Takes the last set off, when it is not done. */
export function withoutLastSet(item: SetsItem): SetsItem {
  const last = item.sets.at(-1)
  return last === undefined || last.done || item.sets.length === 1
    ? item
    : { ...item, sets: item.sets.slice(0, -1) }
}

/** One set taken out, done or not. The last set always stays. */
export function withoutSet(item: SetsItem, id: number): SetsItem {
  return item.sets.length === 1
    ? item
    : { ...item, sets: item.sets.filter((set) => set.id !== id) }
}

/**
 * What to save for an exercise: its done sets in order, with per-set
 * weights only when they differ. Null when nothing is done.
 */
export function savedLift(item: SetsItem): SavedLift | null {
  const done = item.sets.filter((set) => set.done && set.reps > 0)
  if (done.length === 0) {
    return null
  }
  const weights = done.map((set) => set.weightKg)
  const varies = weights.some((weight) => weight !== weights[0])
  return {
    exercise: item.name,
    weightKg: Math.max(...weights),
    reps: done.map((set) => set.reps),
    ...(varies ? { setWeightsKg: weights } : {}),
    ...(item.timed ? { timed: true } : {}),
  }
}

const DEFAULT_REST_SECONDS = 90
const DEFAULT_HOLD_REST_SECONDS = 45

// Big lifts that load the whole body need longer to recover between sets
// than a curl does. Anything not named here rests the default.
const HEAVY = new Set([
  'bench-press',
  'deadlift',
  'romanian-deadlift',
  'squat',
  'front-squat',
  'hack-squat',
  'leg-press',
  'overhead-press',
  'barbell-row',
  'pull-up',
  'clean',
  'hip-thrust',
])
const SMALL = new Set([
  'bicep-curl',
  'concentration-curl',
  'preacher-curl',
  'incline-curl',
  'hammer-curl',
  'wrist-curl',
  'triceps-pushdown',
  'triceps-extension',
  'lateral-raise',
  'front-raise',
  'rear-delt-fly',
  'chest-fly',
  'face-pull',
  'shrug',
  'leg-extension',
  'leg-curl',
  'calf-raise',
  'hip-adduction',
  'hip-abduction',
  'crunch',
  'leg-raise',
  'russian-twist',
  'dead-bug',
])
const HEAVY_REST_SECONDS = 150
const SMALL_REST_SECONDS = 60

/**
 * How long to rest after a set of this exercise: the plan's rest when it
 * gives one, then longer for big lifts and shorter for small ones.
 */
export function restFor(
  item: Pick<SetsItem, 'plan' | 'timed'> & { name?: string },
): number {
  const planned = prescription(item.plan).restSeconds
  if (planned !== null) {
    return planned
  }
  if (item.timed) {
    return DEFAULT_HOLD_REST_SECONDS
  }
  const id = item.name === undefined ? undefined : exerciseFor(item.name)?.id
  if (id !== undefined && HEAVY.has(id)) {
    return HEAVY_REST_SECONDS
  }
  if (id !== undefined && SMALL.has(id)) {
    return SMALL_REST_SECONDS
  }
  return DEFAULT_REST_SECONDS
}

/** How much of a workout is done: sets ticked, and cardio as one each. */
export function progress(items: GymItem[]): { done: number; total: number } {
  let done = 0
  let total = 0
  for (const item of items) {
    if (item.kind === 'cardio') {
      total += 1
      done += item.done ? 1 : 0
    } else {
      total += item.sets.length
      done += item.sets.filter((set) => set.done).length
    }
  }
  return { done, total }
}

/** Whether anything in a workout is done yet. */
export function anyDone(items: GymItem[]): boolean {
  return progress(items).done > 0
}

const IDLE_MS = 20 * 60_000
const WIND_DOWN_MS = 3 * 60_000

/**
 * How long the session has run, in minutes. Once nothing has been ticked
 * for 20 minutes it is taken to have ended a few minutes after the last
 * tick, so finishing it on the drive home does not count the drive.
 */
export function sessionMinutes(
  startedAt: number | null,
  lastAt: number | undefined,
  now: number,
): number {
  if (startedAt === null) {
    return 0
  }
  const end =
    lastAt !== undefined && now - lastAt > IDLE_MS
      ? Math.min(now, lastAt + WIND_DOWN_MS)
      : now
  return Math.max(0, (end - startedAt) / 60_000)
}

/**
 * When a tick should count as the last one. A set ticked after the
 * session went idle, say one forgotten until home, is saved but does not
 * stretch the session over the gap.
 */
export function tickedAt(lastAt: number | undefined, now: number): number {
  return lastAt !== undefined && now - lastAt > IDLE_MS ? lastAt : now
}

// About how long a set of reps takes, for a session's first tick.
const SET_MS = 60_000

/**
 * When a session began, judged at its first tick. The tick lands as the
 * work ends, so the start goes back by that work: the cardio's minutes,
 * the seconds held, or about a minute for a set of reps.
 */
export function startFor(item: GymItem, now: number): number {
  if (item.kind === 'cardio') {
    return now - item.minutes * 60_000
  }
  if (!item.timed) {
    return now - SET_MS
  }
  // The last set done, which is nearly always the one just ticked.
  const held = item.sets.reduce((last, set) => (set.done ? set.reps : last), 0)
  return now - held * 1000
}

/** "1:05" for 65 seconds. Never below zero. */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds))
  const minutes = Math.floor(whole / 60)
  return `${minutes}:${String(whole % 60).padStart(2, '0')}`
}

/**
 * A typed number, or null when it is not one. Takes a comma for the
 * decimal point, as many keyboards outside the US give.
 */
export function typedNumber(text: string): number | null {
  const value = Number(text.trim().replace(',', '.'))
  return text.trim() === '' || !Number.isFinite(value) || value < 0
    ? null
    : value
}

type DayLift = SavedLift & { day: string; at?: number }

/**
 * Everything in a workout to tick off: the plan's lines, then anything
 * else already saved today, such as an exercise told to the coach. Sets
 * saved today come back done, so the screen carries on where it was.
 * `lifts` is the person's history, newest first.
 */
export function workoutItems(input: {
  details: string
  cardioDone: readonly { name: string; minutes: number }[]
  lifts: readonly DayLift[]
  today: string
  // For a planned session: lifts first saved before this are from an
  // earlier session today, so only those the plan names come in.
  since?: number
  // The gym they are at. A planned weight it lacks starts at the nearest.
  gym?: Equipment | null
}): GymItem[] {
  const gym = input.gym ?? null
  const last = new Map(
    exerciseHistories(input.lifts.filter((lift) => lift.day < input.today)).map(
      (found) => [found.key, found.sessions[0]],
    ),
  )
  const saved = input.lifts.filter((lift) => lift.day === input.today)
  const used = new Set<DayLift>()
  // The same name first, then the same exercise under another name, so
  // "Vertical traction" in the plan finds a "Lat pulldown" told to the
  // coach and saves over it rather than beside it.
  const savedFor = (name: string): DayLift | undefined => {
    const found =
      saved.find(
        (lift) => !used.has(lift) && itemKey(lift.exercise) === itemKey(name),
      ) ??
      saved.find(
        (lift) =>
          !used.has(lift) && exerciseKey(lift.exercise) === exerciseKey(name),
      )
    if (found !== undefined) {
      used.add(found)
    }
    return found
  }
  const planned = sessionLines(input.details).map((line): GymItem => {
    const item = startingItem(
      line,
      last.get(exerciseKey(line.name)),
      undefined,
      gym,
    )
    if (item.kind === 'cardio') {
      const done = input.cardioDone.find(
        (part) => itemKey(part.name) === itemKey(line.name),
      )
      return done === undefined
        ? item
        : { ...item, minutes: done.minutes, done: true }
    }
    const today = savedFor(line.name)
    return today === undefined
      ? item
      : {
          ...startingItem(line, last.get(exerciseKey(line.name)), today, gym),
          name: today.exercise,
        }
  })
  const since = input.since
  const extra = saved
    .filter((lift) => !used.has(lift))
    .filter(
      (lift) =>
        since === undefined || lift.at === undefined || lift.at >= since,
    )
    // Oldest first, as they were done.
    .toReversed()
    .map((lift): GymItem => {
      const item = startingItem(
        { name: lift.exercise, rest: '', exercise: exerciseFor(lift.exercise) },
        last.get(exerciseKey(lift.exercise)),
        lift,
      )
      // Nothing planned it, so only what was done shows. More can be added.
      return item.kind === 'sets'
        ? { ...item, sets: item.sets.filter((set) => set.done) }
        : item
    })
  return [...planned, ...extra]
}

/**
 * What a saved lift holds, as one string, so two readings of the server
 * can be compared. An exercise with nothing saved is the empty string.
 */
export function liftSignature(
  lift: Omit<SavedLift, 'exercise'> | undefined,
): string {
  if (lift === undefined || lift.reps.length === 0) {
    return ''
  }
  const sets = lift.reps.map(
    (reps, index) => `${String(reps)}@${String(setWeight(lift, index))}`,
  )
  return `${sets.join(',')}${lift.timed === true ? ' s' : ''}`
}

/** Today's saved lifts as signatures, by exercise key. */
export function todaySignatures(
  lifts: readonly DayLift[],
  today: string,
): Record<string, string> {
  return Object.fromEntries(
    lifts
      .filter((lift) => lift.day === today)
      .map((lift) => [itemKey(lift.exercise), liftSignature(lift)]),
  )
}

// Today's lift for one exercise put into the workout: its sets come in
// done, and the sets still to do after them stay as they were.
function adopt(
  items: readonly GymItem[],
  key: string,
  lift: DayLift | undefined,
): GymItem[] {
  let at = items.findIndex(
    (item) => item.kind === 'sets' && itemKey(item.name) === key,
  )
  if (at === -1) {
    // The coach may have used another name for the same exercise. Only
    // one not started here, since a started one is saved under its own.
    at = items.findIndex(
      (item) =>
        item.kind === 'sets' &&
        !item.sets.some((set) => set.done) &&
        exerciseKey(item.name) === exerciseKey(key),
    )
  }
  const found = items[at]
  if (lift === undefined) {
    // Taken off the log elsewhere, so nothing here counts as done.
    return items.map((item, index) =>
      index === at && item.kind === 'sets'
        ? { ...item, sets: item.sets.map((set) => ({ ...set, done: false })) }
        : item,
    )
  }
  const done: GymSet[] = lift.reps.map((reps, index) => ({
    id: index,
    weightKg: setWeight(lift, index),
    reps,
    done: true,
  }))
  if (found?.kind !== 'sets') {
    return [
      ...items,
      {
        kind: 'sets',
        name: lift.exercise,
        plan: '',
        timed: lift.timed === true,
        sets: done,
      },
    ]
  }
  const count = Math.max(0, found.sets.length - done.length)
  const undone = found.sets.filter((set) => !set.done)
  const current = done.at(-1)?.weightKg ?? 0
  const left = (count === 0 ? [] : undone.slice(-count)).map((set, index) => ({
    ...set,
    id: done.length + index,
    weightKg: current,
  }))
  return items.map((item, index) =>
    index === at
      ? {
          ...found,
          // Saved under the server's name from here, so it replaces that
          // lift rather than adding a second one beside it.
          name: lift.exercise,
          timed: found.timed || lift.timed === true,
          sets: [...done, ...left],
        }
      : item,
  )
}

/**
 * Brings in sets saved elsewhere while the workout was open, such as an
 * exercise told to the coach. `seen` is what the server held when last
 * looked at, and `sent` what this screen saved itself, so its own saves
 * landing late are not mistaken for someone else's. Null when nothing
 * changed.
 */
export function followServer(
  draft: {
    items: readonly GymItem[]
    seen?: Readonly<Record<string, string>>
    sent?: Readonly<Record<string, readonly string[]>>
  },
  lifts: readonly DayLift[],
  today: string,
): { items: GymItem[]; seen: Record<string, string> } | null {
  const now = todaySignatures(lifts, today)
  if (draft.seen === undefined) {
    // A draft from before this was kept: start watching from here.
    return { items: [...draft.items], seen: now }
  }
  const seen = draft.seen
  const keys = new Set([...Object.keys(seen), ...Object.keys(now)])
  let items = [...draft.items]
  let moved = false
  for (const key of keys) {
    const was = seen[key] ?? ''
    const is = now[key] ?? ''
    if (was === is) {
      continue
    }
    moved = true
    if (draft.sent?.[key]?.includes(is) === true) {
      continue
    }
    items = adopt(
      items,
      key,
      lifts.find(
        (lift) => lift.day === today && itemKey(lift.exercise) === key,
      ),
    )
  }
  return moved ? { items, seen: now } : null
}

/**
 * The exercise to go to next: the one at `from` while it has sets left,
 * then the next one with work left, wrapping round to any skipped.
 */
export function nextUp(
  items: readonly GymItem[],
  from: number,
): string | undefined {
  const left = (item: GymItem) =>
    item.kind === 'sets' ? item.sets.some((set) => !set.done) : !item.done
  const start = Math.max(0, from)
  const order = [...items.slice(start), ...items.slice(0, start)]
  return order.find(left)?.name
}

function most(values: number[]): number {
  return Math.max(0, ...values)
}

export type Best = { kind: 'kg' | 'seconds' | 'reps'; value: number }

/**
 * What today's done sets beat from every earlier session of the same
 * exercise: the heaviest weight, the longest hold, or for bodyweight
 * work the most reps. Null the first time, since anything would be a
 * best then, and when nothing was beaten.
 */
export function newBest(
  item: SetsItem,
  lifts: readonly DayLift[],
  today: string,
): Best | null {
  const key = exerciseKey(item.name)
  const before = lifts.filter(
    (lift) => lift.day < today && exerciseKey(lift.exercise) === key,
  )
  const done = item.sets.filter((set) => set.done && set.reps > 0)
  if (before.length === 0 || done.length === 0) {
    return null
  }
  if (item.timed) {
    const was = most(before.flatMap((lift) => lift.reps))
    const now = most(done.map((set) => set.reps))
    return now > was ? { kind: 'seconds', value: now } : null
  }
  const wasKg = most(before.map((lift) => lift.weightKg))
  const nowKg = most(done.map((set) => set.weightKg))
  if (nowKg > 0 || wasKg > 0) {
    return nowKg > wasKg ? { kind: 'kg', value: nowKg } : null
  }
  const was = most(before.flatMap((lift) => lift.reps))
  const now = most(done.map((set) => set.reps))
  return now > was ? { kind: 'reps', value: now } : null
}

/** A new exercise added in the gym screen, started from last time. */
export function addedItem(
  name: string,
  lifts: readonly DayLift[],
  today: string,
): GymItem {
  const last = exerciseHistories(lifts.filter((lift) => lift.day < today)).find(
    (found) => found.key === exerciseKey(name),
  )?.sessions[0]
  return startingItem({ name, rest: '', exercise: exerciseFor(name) }, last)
}
