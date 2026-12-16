import { describe, expect, it } from 'vitest'
import { TOOLS, QUICK_TOOLS } from './coach'
import { activityLabel } from './activity'

describe('activityLabel', () => {
  it('names what a known tool is doing', () => {
    expect(activityLabel('log_food')).toBe('Logging food')
  })

  it('falls back for a tool it does not know', () => {
    expect(activityLabel('something_new')).toBe('Working on it')
  })

  it('has a label for every coach tool', () => {
    for (const tool of [...TOOLS, ...QUICK_TOOLS]) {
      expect(activityLabel(tool.name)).not.toBe('Working on it')
    }
  })
})
