// The game layer: days logged, daily wins and badges. Levels and points
// are still worked out for app versions that show them, and nothing newer
// does. All of it is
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
  // The range that counts as on target. Absent on days from before ranges.
  energyMinKj?: number
  energyMaxKj?: number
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
// The band for days stored before each day carried its own range. Kept so
// those days hold on to the wins they earned.
const OLD_ENERGY_LOW = 0.8
const OLD_ENERGY_HIGH = 1.1

const XP = { logged: 10, protein: 15, energy: 15, trained: 15, weighed: 5 }

export function dayWins(stat: DayStat | undefined): Wins {
  if (stat === undefined) {
    return { logged: false, protein: false, energy: false, trained: false }
  }
  const logged = stat.entries > 0
  const { targetEnergyKj, targetProteinG } = stat
  const low = stat.energyMinKj ?? (targetEnergyKj ?? 0) * OLD_ENERGY_LOW
  const high = stat.energyMaxKj ?? (targetEnergyKj ?? 0) * OLD_ENERGY_HIGH
  return {
    logged,
    protein:
      logged &&
      targetProteinG !== undefined &&
      stat.proteinG >= targetProteinG * PROTEIN_SHARE,
    energy:
      logged &&
      targetEnergyKj !== undefined &&
      stat.energyKj >= low &&
      stat.energyKj <= high,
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
  // The most recent such day, today included. Null when there is none.
  last: string | null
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
    last: active.reduce<string | null>(
      (latest, stat) =>
        latest === null || stat.day > latest ? stat.day : latest,
      null,
    ),
  }
}

export type WeekRecap = {
  // Monday and Sunday of the week.
  from: string
  to: string
  // How many of the seven days earned each win.
  wins: Record<WinKey, number>
  // All four added up, and the same for the week before, to compare.
  total: number
  previousTotal: number
  // Points. No longer shown. Kept for app versions that still read them.
  xp: number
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
  let total = 0
  let previousTotal = 0
  let xp = 0
  let previousXp = 0
  for (const stat of stats) {
    if (stat.day >= from && stat.day <= to) {
      const earned = dayWins(stat)
      for (const key of WIN_KEYS) {
        wins[key] += earned[key] ? 1 : 0
        total += earned[key] ? 1 : 0
      }
      xp += dayXp(stat)
    } else if (stat.day >= previousFrom && stat.day < from) {
      const earned = dayWins(stat)
      previousTotal += WIN_KEYS.filter((key) => earned[key]).length
      previousXp += dayXp(stat)
    }
  }
  return xp === 0
    ? null
    : { from, to, wins, total, previousTotal, xp, previousXp }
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
  // Monday to Sunday weeks with food logged on `STEADY_DAYS` or more days.
  steadyWeeks: number
}

/**
 * Days of food logged that make a week count as steady. Five, so that a
 * weekend away or two off days do not cost the week.
 */
export const STEADY_DAYS = 5

function mondayOf(day: string): string {
  return shift(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7))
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
    steadyWeeks: 0,
  }
  const perWeek = new Map<string, number>()
  for (const stat of stats) {
    const wins = dayWins(stat)
    if (wins.logged) {
      const week = mondayOf(stat.day)
      const days = (perWeek.get(week) ?? 0) + 1
      perWeek.set(week, days)
      // Counted once, on the day the week gets there.
      counts.steadyWeeks += days === STEADY_DAYS ? 1 : 0
    }
    counts.loggedDays += wins.logged ? 1 : 0
    counts.proteinDays += wins.protein ? 1 : 0
    counts.energyDays += wins.energy ? 1 : 0
    counts.perfectDays += wins.logged && wins.protein && wins.energy ? 1 : 0
    counts.trainedDays += wins.trained ? 1 : 0
    counts.weighIns += stat.weighed ? 1 : 0
  }
  return counts
}

