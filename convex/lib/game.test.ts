import { describe, expect, it } from 'vitest'
import {
  badgesFor,
  countsOf,
  dayWins,
  dayXp,
  earnedDays,
  levelFor,
  type DayStat,
  weekRecap,
} from './game'

const day = (over: Partial<DayStat> = {}): DayStat => ({
  day: '2026-12-11',
  energyKj: 8500,
  proteinG: 130,
  entries: 4,
  workouts: 0,
  minutes: 0,
  weighed: false,
  targetEnergyKj: 8800,
  targetProteinG: 135,
  ...over,
})

// Mondays: 30 November, 7, 14 and 21 December 2026.
const week = (monday: string, days: number) =>
  Array.from({ length: days }, (_, offset) => {
    const date = new Date(`${monday}T00:00:00Z`)
    date.setUTCDate(date.getUTCDate() + offset)
    return day({ day: date.toISOString().slice(0, 10) })
  })

const recapDay = (date: string, extra: Partial<DayStat> = {}): DayStat => ({
  day: date,
  energyKj: 8000,
  proteinG: 130,
  entries: 2,
  workouts: 0,
  minutes: 0,
  weighed: false,
  targetEnergyKj: 8000,
  targetProteinG: 130,
  ...extra,
})

describe('dayWins', () => {
  it('gives every food win on a day that hits the targets', () => {
    expect(dayWins(day())).toEqual({
      logged: true,
      protein: true,
      energy: true,
      trained: false,
    })
  })

  it('does not reward eating far under the energy target', () => {
    expect(dayWins(day({ energyKj: 5000 })).energy).toBe(false)
    expect(dayWins(day({ energyKj: 7040 })).energy).toBe(true)
  })

  it('does not give the energy win well over the target', () => {
    expect(dayWins(day({ energyKj: 9680 })).energy).toBe(true)
    expect(dayWins(day({ energyKj: 9700 })).energy).toBe(false)
  })

  it("uses the day's own range when it has one", () => {
    const ranged = { energyMinKj: 7900, energyMaxKj: 9700 }
    expect(dayWins(day({ ...ranged, energyKj: 7900 })).energy).toBe(true)
    expect(dayWins(day({ ...ranged, energyKj: 9700 })).energy).toBe(true)
    // Inside the old band, outside the day's range.
    expect(dayWins(day({ ...ranged, energyKj: 7100 })).energy).toBe(false)
    expect(dayWins(day({ ...ranged, energyKj: 9750 })).energy).toBe(false)
  })

  it('needs protein within a tenth of the target', () => {
    expect(dayWins(day({ proteinG: 121.5 })).protein).toBe(true)
    expect(dayWins(day({ proteinG: 121 })).protein).toBe(false)
  })

  it('gives nothing for food on a day with only a workout', () => {
    expect(
      dayWins(day({ entries: 0, energyKj: 0, proteinG: 0, workouts: 1 })),
    ).toEqual({ logged: false, protein: false, energy: false, trained: true })
  })

  it('gives no target wins when there are no targets, and none at all for no day', () => {
    const bare: DayStat = {
      day: '2026-12-11',
      energyKj: 8500,
      proteinG: 130,
      entries: 4,
      workouts: 0,
      minutes: 0,
      weighed: false,
    }
    expect(dayWins(bare)).toMatchObject({ protein: false, energy: false })
    expect(dayWins(undefined).logged).toBe(false)
  })
})

describe('dayXp', () => {
  it('adds up the wins and the weigh-in', () => {
    expect(dayXp(day())).toBe(40)
    expect(dayXp(day({ workouts: 1, weighed: true }))).toBe(60)
    expect(dayXp(day({ entries: 0, weighed: true }))).toBe(5)
  })
})

describe('levelFor', () => {
  it('starts at level 1 and needs 100 more each level', () => {
    expect(levelFor(0)).toMatchObject({ level: 1, into: 0, span: 100 })
    expect(levelFor(99).level).toBe(1)
    expect(levelFor(100)).toMatchObject({ level: 2, into: 0, span: 200 })
    expect(levelFor(350)).toMatchObject({ level: 3, into: 50, span: 300 })
  })

  it('keeps the last title past the end of the list', () => {
    expect(levelFor(1_000_000).title).toBe('Legend')
  })
})

