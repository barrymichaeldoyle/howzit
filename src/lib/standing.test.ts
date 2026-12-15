import { describe, expect, it } from 'vitest'
import { planEffect, planName, standing } from './standing'

const range = { min: 2050, max: 2500 }

describe('standing', () => {
  it('counts what is left from the target', () => {
    expect(standing(1200, 2275, range)).toEqual({ kind: 'left', amount: 1075 })
  })

  it('counts over from the target, not the top of the range', () => {
    expect(standing(2800, 2275, range)).toEqual({ kind: 'over', amount: 525 })
  })

  it('is on target anywhere inside the range', () => {
    expect(standing(2135, 2275, range)).toEqual({ kind: 'on' })
    expect(standing(2450, 2275, range)).toEqual({ kind: 'on' })
  })

  it('is on target with no range only when it rounds to the target', () => {
    expect(standing(134.6, 135)).toEqual({ kind: 'on' })
    expect(standing(128, 135)).toEqual({ kind: 'left', amount: 7 })
    expect(standing(160, 135)).toEqual({ kind: 'over', amount: 25 })
  })
})

describe('planEffect', () => {
  it('says what eating the plan does to the day', () => {
    expect(planEffect(85, 700, 2275, range)).toBe('leaves 1490')
    expect(planEffect(1500, 700, 2275, range)).toBe('lands you on target')
    expect(planEffect(2135, 700, 2275, range)).toBe('takes you 560 over')
    expect(planEffect(124, 30, 135)).toBe('takes you 19 over')
  })
})

describe('planName', () => {
  it('uses the slot of a single meal', () => {
    expect(planName(['Dinner: lasagne'])).toBe('Dinner')
  })

  it('falls back when there is no slot or more than one meal', () => {
    expect(planName(['Lasagne'])).toBe('Planned')
    expect(planName(['Lunch: wrap', 'Dinner: lasagne'])).toBe('Meals planned')
  })
})
