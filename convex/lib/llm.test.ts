import { describe, expect, it } from 'vitest'
import { providerOf } from './llm'
import { FULL_MODEL, QUICK_MODEL } from './coach'

describe('providerOf', () => {
  it('knows who serves the models the coach uses', () => {
    expect(providerOf(QUICK_MODEL)).toBe('anthropic')
    expect(providerOf(FULL_MODEL)).toBe('anthropic')
  })

  it('serves no model it has no adapter for', () => {
    expect(providerOf('gpt-6.1-terra')).toBeNull()
  })
})