// What a badge is about. Badges in a group share an icon, and the goal
// printed on the medal tells them apart.
export type BadgeGroup =
  | 'days'
  | 'protein'
  | 'energy'
  | 'sweep'
  | 'training'
  | 'weight'
  | 'plans'
  | 'weeks'

const GROUP_OF: Record<keyof Counts, BadgeGroup> = {
  loggedDays: 'days',
  proteinDays: 'protein',
  energyDays: 'energy',
  perfectDays: 'sweep',
  trainedDays: 'training',
  weighIns: 'weight',
  plansDone: 'plans',
  steadyWeeks: 'weeks',
}

type BadgeRule = {
  id: string
  title: string
  // What it takes, written for the person.
  detail: string
  // Said once it is earned: what they did and why it counts.
  cheer: string
  count: keyof Counts
  goal: number
}

const BADGE_RULES: BadgeRule[] = [
  {
    id: 'first-log',
    title: 'First bite',
    detail: 'Log food on one day',
    cheer: 'Your first day of food is logged. Everything else builds on this.',
    count: 'loggedDays',
    goal: 1,
  },
  {
    id: 'days-3',
    title: 'Three days',
    detail: 'Log food on 3 days',
    cheer: 'Food logged on 3 days. The coach is starting to know how you eat.',
    count: 'loggedDays',
    goal: 3,
  },
  {
    id: 'days-7',
    title: 'Seven days',
    detail: 'Log food on 7 days',
    cheer:
      "Food logged on 7 days. That is a week's worth of knowing what you eat.",
    count: 'loggedDays',
    goal: 7,
  },
  {
    id: 'days-14',
    title: 'Fourteen days',
    detail: 'Log food on 14 days',
    cheer:
      'Food logged on 14 days. Logging is turning into something you just do.',
    count: 'loggedDays',
    goal: 14,
  },
  {
    id: 'days-30',
    title: 'Thirty strong',
    detail: 'Log food on 30 days',
    cheer: 'Food logged on 30 days. Few people get this far.',
    count: 'loggedDays',
    goal: 30,
  },
  {
    id: 'protein-1',
    title: 'Protein day',
    detail: 'Reach your protein target once',
    cheer:
      'You reached your protein target. It keeps you full and holds on to muscle.',
    count: 'proteinDays',
    goal: 1,
  },
  {
    id: 'protein-10',
    title: 'Protein habit',
    detail: 'Reach your protein target on 10 days',
    cheer:
      'Protein target reached on 10 days. Your meals are doing the work now.',
    count: 'proteinDays',
    goal: 10,
  },
  {
    id: 'energy-5',
    title: 'On the mark',
    detail: 'Land close to your energy target on 5 days',
    cheer: 'Close to your energy target on 5 days. Steady beats perfect.',
    count: 'energyDays',
    goal: 5,
  },
  {
    id: 'perfect-1',
    title: 'Clean sweep',
    detail: 'Log, protein and energy all in one day',
    cheer: 'Logged, protein reached and energy close, all in one day.',
    count: 'perfectDays',
    goal: 1,
  },
  {
    id: 'perfect-7',
    title: 'Seven sweeps',
    detail: 'Seven clean sweep days',
    cheer: 'Seven days with everything lined up. That takes planning.',
    count: 'perfectDays',
    goal: 7,
  },
  {
    id: 'train-1',
    title: 'Moving',
    detail: 'Log one training day',
    cheer: 'Your first training day is logged. Showing up is the hard part.',
    count: 'trainedDays',
    goal: 1,
  },
  {
    id: 'train-10',
    title: 'Regular',
    detail: 'Train on 10 days',
    cheer: 'Training logged on 10 days. It is part of your week now.',
    count: 'trainedDays',
    goal: 10,
  },
  {
    id: 'train-25',
    title: 'Athlete',
    detail: 'Train on 25 days',
    cheer: 'Training logged on 25 days. That is real fitness in the bank.',
    count: 'trainedDays',
    goal: 25,
  },
  {
    id: 'weigh-4',
    title: 'On the scale',
    detail: 'Weigh in 4 times',
    cheer: 'Four weigh-ins. Enough for the trend to mean something.',
    count: 'weighIns',
    goal: 4,
  },
  {
    id: 'plan-1',
    title: 'Planned and done',
    detail: 'Finish something you planned',
    cheer: 'You planned something and did it. A plan makes the day easier.',
    count: 'plansDone',
    goal: 1,
  },
  {
    id: 'plan-10',
    title: 'Planner',
    detail: 'Finish 10 planned things',
    cheer:
      'Ten planned things done. You are deciding ahead, not in the moment.',
    count: 'plansDone',
    goal: 10,
  },
  // The long arc, now that there are no levels: weeks, not days.
  {
    id: 'weeks-4',
    title: 'Steady month',
    detail: `Log food on ${STEADY_DAYS} or more days in 4 weeks`,
    cheer:
      'Four steady weeks. They need not be in a row, and they still add up to a habit.',
    count: 'steadyWeeks',
    goal: 4,
  },
  {
    id: 'weeks-12',
    title: 'Steady season',
    detail: `Log food on ${STEADY_DAYS} or more days in 12 weeks`,
    cheer: 'Twelve steady weeks. This is how you eat now, not a phase.',
    count: 'steadyWeeks',
    goal: 12,
  },
  {
    id: 'weeks-26',
    title: 'Half a year',
    detail: `Log food on ${STEADY_DAYS} or more days in 26 weeks`,
    cheer: 'Twenty-six steady weeks. Half a year of looking after yourself.',
    count: 'steadyWeeks',
    goal: 26,
  },
]

