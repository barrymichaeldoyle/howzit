import { useAuth, useUser } from '@clerk/expo'
import { useConvexAuth } from 'convex/react'
import * as Haptics from 'expo-haptics'
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router'
import {
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react'
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native'
import Animated, {
  type CSSTransitionProperties,
  FadeInDown,
  FadeInLeft,
  FadeInRight,
  FadeOut,
} from 'react-native-reanimated'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { Field } from '@/components/field'
import { askGarminConsent } from '@/components/garmin-card'
import { Icon, type IconName } from '@/components/icon'
import { VoiceMeter } from '@/components/voice-meter'
import { Option } from '@/components/option'
import { ThemedText } from '@/components/themed-text'
import { WelcomeHero } from '@/components/welcome-hero'
import { isEvening } from '@/convex/lib/greeting'
import { suggestActivity } from '@/convex/lib/healthImport'
import { ARRIVE_MS, EASE_OUT, LEAVE_MS } from '@/constants/motion'
import { Spacing } from '@/constants/theme'
import { packDraft, unpackDraft } from '@/lib/draft'
import { clearDraft, readDraft, writeDraft } from '@/lib/draft-store'
import { sentenceLines } from '@/lib/format'
import { localDay } from '@/convex/lib/day'
import { kjToKcal, type EnergyUnit } from '@/convex/lib/energy'
import {
  ACTIVITY_LABELS,
  aimFields,
  aimLabel,
  aimOf,
  cmToFeetInches,
  detailsProblem,
  feetInchesToCm,
  isLater,
  isUnderweight,
  kgToLb,
  lbToKg,
  LIMITS,
  suggestWeightGoal,
  type Activity,
  type Alcohol,
  type Details,
  type Focus,
  type Lifestyle,
  type LifeStage,
  type Sex,
  type SleepKind,
  type Smoking,
  type WeightSuggestion,
} from '@/convex/lib/person'
import type { Tracking } from '@/convex/lib/tracking'
import { unitOf } from '@/convex/lib/weight'
import {
  averageRange,
  computeTargets,
  proteinRange,
} from '@/convex/lib/targets'
import {
  useAnswerLater,
  useCompleteOnboarding,
  useSetWeightUnit,
  useProfile,
  useUpdateDetails,
} from '@/hooks/use-profile'
import { useConnectGarmin, useGarminStatus } from '@/hooks/use-garmin'
import { useConnectHealth } from '@/hooks/use-health'
import { useDictation } from '@/hooks/use-dictation'
import { useTheme } from '@/hooks/use-theme'
import {
  healthAvailable,
  readHealthProfile,
  readRecentActivity,
} from '@/lib/health'
import { problemText } from '@/lib/problem'
import { deviceRegion } from '@/lib/device-region'
import { unitsFor } from '@/lib/units'

type Step =
  | 'welcome'
  | 'name'
  | 'health'
  | 'garmin'
  | 'sex'
  | 'age'
  | 'body'
  | 'activity'
  | 'stage'
  | 'sleep'
  | 'habits'
  | 'goal'
  | 'focus'
  | 'moves'
  | 'notes'
  | 'usual'
  | 'unit'
  | 'track'
  | 'summary'

const STEPS: readonly Step[] = [
  'welcome',
  'name',
  'health',
  'garmin',
  'sex',
  'age',
  'body',
  'activity',
  'stage',
  'sleep',
  'habits',
  'goal',
  'focus',
  'moves',
  'notes',
  'usual',
  'unit',
  'track',
  'summary',
]

// A new account is never asked its name. Sign in with Apple already offers
// one, and App Review guideline 4 does not allow asking for it again.
const FRESH_STEPS = STEPS.filter((step) => step !== 'name')

type WeightGoal = WeightSuggestion['goal']

type Answers = {
  name: string
  // Where the weight should go, and what the training is for.
  goal: WeightGoal | null
  focus: Focus[]
  sex: Sex | null
  age: string
  metric: boolean
  // Centimetres when metric, otherwise feet and inches.
  height: string
  inches: string
  // Kilograms when metric, otherwise pounds.
  weight: string
  activity: Activity | null
  lifeStage: LifeStage
  // The person's own account of their pregnancy, birth or feeding.
  stageNotes: string
  moves: string
  notes: string
  // What they eat most days, in their own words. Saved as a memory, so
  // "my usual breakfast" works from the first day.
  usual: string
  // How they sleep, and why when it is not well.
  sleep: SleepKind | null
  sleepNotes: string
  alcohol: Alcohol | null
  smoking: Smoking | null
  habitNotes: string
  energyUnit: EnergyUnit
  // The questions Apple Health answered, so each can say where it came from.
  fromHealth: string[]
  // The finer figures they want on Today, past energy and protein.
  track: (keyof Tracking)[]
}

const WEIGHT_GOALS: { value: WeightGoal; label: string; detail: string }[] = [
  {
    value: 'lose',
    label: 'Go down',
    detail: 'Lose fat, slowly enough to keep it off',
  },
  {
    value: 'maintain',
    label: 'Stay about the same',
    detail: 'Hold steady, or swap fat for muscle at the same weight',
  },
  { value: 'gain', label: 'Go up', detail: 'Put on weight or size' },
]
const FOCUS_OPTIONS: { value: Focus; label: string; detail: string }[] = [
  {
    value: 'muscle',
    label: 'Build muscle or strength',
    detail: 'More protein, to feed the training',
  },
  {
    value: 'event',
    label: 'Train for an event',
    detail: 'A race, a long hike, a season of sport',
  },
]
const TRACK_OPTIONS: {
  value: keyof Tracking
  label: string
  detail: string
}[] = [
  {
    value: 'fibre',
    label: 'Fibre',
    detail: 'Good for gut and heart. Aim for 25 g',
  },
  {
    value: 'satFat',
    label: 'Saturated fat',
    detail: 'Worth watching for cholesterol. Under 20 g',
  },
  { value: 'water', label: 'Water', detail: 'Eight glasses, one tap each' },
]
const SEXES: { value: Sex; label: string }[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'unspecified', label: 'Rather not say' },
]
const ACTIVITIES: { value: Activity; detail: string }[] = [
  { value: 'sedentary', detail: 'Desk job, little exercise' },
  { value: 'light', detail: 'Some walking, exercise once or twice a week' },
  { value: 'moderate', detail: 'Exercise three to five times a week' },
  { value: 'active', detail: 'Physical job or hard training most days' },
]
const STAGES: { value: LifeStage; label: string; detail?: string }[] = [
  { value: 'none', label: 'None of these' },
  { value: 'pregnant', label: 'Pregnant' },
  {
    value: 'breastfeeding',
    label: 'Breastfeeding',
    detail: 'However long ago the birth was',
  },
  {
    value: 'postpartum',
    label: 'Recently pregnant',
    detail: 'A birth or a loss in the last 3 months, and not breastfeeding',
  },
]

const SLEEPS: { value: SleepKind; label: string; detail?: string }[] = [
  { value: 'fine', label: 'Well enough' },
  {
    value: 'broken',
    label: 'Short or broken',
    detail: 'A baby, pain, stress, or just not enough hours',
  },
  {
    value: 'varies',
    label: 'It keeps changing',
    detail: 'Shift work, travel, on call',
  },
]
const ALCOHOLS: { value: Alcohol; label: string }[] = [
  { value: 'none', label: 'Never' },
  { value: 'sometimes', label: 'Now and then' },
  { value: 'weekly', label: 'Most weeks' },
  { value: 'daily', label: 'Most days' },
]
const SMOKINGS: { value: Smoking; label: string }[] = [
  { value: 'no', label: 'No' },
  { value: 'yes', label: 'Yes' },
  { value: 'quit', label: 'Quit recently' },
]

