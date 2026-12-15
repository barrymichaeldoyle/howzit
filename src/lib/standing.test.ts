import { describe, expect, it } from 'vitest'
import {
  isGood,
  planEffect,
  planName,
  standing,
  standingWords,
} from './standing'

const range = { min: 2050, max: 2500 }

describe('standing', () => {
  it('counts what is left from the target', () => {
    expect(standing(1200, 2275, 'band', range)).toEqual({
      kind: 'left',
      amount: 1075,
    })
  })

  it('counts above from the target, not the top of the range', () => {
    expect(standing(2800, 2275, 'band', range)).toEqual({
      kind: 'above',
      amount: 525,
    })
  })

  it('is on target anywhere inside the range', () => {
    expect(standing(2135, 2275, 'band', range)).toEqual({ kind: 'on' })
    expect(standing(2450, 2275, 'band', range)).toEqual({ kind: 'on' })
  })

  it('never calls a floor over: past it is met', () => {
    expect(standing(128, 135, 'floor')).toEqual({ kind: 'left', amount: 7 })
    expect(standing(134.6, 135, 'floor')).toEqual({ kind: 'met' })
    expect(standing(160, 135, 'floor')).toEqual({ kind: 'met' })
  })

  it('counts a ceiling down, and above it once passed', () => {
    expect(standing(12, 20, 'ceiling')).toEqual({ kind: 'left', amount: 8 })
    expect(standing(20.3, 20, 'ceiling')).toEqual({ kind: 'left', amount: 0 })
    expect(standing(26, 20, 'ceiling')).toEqual({ kind: 'above', amount: 6 })
  })
})

describe('isGood', () => {
  it('ticks on target and a floor reached, nothing else', () => {
    expect(isGood({ kind: 'on' })).toBe(true)
    expect(isGood({ kind: 'met' })).toBe(true)
    expect(isGood({ kind: 'left', amount: 3 })).toBe(false)
    expect(isGood({ kind: 'above', amount: 3 })).toBe(false)
  })
})

describe('standingWords', () => {
  it('words each standing for its goal', () => {
    expect(standingWords({ kind: 'left', amount: 7 }, 'g', 'floor')).toEqual({
      value: '7',
      words: 'g to go',
    })
    expect(
      standingWords({ kind: 'above', amount: 525 }, 'kcal', 'band'),
    ).toEqual({ value: '525', words: 'kcal above target' })
    expect(standingWords({ kind: 'above', amount: 6 }, 'g', 'ceiling')).toEqual(
      { value: '6', words: 'g above limit' },
    )
    expect(standingWords({ kind: 'met' }, 'g', 'floor')).toEqual({
      value: 'Target met',
      words: '',
    })
  })
})

describe('standingWords for water', () => {
  it('says one glass, not one glasses', () => {
    expect(
      standingWords({ kind: 'left', amount: 1 }, 'glasses', 'floor'),
    ).toEqual({ value: '1', words: 'glass to go' })
    expect(
      standingWords({ kind: 'left', amount: 3 }, 'glasses', 'floor'),
    ).toEqual({ value: '3', words: 'glasses to go' })
  })
})

describe('planEffect', () => {
  it('says what eating the plan does to the day', () => {
    expect(planEffect(85, 700, 2275, 'band', range)).toBe('leaves 1490')
    expect(planEffect(1500, 700, 2275, 'band', range)).toBe(
      'lands you on target',
    )
    expect(planEffect(2135, 700, 2275, 'band', range)).toBe(
      'takes you 560 above target',
    )
    expect(planEffect(100, 30, 135, 'floor')).toBe('leaves 5 to go')
    expect(planEffect(124, 30, 135, 'floor')).toBe('gets you to target')
  })

  it('says nothing with no plan, or for a floor already reached', () => {
    expect(planEffect(85, 0, 2275, 'band', range)).toBeUndefined()
    expect(planEffect(150, 30, 135, 'floor')).toBeUndefined()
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
