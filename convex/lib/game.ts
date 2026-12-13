// The game layer: days logged, daily wins, levels and badges. All of it is
// worked out from one small row per day, so it stays cheap to recompute.
//
// What earns a win is chosen with care. Logging, eating enough protein and
// landing close to the energy target are rewarded. Eating less is never
// rewarded for its own sake: a day far under the target does not earn the
// energy win.

export type DayStat = {
  day: string
  energyKj: number
  proteinG: number
  entries: number
  workouts: number
  minutes: number
  weighed: boolean
  // The targets in force when the day was last touched.
  targetEnergyKj?: number
  targetProteinG?: number
}

export type Wins = {
  logged: boolean
  protein: boolean
  energy: boolean
  trained: boolean
}

export const WIN_KEYS = ['logged', 'protein', 'energy', 'trained'] as const
export type WinKey = (typeof WIN_KEYS)[number]

const PROTEIN_SHARE = 0.9
const ENERGY_LOW = 0.8
const ENERGY_HIGH = 1.1

const XP = { logged: 10, protein: 15, energy: 15, trained: 15, weighed: 5 }

export function dayWins(stat: DayStat | undefined): Wins {
  if (stat === undefined) {
    return { logged: false, protein: false, energy: false, trained: false }
  }
  const logged = stat.entries > 0
  const { targetEnergyKj, targetProteinG } = stat
  return {
    logged,
    protein:
      logged &&
      targetProteinG !== undefined &&
      stat.proteinG >= targetProteinG * PROTEIN_SHARE,
    energy:
      logged &&
      targetEnergyKj !== undefined &&
      stat.energyKj >= targetEnergyKj * ENERGY_LOW &&
      stat.energyKj <= targetEnergyKj * ENERGY_HIGH,
    trained: stat.workouts > 0,
  }
}

export function dayXp(stat: DayStat): number {
  const wins = dayWins(stat)
  let xp = stat.weighed ? XP.weighed : 0
  for (const key of WIN_KEYS) {
    if (wins[key]) {
      xp += XP[key]
    }
  }
  return xp
}

export type DaysActive = {
  // Days with food or training logged, ever. It only goes up.
  total: number
  // The same, since Monday.
  thisWeek: number
  today: boolean
}

/**
 * How many days the person has shown up. Counted, never broken: a missed
 * day takes nothing away, which is why the app shows this and no streak.
 */
export function daysActive(stats: DayStat[], today: string): DaysActive {
  const sinceMonday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7
  const monday = shift(today, -sinceMonday)
  const active = stats.filter(
    (stat) => (stat.entries > 0 || stat.workouts > 0) && stat.day <= today,
  )
  return {
    total: active.length,
    thisWeek: active.filter((stat) => stat.day >= monday).length,
    today: active.some((stat) => stat.day === today),
  }
}

export type WeekRecap = {
  // Monday and Sunday of the week.
  from: string
  to: string
  // How many of the seven days earned each win.
  wins: Record<WinKey, number>
  xp: number
  // Points in the week before, to compare with.
  previousXp: number
}

function shift(day: string, offset: number): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

/**
 * The last full Monday to Sunday week before `today`, or null when nothing
 * was logged in it.
 */
export function weekRecap(stats: DayStat[], today: string): WeekRecap | null {
  const sinceMonday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7
  const to = shift(today, -sinceMonday - 1)
  const from = shift(to, -6)
  const previousFrom = shift(from, -7)
  const wins = { logged: 0, protein: 0, energy: 0, trained: 0 }
  let xp = 0
  let previousXp = 0
  for (const stat of stats) {
    if (stat.day >= from && stat.day <= to) {
      const earned = dayWins(stat)
      for (const key of WIN_KEYS) {
        wins[key] += earned[key] ? 1 : 0
      }
      xp += dayXp(stat)
    } else if (stat.day >= previousFrom && stat.day < from) {
      previousXp += dayXp(stat)
    }
  }
  return xp === 0 ? null : { from, to, wins, xp, previousXp }
}

const LEVEL_TITLES = [
  'Getting started',
  'Finding your feet',
  'Building the habit',
  'In the groove',
  'Consistent',
  'Dialled in',
  'Locked in',
  'Seasoned',
  'Unshakeable',
  'Legend',
]

/** XP needed to reach `level`. Each level takes 100 more than the last. */
function xpForLevel(level: number): number {
  return 50 * level * (level - 1)
}

