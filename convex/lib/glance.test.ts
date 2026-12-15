import { describe, expect, it } from 'vitest'
import { plannedMeals, watchText } from './glance'

describe('watchText', () => {
  it('turns list markers into bullets and drops quote and bold markers', () => {
    expect(
      watchText(
        '## Plan\n- Now: **yoghurt**\n* Later: milk\n\n> Tip: eat early',
      ),
    ).toBe('Plan\n• Now: yoghurt\n• Later: milk\n\nTip: eat early')
  })

  it('leaves a hyphen inside a line alone', () => {
    expect(watchText('A 5-minute walk')).toBe('A 5-minute walk')
  })
})

describe('plannedMeals', () => {
  const meal = (title: string, energyKj: number, proteinG: number) => ({
    kind: 'meal' as const,
    title,
    energyKj,
    proteinG,
  })

  it('is null with no open meals', () => {
    expect(plannedMeals([])).toBeNull()
    expect(plannedMeals([{ ...meal('Lunch', 2000, 30), doneAt: 1 }])).toBeNull()
  })

  it('names a single meal and leaves out workouts', () => {
    expect(
      plannedMeals([
        meal('Dinner', 2928.8, 30.4),
        { kind: 'workout', title: 'Run', energyKj: 1500, proteinG: 0 },
      ]),
    ).toEqual({ energyKj: 2929, proteinG: 30, title: 'Dinner' })
  })

  it('counts several meals', () => {
    expect(
      plannedMeals([meal('Lunch', 2000, 30), meal('Dinner', 3000, 40)]),
    ).toEqual({ energyKj: 5000, proteinG: 70, title: '2 meals' })
  })
})
