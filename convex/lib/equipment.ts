import { v } from 'convex/values'
import { exerciseFor } from './exercises'
import { liftWeight, type WeightUnit } from './weight'

// What a gym has, in kilograms as typed, unrounded, so a pound gym's
// 25 lb dumbbell reads back as 25 lb. A field left out is not known, and
// nothing is snapped to it.
export const equipmentFields = {
  // Every dumbbell weight there, one of each pair.
  dumbbellsKg: v.optional(v.array(v.number())),
  barKg: v.optional(v.number()),
  // Each plate size there, taken to come in pairs.
  platesKg: v.optional(v.array(v.number())),
  // The step between plates on the machines' stacks.
  machineStepKg: v.optional(v.number()),
  kettlebellsKg: v.optional(v.array(v.number())),
}

export type Equipment = {
  dumbbellsKg?: number[]
  barKg?: number
  platesKg?: number[]
  machineStepKg?: number
  kettlebellsKg?: number[]
}

export type Implement = 'dumbbell' | 'barbell' | 'machine' | 'kettlebell'

// A weight told in pounds is kept in kilograms to many decimals, and a
// planned line rounds pounds to a tenth of a kilogram (see `prescription`
// in `gym.ts`). Real steps are a pound or more apart, so this is safe.
const TOLERANCE_KG = 0.1

// The heaviest load worth listing for a bar or a stack.
const MAX_SIDE_KG = 200
const MAX_STACK_KG = 300

// Words in a name that say what it is done with, whatever the exercise.
const WORDS: [RegExp, Implement][] = [
  [/\b(dumbbells?|dbs?)\b/, 'dumbbell'],
  [/\b(kettlebells?|kbs?)\b/, 'kettlebell'],
  [/\b(barbell|bb)\b/, 'barbell'],
  [/\b(machine|cable|pulley|stack)\b/, 'machine'],
]

/**
 * What an exercise is loaded with, from the words in its name and then the
 * exercise library. Null when there is no telling, such as an EZ bar or a
 * Smith machine, and then a weight is left as it is.
 */
export function implementOf(exercise: string): Implement | null {
  const text = exercise.toLowerCase()
  if (/\b(ez|smith|trap)\b/.test(text)) {
    return null
  }
  for (const [pattern, implement] of WORDS) {
    if (pattern.test(text)) {
      return implement
    }
  }
  return exerciseFor(exercise)?.implement ?? null
}

const key = (kg: number) => Math.round(kg * 1000)

function sorted(values: readonly number[]): number[] {
  const seen = new Map<number, number>()
  for (const value of values) {
    if (value > 0 && !seen.has(key(value))) {
      seen.set(key(value), value)
    }
  }
  // Sorted on a copy: gym mode runs this on the phone, where Hermes has no
  // `toSorted`.
  // oxlint-disable-next-line unicorn/no-array-sort
  return [...seen.values()].sort((a, b) => a - b)
}

/** Every total a pair of each plate size can make on one side, with none. */
function sideTotals(plates: readonly number[]): number[] {
  const totals = new Map<number, number>([[0, 0]])
  for (const plate of plates) {
    // Any number of pairs of each size, as a gym has.
    // A copy, since the loop adds to the map.
    for (const total of Array.from(totals.values())) {
      for (let next = total + plate; next <= MAX_SIDE_KG; next += plate) {
        if (!totals.has(key(next))) {
          totals.set(key(next), next)
        }
      }
    }
  }
  return [...totals.values()]
}

/** The weights in a list, lightest first, or null when there are none. */
function listed(values: number[] | undefined): number[] | null {
  const loads = sorted(values ?? [])
  return loads.length === 0 ? null : loads
}

/**
 * The loads a gym has for one implement, lightest first. Null when it does
 * not say, which leaves weights alone. A barbell is the bar and a pair of
 * plates for each total one side can make.
 */
export function loadsFor(
  gym: Equipment | null | undefined,
  implement: Implement | null,
): number[] | null {
  if (gym == null || implement === null) {
    return null
  }
  switch (implement) {
    case 'dumbbell':
      return listed(gym.dumbbellsKg)
    case 'kettlebell':
      return listed(gym.kettlebellsKg)
    case 'barbell': {
      if (gym.barKg === undefined || gym.barKg <= 0) {
        return null
      }
      const bar = gym.barKg
      return sorted(
        sideTotals(sorted(gym.platesKg ?? [])).map((side) => bar + 2 * side),
      )
    }
    case 'machine': {
      const step = gym.machineStepKg
      if (step === undefined || step <= 0) {
        return null
      }
      const count = Math.floor(MAX_STACK_KG / step)
      return Array.from({ length: count }, (_, index) => step * (index + 1))
    }
  }
}

export type Snapped = {
  // The weight to use: the target when the gym has it, or the nearest.
  kg: number
  exact: boolean
  // The nearest the gym has either side, when the target is not there.
  below: number | null
  above: number | null
}

