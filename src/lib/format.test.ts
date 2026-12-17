import { describe, expect, it } from 'vitest'
import {
  clockLabel,
  dayLabel,
  longDay,
  oneDecimal,
  keepUnits,
  sentenceLines,
  tidyCopy,
  weekdayInitial,
} from './format'

describe('dayLabel', () => {
  it('names the weekday and month', () => {
    expect(dayLabel('2026-12-12')).toBe('Sat 12 Dec')
    expect(dayLabel('2027-01-01')).toBe('Fri 1 Jan')
  })
})

describe('weekdayInitial', () => {
  it('gives the first letter of the weekday', () => {
    expect(weekdayInitial('2026-12-13')).toBe('S')
    expect(weekdayInitial('2026-12-14')).toBe('M')
  })
})

describe('oneDecimal', () => {
  it('rounds to one decimal and drops a trailing zero', () => {
    expect(oneDecimal(84.64)).toBe('84.6')
    expect(oneDecimal(85)).toBe('85')
    expect(oneDecimal(84.96)).toBe('85')
  })
})

describe('longDay', () => {
  it('spells the day out', () => {
    expect(longDay('2026-12-12')).toBe('Saturday 12 December')
  })
})

describe('sentenceLines', () => {
  it('flows as a paragraph when a sentence is too long for a line', () => {
    const hint =
      'Sleep, steps and training change what your body needs. Connected, I can see them without you logging a thing.'
    expect(sentenceLines(hint)).toBe(hint)
  })

  it('puts each sentence on its own line', () => {
    expect(sentenceLines('Tell me what you ate. I will do the counting.')).toBe(
      'Tell me what you ate.\nI will do the counting.',
    )
    expect(
      sentenceLines('Bodies differ. "Rather not say" uses a middle.'),
    ).toBe('Bodies differ.\n"Rather not say" uses a middle.')
  })

  it('leaves one sentence and abbreviations alone', () => {
    expect(sentenceLines('It takes about a minute.')).toBe(
      'It takes about a minute.',
    )
    expect(sentenceLines('A snack, e.g. a banana.')).toBe(
      'A snack, e.g. a banana.',
    )
  })

  it('keeps a number with its unit', () => {
    expect(sentenceLines('About 1700 kJ and 22 g.')).toBe(
      'About 1700\u00A0kJ and 22\u00A0g.',
    )
  })
})

describe('keepUnits', () => {
  it('joins figures to units and nothing else', () => {
    expect(keepUnits('press, 14 kg, 10 and 8 reps')).toBe(
      'press, 14\u00A0kg, 10 and 8\u00A0reps',
    )
    expect(keepUnits('2 eggs at 7 in the morning')).toBe(
      '2 eggs at 7 in the morning',
    )
  })
})

describe('tidyCopy', () => {
  it('gives two short sentences a line each', () => {
    expect(tidyCopy('Renews until you cancel. Cancel any time.')).toBe(
      'Renews until you cancel.\nCancel any time.',
    )
  })

  it('lets longer text flow', () => {
    expect(tidyCopy('One. Two. Three, at 5 kg.')).toBe(
      'One. Two. Three, at 5\u00A0kg.',
    )
    const long = `${'A sentence that runs on for a while. '.repeat(3)}End.`
    expect(tidyCopy(long)).toBe(long)
    expect(tidyCopy('Has\nits own lines. Leave it.')).toBe(
      'Has\nits own lines. Leave it.',
    )
  })
})

describe('clockLabel', () => {
  it('keeps the hour and minutes', () => {
    expect(clockLabel('07:05')).toMatch(/7.05/)
    expect(clockLabel('19:30')).toMatch(/(19|7).30/)
  })
})