export type Badge = {
  id: string
  group: BadgeGroup
  title: string
  detail: string
  cheer: string
  earned: boolean
  // Progress towards it, capped at the goal.
  have: number
  goal: number
  // The day it was earned, or null when it is not earned or the day is too
  // far back to work out.
  earnedOn: string | null
}

/**
 * The day each badge was earned, by badge id. Worked out by replaying the
 * days in order, so nothing has to be stored. `planDays` holds the day of
 * every finished plan.
 */
export function earnedDays(
  stats: DayStat[],
  planDays: string[],
): Map<string, string> {
  const earned = new Map<string, string>()
  const ordered = stats.toSorted((a, b) => a.day.localeCompare(b.day))
  const counts = countsOf([], 0)
  const perWeek = new Map<string, number>()
  for (const stat of ordered) {
    const day = countsOf([stat], 0)
    for (const key of Object.keys(counts) as (keyof Counts)[]) {
      counts[key] += day[key]
    }
    // One day alone never makes a week, so weeks are tallied across days.
    if (day.loggedDays === 1) {
      const week = mondayOf(stat.day)
      const days = (perWeek.get(week) ?? 0) + 1
      perWeek.set(week, days)
      counts.steadyWeeks += days === STEADY_DAYS ? 1 : 0
    }
    for (const rule of BADGE_RULES) {
      if (
        rule.count !== 'plansDone' &&
        !earned.has(rule.id) &&
        counts[rule.count] >= rule.goal
      ) {
        earned.set(rule.id, stat.day)
      }
    }
  }
  const plans = planDays.toSorted()
  for (const rule of BADGE_RULES) {
    const day = plans[rule.goal - 1]
    if (rule.count === 'plansDone' && day !== undefined) {
      earned.set(rule.id, day)
    }
  }
  return earned
}

export function badgesFor(
  counts: Counts,
  earnedOn: Map<string, string> = new Map(),
): Badge[] {
  return BADGE_RULES.map(({ id, title, detail, cheer, count, goal }) => ({
    id,
    group: GROUP_OF[count],
    title,
    detail,
    cheer,
    earned: counts[count] >= goal,
    have: Math.min(counts[count], goal),
    goal,
    earnedOn: counts[count] >= goal ? (earnedOn.get(id) ?? null) : null,
  }))
}
