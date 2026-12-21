import { describe, expect, it } from 'vitest'
import {
  adminClientIds,
  adminIds,
  countBy,
  MAX_RANGE_DAYS,
  parseRange,
  readsChats,
  usageReport,
} from './admin'

describe('adminIds', () => {
  it('is empty, and the endpoint off, when unset', () => {
    expect(adminIds(undefined).size).toBe(0)
    expect(adminIds('').size).toBe(0)
  })

  it('takes Clerk user ids split by commas or spaces', () => {
    expect([...adminIds('user_a, user_b user_c')]).toEqual([
      'user_a',
      'user_b',
      'user_c',
    ])
  })

  it('drops anything that is not a user id', () => {
    expect([...adminIds('*, everyone, org_1, user_a')]).toEqual(['user_a'])
  })
})

describe('adminClientIds', () => {
  it('is empty when unset, and takes ids split by commas or spaces', () => {
    expect(adminClientIds(undefined).size).toBe(0)
    expect([...adminClientIds(' abc, def ghi ')]).toEqual(['abc', 'def', 'ghi'])
  })
})

describe('readsChats', () => {
  it('is on only when set to on', () => {
    expect(readsChats(undefined)).toBe(false)
    expect(readsChats('true')).toBe(false)
    expect(readsChats('on')).toBe(true)
  })
})

describe('parseRange', () => {
  const now = Date.parse('2026-12-11T10:00:00Z')

  it('runs from the start of from to the end of to', () => {
    expect(parseRange({ from: '2026-12-01', to: '2026-12-02' }, now)).toEqual({
      from: '2026-12-01',
      to: '2026-12-02',
      start: Date.parse('2026-12-01T00:00:00Z'),
      end: Date.parse('2026-12-03T00:00:00Z'),
    })
  })

  it('ends today when to is left out', () => {
    expect(parseRange({ from: '2026-12-10' }, now).to).toBe('2026-12-11')
  })

  it('turns away a missing or malformed day', () => {
    expect(() => parseRange({}, now)).toThrow(/from is needed/)
    expect(() => parseRange({ from: '10 Dec' }, now)).toThrow(/YYYY-MM-DD/)
    expect(() => parseRange({ from: '2026-02-30' }, now)).toThrow(/YYYY-MM-DD/)
  })

  it('turns away a backwards or overlong range', () => {
    expect(() =>
      parseRange({ from: '2026-12-02', to: '2026-12-01' }, now),
    ).toThrow(/before from/)
    expect(() =>
      parseRange({ from: '2026-01-01', to: '2026-12-01' }, now),
    ).toThrow(new RegExp(`${MAX_RANGE_DAYS} days`))
  })
})

describe('countBy', () => {
  it('counts, most common first', () => {
    expect(countBy(['b', 'a', 'b'])).toEqual({ b: 2, a: 1 })
    expect(Object.keys(countBy(['b', 'a', 'b']))).toEqual(['b', 'a'])
  })
})

describe('usageReport', () => {
  it('adds up people, replies, errors and cost by answering model', () => {
    const person = {
      role: 'user',
      status: 'done',
      photo: false,
      labelScan: false,
      heldBack: false,
    } as const
    const reply = { ...person, role: 'assistant' } as const
    const report = usageReport([
      { ...person, profileId: 'a', photo: true },
      { ...reply, profileId: 'a', model: 'quick', costUsd: 0.011 },
      { ...person, profileId: 'b', labelScan: true },
      {
        ...reply,
        profileId: 'b',
        status: 'error',
        model: 'full',
        costUsd: 0.05,
        tells: ['delve'],
      },
      { ...reply, profileId: 'b', model: 'quick', heldBack: true },
      // The onboarding greeting, which no model wrote.
      { ...reply, profileId: 'c' },
    ])
    expect(report).toMatchObject({
      peopleChatting: 2,
      messagesFromPeople: 2,
      photos: 1,
      labelScans: 1,
      coachReplies: 3,
      replyErrors: 1,
      heldBack: 1,
      costUsd: 0.06,
      byAnsweringModel: {
        quick: { replies: 2, costUsd: 0.01 },
        full: { replies: 1, costUsd: 0.05 },
      },
      tells: { delve: 1 },
    })
    expect(report.byAnsweringModel).not.toHaveProperty('unknown')
  })
})
