import { v, type Infer } from 'convex/values'

export const sex = v.union(
  v.literal('female'),
  v.literal('male'),
  v.literal('unspecified'),
)
export type Sex = Infer<typeof sex>

export const activity = v.union(
  v.literal('sedentary'),
  v.literal('light'),
  v.literal('moderate'),
  v.literal('active'),
)
export type Activity = Infer<typeof activity>

// Where the person wants their weight to go. `train` is an older answer
// that meant "hold my weight and train for an event". It is still accepted
// and read, see `aimOf`.
export const goal = v.union(
  v.literal('lose'),
  v.literal('maintain'),
  v.literal('gain'),
  v.literal('train'),
)
export type Goal = Infer<typeof goal>

// What the person is training for, alongside their weight goal. Any mix.
export const focus = v.union(
  // Building muscle or strength.
  v.literal('muscle'),
  // An event: a race, a triathlon, a long hike.
  v.literal('event'),
)
export type Focus = Infer<typeof focus>
export const FOCUSES: Focus[] = ['muscle', 'event']

// How the person usually sleeps, by their own account. It tells the coach
// whether a short night is a one-off or just how life is at the moment.
export const sleepKind = v.union(
  v.literal('fine'),
  // Short or broken most nights: a baby, pain, stress.
  v.literal('broken'),
  // No pattern to it: shift work, travel, on call.
  v.literal('varies'),
)
export type SleepKind = Infer<typeof sleepKind>
export const SLEEP_TEXT: Record<SleepKind, string> = {
  fine: 'usually sleeps well enough',
  broken: 'usually sleeps short or broken nights',
  varies: 'sleeps at changing times, with no steady pattern',
}

export const alcohol = v.union(
  v.literal('none'),
  v.literal('sometimes'),
  v.literal('weekly'),
  v.literal('daily'),
)
export type Alcohol = Infer<typeof alcohol>
export const ALCOHOL_TEXT: Record<Alcohol, string> = {
  none: 'does not drink',
  sometimes: 'drinks now and then',
  weekly: 'drinks most weeks',
  daily: 'drinks most days',
}

export const smoking = v.union(
  v.literal('no'),
  v.literal('yes'),
  v.literal('quit'),
)
export type Smoking = Infer<typeof smoking>
export const SMOKING_TEXT: Record<Smoking, string> = {
  no: 'does not smoke or vape',
  yes: 'smokes or vapes',
  quit: 'quit smoking or vaping recently',
}

// Sleep, drinking and smoking, as asked in onboarding. All of it optional.
export const lifestyle = v.object({
  sleep: v.optional(sleepKind),
  sleepNotes: v.optional(v.string()),
  alcohol: v.optional(alcohol),
  smoking: v.optional(smoking),
  habitNotes: v.optional(v.string()),
})
export type Lifestyle = Infer<typeof lifestyle>
// The same answers read off a profile, where a missing one is undefined.
export type LifestyleRead = {
  [Key in keyof Lifestyle]?: Lifestyle[Key] | undefined
}

// Asked on Today in the days after signing up, one a day, rather than
// in onboarding. None of them changes a target, and each means more once
// the person has used the app. The most useful comes first and the
// personal ones last.
export const LATER = ['usual', 'moves', 'sleep', 'habits'] as const
export const later = v.union(
  v.literal('usual'),
  v.literal('moves'),
  v.literal('sleep'),
  v.literal('habits'),
)
export type Later = Infer<typeof later>

export function isLater(value: unknown): value is Later {
  return LATER.some((one) => one === value)
}

/**
 * The question Today should ask next, or null when none is due. One that
 * was answered, skipped, or answered some other way is not asked again.
 * After one is answered, or put off with "Not now", the rest wait until
 * the next day.
 */
export function laterQuestion(
  profile: LifestyleRead & {
    moves?: string | undefined
    lifestyleAsked?: boolean | undefined
    laterAsked?: Later[] | undefined
    laterSnoozed?: string | undefined
  },
  today: string,
): Later | null {
  if (profile.laterSnoozed === today) {
    return null
  }
  // Onboarding used to ask sleep and habits, and marked them asked.
  const askedInOnboarding = profile.lifestyleAsked === true
  const done: Record<Later, boolean> = {
    usual: false,
    moves: profile.moves !== undefined,
    sleep: askedInOnboarding || profile.sleep !== undefined,
    habits:
      askedInOnboarding ||
      profile.alcohol !== undefined ||
      profile.smoking !== undefined,
  }
  const asked = profile.laterAsked ?? []
  return LATER.find((one) => !done[one] && !asked.includes(one)) ?? null
}

// Their own words, as a sentence to add after a lifestyle answer.
function own(notes: string | undefined): string {
  return notes === undefined ? '' : ` In their words: ${notes}`
}

