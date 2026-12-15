import { sessionLines } from './exercises'

// Turns a planned workout into the shape Garmin's Training API takes, so
// it shows on the person's watch. A strength session becomes a block of
// sets per exercise, each with its reps, weight and rest. Anything else is
// one step of the planned length, with the plan's details as its note.

type Sport =
  | 'RUNNING'
  | 'CYCLING'
  | 'STRENGTH_TRAINING'
  | 'CARDIO_TRAINING'
  | 'YOGA'
  | 'PILATES'

type Step = {
  type: 'WorkoutStep'
  stepOrder: number
  intensity: 'ACTIVE' | 'REST'
  description: string | null
  durationType: 'TIME' | 'REPS' | 'OPEN'
  durationValue: number | null
  targetType: 'OPEN'
  weightValue?: number
  weightDisplayUnit?: 'KILOGRAM' | 'POUND'
}

type Repeat = {
  type: 'WorkoutRepeatStep'
  stepOrder: number
  repeatType: 'REPEAT_UNTIL_STEPS_CMPLT'
  repeatValue: number
  skipLastRestStep: boolean
  steps: Step[]
}

export type GarminWorkout = {
  workoutName: string
  description: string
  sport: Sport
  workoutProvider: string
  workoutSourceId: string
  isSessionTransitionEnabled: false
  segments: {
    segmentOrder: 1
    sport: Sport
    steps: (Step | Repeat)[]
  }[]
}

const PROVIDER = 'Howzit'
// Garmin's limits. Longer text is cut by Garmin, so cut it here instead,
// where the cut can end on a whole word.
const MAX_NAME = 80
const MAX_DESCRIPTION = 1024
const MAX_STEP_NOTE = 512
const MAX_STEPS = 100
const DEFAULT_REST_S = 90
const LB_IN_KG = 0.45359237

