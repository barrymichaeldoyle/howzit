import { describe, expect, it } from 'vitest'
import { openMeals } from './meals'

describe('openMeals', () => {
  it('adds up meals not eaten yet and leaves out the rest', () => {
    expect(
      openMeals([
        { kind: 'meal', done: false, energyKj: 2900, proteinG: 30 },
        { kind: 'meal', done: true, energyKj: 1500, proteinG: 20 },
        { kind: 'workout', done: false, energyKj: 1200, proteinG: 0 },
      ]),
    ).toEqual({ energyKj: 2900, proteinG: 30 })
  })
})
