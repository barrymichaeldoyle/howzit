import { describe, expect, it } from 'vitest'
import { packDraft, unpackDraft } from './draft'

const NOW = Date.UTC(2026, 11, 13)
const DAY = 86_400_000
const STEPS = ['welcome', 'name', 'age', 'summary']
const blank = {
  name: '',
  age: '',
  sex: null as string | null,
  focus: [] as string[],
}

describe('unpackDraft', () => {
  const raw = packDraft(
    'me',
    'age',
    { name: 'Thandi', age: '31', sex: 'female', focus: ['muscle'] },
    NOW,
  )

  it('gives back the answers and the question they stopped on', () => {
    expect(unpackDraft(raw, 'me', NOW + DAY, blank, STEPS)).toEqual({
      step: 'age',
      answers: { name: 'Thandi', age: '31', sex: 'female', focus: ['muscle'] },
    })
  })

  it("ignores another account's draft, an old one and no draft", () => {
    expect(unpackDraft(raw, 'you', NOW, blank, STEPS)).toBeNull()
    expect(unpackDraft(raw, 'me', NOW + 8 * DAY, blank, STEPS)).toBeNull()
    expect(unpackDraft(null, 'me', NOW, blank, STEPS)).toBeNull()
    expect(unpackDraft('not json', 'me', NOW, blank, STEPS)).toBeNull()
  })

  it('ignores a question this version does not have', () => {
    const odd = packDraft('me', 'shoe-size', blank, NOW)
    expect(unpackDraft(odd, 'me', NOW, blank, STEPS)).toBeNull()
  })

  it('takes only values of the kind the form expects', () => {
    const odd = packDraft(
      'me',
      'name',
      { name: 7, age: '40', sex: 3, focus: null, extra: 'x' },
      NOW,
    )
    expect(unpackDraft(odd, 'me', NOW, blank, STEPS)?.answers).toEqual({
      name: '',
      age: '40',
      sex: null,
      focus: [],
    })
  })
})
