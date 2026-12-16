import { describe, expect, it } from 'vitest'
import { previewSpans, replyParagraphs, replySpans, standsAlone } from './reply'

describe('replyParagraphs', () => {
  it('labels a long exercise name in a step, not a long intro line', () => {
    const [intro, steps] = replyParagraphs(
      "Here's a 60 minute session at your gym:\n\n1. Squat or leg press: 4 x 8\n4. Seated row or lat pulldown: 3 x 10",
    )
    expect(intro?.[0]?.lead).toBeNull()
    expect(steps?.map((line) => line.lead)).toEqual([
      'Squat or leg press:',
      'Seated row or lat pulldown:',
    ])
  })

  it('keeps a plain reply as one paragraph of one line', () => {
    expect(
      replyParagraphs('Water has no energy, so nothing to log.'),
    ).toMatchObject([
      [{ lead: null, rest: 'Water has no energy, so nothing to log.' }],
    ])
  })

  it('splits paragraphs on blank lines and lines on newlines', () => {
    const paragraphs = replyParagraphs('Nice one.\n\nThis week:\nSat 19: Run\n')
    expect(paragraphs).toMatchObject([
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

  it('reads a dash as a list item and keeps its label', () => {
    const [lines] = replyParagraphs('- Sat 19: Long run\n- Rest on Sunday')
    expect(lines).toMatchObject([
      { bullet: true, lead: 'Sat 19:', rest: ' Long run' },
      { bullet: true, lead: null, rest: 'Rest on Sunday' },
    ])
  })
})

describe('steps and tips', () => {
  it('numbers steps and drops the marker', () => {
    const [lines] = replyParagraphs('1. Warm up 5 min\n2) Squats: 3 x 10')
    expect(lines).toMatchObject([
      { step: 1, lead: null, rest: 'Warm up 5 min' },
      { step: 2, lead: 'Squats:', rest: ' 3 x 10' },
    ])
  })

  it('reads a line opening with > as a tip', () => {
    const [lines] = replyParagraphs('> Have **40 g protein** at dinner')
    expect(lines?.[0]).toMatchObject({ tip: true, bullet: false, step: null })
    expect(lines?.[0]?.spans[1]).toEqual({
      text: '40 g protein',
      bold: true,
      tone: 'protein',
    })
  })

  it('leaves a year or a decimal at the start of a line alone', () => {
    const [lines] = replyParagraphs('2026 was a good year\n1.5 kg down')
    expect(lines?.map((line) => line.step)).toEqual([null, null])
    expect(lines?.some(standsAlone)).toBe(false)
  })
})

describe('replySpans', () => {
  it('splits out the bold parts', () => {
    expect(replySpans('That is **68 of 135 g** so far.')).toEqual([
      { text: 'That is ', bold: false },
      { text: '68 of 135 g', bold: true },
      { text: ' so far.', bold: false },
    ])
  })

  it('leaves stray asterisks as they are', () => {
    expect(replySpans('2 ** 3 and a lone ** here')).toEqual([
      { text: '2 ** 3 and a lone ** here', bold: false },
    ])
  })
})

describe('previewSpans', () => {
  it('drops markers, joins lines and keeps the bold', () => {
    expect(
      previewSpans('You have **84 g** to go.\n\n- Now: yoghurt\n> Eat soon'),
    ).toEqual([
      { text: 'You have ', bold: false },
      { text: '84 g', bold: true },
      { text: ' to go. Now: yoghurt Eat soon', bold: false },
    ])
  })
})

describe('figure tones', () => {
  it('marks energy and protein figures, bold or not', () => {
    expect(
      replySpans('About 550 kcal and **84 g of protein** to go, 200 g yoghurt'),
    ).toEqual([
      { text: 'About ', bold: false },
      { text: '550 kcal', bold: false, tone: 'energy' },
      { text: ' and ', bold: false },
      { text: '84 g of protein', bold: true, tone: 'protein' },
      { text: ' to go, 200 g yoghurt', bold: false },
    ])
  })

  it('marks fibre and saturated fat figures', () => {
    expect(
      replySpans(
        'Raspberries add **8 g fibre**, and today has 14 g of saturated fat, 3 g sat fat in the milk',
      ),
    ).toEqual([
      { text: 'Raspberries add ', bold: false },
      { text: '8 g fibre', bold: true, tone: 'fibre' },
      { text: ', and today has ', bold: false },
      { text: '14 g of saturated fat', bold: false, tone: 'satFat' },
      { text: ', ', bold: false },
      { text: '3 g sat fat', bold: false, tone: 'satFat' },
      { text: ' in the milk', bold: false },
    ])
  })

  it('leaves a weight of food alone', () => {
    expect(replySpans('a cup of berries, 150 g, is high in fibre')).toEqual([
      { text: 'a cup of berries, 150 g, is high in fibre', bold: false },
    ])
  })

  it('takes a range as one figure', () => {
    expect(replySpans('2150 to 2600 kJ')).toEqual([
      { text: '2150 to 2600 kJ', bold: false, tone: 'energy' },
    ])
  })
})