/** Whether there is something about drinking or smoking to say more on. */
function hasHabit(answers: Pick<Answers, 'alcohol' | 'smoking'>): boolean {
  return (
    (answers.alcohol !== null && answers.alcohol !== 'none') ||
    answers.smoking === 'yes' ||
    answers.smoking === 'quit'
  )
}

/** The sleep and habit answers to save. Reasons only go with an answer. */
function lifestyleOf(
  answers: Pick<
    Answers,
    'sleep' | 'sleepNotes' | 'alcohol' | 'smoking' | 'habitNotes'
  >,
): Lifestyle {
  return {
    ...(answers.sleep === null ? {} : { sleep: answers.sleep }),
    ...(answers.sleep === null || answers.sleep === 'fine'
      ? {}
      : { sleepNotes: answers.sleepNotes }),
    ...(answers.alcohol === null ? {} : { alcohol: answers.alcohol }),
    ...(answers.smoking === null ? {} : { smoking: answers.smoking }),
    ...(hasHabit(answers) ? { habitNotes: answers.habitNotes } : {}),
  }
}

/** Whether the pregnancy question is put to someone. */
function asksStage(sex: Sex | null): boolean {
  return sex === 'female'
}

// What to write about each stage, as a prompt in the empty box.
const STAGE_PROMPTS: Record<Exclude<LifeStage, 'none'>, string> = {
  pregnant: 'For example: due in March, first baby, bad morning sickness',
  breastfeeding:
    'For example: baby is 4 months old, feeding about half formula',
  postpartum:
    'For example: caesarean 4 weeks ago, some complications, not cleared to train yet',
}
const UNITS: { value: EnergyUnit; label: string; detail: string }[] = [
  {
    value: 'kcal',
    label: 'Calories',
    detail: 'What most gyms, trainers and fitness apps use',
  },
  { value: 'kJ', label: 'Kilojoules', detail: 'What some food labels use' },
]
// Only offered to women.
const FEMALE_IDEAS = ['Menopause or perimenopause']
const NOTE_GROUPS = [
  {
    title: 'Food',
    ideas: [
      'Vegetarian',
      'Vegan',
      'Pescatarian',
      'Halal',
      'Kosher',
      'Gluten free',
      'Dairy free',
      'Lactose intolerant',
      'Nut allergy',
      'Shellfish allergy',
    ],
  },
  {
    title: 'Health',
    ideas: [
      'Diabetes',
      'High blood pressure',
      'High cholesterol',
      'Thyroid condition',
      'Weight-loss medication',
      'History of an eating disorder',
      ...FEMALE_IDEAS,
    ],
  },
  {
    title: 'Body and movement',
    ideas: [
      'Recovering from an injury',
      'Limited mobility',
      'Wheelchair user',
      'Chronic pain',
    ],
  },
]
// What they do, where they can do it, and whether they want to at all.
const MOVE_GROUPS = [
  {
    title: 'What you do',
    ideas: [
      'Walking',
      'Running',
      'Gym',
      'Cycling',
      'Swimming',
      'Hiking',
      'Padel',
      'Climbing',
      'Yoga or Pilates',
      'Team sport',
    ],
  },
  {
    title: 'What you have',
    ideas: ['Gym membership', 'Weights at home', 'No equipment'],
  },
  {
    title: 'Or',
    ideas: ['Not exercising yet', 'Just here for the food side'],
  },
]
// The answers the formula behind the targets knows nothing about.
const CARE_IDEAS = NOTE_GROUPS.filter(({ title }) => title !== 'Food').flatMap(
  ({ ideas }) => ideas,
)

// What connecting shares, said before Apple's own sheet asks.
const HEALTH_READS: { icon: IconName; label: string; detail: string }[] = [
  {
    icon: 'moon',
    label: 'Sleep and recovery',
    detail: 'Time asleep, resting heart rate and HRV, so I know a rough night',
  },
  {
    icon: 'walk',
    label: 'Movement',
    detail: 'Steps and active energy. Workouts go into your log for you',
  },
  {
    icon: 'pulse',
    label: 'Your details',
    detail:
      'Weight, height, date of birth and sex, to fill in the next questions',
  },
]

const TITLES: Record<Step, string> = {
  welcome: 'Howzit',
  name: 'What should I call you?',
  health: 'Your Apple Health data',
  garmin: 'Do you use a Garmin?',
  goal: 'Where should your weight go?',
  focus: 'Training for anything?',
  sex: 'What is your sex?',
  age: 'How old are you?',
  body: 'Your height and weight',
  activity: 'How active are you?',
  stage: 'Is any of this you?',
  sleep: 'How are you sleeping?',
  habits: 'Do you drink or smoke?',
  moves: 'How do you like to move?',
  notes: 'Anything I should know?',
  usual: 'What do you usually eat?',
  unit: 'How do you count energy?',
  track: 'Anything else to keep an eye on?',
  summary: 'Your starting targets',
}

// How one question hands over to the next, in milliseconds. The old one
// fades out quickly, then the new heading slides in with its answers a
// beat behind it.
const BODY_LAG_MS = 70
// How long a tapped choice stays on screen, lit, before moving on.
const CHOSEN_MS = 180

// One or two short sentences. Anything longer goes unread.
const HINTS: Partial<Record<Step, string>> = {
  health:
    'Sleep, steps and training change what your body needs. Apple asks next which of these I may read.',
  garmin:
    'Link it and your sleep, steps and workouts arrive without you logging a thing.',
  sex: 'Bodies burn energy differently. "Rather not say" uses a middle figure.',
  age: 'Energy needs change with age.',
  body: 'A recent guess is fine. You can update it any time.',
  stage: 'Each changes what is safe. Tell me in the chat when it changes.',
  sleep:
    'Rest changes appetite and how hard to train. If nights are rough, I plan around them.',
  habits:
    'No judgement, and you can skip this. Drinks carry energy and smoking changes appetite, so it helps me get your numbers right.',
  usual:
    'Most people eat the same few things. Tell me yours and "my usual breakfast" is enough to log it.',
  focus: 'Pick any that fit, or none.',
  track:
    'Energy and protein are always there. Add any of these if you like, or none. You can change it in Profile.',
  moves: 'Tap any, or say it your way. It shapes the training I suggest.',
  notes: 'In your own words. The more I know, the better I can help.',
}

/** A weight in the units the person reads. */
function weightText(kg: number, metric: boolean): string {
  return metric ? `${Math.round(kg)} kg` : `${Math.round(kgToLb(kg))} lb`
}

// Words in the notes that mean a healthy-range verdict could do harm.
const NO_VERDICT = /eating disorder|anorexi|bulimi|binge/i

/** Help for someone who does not know which way their weight should go. */
function suggestionText(
  { goal, range }: WeightSuggestion,
  metric: boolean,
): string {
  if (range === null) {
    return 'Staying about the same is the safe choice for now.'
  }
  const band = `The usual healthy range for your height is ${Math.round(metric ? range.minKg : kgToLb(range.minKg))} to ${weightText(range.maxKg, metric)}.`
  const verdict = {
    lose: 'You are above it, so going down fits.',
    gain: 'You are below it, so going up fits.',
    maintain:
      'You are inside it. To change shape, stay the same and add muscle on the next step.',
  }[goal]
  return `${band} ${verdict} A rule of thumb: it cannot tell muscle from fat.`
}

function number(text: string): number {
  return Number(text.trim().replace(',', '.'))
}