/**
 * The nearest weight a gym has to a target. A gym that says nothing about
 * the implement, and a bodyweight target of 0, count as exact.
 */
export function snapLoad(
  targetKg: number,
  gym: Equipment | null | undefined,
  implement: Implement | null,
): Snapped {
  const loads = loadsFor(gym, implement)
  const same = { kg: targetKg, exact: true, below: null, above: null }
  if (loads === null || targetKg <= 0) {
    return same
  }
  const match = loads.find((load) => Math.abs(load - targetKg) <= TOLERANCE_KG)
  if (match !== undefined) {
    return { ...same, kg: match }
  }
  // Lightest first, so the last one under is the nearest. Not `findLast`,
  // which this runs on the phone without.
  const below = loads.reduce<number | null>(
    (found, load) => (load < targetKg ? load : found),
    null,
  )
  const above = loads.find((load) => load > targetKg) ?? null
  // A tie goes to the lighter, which is the safer start.
  const kg =
    below === null
      ? (above ?? targetKg)
      : above === null || targetKg - below <= above - targetKg
        ? below
        : above
  return { kg, exact: false, below, above }
}

/** The weight after the one given, at this gym. Null at the top. */
function nextUp(loads: readonly number[], kg: number): number | null {
  return loads.find((load) => load > kg + TOLERANCE_KG) ?? null
}

/** "25 lb (11.34 kg)" for a pound gym, "12.5 kg" otherwise. */
function weightText(kg: number, unit: WeightUnit): string {
  const own = `${liftWeight(kg, unit)} ${unit}`
  return unit === 'lb' ? `${own} (${liftWeight(kg, 'kg')} kg)` : own
}

/** "5 or 7.5 kg", with kilograms after for a pound gym. */
export function optionsText(kgs: readonly number[], unit: WeightUnit): string {
  const own = kgs.map((kg) => liftWeight(kg, unit)).join(' or ')
  return unit === 'lb'
    ? `${own} lb (${kgs.map((kg) => liftWeight(kg, 'kg')).join(' or ')} kg)`
    : `${own} kg`
}

/**
 * The weights to offer after a lift: the same again and the next up when
 * the gym has the weight, or the two either side when it does not. Null
 * when the gym says nothing about it.
 */
export function nextWeights(
  exercise: string,
  lastKg: number,
  gym: Equipment | null | undefined,
): number[] | null {
  const implement = implementOf(exercise)
  const loads = loadsFor(gym, implement)
  if (loads === null || lastKg <= 0) {
    return null
  }
  const snapped = snapLoad(lastKg, gym, implement)
  if (snapped.exact) {
    const up = nextUp(loads, snapped.kg)
    return up === null ? [snapped.kg] : [snapped.kg, up]
  }
  return [snapped.below, snapped.above].filter((kg) => kg !== null)
}

/**
 * A list of weights in the gym's unit, short: "2.5 to 30 every 2.5" for
 * an even run, or "5, 7.5, 12" otherwise.
 */
function listText(kgs: readonly number[], unit: WeightUnit): string {
  const values = sorted(kgs).map((kg) => liftWeight(kg, unit))
  const first = values[0]
  const second = values[1]
  const last = values.at(-1)
  if (first === undefined || second === undefined || last === undefined) {
    return values.join(', ')
  }
  const step = Math.round((second - first) * 100) / 100
  const even = values.every(
    (value, index) => Math.abs(value - (first + step * index)) < 0.01,
  )
  return even && values.length >= 4
    ? `${first} to ${last} every ${step}`
    : values.join(', ')
}

/**
 * One line of what a gym has, for the coach and the profile screen:
 * "dumbbells 2.5 to 30 every 2.5 kg, 20 kg bar with 1.25, 2.5, 5, 10 and
 * 20 kg plates". Empty when nothing is saved.
 */
export function equipmentText(gym: Equipment, unit: WeightUnit): string {
  const parts: string[] = []
  const dumbbells = sorted(gym.dumbbellsKg ?? [])
  if (dumbbells.length > 0) {
    parts.push(`dumbbells ${listText(dumbbells, unit)} ${unit}`)
  }
  if (gym.barKg !== undefined && gym.barKg > 0) {
    const plates = sorted(gym.platesKg ?? [])
    parts.push(
      plates.length === 0
        ? `a ${weightText(gym.barKg, unit)} bar with no plates`
        : `a ${weightText(gym.barKg, unit)} bar with ${plates.map((kg) => liftWeight(kg, unit)).join(', ')} ${unit} plates in pairs`,
    )
  }
  if (gym.machineStepKg !== undefined && gym.machineStepKg > 0) {
    parts.push(`machines in ${weightText(gym.machineStepKg, unit)} steps`)
  }
  const kettlebells = sorted(gym.kettlebellsKg ?? [])
  if (kettlebells.length > 0) {
    parts.push(`kettlebells ${listText(kettlebells, unit)} ${unit}`)
  }
  return parts.join(', ')
}

