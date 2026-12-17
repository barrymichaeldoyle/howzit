import { describe, expect, it } from 'vitest'
import { digestText, MAX_GAP_LENGTH, parseGapInput, withoutName } from './gap'

describe('parseGapInput', () => {
  it('takes a well formed report', () => {
    expect(
      parseGapInput({
        kind: 'missing',
        summary: ' Wanted to track water. ',
        want: 'A water log',
      }),
    ).toEqual({
      kind: 'missing',
      summary: 'Wanted to track water.',
      want: 'A water log',
    })
  })

  it('refuses an unknown kind', () => {
    expect(() =>
      parseGapInput({ kind: 'idea', summary: 'a', want: 'b' }),
    ).toThrow(/kind must be one of/)
  })

  it('refuses an empty summary', () => {
    expect(() =>
      parseGapInput({ kind: 'broken', summary: '  ', want: 'b' }),
    ).toThrow(/summary/)
  })

  it('cuts a long report down', () => {
    const long = 'x'.repeat(MAX_GAP_LENGTH + 50)
    expect(
      parseGapInput({ kind: 'wrong', summary: long, want: 'b' }).summary,
    ).toHaveLength(MAX_GAP_LENGTH)
  })
})

describe('digestText', () => {
  it('is empty with nothing to send', () => {
    expect(digestText([], '2026-12-14')).toBe('')
  })

  it('groups by kind, broken first, newest first', () => {
    const text = digestText(
      [
        {
          kind: 'missing',
          summary: 'Water',
          want: 'A water log',
          day: '2026-12-10',
        },
        {
          kind: 'broken',
          summary: 'Photo failed',
          want: 'Retry',
          day: '2026-12-11',
        },
        {
          kind: 'missing',
          summary: 'Barcode',
          want: 'A scanner',
          day: '2026-12-12',
        },
      ],
      '2026-12-14',
    )
    expect(text).toContain('week of 2026-12-14: 3 reports.')
    expect(text.indexOf('Something broke (1)')).toBeLessThan(
      text.indexOf('cannot do (2)'),
    )
    expect(text.indexOf('Barcode')).toBeLessThan(text.indexOf('Water'))
  })
})

describe('withoutName', () => {
  it('takes the name out of a report', () => {
    expect(
      withoutName(
        "Barry asked whether the app can scan a barcode. Barry's yoghurt had one.",
        'Barry Doyle',
      ),
    ).toBe(
      'The person asked whether the app can scan a barcode. Their yoghurt had one.',
    )
    expect(
      withoutName('They wanted to export, like barry said.', 'Barry'),
    ).toBe('They wanted to export, like the person said.')
  })

  it('leaves a report alone when there is no name', () => {
    expect(withoutName('Barry asked.', undefined)).toBe('Barry asked.')
    expect(withoutName('A asked.', 'A')).toBe('A asked.')
  })
})
