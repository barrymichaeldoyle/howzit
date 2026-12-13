import { describe, expect, it } from 'vitest'
import {
  allowance,
  daysUntil,
  gate,
  heldBack,
  planOf,
  trialEnd,
  WEEK_MS,
} from './access'

const DAY = 24 * 60 * 60 * 1000
const NOW = Date.UTC(2026, 11, 12)

describe('planOf', () => {
  it('is a trial for 14 days after onboarding', () => {
    const profile = { _creationTime: NOW - 40 * DAY, onboardedAt: NOW - DAY }
    expect(planOf(profile, NOW)).toBe('trial')
    expect(planOf(profile, NOW + 13 * DAY)).toBe('free')
  })

  it('counts from creation when onboarding was never finished', () => {
    expect(planOf({ _creationTime: NOW - 15 * DAY }, NOW)).toBe('free')
  })

  it('follows a trial end set by hand', () => {
    const profile = { _creationTime: NOW, trialEndsAt: NOW - 1 }
    expect(trialEnd(profile)).toBe(NOW - 1)
    expect(planOf(profile, NOW)).toBe('free')
  })

  it('is plus until the paid time runs out', () => {
    const profile = { _creationTime: NOW - 90 * DAY, plusUntil: NOW + DAY }
    expect(planOf(profile, NOW)).toBe('plus')
    expect(planOf(profile, NOW + 2 * DAY)).toBe('free')
  })
})

describe('daysUntil', () => {
  it('rounds part of a day up', () => {
    expect(daysUntil(NOW + 1, NOW)).toBe(1)
    expect(daysUntil(NOW + 2.5 * DAY, NOW)).toBe(3)
    expect(daysUntil(NOW - DAY, NOW)).toBe(0)
  })
})

describe('allowance', () => {
  it('starts with five and nothing to wait for', () => {
    expect(allowance([], NOW)).toEqual({ left: 5, nextInDays: 0 })
  })

  it('ignores replies older than a week', () => {
    expect(allowance([NOW - WEEK_MS - 1, NOW - DAY], NOW).left).toBe(4)
  })

  it('says when the oldest one frees up', () => {
    const counted = [6, 5, 4, 3, 2].map((ago) => NOW - ago * DAY)
    expect(allowance(counted, NOW)).toEqual({ left: 0, nextInDays: 1 })
  })
})

describe('gate', () => {
  it('holds nothing back on a trial or on plus', () => {
    expect(gate('trial', 'training_plan', 0)).toBe('open')
    expect(gate('plus', 'photo', 0)).toBe('open')
  })

  it('never holds health back', () => {
    expect(gate('free', 'health', 0)).toBe('open')
  })

  it('keeps training plans for plus', () => {
    expect(gate('free', 'training_plan', 5)).toBe('plus-only')
  })

  it('counts free coach replies and photos until they run out', () => {
    expect(gate('free', 'other', 1)).toBe('counted')
    expect(gate('free', 'photo', 1)).toBe('counted')
    expect(gate('free', 'other', 0)).toBe('used-up')
  })
})

describe('heldBack', () => {
  it('says when the next reply frees up', () => {
    expect(heldBack('used-up', 'other', 3)).toContain('frees up in 3 days')
    expect(heldBack('used-up', 'photo', 1)).toContain('frees up in a day')
  })

  it('offers what still works', () => {
    expect(heldBack('plus-only', 'training_plan', 0)).toContain('log')
  })
})