function fromProfile(
  profile: NonNullable<ReturnType<typeof useProfile>>,
  year: number,
  editing: boolean,
  // From the Apple or Google account they signed in with, when it has one.
  givenName = '',
): Answers {
  // The phone's region is the first guess at units. Both can be changed.
  const units = unitsFor(deviceRegion())
  // Once chosen, the person's own choice wins over the region's.
  const metric =
    editing && profile.weightUnit !== undefined
      ? profile.weightUnit === 'kg'
      : units.metric
  const { heightCm, weightKg } = profile
  const imperial = heightCm === undefined ? null : cmToFeetInches(heightCm)
  const aim =
    profile.goal === undefined
      ? null
      : aimFields(aimOf({ goal: profile.goal, focus: profile.focus }))
  return {
    name: profile.name ?? givenName.slice(0, LIMITS.name.max),
    goal: aim?.goal ?? null,
    focus: aim?.focus ?? [],
    sex: profile.sex ?? null,
    age:
      profile.birthYear === undefined ? '' : String(year - profile.birthYear),
    metric,
    height:
      heightCm === undefined || imperial === null
        ? ''
        : String(metric ? Math.round(heightCm) : imperial.feet),
    inches: metric || imperial === null ? '' : String(imperial.inches),
    weight:
      weightKg === undefined
        ? ''
        : String(
            metric
              ? Math.round(weightKg * 10) / 10
              : Math.round(kgToLb(weightKg)),
          ),
    activity: profile.activity ?? null,
    lifeStage: profile.lifeStage ?? 'none',
    stageNotes: '',
    moves: profile.moves ?? '',
    notes: profile.notes ?? '',
    usual: '',
    sleep: profile.sleep ?? null,
    sleepNotes: profile.sleepNotes ?? '',
    alcohol: profile.alcohol ?? null,
    smoking: profile.smoking ?? null,
    habitNotes: profile.habitNotes ?? '',
    // A new profile is created in kilojoules, which is nobody's choice yet.
    energyUnit: editing ? profile.energyUnit : units.energyUnit,
    fromHealth: [],
    track: [],
  }
}

/** Height and weight in metric, whichever units they were typed in. */
function measures(answers: Answers): { heightCm: number; weightKg: number } {
  return {
    heightCm: answers.metric
      ? number(answers.height)
      : feetInchesToCm(number(answers.height), number(answers.inches || '0')),
    weightKg: answers.metric
      ? number(answers.weight)
      : lbToKg(number(answers.weight)),
  }
}

/** Which of the questions Apple Health can answer have a usable answer. */
function answeredIn(answers: Answers) {
  const age = number(answers.age)
  const { heightCm, weightKg } = measures(answers)
  return {
    sex: answers.sex !== null,
    age:
      age >= LIMITS.age.min && age <= LIMITS.age.max && Number.isInteger(age),
    body:
      heightCm >= LIMITS.heightCm.min &&
      heightCm <= LIMITS.heightCm.max &&
      weightKg >= LIMITS.weightKg.min &&
      weightKg <= LIMITS.weightKg.max,
  }
}

function toDetails(
  answers: Answers,
  year: number,
): (Details & { focus: Focus[] }) | null {
  const { goal, sex, activity } = answers
  if (goal === null || sex === null || activity === null) {
    return null
  }
  return {
    goal,
    focus: answers.focus,
    sex,
    activity,
    lifeStage: asksStage(sex) ? answers.lifeStage : 'none',
    birthYear: year - number(answers.age),
    ...measures(answers),
  }
}

export default function OnboardingScreen() {
  const { isLoaded, isSignedIn } = useAuth({ treatPendingAsSignedOut: false })
  const { isAuthenticated } = useConvexAuth()
  const profile = useProfile()

  if (!isLoaded) {
    return null
  }
  if (!isSignedIn) {
    return <Redirect href="/sign-in" />
  }
  // The form is seeded from the profile once, so wait until it has loaded.
  if (!isAuthenticated || profile === undefined || profile === null) {
    return null
  }
  return <Questions profile={profile} />
}

