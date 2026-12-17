import { describe, expect, it } from 'vitest'
import { keyedByContent } from './keys'

describe('keyedByContent', () => {
  it('keys by content and counts repeats', () => {
    expect(
      keyedByContent(['a', 'b', 'a', 'a'], (text) => text).map(
        ({ key }) => key,
      ),
    ).toEqual(['a#0', 'b#0', 'a#1', 'a#2'])
  })

  it('keeps the items in order', () => {
    const items = [{ text: 'x' }, { text: 'y' }]
    expect(
      keyedByContent(items, (item) => item.text).map(({ item }) => item),
    ).toEqual(items)
  })
})
