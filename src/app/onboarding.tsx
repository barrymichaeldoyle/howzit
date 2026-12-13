import { useAuth } from '@clerk/expo'
import { useConvexAuth } from 'convex/react'
import * as Haptics from 'expo-haptics'
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router'
import { useState, type ReactNode } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native'
import Animated, { FadeInLeft, FadeInRight } from 'react-native-reanimated'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { Field } from '@/components/field'
import { Icon } from '@/components/icon'
import { Option } from '@/components/option'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { localDay } from '@/convex/lib/day'
import { formatEnergy, type EnergyUnit } from '@/convex/lib/energy'
import {
  ACTIVITY_LABELS,
  cmToFeetInches,
  detailsProblem,
  feetInchesToCm,
  GOAL_LABELS,
  kgToLb,
  lbToKg,
  LIMITS,
  type Activity,
  type Details,
  type Goal,
  type LifeStage,
  type Sex,
} from '@/convex/lib/person'
import { computeTargets } from '@/convex/lib/targets'
import {
  useCompleteOnboarding,
  useProfile,
  useUpdateDetails,
} from '@/hooks/use-profile'
import { useTheme } from '@/hooks/use-theme'
import { problemText } from '@/lib/problem'

type Step =
  | 'welcome'
  | 'name'
  | 'goal'
  | 'sex'
  | 'age'
  | 'body'
  | 'activity'
  | 'stage'
  | 'notes'
  | 'unit'
  | 'summary'

type Answers = {
  name: string
  goal: Goal | null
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
  notes: string
  energyUnit: EnergyUnit
}

const GOALS: Goal[] = ['lose', 'maintain', 'gain', 'train']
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
const STAGES: { value: LifeStage; label: string }[] = [
  { value: 'none', label: 'Neither' },
  { value: 'pregnant', label: 'Pregnant' },
  { value: 'breastfeeding', label: 'Breastfeeding' },
]
const UNITS: { value: EnergyUnit; label: string; detail: string }[] = [
  {
    value: 'kJ',
    label: 'Kilojoules',
    detail: 'On labels in South Africa, Australia and New Zealand',
  },
  {
    value: 'kcal',
    label: 'Calories',
    detail: 'Also written kcal. On labels in most other countries',
  },
]
const NOTE_IDEAS = [
  'Vegetarian',
  'Vegan',
  'Halal',
  'Gluten free',
  'Lactose intolerant',
  'Nut allergy',
  'Diabetic',
  'High blood pressure',
]

const WELCOME_POINTS = [
  {
    title: 'Say it, type it or snap it',
    detail: '"Two eggs on toast" is enough. So is a photo of your plate.',
  },
  {
    title: 'I do the counting',
    detail: 'Energy and protein are estimated for you and added to your day.',
  },
  {
    title: 'It fits you',
    detail: 'Your targets come from your own body, goals and how you live.',
  },
]

const TITLES: Record<Step, string> = {
  welcome: 'Howzit',
  name: 'What should I call you?',
  goal: 'What are you after?',
  sex: 'What is your sex?',
  age: 'How old are you?',
  body: 'Your height and weight',
  activity: 'How active are you?',
  stage: 'Are you pregnant or breastfeeding?',
  notes: 'Anything I should know?',
  unit: 'How do you count energy?',
  summary: 'Your starting targets',
}

const HINTS: Partial<Record<Step, string>> = {
  welcome:
    'I am your health coach. A few quick questions first, about a minute.',
  sex: 'Energy needs differ, so this makes your targets closer.',
  body: 'A rough figure is fine. You can update your weight whenever you like.',
  stage: 'Both change how much energy you need.',
  notes:
    'Allergies, medical conditions, foods you do not eat. Leave it empty if there is nothing.',
}

function number(text: string): number {
  return Number(text.trim().replace(',', '.'))
}