export function levelFor(xp: number): {
  level: number
  title: string
  xp: number
  // XP into this level, and the XP this level takes in all.
  into: number
  span: number
} {
  let level = 1
  while (xpForLevel(level + 1) <= xp) {
    level++
  }
  const floor = xpForLevel(level)
  return {
    level,
    title: LEVEL_TITLES[level - 1] ?? LEVEL_TITLES.at(-1) ?? '',
    xp,
    into: xp - floor,
    span: xpForLevel(level + 1) - floor,
  }
}

export type Counts = {
  loggedDays: number
  proteinDays: number
  energyDays: number
  perfectDays: number
  trainedDays: number
  weighIns: number
  plansDone: number
}

export function countsOf(stats: DayStat[], plansDone: number): Counts {
  const counts: Counts = {
    loggedDays: 0,
    proteinDays: 0,
    energyDays: 0,
    perfectDays: 0,
    trainedDays: 0,
    weighIns: 0,
    plansDone,
  }
  for (const stat of stats) {
    const wins = dayWins(stat)
    counts.loggedDays += wins.logged ? 1 : 0
    counts.proteinDays += wins.protein ? 1 : 0
    counts.energyDays += wins.energy ? 1 : 0
    counts.perfectDays += wins.logged && wins.protein && wins.energy ? 1 : 0
    counts.trainedDays += wins.trained ? 1 : 0
    counts.weighIns += stat.weighed ? 1 : 0
  }
  return counts
}

type BadgeRule = {
  id: string
  title: string
  // What it takes, written for the person.
  detail: string
  count: keyof Counts
  goal: number
}

const BADGE_RULES: BadgeRule[] = [
  {
    id: 'first-log',
    title: 'First bite',
    detail: 'Log food on one day',
    count: 'loggedDays',
    goal: 1,
  },
  {
    id: 'days-3',
    title: 'Three days',
    detail: 'Log food on 3 days',
    count: 'loggedDays',
    goal: 3,
  },
  {
    id: 'days-7',
    title: 'Seven days',
    detail: 'Log food on 7 days',
    count: 'loggedDays',
    goal: 7,
  },
  {
    id: 'days-14',
    title: 'Fourteen days',
    detail: 'Log food on 14 days',
    count: 'loggedDays',
    goal: 14,
  },
  {
    id: 'days-30',
    title: 'Thirty strong',
    detail: 'Log food on 30 days',
    count: 'loggedDays',
    goal: 30,
  },
  {
    id: 'protein-1',
    title: 'Protein day',
    detail: 'Reach your protein target once',
    count: 'proteinDays',
    goal: 1,
  },
  {
    id: 'protein-10',
    title: 'Protein habit',
    detail: 'Reach your protein target on 10 days',
    count: 'proteinDays',
    goal: 10,
  },
  {
    id: 'energy-5',
    title: 'On the mark',
    detail: 'Land close to your energy target on 5 days',
    count: 'energyDays',
    goal: 5,
  },
  {
    id: 'perfect-1',
    title: 'Clean sweep',
    detail: 'Log, protein and energy all in one day',
    count: 'perfectDays',
    goal: 1,
  },
  {
    id: 'perfect-7',
    title: 'Seven sweeps',
    detail: 'Seven clean sweep days',
    count: 'perfectDays',
    goal: 7,
  },
  {
    id: 'train-1',
    title: 'Moving',
    detail: 'Log one training day',
    count: 'trainedDays',
    goal: 1,
  },
  {
    id: 'train-10',
    title: 'Regular',
    detail: 'Train on 10 days',
    count: 'trainedDays',
    goal: 10,
  },
  {
    id: 'train-25',
    title: 'Athlete',
    detail: 'Train on 25 days',
    count: 'trainedDays',
    goal: 25,
  },
  {
    id: 'weigh-4',
    title: 'On the scale',
    detail: 'Weigh in 4 times',
    count: 'weighIns',
    goal: 4,
  },
  {
    id: 'plan-1',
    title: 'Planned and done',
    detail: 'Finish something you planned',
    count: 'plansDone',
    goal: 1,
  },
  {
    id: 'plan-10',
    title: 'Planner',
    detail: 'Finish 10 planned things',
    count: 'plansDone',
    goal: 10,
  },
]

export type Badge = {
  id: string
  title: string
  detail: string
  earned: boolean
  // Progress towards it, capped at the goal.
  have: number
  goal: number
}

export function badgesFor(counts: Counts): Badge[] {
  return BADGE_RULES.map(({ id, title, detail, count, goal }) => ({
    id,
    title,
    detail,
    earned: counts[count] >= goal,
    have: Math.min(counts[count], goal),
    goal,
  }))
}