describe('badges', () => {
  it('earns from counts and reports progress', () => {
    const stats = [
      day({ day: '2026-12-09' }),
      day({ day: '2026-12-10', workouts: 1 }),
      day({ day: '2026-12-11', proteinG: 20 }),
    ]
    const counts = countsOf(stats, 1)
    expect(counts).toMatchObject({
      loggedDays: 3,
      proteinDays: 2,
      perfectDays: 2,
      trainedDays: 1,
      plansDone: 1,
    })
    const badges = badgesFor(counts)
    const earned = badges.filter((badge) => badge.earned).map((b) => b.id)
    expect(earned).toEqual([
      'first-log',
      'days-3',
      'protein-1',
      'perfect-1',
      'train-1',
      'plan-1',
    ])
    expect(badges.find((badge) => badge.id === 'days-7')).toMatchObject({
      have: 3,
      goal: 7,
    })
  })
})

describe('steady weeks', () => {
  it('counts a week with food logged on five days, and not one with four', () => {
    const stats = [...week('2026-11-30', 5), ...week('2026-12-07', 4)]
    expect(countsOf(stats, 0).steadyWeeks).toBe(1)
    expect(countsOf([...stats, ...week('2026-12-14', 7)], 0).steadyWeeks).toBe(
      2,
    )
  })

  it('does not need the weeks to be in a row, and dates the badge', () => {
    const stats = [
      ...week('2026-11-02', 5),
      ...week('2026-11-16', 5),
      ...week('2026-11-30', 6),
      ...week('2026-12-14', 5),
    ]
    expect(countsOf(stats, 0).steadyWeeks).toBe(4)
    const earned = earnedDays(stats, [])
    // The Friday the fourth week reached five days.
    expect(earned.get('weeks-4')).toBe('2026-12-18')
    expect(earned.has('weeks-12')).toBe(false)
  })
})

describe('earnedDays', () => {
  it('dates each badge by the day its count was reached', () => {
    const stats = [
      day({ day: '2026-12-11', proteinG: 20 }),
      day({ day: '2026-12-09' }),
      day({ day: '2026-12-10', workouts: 1 }),
    ]
    const earned = earnedDays(stats, ['2026-12-12', '2026-12-10'])
    expect(earned.get('first-log')).toBe('2026-12-09')
    expect(earned.get('train-1')).toBe('2026-12-10')
    expect(earned.get('days-3')).toBe('2026-12-11')
    expect(earned.get('plan-1')).toBe('2026-12-10')
    expect(earned.has('days-7')).toBe(false)
    expect(earned.has('plan-10')).toBe(false)
  })

  it('gives earned badges their day and unearned ones none', () => {
    const stats = [day({ day: '2026-12-09' })]
    const badges = badgesFor(countsOf(stats, 0), earnedDays(stats, []))
    expect(badges.find((badge) => badge.id === 'first-log')).toMatchObject({
      group: 'days',
      earnedOn: '2026-12-09',
    })
    expect(badges.find((badge) => badge.id === 'days-3')?.earnedOn).toBeNull()
  })
})

describe('weekRecap', () => {
  it('covers the last full Monday to Sunday week', () => {
    // 2026-12-16 is a Wednesday. The week before runs 7 to 13 December.
    const recap = weekRecap(
      [
        recapDay('2026-12-14'),
        recapDay('2026-12-13', { workouts: 1 }),
        recapDay('2026-12-08', { proteinG: 60 }),
        recapDay('2026-12-07'),
        recapDay('2026-12-06'),
        recapDay('2026-11-29'),
      ],
      '2026-12-16',
    )
    expect(recap).toEqual({
      from: '2026-12-07',
      to: '2026-12-13',
      wins: { logged: 3, protein: 2, energy: 3, trained: 1 },
      total: 9,
      previousTotal: 3,
      xp: 40 + 55 + 25,
      previousXp: 40,
    })
  })

  it('on a Monday looks at the week that just ended', () => {
    expect(weekRecap([recapDay('2026-12-13')], '2026-12-14')?.to).toBe(
      '2026-12-13',
    )
  })

  it('is null for a week with nothing in it', () => {
    expect(weekRecap([recapDay('2026-12-14')], '2026-12-16')).toBeNull()
  })
})