function Questions({
  profile,
}: {
  profile: NonNullable<ReturnType<typeof useProfile>>
}) {
  const theme = useTheme()
  const router = useRouter()
  const {
    edit,
    later: fromToday,
    step: start,
  } = useLocalSearchParams<{
    edit?: string
    later?: string
    step?: string
  }>()
  const editing = edit === '1'
  // Today's card asks one question left out of onboarding, saves it on
  // its own and goes back.
  const later = editing && fromToday === '1' && isLater(start) ? start : null
  const answerLater = useAnswerLater()
  const completeOnboarding = useCompleteOnboarding()
  const setWeightUnit = useSetWeightUnit()
  const updateDetails = useUpdateDetails()
  const connectHealth = useConnectHealth()
  const { user } = useUser()
  const givenName = user?.firstName ?? ''
  const garmin = useGarminStatus()
  const connectGarmin = useConnectGarmin()
  // Android, or an iPad without Health, is offered Garmin alone.
  const [offersHealth] = useState(() => !editing && healthAvailable())

  const [year] = useState(() => new Date().getFullYear())
  // Someone who closed the app halfway picks up where they stopped.
  const [draft] = useState(() =>
    editing
      ? null
      : unpackDraft(
          readDraft(),
          profile._id,
          Date.now(),
          fromProfile(profile, year, false, givenName),
          FRESH_STEPS,
        ),
  )
  const [answers, setAnswers] = useState(
    () =>
      draft?.answers ??
      fromProfile(profile, year, editing, editing ? '' : givenName),
  )
  // Editing opens on the summary, which links to each answer.
  const [current, setCurrent] = useState<Step>(
    later !== null
      ? later
      : editing
        ? 'summary'
        : ((draft?.step as Step | undefined) ?? 'welcome'),
  )
  const [forward, setForward] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const finished = useRef(false)
  // Saved a moment after the last change, not on every keystroke.
  useEffect(() => {
    if (editing) {
      return
    }
    const timer = setTimeout(() => {
      // Not after finishing, or the next account on this phone to sign
      // up would find a draft waiting.
      if (!finished.current) {
        writeDraft(packDraft(profile._id, current, answers, Date.now()))
      }
    }, 400)
    return () => clearTimeout(timer)
  }, [editing, profile._id, current, answers])

  const set = (change: Partial<Answers>) =>
    setAnswers((before) => ({ ...before, ...change }))
  // One recogniser for the screen, writing into the box it was started
  // from. Only one free-text box shows at a time.
  const dictating = useRef<'notes' | 'moves' | 'usual'>('notes')
  const dictation = useDictation((text) =>
    set({ [dictating.current]: text.slice(0, LIMITS.notes.max) }),
  )

  const age = number(answers.age)
  const { heightCm, weightKg } = measures(answers)
  const answered = answeredIn(answers)
  // A question Apple Health answered in full is not asked. The summary
  // shows what was filled in, and each can be opened from there. The
  // activity level is only a suggestion, so that one is still asked.
  const skipped = editing
    ? []
    : (['sex', 'age', 'body'] as const).filter(
        (one) => answers.fromHealth.includes(one) && answered[one],
      )
  // Opened from the summary, which is where it goes back to.
  const revisiting = skipped.some((one) => one === current)

  const everyStep: Step[] = [
    ...(editing ? (['name'] as const) : (['welcome'] as const)),
    // Every source the phone can connect, before the questions Apple
    // Health can answer.
    ...(offersHealth ? (['health'] as const) : []),
    ...(!editing && garmin !== null ? (['garmin'] as const) : []),
    'sex',
    'age',
    'body',
    'activity',
    ...(asksStage(answers.sex) ? (['stage'] as const) : []),
    // Sleep, habits, exercise and usual meals are asked on Today in the
    // days after, see `laterQuestion`. Editing still reaches them.
    ...(editing ? (['sleep', 'habits'] as const) : []),
    // Before the goal, so what they say here can shape how it is asked.
    'notes',
    'goal',
    'focus',
    ...(editing ? (['moves'] as const) : []),
    ...(later === 'usual' ? (['usual'] as const) : []),
    ...(editing ? [] : (['unit'] as const)),
    'summary',
  ]
  const steps = everyStep.filter(
    (one) => one === current || !skipped.some((left) => left === one),
  )
  // The list changes with the answers, so the place is kept by name.
  const step = steps.includes(current) ? current : 'summary'
  const index = steps.indexOf(step)
  const details = toDetails(answers, year)
  const problem = details === null ? null : detailsProblem(details, year)

  const ready: Record<Step, boolean> = {
    welcome: true,
    health: true,
    garmin: true,
    name: answers.name.length <= LIMITS.name.max,
    goal: answers.goal !== null,
    focus: true,
    ...answered,
    activity: answers.activity !== null,
    stage: answers.stageNotes.length <= LIMITS.notes.max,
    sleep: answers.sleepNotes.length <= LIMITS.notes.max,
    habits: answers.habitNotes.length <= LIMITS.notes.max,
    notes: answers.notes.length <= LIMITS.notes.max,
    moves: answers.moves.length <= LIMITS.notes.max,
    usual: answers.usual.length <= LIMITS.notes.max,
    unit: true,
    track: true,
    summary: details !== null && problem === null,
  }

  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  // Set while a tapped choice is on its way to the next question.
  const moving = useRef(false)

  const go = (to: Step) => {
    // Moving on keeps what was heard and stops listening.
    dictation.stop()
    scroll.current?.scrollTo({ y: 0, animated: false })
    setError(null)
    setForward(steps.indexOf(to) > index)
    setCurrent(to)
  }
  const next = () => {
    if (later !== null) {
      void saveLater()
      return
    }
    if (editing) {
      // Each answer returns to the summary. An answer that brings the
      // pregnancy question with it is the exception.
      go(step === 'sex' && asksStage(answers.sex) ? 'stage' : 'summary')
      return
    }
    go(revisiting ? 'summary' : (steps[index + 1] ?? 'summary'))
  }
  const back = () => {
    if (later !== null) {
      router.back()
      return
    }
    if (revisiting) {
      go('summary')
      return
    }
    if (editing) {
      if (step === 'summary') {
        router.back()
      } else {
        go('summary')
      }
      return
    }
    const previous = steps[index - 1]
    if (previous !== undefined) {
      go(previous)
    }
  }

  /** Records a choice and moves on, so a tap is all a question needs. */
  const choose = (change: Partial<Answers>) => {
    if (moving.current) {
      return
    }
    if (later !== null) {
      void Haptics.selectionAsync()
      set(change)
      void saveLater(change)
      return
    }
    moving.current = true
    void Haptics.selectionAsync()
    set(change)
    const to =
      editing || revisiting
        ? change.sex !== undefined && asksStage(change.sex)
          ? 'stage'
          : 'summary'
        : (steps[index + 1] ?? 'summary')
    // A pause, so the choice is seen to land before the screen moves.
    setTimeout(() => {
      moving.current = false
      go(to)
    }, CHOSEN_MS)
  }

  /**
   * Shows Apple's sheet, then fills in what Apple Health already knows
   * and moves on, whatever was allowed. Only blank answers are filled, and
   * each stays open to change.
   */
  const connect = async () => {
    setSaving(true)
    setError(null)
    let known = answers
    let filled: string[] = []
    try {
      await connectHealth()
      const found = await readHealthProfile()
      const recent = await readRecentActivity(localDay(new Date()))
      const change: Partial<Answers> = {}
      const fromHealth: string[] = []
      if (answers.sex === null && found.sex !== undefined) {
        change.sex = found.sex
        fromHealth.push('sex')
      }
      const years =
        found.birthYear === undefined ? undefined : year - found.birthYear
      if (
        answers.age === '' &&
        years !== undefined &&
        years >= LIMITS.age.min &&
        years <= LIMITS.age.max
      ) {
        change.age = String(years)
        fromHealth.push('age')
      }
      const { heightCm: cm, weightKg: kg } = found
      if (answers.height === '' && cm !== undefined) {
        const imperial = cmToFeetInches(cm)
        change.height = String(answers.metric ? Math.round(cm) : imperial.feet)
        change.inches = answers.metric ? '' : String(imperial.inches)
        fromHealth.push('body')
      }
      if (answers.weight === '' && kg !== undefined) {
        change.weight = String(
          answers.metric ? Math.round(kg * 10) / 10 : Math.round(kgToLb(kg)),
        )
        fromHealth.push('body')
      }
      const activity = suggestActivity(recent)
      if (answers.activity === null && activity !== null) {
        change.activity = activity
        fromHealth.push('activity')
      }
      known = { ...answers, ...change }
      // A weight without a height is half an answer, so that question is
      // still the person's to finish. Counted as Health's, it would leave
      // the list as they typed the rest and skip what follows it.
      const whole = answeredIn(known)
      filled = fromHealth.filter((one) => one !== 'body' || whole.body)
      set({ ...change, fromHealth: filled })
    } catch {
      // The questions that follow cover everything Apple Health would have
      // filled in, and Profile offers it again.
    }
    setSaving(false)
    // The next question still open. The list on screen does not know yet
    // what was just filled in.
    const done = answeredIn(known)
    const settled = (['sex', 'age', 'body'] as const).filter(
      (one) => filled.includes(one) && done[one],
    )
    go(
      everyStep
        .slice(everyStep.indexOf('health') + 1)
        .find((one) => !settled.some((left) => left === one)) ?? 'summary',
    )
  }

  const connectWatch = async () => {
    setSaving(true)
    setError(null)
    try {
      const result = await connectGarmin()
      if (result === 'connected') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      } else if (result === 'failed') {
        setError(
          'Garmin did not finish connecting. You can try again later in Profile.',
        )
      }
    } catch (caught) {
      setError(
        problemText(
          caught,
          'Garmin did not connect. You can try again later in Profile.',
        ),
      )
    } finally {
      setSaving(false)
    }
  }

  /** Saves Today's one question and goes back there. */
  const saveLater = async (change: Partial<Answers> = {}) => {
    if (later === null) {
      return
    }
    const given = { ...answers, ...change }
    setSaving(true)
    setError(null)
    try {
      await answerLater({
        question: later,
        day: localDay(new Date()),
        lifestyle: lifestyleOf(given),
        text:
          later === 'usual'
            ? given.usual
            : later === 'moves'
              ? given.moves
              : '',
      })
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      router.back()
    } catch (caught) {
      setError(problemText(caught, 'That did not save. Check your connection.'))
      setSaving(false)
    }
  }

  const finish = async () => {
    if (details === null) {
      return
    }
    setSaving(true)
    setError(null)
    try {
      const shared = {
        ...details,
        name: answers.name,
        day: localDay(new Date()),
      }
      const stageNotes =
        details.lifeStage !== 'none' && answers.stageNotes.trim() !== ''
          ? { stageNotes: answers.stageNotes }
          : {}
      const lifestyle = lifestyleOf(answers)
      if (editing) {
        await updateDetails({
          ...shared,
          ...stageNotes,
          notes: answers.notes,
          moves: answers.moves,
          lifestyle,
        })
        const weightUnit = answers.metric ? 'kg' : 'lb'
        if (weightUnit !== unitOf(profile)) {
          await setWeightUnit({ weightUnit })
        }
        router.back()
      } else {
        await completeOnboarding({
          ...shared,
          energyUnit: answers.energyUnit,
          weightUnit: answers.metric ? 'kg' : 'lb',
          notes: answers.notes,
          ...stageNotes,
          ...(answers.moves.trim() === '' ? {} : { moves: answers.moves }),
          ...(answers.usual.trim() === '' ? {} : { usual: answers.usual }),
          lifestyle,
          tracking: {
            fibre: answers.track.includes('fibre'),
            satFat: answers.track.includes('satFat'),
            water: answers.track.includes('water'),
          },
          evening: isEvening(new Date().getHours()),
        })
        finished.current = true
        clearDraft()
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
        router.replace('/')
      }
    } catch (caught) {
      setError(problemText(caught, 'That did not save. Check your connection.'))
      setSaving(false)
    }
  }

  const setMetric = (metric: boolean) => {
    if (metric === answers.metric) {
      return
    }
    // Carry the figures across so nothing typed is lost.
    const hasHeight = heightCm > 0
    const hasWeight = weightKg > 0
    if (metric) {
      set({
        metric,
        height: hasHeight ? String(Math.round(heightCm)) : '',
        inches: '',
        weight: hasWeight ? String(Math.round(weightKg * 10) / 10) : '',
      })
    } else {
      const imperial = cmToFeetInches(heightCm)
      set({
        metric,
        height: hasHeight ? String(imperial.feet) : '',
        inches: hasHeight ? String(imperial.inches) : '',
        weight: hasWeight ? String(Math.round(kgToLb(weightKg))) : '',
      })
    }
  }

  /** A free-text answer with shortcuts that add to it. */
  const ideaBox = (
    field: 'notes' | 'moves' | 'usual',
    groups: { title: string; ideas: string[] }[],
    label: string,
    placeholder: string,
  ) => (
    <>
      <View>
        <TextInput
          accessibilityLabel={label}
          value={answers[field]}
          onChangeText={(text) => set({ [field]: text })}
          placeholder={dictation.listening ? 'Listening…' : placeholder}
          placeholderTextColor={theme.textSecondary}
          selectionColor={theme.accent}
          multiline
          maxLength={LIMITS.notes.max}
          style={[
            styles.notes,
            styles.dictatable,
            { color: theme.text, backgroundColor: theme.backgroundElement },
          ]}
        />
        {/* Talking is quicker than typing this much, and the keyboard's
            own microphone is easy to miss. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            dictation.listening ? 'Finish dictating' : `Dictate: ${label}`
          }
          onPress={() => {
            if (dictation.listening) {
              dictation.stop()
              return
            }
            dictating.current = field
            void dictation.start(answers[field])
          }}
          hitSlop={8}
          style={[
            styles.mic,
            {
              backgroundColor: dictation.listening
                ? theme.accent
                : theme.raised,
            },
          ]}
        >
          <Icon
            name={dictation.listening ? 'check' : 'mic'}
            color={dictation.listening ? theme.onAccent : theme.textSecondary}
            size={18}
          />
        </Pressable>
      </View>
      {dictation.listening && <VoiceMeter hint={null} />}
      {dictation.error !== null && (
        <ThemedText type="small" themeColor="accent" accessibilityRole="alert">
          {dictation.error}
        </ThemedText>
      )}
      {groups.map(({ title, ideas }) => {
        const open = ideas.filter(
          (idea) =>
            !answers[field].includes(idea) &&
            (!FEMALE_IDEAS.includes(idea) || asksStage(answers.sex)) &&
            answers[field].length + idea.length + 2 <= LIMITS.notes.max,
        )
        if (open.length === 0) {
          return null
        }
        return (
          <View key={title} style={styles.group}>
            <ThemedText type="small" themeColor="textSecondary">
              {title}
            </ThemedText>
            <View style={styles.chips}>
              {open.map((idea) => (
                <Pressable
                  key={idea}
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${idea}`}
                  onPress={() => {
                    void Haptics.selectionAsync()
                    const text = answers[field].trim()
                    set({ [field]: text === '' ? idea : `${text}, ${idea}` })
                  }}
                  style={[
                    styles.chip,
                    { backgroundColor: theme.backgroundElement },
                  ]}
                >
                  <ThemedText type="label">{idea}</ThemedText>
                </Pressable>
              ))}
            </View>
          </View>
        )
      })}
    </>
  )

  /** A box for the story behind an answer, shown once there is one. */
  const moreBox = (
    field: 'sleepNotes' | 'habitNotes',
    title: string,
    label: string,
    placeholder: string,
  ) => (
    <Animated.View
      entering={FadeInDown.duration(ARRIVE_MS).easing(EASE_OUT)}
      style={styles.group}
    >
      <ThemedText type="label">{title}</ThemedText>
      <TextInput
        accessibilityLabel={label}
        value={answers[field]}
        onChangeText={(text) => set({ [field]: text })}
        placeholder={placeholder}
        placeholderTextColor={theme.textSecondary}
        selectionColor={theme.accent}
        multiline
        maxLength={LIMITS.notes.max}
        style={[
          styles.notes,
          { color: theme.text, backgroundColor: theme.backgroundElement },
        ]}
      />
    </Animated.View>
  )

  /** One question answered by a row of chips. Tapping the lit one clears it. */
  const choiceRow = <Value extends string>(
    title: string,
    options: { value: Value; label: string }[],
    chosen: Value | null,
    pick: (value: Value | null) => void,
  ) => (
    <View style={styles.group} accessibilityRole="radiogroup">
      <ThemedText type="label">{title}</ThemedText>
      <View style={styles.chips}>
        {options.map(({ value, label }) => {
          const selected = chosen === value
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityLabel={`${title}: ${label}`}
              accessibilityState={{ selected }}
              onPress={() => {
                void Haptics.selectionAsync()
                pick(selected ? null : value)
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: selected
                    ? theme.accent
                    : theme.backgroundElement,
                },
              ]}
            >
              <ThemedText
                type="label"
                themeColor={selected ? 'onAccent' : 'text'}
              >
                {label}
              </ThemedText>
            </Pressable>
          )
        })}
      </View>
    </View>
  )

  // Asked on the summary, beside the targets they add to. The step itself
  // is kept for drafts saved while it was one.
  const trackOptions = TRACK_OPTIONS.map(({ value, label, detail }) => {
    const selected = answers.track.includes(value)
    return (
      <Option
        key={value}
        multiple
        label={label}
        detail={detail}
        selected={selected}
        onPress={() => {
          void Haptics.selectionAsync()
          set({
            track: selected
              ? answers.track.filter((one) => one !== value)
              : [...answers.track, value],
          })
        }}
      />
    )
  })

  let body: ReactNode = null
  switch (step) {
    // App Review guideline 5.1.1(iv): what is said before Apple's sheet
    // leads straight to it. One button, a neutral word, nothing to skip.
    case 'health':
      body = (
        <>
          <Reads items={HEALTH_READS} />
          <ThemedText type="small" themeColor="textSecondary">
            What you allow is sent to our server and, if you agreed to it, to
            Anthropic’s Claude, the AI model that writes the coach’s replies.
            Howzit never writes to Apple Health. You can change this in Profile
            at any time.
          </ThemedText>
        </>
      )
      break
    case 'garmin':
      body = (
        <>
          <Card style={styles.sources}>
            <Source
              icon="walk"
              label="Garmin Connect"
              detail="Your Garmin watch, and planned workouts sent to it"
              connected={garmin?.connected === true}
              disabled={saving || garmin === undefined}
              onConnect={() => askGarminConsent(() => void connectWatch())}
            />
          </Card>
          <Reads items={HEALTH_READS.filter(({ icon }) => icon !== 'pulse')} />
          <ThemedText type="small" themeColor="textSecondary">
            These figures are sent to our server and, if you agreed to it, to
            Anthropic’s Claude, the AI model that writes the coach’s replies.
            Howzit writes to Garmin only when you send a planned workout to your
            watch. You can disconnect it in Profile at any time.
          </ThemedText>
        </>
      )
      break
    case 'name':
      body = (
        <Field
          label="First name, if you like"
          value={answers.name}
          onChangeText={(name) => set({ name })}
          autoFocus
          autoCapitalize="words"
          autoComplete="given-name"
          maxLength={LIMITS.name.max}
          returnKeyType="next"
          onSubmitEditing={() => ready.name && next()}
        />
      )
      break
    case 'goal':
      body = (
        <>
          {WEIGHT_GOALS.map(({ value, label, detail }) => (
            <Option
              key={value}
              label={label}
              detail={detail}
              selected={answers.goal === value}
              onPress={() => choose({ goal: value })}
            />
          ))}
          {ready.body && ready.age && (
            <View style={styles.aside}>
              <ThemedText type="label" style={styles.point}>
                Not sure?
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {NO_VERDICT.test(answers.notes)
                  ? 'There is no right answer here. Pick what feels closest and we can work it out in the chat. Your treatment team comes first.'
                  : suggestionText(
                      suggestWeightGoal(
                        {
                          heightCm,
                          weightKg,
                          birthYear: year - age,
                          lifeStage: asksStage(answers.sex)
                            ? answers.lifeStage
                            : 'none',
                        },
                        year,
                      ),
                      answers.metric,
                    )}
              </ThemedText>
            </View>
          )}
        </>
      )
      break
    case 'focus':
      body = FOCUS_OPTIONS.map(({ value, label, detail }) => {
        const selected = answers.focus.includes(value)
        return (
          <Option
            key={value}
            multiple
            label={label}
            detail={detail}
            selected={selected}
            onPress={() => {
              void Haptics.selectionAsync()
              set({
                focus: selected
                  ? answers.focus.filter((one) => one !== value)
                  : [...answers.focus, value],
              })
            }}
          />
        )
      })
      break
    case 'sex':
      body = SEXES.map(({ value, label }) => (
        <Option
          key={value}
          label={label}
          selected={answers.sex === value}
          onPress={() => choose({ sex: value })}
        />
      ))
      break
    case 'age':
      body = (
        <Field
          label="Age"
          unit="years"
          value={answers.age}
          onChangeText={(text) => set({ age: text })}
          autoFocus
          keyboardType="number-pad"
          maxLength={3}
        />
      )
      break
    case 'body':
      body = (
        <>
          <View style={styles.chips}>
            {[
              { metric: true, label: 'cm and kg' },
              { metric: false, label: 'ft and lb' },
            ].map(({ metric, label }) => {
              const selected = answers.metric === metric
              return (
                <Pressable
                  key={label}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => setMetric(metric)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected
                        ? theme.accent
                        : theme.backgroundElement,
                    },
                  ]}
                >
                  <ThemedText
                    type="label"
                    themeColor={selected ? 'onAccent' : 'text'}
                  >
                    {label}
                  </ThemedText>
                </Pressable>
              )
            })}
          </View>
          <View style={styles.row}>
            {answers.metric ? (
              <Field
                label="Height"
                unit="cm"
                value={answers.height}
                onChangeText={(height) => set({ height })}
                autoFocus
                keyboardType="decimal-pad"
                maxLength={5}
              />
            ) : (
              <>
                <Field
                  label="Height"
                  unit="ft"
                  value={answers.height}
                  onChangeText={(height) => set({ height })}
                  autoFocus
                  keyboardType="number-pad"
                  maxLength={1}
                />
                <Field
                  label=" "
                  accessibilityLabel="Height, inches"
                  unit="in"
                  value={answers.inches}
                  onChangeText={(inches) => set({ inches })}
                  keyboardType="number-pad"
                  maxLength={2}
                />
              </>
            )}
          </View>
          <Field
            label="Weight"
            unit={answers.metric ? 'kg' : 'lb'}
            value={answers.weight}
            onChangeText={(weight) => set({ weight })}
            keyboardType="decimal-pad"
            maxLength={5}
          />
        </>
      )
      break
    case 'activity':
      body = ACTIVITIES.map(({ value, detail }) => (
        <Option
          key={value}
          label={ACTIVITY_LABELS[value]}
          detail={detail}
          selected={answers.activity === value}
          onPress={() => choose({ activity: value })}
        />
      ))
      break
    case 'stage':
      body = (
        <>
          {STAGES.map(({ value, label, detail }) => (
            <Option
              key={value}
              label={label}
              {...(detail === undefined ? {} : { detail })}
              selected={answers.lifeStage === value}
              onPress={() => {
                // Everything but "none" has a story worth telling, so those
                // stay on the question and open a box for it.
                if (value === 'none') {
                  choose({ lifeStage: value })
                } else {
                  void Haptics.selectionAsync()
                  set({ lifeStage: value })
                  // The box opens below the fold on a small screen.
                  setTimeout(
                    () => scroll.current?.scrollToEnd({ animated: true }),
                    CHOSEN_MS,
                  )
                }
              }}
            />
          ))}
          {answers.lifeStage !== 'none' && (
            <Animated.View
              entering={FadeInDown.duration(ARRIVE_MS).easing(EASE_OUT)}
              style={styles.group}
            >
              <ThemedText type="label">Tell me more, if you like</ThemedText>
              <TextInput
                accessibilityLabel="More about your pregnancy or birth"
                value={answers.stageNotes}
                onChangeText={(stageNotes) => set({ stageNotes })}
                placeholder={STAGE_PROMPTS[answers.lifeStage]}
                placeholderTextColor={theme.textSecondary}
                selectionColor={theme.accent}
                multiline
                maxLength={LIMITS.notes.max}
                style={[
                  styles.notes,
                  {
                    color: theme.text,
                    backgroundColor: theme.backgroundElement,
                  },
                ]}
              />
            </Animated.View>
          )}
        </>
      )
      break
    case 'sleep':
      body = (
        <>
          {SLEEPS.map(({ value, label, detail }) => (
            <Option
              key={value}
              label={label}
              {...(detail === undefined ? {} : { detail })}
              selected={answers.sleep === value}
              onPress={() => {
                // A rough answer has a reason worth knowing, so it stays
                // on the question and opens a box for it.
                if (value === 'fine') {
                  choose({ sleep: value })
                } else {
                  void Haptics.selectionAsync()
                  set({ sleep: value })
                  setTimeout(
                    () => scroll.current?.scrollToEnd({ animated: true }),
                    CHOSEN_MS,
                  )
                }
              }}
            />
          ))}
          {answers.sleep !== null &&
            answers.sleep !== 'fine' &&
            moreBox(
              'sleepNotes',
              'What is behind it, if you want to say',
              'More about your sleep',
              answers.sleep === 'broken'
                ? 'For example: newborn, up every three hours'
                : 'For example: night shifts, two weeks on and two off',
            )}
        </>
      )
      break
    case 'habits':
      body = (
        <>
          {choiceRow('Alcohol', ALCOHOLS, answers.alcohol, (alcohol) =>
            set({ alcohol }),
          )}
          {choiceRow(
            'Smoking or vaping',
            SMOKINGS,
            answers.smoking,
            (smoking) => set({ smoking }),
          )}
          {hasHabit(answers) &&
            moreBox(
              'habitNotes',
              'Anything to add, if you want to',
              'More about drinking or smoking',
              'For example: a few beers at the weekend, trying to cut down',
            )}
        </>
      )
      break
    case 'notes':
      body = ideaBox(
        'notes',
        NOTE_GROUPS,
        'Anything I should know',
        'For example: allergic to shellfish, no pork, knee surgery in March and still in physio',
      )
      break
    case 'usual':
      body = ideaBox(
        'usual',
        [],
        'What you usually eat',
        'For example: oats and coffee most mornings, a chicken wrap at work, and whatever is cooking for dinner',
      )
      break
    case 'moves':
      body = ideaBox(
        'moves',
        MOVE_GROUPS,
        'How you like to move',
        'For example: padel on Tuesdays, gym near work, want to start running',
      )
      break
    case 'track':
      body = trackOptions
      break
    case 'unit':
      body = (
        <>
          {UNITS.map(({ value, label, detail }) => (
            <Option
              key={value}
              label={label}
              detail={detail}
              selected={answers.energyUnit === value}
              onPress={() => choose({ energyUnit: value })}
            />
          ))}
          {unitsFor(deviceRegion()).labelsInKj && (
            <ThemedText type="small" themeColor="textSecondary">
              Labels here are in kilojoules. Tell me a label either way and I
              will convert it.
            </ThemedText>
          )}
        </>
      )
      break
    case 'summary': {
      if (details === null || problem !== null) {
        body = (
          <ThemedText themeColor="accent">
            {problem ?? 'Some answers are missing. Go back and fill them in.'}
          </ThemedText>
        )
        break
      }
      const targets = computeTargets(details, year, answers.energyUnit)
      const keepsOwn = editing && profile.targetsCustom === true
      const rows: { to: Step; label: string; value: string }[] = [
        {
          to: 'name',
          label: 'Name',
          value: answers.name.trim() || 'Not given',
        },
        {
          to: 'sex',
          label: 'Sex',
          value: SEXES.find(({ value }) => value === details.sex)?.label ?? '',
        },
        { to: 'age', label: 'Age', value: `${age}` },
        {
          to: 'body',
          label: 'Height and weight',
          value: answers.metric
            ? `${Math.round(details.heightCm)} cm, ${Math.round(details.weightKg * 10) / 10} kg`
            : `${answers.height} ft ${answers.inches || '0'} in, ${weightText(details.weightKg, false)}`,
        },
        {
          to: 'activity',
          label: 'Activity',
          value: ACTIVITY_LABELS[details.activity],
        },
        ...(asksStage(details.sex)
          ? [
              {
                to: 'stage' as const,
                label: 'Pregnancy and birth',
                value:
                  STAGES.find(({ value }) => value === details.lifeStage)
                    ?.label ?? '',
              },
            ]
          : []),
        {
          to: 'goal',
          label: 'Weight',
          value:
            WEIGHT_GOALS.find(({ value }) => value === answers.goal)?.label ??
            '',
        },
        {
          to: 'focus',
          label: 'Training',
          value:
            FOCUS_OPTIONS.filter(({ value }) => answers.focus.includes(value))
              .map(({ label }) => label)
              .join(', ') || 'Nothing in particular',
        },
      ]
      rows.push(
        {
          to: 'sleep',
          label: 'Sleep',
          value:
            SLEEPS.find(({ value }) => value === answers.sleep)?.label ??
            'Not said',
        },
        {
          to: 'habits',
          label: 'Drinking and smoking',
          value:
            [
              ALCOHOLS.find(({ value }) => value === answers.alcohol),
              SMOKINGS.find(({ value }) => value === answers.smoking),
            ]
              .map((found, place) =>
                found === undefined
                  ? null
                  : `${place === 0 ? 'Drinks' : 'Smokes'}: ${found.label.toLowerCase()}`,
              )
              .filter((text) => text !== null)
              .join(', ') || 'Not said',
        },
        {
          to: 'moves',
          label: 'Exercise',
          value: answers.moves.trim() || 'Nothing yet',
        },
        {
          to: 'notes',
          label: 'Food, health and anything else',
          value: answers.notes.trim() || 'Nothing yet',
        },
      )
      const protein = proteinRange(targets.proteinG)
      const energy = averageRange(
        targets.energyKj,
        answers.energyUnit,
        details,
        year,
      )
      const shown = (kj: number) =>
        Math.round(answers.energyUnit === 'kJ' ? kj : kjToKcal(kj))
      const care = CARE_IDEAS.some((idea) => answers.notes.includes(idea))
      body = (
        <>
          {editing &&
            rows.map(({ to, label, value }) => (
              <Pressable
                key={to}
                accessibilityRole="button"
                accessibilityLabel={`${label}: ${value}. Change`}
                onPress={() => go(to)}
              >
                <Card style={styles.answer}>
                  <View style={styles.answerText}>
                    <ThemedText type="small" themeColor="textSecondary">
                      {label}
                    </ThemedText>
                    <ThemedText numberOfLines={2}>{value}</ThemedText>
                  </View>
                  <Icon name="forward" color={theme.textSecondary} />
                </Card>
              </Pressable>
            ))}
          {skipped.length > 0 && (
            <View style={styles.filled}>
              <ThemedText type="small" themeColor="textSecondary">
                Filled in from Apple Health. Tap one to change it.
              </ThemedText>
              {rows
                .filter(({ to }) => skipped.some((one) => one === to))
                .map(({ to, label, value }) => (
                  <Pressable
                    key={to}
                    accessibilityRole="button"
                    accessibilityLabel={`${label}: ${value}. Change`}
                    onPress={() => go(to)}
                  >
                    <Card style={styles.answer}>
                      <View style={styles.answerText}>
                        <ThemedText type="small" themeColor="textSecondary">
                          {label}
                        </ThemedText>
                        <ThemedText numberOfLines={2}>{value}</ThemedText>
                      </View>
                      <Icon name="forward" color={theme.textSecondary} />
                    </Card>
                  </Pressable>
                ))}
            </View>
          )}
          {!editing && (
            <ThemedText type="label">{aimLabel(aimOf(details))}</ThemedText>
          )}
          <View style={styles.targets}>
            <Card style={styles.target}>
              <ThemedText type="small" themeColor="textSecondary">
                Energy a day
              </ThemedText>
              <ThemedText type="figure" numberOfLines={1} adjustsFontSizeToFit>
                {`${shown(energy.minKj)} to ${shown(energy.maxKj)}\u00A0${answers.energyUnit}`}
              </ThemedText>
            </Card>
            <Card style={styles.target}>
              <ThemedText type="small" themeColor="textSecondary">
                Protein a day
              </ThemedText>
              <ThemedText type="figure" numberOfLines={1} adjustsFontSizeToFit>
                {`${protein.min} to ${protein.max}\u00A0g`}
              </ThemedText>
            </Card>
          </View>
          {/* Right under the figures, not after the options: App Review
              guideline 1.4.1 wants sources that are easy to find. */}
          <ThemedText
            themeColor="accent"
            accessibilityRole="link"
            onPress={() => router.push('/sources')}
          >
            How this is worked out, with sources
          </ThemedText>
          {!editing && (
            <View style={styles.extras}>
              <ThemedText type="label">Also show on Today</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Any of these, or none. You can change it in Profile.
              </ThemedText>
              {trackOptions}
            </View>
          )}
          <ThemedText themeColor="textSecondary">
            {keepsOwn
              ? 'Your own targets stay as they are. These are what your answers work out to.'
              : 'A starting point, not medical advice. Ask the coach to change it any time.'}
          </ThemedText>
          <ThemedText themeColor="textSecondary">
            This is an average. A day you train gets most of what the session
            burned added to it, and rest days sit lower to make up for it.
          </ThemedText>
          {details.lifeStage === 'postpartum' ? (
            <ThemedText themeColor="textSecondary">
              No fast weight loss while your body recovers. Leave cutting back
              and hard training until your doctor or midwife clears you.
            </ThemedText>
          ) : (
            details.lifeStage !== 'none' && (
              <ThemedText themeColor="textSecondary">
                This allows extra energy and no fast weight loss. Check changes
                to how you eat with your doctor or midwife.
              </ThemedText>
            )
          )}
          {details.goal === 'lose' && isUnderweight(details) && (
            <ThemedText themeColor="textSecondary">
              You are below the usual healthy range, so this holds your weight.
              Talk to your doctor before trying to lose more.
            </ThemedText>
          )}
          {care && (
            <ThemedText themeColor="textSecondary">
              These sums do not know about your health notes. I coach with them
              in mind, but check the targets with your doctor or dietitian.
            </ThemedText>
          )}
        </>
      )
      break
    }
  }

  const last = step === 'summary'
  // Left blank, these questions move on with a skip.
  const empty =
    (step === 'notes' && answers.notes.trim() === '') ||
    (step === 'moves' && answers.moves.trim() === '') ||
    (step === 'usual' && answers.usual.trim() === '') ||
    (step === 'sleep' && answers.sleep === null) ||
    (step === 'habits' && answers.alcohol === null && answers.smoking === null)
  const welcome = step === 'welcome'
  // The welcome is not a question, so it is not counted as one.
  const asked = steps.filter((one): boolean => one !== 'welcome')
  const place = asked.indexOf(step) + 1
  const hint = answers.fromHealth.includes(step)
    ? step === 'activity'
      ? 'Suggested from your recent steps and workouts in Apple Health. Pick another if it is off.'
      : 'Filled in from Apple Health. Change it if it is wrong.'
    : HINTS[step]
  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: theme.background }]}
    >
      <KeyboardAvoidingView style={styles.screen} behavior="padding">
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={back}
            disabled={index === 0 && !editing}
            hitSlop={12}
            style={[styles.back, index === 0 && !editing && styles.hidden]}
          >
            <Icon name="back" color={theme.textSecondary} />
          </Pressable>
          {!editing && !welcome && (
            <View
              style={[styles.track, { backgroundColor: theme.track }]}
              accessibilityRole="progressbar"
              accessibilityLabel={`Step ${place} of ${asked.length}`}
            >
              <Animated.View
                style={[
                  styles.bar,
                  BAR_TRANSITION,
                  { backgroundColor: theme.accent },
                  { width: `${(place / asked.length) * 100}%` },
                ]}
              />
            </View>
          )}
        </View>

        <ScrollView
          ref={scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Animated.View
            key={step}
            entering={(forward ? FadeInRight : FadeInLeft)
              .duration(ARRIVE_MS)
              .delay(LEAVE_MS)
              .easing(EASE_OUT)}
            exiting={FadeOut.duration(LEAVE_MS)}
            style={styles.step}
          >
            {welcome && <WelcomeHero energyUnit={answers.energyUnit} />}
            <ThemedText
              type="title"
              accessibilityRole="header"
              style={welcome && styles.hello}
              // Already 34 pt, so past 1.5x it pushes the choices off screen.
              maxFontSizeMultiplier={1.5}
              // The app's name stays whole on one line at any text size.
              {...(welcome
                ? { numberOfLines: 1, adjustsFontSizeToFit: true }
                : {})}
            >
              {step === 'summary' && editing ? 'Your details' : TITLES[step]}
              {step === 'summary' && !editing && answers.name.trim() !== ''
                ? `, ${answers.name.trim()}`
                : ''}
            </ThemedText>
            {hint !== undefined && (
              <ThemedText themeColor="textSecondary">
                {sentenceLines(hint)}
              </ThemedText>
            )}
            {welcome && (
              <>
                <ThemedText style={styles.pitch}>
                  {sentenceLines(
                    'Tell me what you ate. I will do the counting.',
                  )}
                </ThemedText>
                <ThemedText themeColor="textSecondary">
                  {sentenceLines(
                    'A few questions first, so your targets fit you. It takes about a minute.',
                  )}
                </ThemedText>
              </>
            )}
            <Animated.View
              entering={(forward ? FadeInRight : FadeInLeft)
                .duration(ARRIVE_MS)
                .delay(LEAVE_MS + BODY_LAG_MS)
                .easing(EASE_OUT)}
              style={styles.body}
            >
              {body}
            </Animated.View>
          </Animated.View>
        </ScrollView>

        <View style={styles.footer}>
          {error !== null && (
            <ThemedText
              type="label"
              themeColor="accent"
              accessibilityRole="alert"
            >
              {error}
            </ThemedText>
          )}
          <Button
            label={
              last
                ? editing
                  ? 'Save'
                  : 'Start'
                : later !== null
                  ? empty
                    ? 'Skip'
                    : 'Save'
                  : editing || revisiting
                    ? 'Done'
                    : step === 'welcome'
                      ? 'Get started'
                      : step === 'garmin' && garmin?.connected !== true
                        ? 'Continue without Garmin'
                        : empty
                          ? 'Skip'
                          : step === 'focus' && answers.focus.length === 0
                            ? 'Neither'
                            : step === 'track' && answers.track.length === 0
                              ? 'Just those two'
                              : 'Continue'
            }
            disabled={!ready[step] || saving}
            onPress={
              last
                ? () => void finish()
                : step === 'health'
                  ? () => void connect()
                  : next
            }
            {...(step === 'garmin' && garmin?.connected !== true
              ? { kind: 'quiet' as const }
              : {})}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

// Reanimated runs CSS transitions on an Animated view. They stay out of
// StyleSheet.create, whose types know only React Native's own style props.
const BAR_TRANSITION: CSSTransitionProperties = {
  transitionProperty: 'width',
  transitionDuration: 380,
  transitionTimingFunction: 'ease-out',
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  back: { width: 24, alignItems: 'center' },
  hidden: { opacity: 0 },
  extras: { gap: Spacing.two },
  track: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  bar: { height: 6, borderRadius: 3 },
  content: { padding: Spacing.four, flexGrow: 1 },
  step: { gap: Spacing.three },
  body: { gap: Spacing.three, marginTop: Spacing.three },
  row: { flexDirection: 'row', gap: Spacing.three },
  targets: { gap: Spacing.two },
  target: { alignSelf: 'stretch' },
  answer: { flexDirection: 'row', alignItems: 'center' },
  filled: { gap: Spacing.two },
  reads: { gap: Spacing.three },
  sources: { gap: Spacing.three },
  source: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  connectPill: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  linked: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  read: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three },
  answerText: { flex: 1, gap: 2 },
  point: { fontSize: 17, lineHeight: 22 },
  hello: { fontSize: 48, lineHeight: 54 },
  pitch: { fontSize: 22, lineHeight: 29, fontWeight: 600 },
  group: { gap: Spacing.two },
  // Advice beside the choices, so it must not look like one of them.
  aside: { gap: Spacing.one, paddingHorizontal: Spacing.two },
  notes: {
    minHeight: 110,
    borderRadius: 16,
    padding: Spacing.three,
    fontSize: 17,
    lineHeight: 24,
    textAlignVertical: 'top',
  },
  // Room at the bottom right for the microphone.
  dictatable: { paddingRight: 52, paddingBottom: 44 },
  mic: {
    position: 'absolute',
    right: Spacing.two,
    bottom: Spacing.two,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: {
    minHeight: 44,
    borderRadius: 22,
    paddingHorizontal: Spacing.three,
    justifyContent: 'center',
  },
  footer: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.three,
    gap: Spacing.two,
  },
})