/**
 * Each planned weight a gym does not have, as a note for the coach:
 * "Concentration curl 6 kg: this gym has 5 or 7.5 kg". `lines` are the
 * planned exercises with the weight each names in kilograms.
 */
export function missingWeights(
  lines: readonly { name: string; weightKg: number | null }[],
  gym: Equipment | null | undefined,
  unit: WeightUnit,
): string[] {
  const notes: string[] = []
  for (const line of lines) {
    if (line.weightKg === null) {
      continue
    }
    const snapped = snapLoad(line.weightKg, gym, implementOf(line.name))
    if (snapped.exact) {
      continue
    }
    const options = [snapped.below, snapped.above].filter((kg) => kg !== null)
    notes.push(
      `${line.name} ${weightText(line.weightKg, unit)}: this gym has ${optionsText(options, unit)}`,
    )
  }
  return notes
}

// Past these a figure is a slip, not a gym.
const MAX_DUMBBELL_KG = 100
const MAX_BAR_KG = 30
const MAX_PLATE_KG = 50
const MAX_STEP_KG = 25
const MAX_KETTLEBELL_KG = 100
const MAX_WEIGHTS = 60
export const MAX_GYM_NAME = 40

/**
 * What is wrong with a gym's equipment, in words for the coach or the
 * form, or null when it is fine. Weights are in kilograms.
 */
export function equipmentProblem(gym: Equipment): string | null {
  return (
    listProblem(gym.dumbbellsKg, 'dumbbells', MAX_DUMBBELL_KG) ??
    oneProblem(gym.barKg, 'the bar', MAX_BAR_KG) ??
    listProblem(gym.platesKg, 'plates', MAX_PLATE_KG) ??
    oneProblem(gym.machineStepKg, 'the machine step', MAX_STEP_KG) ??
    listProblem(gym.kettlebellsKg, 'kettlebells', MAX_KETTLEBELL_KG)
  )
}

const fits = (kg: number, max: number) =>
  Number.isFinite(kg) && kg > 0 && kg <= max

function listProblem(
  values: number[] | undefined,
  what: string,
  max: number,
): string | null {
  if (values === undefined) {
    return null
  }
  if (values.length > MAX_WEIGHTS) {
    return `${what} can list at most ${MAX_WEIGHTS} weights`
  }
  return values.every((kg) => fits(kg, max))
    ? null
    : `each of the ${what} must weigh more than 0 and at most ${max} kg`
}

function oneProblem(
  value: number | undefined,
  what: string,
  max: number,
): string | null {
  return value === undefined || fits(value, max)
    ? null
    : `${what} must be more than 0 and at most ${max} kg`
}

/** The equipment fields with anything empty or 0 left out. */
export function presentEquipment(gym: Equipment): Equipment {
  const dumbbells = listed(gym.dumbbellsKg)
  const plates = listed(gym.platesKg)
  const kettlebells = listed(gym.kettlebellsKg)
  return {
    ...(dumbbells === null ? {} : { dumbbellsKg: dumbbells }),
    ...(gym.barKg !== undefined && gym.barKg > 0 ? { barKg: gym.barKg } : {}),
    ...(plates === null ? {} : { platesKg: plates }),
    ...(gym.machineStepKg !== undefined && gym.machineStepKg > 0
      ? { machineStepKg: gym.machineStepKg }
      : {}),
    ...(kettlebells === null ? {} : { kettlebellsKg: kettlebells }),
  }
}

const RANGE =
  /^(\d+(?:[.,]\d+)?)\s*(?:to|-)\s*(\d+(?:[.,]\d+)?)\s*(?:every|by|in|step)\s*(\d+(?:[.,]\d+)?)$/i

const typed = (text: string) => Number(text.replace(',', '.'))

/**
 * Weights typed into the form, in its unit: "5, 7.5, 10" or "2.5 to 30
 * every 2.5". Empty text is no weights. Null when it does not read.
 */
export function typedWeights(text: string): number[] | null {
  const trimmed = text.trim()
  if (trimmed === '') {
    return []
  }
  const range = RANGE.exec(trimmed)
  if (range !== null) {
    const from = typed(range[1] ?? '')
    const to = typed(range[2] ?? '')
    const step = typed(range[3] ?? '')
    if (step <= 0 || to < from || (to - from) / step >= MAX_WEIGHTS) {
      return null
    }
    const count = Math.floor((to - from) / step + 1e-9) + 1
    return Array.from(
      { length: count },
      (_, index) => Math.round((from + step * index) * 1000) / 1000,
    )
  }
  // A comma between digits with no space is a decimal point.
  const parts = trimmed
    .replaceAll(/(\d),(\d)/g, '$1.$2')
    .split(/[\s,;]+/)
    .filter((part) => part !== '')
  const values = parts.map(Number)
  return values.every((value) => Number.isFinite(value) && value > 0)
    ? values
    : null
}