function fromProfile(
  profile: ReturnType<typeof useProfile>,
  year: number,
): Answers {
  return {
    name: profile?.name ?? '',
    goal: profile?.goal ?? null,
    sex: profile?.sex ?? null,
    age:
      profile?.birthYear === undefined ? '' : String(year - profile.birthYear),
    metric: true,
    height:
      profile?.heightCm === undefined
        ? ''
        : String(Math.round(profile.heightCm)),
    inches: '',
    weight:
      profile?.weightKg === undefined
        ? ''
        : String(Math.round(profile.weightKg * 10) / 10),
    activity: profile?.activity ?? null,
    lifeStage: profile?.lifeStage ?? 'none',
    notes: '',
    energyUnit: profile?.energyUnit ?? 'kJ',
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

function toDetails(answers: Answers, year: number): Details | null {
  const { goal, sex, activity } = answers
  if (goal === null || sex === null || activity === null) {
    return null
  }
  return {
    goal,
    sex,
    activity,
    lifeStage: sex === 'female' ? answers.lifeStage : 'none',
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
  const { edit } = useLocalSearchParams<{ edit?: string }>()
  const editing = edit === '1'
  const completeOnboarding = useCompleteOnboarding()
  const updateDetails = useUpdateDetails()

  const [year] = useState(() => new Date().getFullYear())
  const [answers, setAnswers] = useState(() => fromProfile(profile, year))
  // Editing opens on the summary, which links to each answer.
  const [current, setCurrent] = useState<Step>(editing ? 'summary' : 'welcome')
  const [forward, setForward] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = (change: Partial<Answers>) =>
    setAnswers((before) => ({ ...before, ...change }))

  const steps: Step[] = [
    ...(editing ? [] : (['welcome'] as const)),
    'name',
    'goal',
    'sex',
    'age',
    'body',
    'activity',
    ...(answers.sex === 'female' ? (['stage'] as const) : []),
    ...(editing ? [] : (['notes', 'unit'] as const)),
    'summary',
  ]
  // The list changes with the answers, so the place is kept by name.
  const step = steps.includes(current) ? current : 'summary'
  const index = steps.indexOf(step)
  const details = toDetails(answers, year)
  const problem = details === null ? null : detailsProblem(details, year)

  const age = number(answers.age)
  const { heightCm, weightKg } = measures(answers)
  const ready: Record<Step, boolean> = {
    welcome: true,
    name: answers.name.trim() !== '' && answers.name.length <= LIMITS.name.max,
    goal: answers.goal !== null,
    sex: answers.sex !== null,
    age:
      age >= LIMITS.age.min && age <= LIMITS.age.max && Number.isInteger(age),
    body:
      heightCm >= LIMITS.heightCm.min &&
      heightCm <= LIMITS.heightCm.max &&
      weightKg >= LIMITS.weightKg.min &&
      weightKg <= LIMITS.weightKg.max,
    activity: answers.activity !== null,
    stage: true,
    notes: answers.notes.length <= LIMITS.notes.max,
    unit: true,
    summary: details !== null && problem === null,
  }

  const go = (to: Step) => {
    setError(null)
    setForward(steps.indexOf(to) > index)
    setCurrent(to)
  }
  const next = () => {
    if (editing) {
      // Each answer returns to the summary. Choosing female is the
      // exception, because it adds a question.
      go(step === 'sex' && answers.sex === 'female' ? 'stage' : 'summary')
      return
    }
    go(steps[index + 1] ?? 'summary')
  }
  const back = () => {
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
    void Haptics.selectionAsync()
    set(change)
    if (editing) {
      go(change.sex === 'female' ? 'stage' : 'summary')
      return
    }
    go(steps[index + 1] ?? 'summary')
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
      if (editing) {
        await updateDetails(shared)
        router.back()
      } else {
        await completeOnboarding({
          ...shared,
          energyUnit: answers.energyUnit,
          notes: answers.notes,
        })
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

  let body: ReactNode = null
  switch (step) {
    case 'welcome':
      body = WELCOME_POINTS.map(({ title, detail }) => (
        <Card key={title}>
          <ThemedText type="label" style={styles.point}>
            {title}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {detail}
          </ThemedText>
        </Card>
      ))
      break
    case 'name':
      body = (
        <Field
          label="First name"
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
      body = GOALS.map((goal) => (
        <Option
          key={goal}
          label={GOAL_LABELS[goal]}
          selected={answers.goal === goal}
          onPress={() => choose({ goal })}
        />
      ))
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
      body = STAGES.map(({ value, label }) => (
        <Option
          key={value}
          label={label}
          selected={answers.lifeStage === value}
          onPress={() => choose({ lifeStage: value })}
        />
      ))
      break
    case 'notes':
      body = (
        <>
          <TextInput
            accessibilityLabel="Anything I should know"
            value={answers.notes}
            onChangeText={(notes) => set({ notes })}
            placeholder="For example: allergic to shellfish, no pork"
            placeholderTextColor={theme.textSecondary}
            selectionColor={theme.accent}
            multiline
            maxLength={LIMITS.notes.max}
            style={[
              styles.notes,
              { color: theme.text, backgroundColor: theme.backgroundElement },
            ]}
          />
          <View style={styles.chips}>
            {NOTE_IDEAS.filter((idea) => !answers.notes.includes(idea)).map(
              (idea) => (
                <Pressable
                  key={idea}
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${idea}`}
                  onPress={() => {
                    void Haptics.selectionAsync()
                    const notes = answers.notes.trim()
                    set({ notes: notes === '' ? idea : `${notes}, ${idea}` })
                  }}
                  style={[
                    styles.chip,
                    { backgroundColor: theme.backgroundElement },
                  ]}
                >
                  <ThemedText type="label">{idea}</ThemedText>
                </Pressable>
              ),
            )}
          </View>
        </>
      )
      break
    case 'unit':
      body = UNITS.map(({ value, label, detail }) => (
        <Option
          key={value}
          label={label}
          detail={detail}
          selected={answers.energyUnit === value}
          onPress={() => choose({ energyUnit: value })}
        />
      ))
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
      const targets = computeTargets(details, year)
      const keepsOwn = editing && profile.targetsCustom === true
      const rows: { to: Step; label: string; value: string }[] = [
        { to: 'name', label: 'Name', value: answers.name.trim() },
        { to: 'goal', label: 'Goal', value: GOAL_LABELS[details.goal] },
        {
          to: 'sex',
          label: 'Sex',
          value: SEXES.find(({ value }) => value === details.sex)?.label ?? '',
        },
        { to: 'age', label: 'Age', value: `${age}` },
        {
          to: 'body',
          label: 'Height and weight',
          value: `${Math.round(details.heightCm)} cm, ${Math.round(details.weightKg * 10) / 10} kg`,
        },
        {
          to: 'activity',
          label: 'Activity',
          value: ACTIVITY_LABELS[details.activity],
        },
        ...(details.sex === 'female'
          ? [
              {
                to: 'stage' as const,
                label: 'Pregnant or breastfeeding',
                value:
                  STAGES.find(({ value }) => value === details.lifeStage)
                    ?.label ?? '',
              },
            ]
          : []),
      ]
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
                    <ThemedText>{value}</ThemedText>
                  </View>
                  <Icon name="forward" color={theme.textSecondary} />
                </Card>
              </Pressable>
            ))}
          <View style={styles.row}>
            <Card style={styles.target}>
              <ThemedText type="small" themeColor="textSecondary">
                Energy a day
              </ThemedText>
              <ThemedText type="figure">
                {formatEnergy(targets.energyKj, answers.energyUnit)}
              </ThemedText>
            </Card>
            <Card style={styles.target}>
              <ThemedText type="small" themeColor="textSecondary">
                Protein a day
              </ThemedText>
              <ThemedText type="figure">{targets.proteinG} g</ThemedText>
            </Card>
          </View>
          <ThemedText themeColor="textSecondary">
            {keepsOwn
              ? 'You set your own targets, so they stay as they are. These are what your answers work out to.'
              : 'Worked out from your answers. It is a starting point, not medical advice. Ask the coach to change it at any time.'}
          </ThemedText>
          {details.lifeStage !== 'none' && (
            <ThemedText themeColor="textSecondary">
              Your target allows extra energy and does not aim for fast weight
              loss. Check any change to how you eat with your doctor or midwife.
            </ThemedText>
          )}
        </>
      )
      break
    }
  }

  const last = step === 'summary'
  const hint = HINTS[step]
  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: theme.background }]}
    >
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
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
          {!editing && (
            <View
              style={[styles.track, { backgroundColor: theme.track }]}
              accessibilityRole="progressbar"
              accessibilityLabel={`Step ${index + 1} of ${steps.length}`}
            >
              <View
                style={[
                  styles.bar,
                  { backgroundColor: theme.accent },
                  { width: `${((index + 1) / steps.length) * 100}%` },
                ]}
              />
            </View>
          )}
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Animated.View
            key={step}
            entering={(forward ? FadeInRight : FadeInLeft).duration(220)}
            style={styles.step}
          >
            <ThemedText type="title" accessibilityRole="header">
              {step === 'summary' && editing ? 'Your details' : TITLES[step]}
              {step === 'summary' && !editing && answers.name.trim() !== ''
                ? `, ${answers.name.trim()}`
                : ''}
            </ThemedText>
            {hint !== undefined && (
              <ThemedText themeColor="textSecondary">{hint}</ThemedText>
            )}
            <View style={styles.body}>{body}</View>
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
                : editing
                  ? 'Done'
                  : step === 'welcome'
                    ? "Let's go"
                    : step === 'notes' && answers.notes.trim() === ''
                      ? 'Skip'
                      : 'Continue'
            }
            disabled={!ready[step] || saving}
            onPress={last ? () => void finish() : next}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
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
  track: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  bar: { height: 6, borderRadius: 3 },
  content: { padding: Spacing.four, flexGrow: 1 },
  step: { gap: Spacing.three },
  body: { gap: Spacing.three, marginTop: Spacing.three },
  row: { flexDirection: 'row', gap: Spacing.three },
  target: { flex: 1 },
  answer: { flexDirection: 'row', alignItems: 'center' },
  answerText: { flex: 1, gap: 2 },
  point: { fontSize: 17, lineHeight: 22 },
  notes: {
    minHeight: 110,
    borderRadius: 16,
    padding: Spacing.three,
    fontSize: 17,
    lineHeight: 24,
    textAlignVertical: 'top',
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