/** What a source shares, said before anything asks for it. */
function Reads({ items }: { items: typeof HEALTH_READS }) {
  const theme = useTheme()
  return (
    <Card style={styles.reads}>
      {items.map(({ icon, label, detail }) => (
        <View key={label} style={styles.read}>
          <Icon name={icon} color={theme.accent} />
          <View style={styles.answerText}>
            <ThemedText type="label">{label}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {detail}
            </ThemedText>
          </View>
        </View>
      ))}
    </Card>
  )
}

/** One place data can come from, with its own button to connect it. */
function Source({
  icon,
  label,
  detail,
  connected,
  disabled,
  onConnect,
}: {
  icon: IconName
  label: string
  detail: string
  connected: boolean
  disabled: boolean
  onConnect: () => void
}) {
  const theme = useTheme()
  return (
    <View style={styles.source}>
      <Icon name={icon} color={theme.accent} />
      <View style={styles.answerText}>
        <ThemedText type="label">{label}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {detail}
        </ThemedText>
      </View>
      {connected ? (
        <View style={styles.linked} accessibilityLabel={`${label} connected`}>
          <Icon name="check" color={theme.accent} size={18} />
          <ThemedText type="label" themeColor="accent">
            Connected
          </ThemedText>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Connect ${label}`}
          disabled={disabled}
          onPress={onConnect}
          hitSlop={8}
          style={({ pressed }) => [
            styles.connectPill,
            {
              borderColor: theme.accent,
              opacity: pressed || disabled ? 0.5 : 1,
            },
          ]}
        >
          <ThemedText type="label" themeColor="accent">
            Connect
          </ThemedText>
        </Pressable>
      )}
    </View>
  )
}