/** The lifestyle answers as lines for the coach. Empty when none given. */
export function lifestyleLines(life: LifestyleRead): string[] {
  const lines: string[] = []
  if (life.sleep !== undefined || life.sleepNotes !== undefined) {
    const kind = life.sleep === undefined ? '' : ` ${SLEEP_TEXT[life.sleep]}.`
    lines.push(`Sleep:${kind}${own(life.sleepNotes)}`)
  }
  const habits = [
    ...(life.alcohol === undefined ? [] : [ALCOHOL_TEXT[life.alcohol]]),
    ...(life.smoking === undefined ? [] : [SMOKING_TEXT[life.smoking]]),
  ]
  if (habits.length > 0 || life.habitNotes !== undefined) {
    const said = habits.length === 0 ? '' : ` ${habits.join(', ')}.`
    lines.push(`Drinking and smoking:${said}${own(life.habitNotes)}`)
  }
  return lines
}

export const lifeStage = v.union(
  v.literal('none'),
  v.literal('pregnant'),
  v.literal('breastfeeding'),
  // A pregnancy ended in about the last three months, by a birth or a
  // loss, and the person is not breastfeeding.
  v.literal('postpartum'),
)
export type LifeStage = Infer<typeof lifeStage>

/** A life stage as the coach is told it. */
export const STAGE_TEXT: Record<Exclude<LifeStage, 'none'>, string> = {
  pregnant: 'pregnant',
  breastfeeding: 'breastfeeding',
  postpartum: 'recently pregnant and not breastfeeding',
}

/** A life stage as the reason for a limit: "at least 8000 kJ ...". */
export const STAGE_REASON: Record<Exclude<LifeStage, 'none'>, string> = {
  pregnant: 'while pregnant',
  breastfeeding: 'while breastfeeding',
  postpartum: 'this soon after a pregnancy',
}

// How long a stage can plausibly last, in days. Pregnancy runs about 280,
// the recovery window about three months, and feeding rarely past two
// years.
const STAGE_MAX_DAYS: Record<Exclude<LifeStage, 'none'>, number> = {
  pregnant: 300,
  postpartum: 100,
  breastfeeding: 730,
}

/** Whether a stage has been recorded for longer than it can last. */
export function stageIsStale(
  stage: LifeStage,
  daysSince: number | undefined,
): boolean {
  return (
    stage !== 'none' &&
    daysSince !== undefined &&
    daysSince > STAGE_MAX_DAYS[stage]
  )
}

export const ACTIVITY_LABELS: Record<Activity, string> = {
  sedentary: 'Mostly sitting',
  light: 'On my feet a bit',
  moderate: 'Active most days',
  active: 'Very active',
}

export type Aim = {
  weight: 'down' | 'same' | 'up'
  muscle: boolean
  event: boolean
}

/**
 * What a goal and a focus add up to. Profiles saved before `focus` existed
 * have none, and their goal carried the training with it: `gain` meant
 * building muscle and `train` meant an event.
 */
export function aimOf(details: {
  goal: Goal
  focus?: readonly Focus[] | undefined
}): Aim {
  const { goal: aimGoal, focus: aimFocus } = details
  const weight =
    aimGoal === 'lose' ? 'down' : aimGoal === 'gain' ? 'up' : 'same'
  if (aimFocus === undefined) {
    return { weight, muscle: aimGoal === 'gain', event: aimGoal === 'train' }
  }
  return {
    weight,
    muscle: aimFocus.includes('muscle'),
    event: aimFocus.includes('event') || aimGoal === 'train',
  }
}

/** The goal and focus an aim is saved as. Never writes the older `train`. */
export function aimFields(aim: Aim): {
  goal: Exclude<Goal, 'train'>
  focus: Focus[]
} {
  return {
    goal:
      aim.weight === 'down'
        ? 'lose'
        : aim.weight === 'up'
          ? 'gain'
          : 'maintain',
    focus: FOCUSES.filter((one) => (one === 'muscle' ? aim.muscle : aim.event)),
  }
}

/** "a, b and c". */
function list(parts: string[]): string {
  const last = parts.at(-1) ?? ''
  return parts.length < 2
    ? last
    : `${parts.slice(0, -1).join(', ')} and ${last}`
}

const AIM_WORDS = {
  down: 'lose weight',
  same: 'hold my weight',
  up: 'gain weight',
  muscle: 'build muscle',
  event: 'train for an event',
} as const

