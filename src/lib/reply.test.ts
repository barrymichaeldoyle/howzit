import { describe, expect, it } from 'vitest'
import { replyParagraphs } from './reply'

describe('replyParagraphs', () => {
  it('keeps a plain reply as one paragraph of one line', () => {
    expect(replyParagraphs('Water has no energy, so nothing to log.')).toEqual([
      [{ lead: null, rest: 'Water has no energy, so nothing to log.' }],
    ])
  })

  it('splits paragraphs on blank lines and lines on newlines', () => {
    const paragraphs = replyParagraphs('Nice one.\n\nThis week:\nSat 19: Run\n')
    expect(paragraphs).toEqual([
      [{ lead: null, rest: 'Nice one.' }],
      [
        { lead: 'This week:', rest: '' },
        { lead: 'Sat 19:', rest: ' Run' },
      ],
    ])
  })

  it('picks out a short label and leaves sentences and times alone', () => {
    const [lines] = replyParagraphs(
      'Protein: about 128 g a day\nYou ran at 10:30 today\nThat went well. One thing: eat more',
    )
    expect(lines?.map((line) => line.lead)).toEqual(['Protein:', null, null])
  })

  it('ignores a label too long to be one', () => {
    const [lines] = replyParagraphs(
      'Here is everything I changed in your plan for next week: nothing',
    )
    expect(lines?.[0]?.lead).toBeNull()
  })
})
