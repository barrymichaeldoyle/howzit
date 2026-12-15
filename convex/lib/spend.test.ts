import { describe, expect, it } from 'vitest'
import { spendReport, spendText, worthAlerting } from './spend'

describe('spendReport', () => {
  it('adds the credit tax and skips replies with no cost', () => {
    const report = spendReport([
      { profileId: 'a', costUsd: 0.1 },
      { profileId: 'a', costUsd: 0.1 },
      { profileId: 'b' },
    ])
    expect(report.totalUsd).toBeCloseTo(0.23)
    expect(report.replies).toBe(2)
    expect(report.people).toBe(1)
    expect(worthAlerting(report)).toBe(false)
  })

  it('names the people above a dollar, most expensive first', () => {
    const report = spendReport([
      ...Array.from({ length: 20 }, () => ({ profileId: 'a', costUsd: 0.05 })),
      ...Array.from({ length: 40 }, () => ({ profileId: 'b', costUsd: 0.05 })),
      { profileId: 'c', costUsd: 0.01 },
    ])
    expect(report.standouts.map((person) => person.profileId)).toEqual([
      'b',
      'a',
    ])
    expect(worthAlerting(report)).toBe(true)
    expect(spendText(report)).toContain('- b: $2.30 over 40 replies')
  })

  it('alerts on a costly day even when nobody stands out', () => {
    const report = spendReport(
      Array.from({ length: 50 }, (_, index) => ({
        profileId: `p${index}`,
        costUsd: 0.5,
      })),
    )
    expect(report.standouts).toEqual([])
    expect(worthAlerting(report)).toBe(true)
    expect(spendText(report)).toContain('above the $20.00 a day')
  })
})