/** An aim in the person's own voice: "Lose weight and build muscle". */
export function aimLabel(aim: Aim): string {
  const text = list([
    AIM_WORDS[aim.weight],
    ...(aim.muscle ? [AIM_WORDS.muscle] : []),
    ...(aim.event ? [AIM_WORDS.event] : []),
  ])
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** An aim as the coach is told it: "lose weight and build muscle". */
export function aimText(aim: Aim): string {
  return list([
    aim.weight === 'same' ? 'hold their weight' : AIM_WORDS[aim.weight],
    ...(aim.muscle ? [AIM_WORDS.muscle] : []),
    ...(aim.event ? [AIM_WORDS.event] : []),
  ])
}

/** The limits a person's details must sit inside. Shared by form and server. */
export const LIMITS = {
  age: { min: 16, max: 100 },
  heightCm: { min: 120, max: 230 },
  weightKg: { min: 30, max: 300 },
  name: { max: 40 },
  notes: { max: 500 },
} as const

export type Details = {
  sex: Sex
  birthYear: number
  heightCm: number
  weightKg: number
  activity: Activity
  goal: Goal
  // Absent on profiles saved before the question was split in two.
  focus?: Focus[] | undefined
  lifeStage: LifeStage
}

// The usual healthy range for adults, as body mass index. A little more
// weight is protective in later life, so the top of the range is higher
// from 65.
const HEALTHY_BMI = { min: 18.5, max: 25, maxFrom65: 27 } as const

export type WeightSuggestion = {
  goal: Exclude<Goal, 'train'>
  // The usual healthy weight range for this height, or null when the
  // range does not apply: under 18, pregnant or recently pregnant.
  range: { minKg: number; maxKg: number } | null
}

/**
 * A weight goal to offer someone who is not sure. A rule of thumb from
 * height and weight, so it is a suggestion to accept or ignore. It never
 * proposes losing weight to someone under 18, pregnant, recently pregnant
 * or underweight.
 */
export function suggestWeightGoal(
  details: Pick<Details, 'heightCm' | 'weightKg' | 'birthYear' | 'lifeStage'>,
  year: number,
): WeightSuggestion {
  const age = ageIn(year, details.birthYear)
  if (
    age < 18 ||
    details.lifeStage === 'pregnant' ||
    details.lifeStage === 'postpartum'
  ) {
    return { goal: 'maintain', range: null }
  }
  const metres = details.heightCm / 100
  const maxBmi = age >= 65 ? HEALTHY_BMI.maxFrom65 : HEALTHY_BMI.max
  const range = {
    minKg: Math.ceil(HEALTHY_BMI.min * metres * metres),
    maxKg: Math.floor(maxBmi * metres * metres),
  }
  const suggested =
    details.weightKg < range.minKg
      ? 'gain'
      : details.weightKg > range.maxKg
        ? 'lose'
        : 'maintain'
  return { goal: suggested, range }
}

/** Below the usual healthy range for their height. */
export function isUnderweight(
  details: Pick<Details, 'heightCm' | 'weightKg'>,
): boolean {
  const metres = details.heightCm / 100
  return details.weightKg < HEALTHY_BMI.min * metres * metres
}

export function ageIn(year: number, birthYear: number): number {
  return year - birthYear
}

/** The first thing wrong with a set of details, or null when they are fine. */
export function detailsProblem(details: Details, year: number): string | null {
  const age = ageIn(year, details.birthYear)
  if (
    !Number.isInteger(details.birthYear) ||
    age < LIMITS.age.min ||
    age > LIMITS.age.max
  ) {
    return `Age must be between ${LIMITS.age.min} and ${LIMITS.age.max}`
  }
  if (
    !(details.heightCm >= LIMITS.heightCm.min) ||
    !(details.heightCm <= LIMITS.heightCm.max)
  ) {
    return `Height must be between ${LIMITS.heightCm.min} and ${LIMITS.heightCm.max} cm`
  }
  if (
    !(details.weightKg >= LIMITS.weightKg.min) ||
    !(details.weightKg <= LIMITS.weightKg.max)
  ) {
    return `Weight must be between ${LIMITS.weightKg.min} and ${LIMITS.weightKg.max} kg`
  }
  return null
}

const CM_PER_INCH = 2.54
const KG_PER_LB = 0.45359237

export function feetInchesToCm(feet: number, inches: number): number {
  return (feet * 12 + inches) * CM_PER_INCH
}

export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  const total = Math.round(cm / CM_PER_INCH)
  return { feet: Math.floor(total / 12), inches: total % 12 }
}

export function lbToKg(lb: number): number {
  return lb * KG_PER_LB
}

export function kgToLb(kg: number): number {
  return kg / KG_PER_LB
}

const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/

export function isClockTime(value: string): boolean {
  return CLOCK_TIME.test(value)
}

/** Which local notifications the phone schedules, see `use-reminders.ts`. */
export const reminders = v.object({
  // An evening nudge on days with nothing logged yet.
  log: v.boolean(),
  // `HH:MM` on the phone's clock.
  logTime: v.string(),
  // A morning note on days with something planned.
  plan: v.boolean(),
  // A nudge when a week has passed since the last weigh-in.
  weighIn: v.boolean(),
})
export type Reminders = Infer<typeof reminders>