function clip(text: string, max: number): string {
  if (text.length <= max) {
    return text
  }
  const cut = text.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${space > max / 2 ? cut.slice(0, space) : cut}…`
}

/** The sport a plan reads as, from its title and details. */
export function sportOf(title: string, details: string): Sport {
  const words = title.toLowerCase()
  const all = `${words} ${details.toLowerCase()}`
  // A Garmin swim needs a pool length and distance steps, which a plan
  // does not have, so a swim goes over as cardio with its notes.
  if (/\b(swim|swimming|laps?|pool)\b/.test(words)) {
    return 'CARDIO_TRAINING'
  }
  if (
    /\b(run|running|jog|jogging|parkrun|tempo|intervals?|fartlek)\b/.test(words)
  ) {
    return 'RUNNING'
  }
  if (/\b(cycle|cycling|ride|riding|bike|biking|spin)\b/.test(words)) {
    return 'CYCLING'
  }
  if (/\byoga\b/.test(all)) {
    return 'YOGA'
  }
  if (/\bpilates\b/.test(all)) {
    return 'PILATES'
  }
  if (sessionLines(details).some((line) => line.exercise !== null)) {
    return 'STRENGTH_TRAINING'
  }
  if (
    /\b(gym|strength|weights|lifting|upper|lower|legs?|push|pull|arms|chest|back day)\b/.test(
      words,
    )
  ) {
    return 'STRENGTH_TRAINING'
  }
  return 'CARDIO_TRAINING'
}

type Sets = {
  sets: number
  reps: number
  weightKg: number | null
  unit: 'KILOGRAM' | 'POUND'
  restS: number
}

/** "4 x 8 at 60 kg, rest 2 min" read as numbers, or null without sets. */
export function setsOf(rest: string): Sets | null {
  const shape = /(\d+)\s*[x×]\s*(\d+)/i.exec(rest)
  if (shape === null) {
    return null
  }
  const weight = /(\d+(?:[.,]\d+)?)\s*(kg|kgs|kilos?|lb|lbs|pounds?)\b/i.exec(
    rest,
  )
  const pounds = weight !== null && /^(lb|lbs|pounds?)$/i.test(weight[2] ?? '')
  const amount =
    weight === null ? null : Number((weight[1] ?? '').replace(',', '.'))
  const pause =
    /rest\s+(\d+(?:\.\d+)?)\s*(s|sec|secs|seconds|m|min|mins|minutes)\b/i.exec(
      rest,
    )
  const pauseValue = pause === null ? null : Number(pause[1])
  const restS =
    pauseValue === null
      ? DEFAULT_REST_S
      : /^m/i.test(pause?.[2] ?? '')
        ? pauseValue * 60
        : pauseValue
  return {
    sets: Number(shape[1]),
    reps: Number(shape[2]),
    weightKg:
      amount === null || !Number.isFinite(amount) || amount <= 0
        ? null
        : Math.round((pounds ? amount * LB_IN_KG : amount) * 100) / 100,
    unit: pounds ? 'POUND' : 'KILOGRAM',
    restS: Math.round(restS),
  }
}

function strengthSteps(details: string): (Step | Repeat)[] {
  const steps: (Step | Repeat)[] = []
  let order = 0
  for (const line of sessionLines(details)) {
    // Each block takes three step numbers: itself, the set and the rest.
    if (order + 3 > MAX_STEPS) {
      break
    }
    const note = clip(
      line.rest === '' ? line.name : `${line.name}: ${line.rest}`,
      MAX_STEP_NOTE,
    )
    const sets = setsOf(line.rest)
    if (sets === null) {
      order += 1
      steps.push({
        type: 'WorkoutStep',
        stepOrder: order,
        intensity: 'ACTIVE',
        description: note,
        durationType: 'OPEN',
        durationValue: null,
        targetType: 'OPEN',
      })
      continue
    }
    const block = order + 1
    const work: Step = {
      type: 'WorkoutStep',
      stepOrder: block + 1,
      intensity: 'ACTIVE',
      description: note,
      durationType: 'REPS',
      durationValue: sets.reps,
      targetType: 'OPEN',
      ...(sets.weightKg === null
        ? {}
        : { weightValue: sets.weightKg, weightDisplayUnit: sets.unit }),
    }
    const pause: Step = {
      type: 'WorkoutStep',
      stepOrder: block + 2,
      intensity: 'REST',
      description: null,
      durationType: 'TIME',
      durationValue: sets.restS,
      targetType: 'OPEN',
    }
    steps.push({
      type: 'WorkoutRepeatStep',
      stepOrder: block,
      repeatType: 'REPEAT_UNTIL_STEPS_CMPLT',
      repeatValue: sets.sets,
      skipLastRestStep: true,
      steps: [work, pause],
    })
    order = block + 2
  }
  return steps
}

/** The Garmin workout for a planned workout. */
export function garminWorkout(plan: {
  title: string
  details: string
  minutes: number
}): GarminWorkout {
  const sport = sportOf(plan.title, plan.details)
  const strength =
    sport === 'STRENGTH_TRAINING' ? strengthSteps(plan.details) : []
  const steps: (Step | Repeat)[] =
    strength.length > 0
      ? strength
      : [
          {
            type: 'WorkoutStep',
            stepOrder: 1,
            intensity: 'ACTIVE',
            description:
              plan.details.trim() === ''
                ? null
                : clip(plan.details.trim(), MAX_STEP_NOTE),
            durationType: plan.minutes > 0 ? 'TIME' : 'OPEN',
            durationValue:
              plan.minutes > 0 ? Math.round(plan.minutes * 60) : null,
            targetType: 'OPEN',
          },
        ]
  return {
    workoutName: clip(plan.title.trim() || 'Workout', MAX_NAME),
    description: clip(plan.details.trim(), MAX_DESCRIPTION),
    sport,
    workoutProvider: PROVIDER,
    workoutSourceId: PROVIDER,
    isSessionTransitionEnabled: false,
    segments: [
      {
        segmentOrder: 1,
        sport,
        steps,
      },
    ],
  }
}
