import { describe, expect, it } from 'vitest'
import {
  canSearch,
  allowance,
  daysUntil,
  FULL_REPLIES_PER_DAY,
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
  it('starts with three and nothing to wait for', () => {
    expect(allowance([], NOW)).toEqual({ left: 3, nextInDays: 0 })
  })

  it('ignores replies older than a week', () => {
    expect(allowance([NOW - WEEK_MS - 1, NOW - DAY], NOW).left).toBe(2)
  })

  it('never goes below none, after the allowance came down', () => {
    const counted = [5, 4, 3, 2].map((ago) => NOW - ago * DAY)
    expect(allowance(counted, NOW).left).toBe(0)
  })

  it('says when the oldest one frees up', () => {
    const counted = [6, 5, 4].map((ago) => NOW - ago * DAY)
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
    expect(gate('plus', 'health', 0, FULL_REPLIES_PER_DAY)).toBe('open')
  })

  it('holds the full coach back on plus after a day of fair use', () => {
    expect(gate('plus', 'other', 0, FULL_REPLIES_PER_DAY - 1)).toBe('open')
    expect(gate('plus', 'other', 0, FULL_REPLIES_PER_DAY)).toBe('day-full')
    expect(gate('trial', 'photo', 0, FULL_REPLIES_PER_DAY)).toBe('day-full')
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

  it('says fair use is reached and logging still works', () => {
    const text = heldBack('day-full', 'other', 0)
    expect(text).toContain(`${FULL_REPLIES_PER_DAY} coach replies`)
    expect(text).toContain('Logging works')
  })

  it('offers what still works', () => {
    expect(heldBack('plus-only', 'training_plan', 0)).toContain('log')
  })
})

describe('canSearch', () => {
  it('lets Plus and the trial search, and not the free plan', () => {
    expect(canSearch('plus')).toBe(true)
    expect(canSearch('trial')).toBe(true)
    expect(canSearch('free')).toBe(false)
  })
})
