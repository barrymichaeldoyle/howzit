import { describe, expect, it } from 'vitest'
import { greeting, isEvening, welcomeText } from './greeting'

describe('greeting', () => {
  const base = { name: 'Thandi', hour: 9, logged: false, daysAway: 1 }

  it('asks about today during the day', () => {
    expect(greeting(base)).toBe(
      'Morning, Thandi. What have you eaten so far today?',
    )
    expect(greeting({ ...base, hour: 17 })).toContain('Afternoon, Thandi.')
  })

  it('looks to tomorrow in the evening when nothing is logged', () => {
    expect(greeting({ ...base, hour: 18 })).toBe(
      'Evening, Thandi. What would you like tomorrow to look like?',
    )
  })

  it('keeps counting in the evening once something is logged', () => {
    expect(greeting({ ...base, hour: 20, logged: true })).toBe(
      'Evening, Thandi. Tell me when you eat or train and I will keep count.',
    )
  })

  it('does not say morning to someone still up after midnight', () => {
    expect(greeting({ ...base, hour: 0 })).toBe(
      'Still up, Thandi? Tell me when you eat or train and I will keep count.',
    )
    expect(greeting({ ...base, hour: 4 })).toContain('Morning, Thandi.')
  })

  it('mentions a short night in the morning', () => {
    expect(greeting({ ...base, sleepMinutes: 290 })).toBe(
      'Morning, Thandi. A short night, 4 h 50 min. Keep training easy today and eat regular meals. What have you eaten so far today?',
    )
    expect(greeting({ ...base, sleepMinutes: 450 })).not.toContain('night')
    expect(greeting({ ...base, hour: 14, sleepMinutes: 290 })).not.toContain(
      'night',
    )
  })

  it('does not call a short night unusual when nights are always short', () => {
    const text = greeting({ ...base, sleepMinutes: 290, sleep: 'broken' })
    expect(text).toContain('4 h 50 min of sleep last night.')
    expect(text).not.toMatch(/short|easy|sleep more/i)
  })

  it('welcomes someone back without a word about the gap', () => {
    const text = greeting({ ...base, daysAway: 9 })
    expect(text).toBe('Good to see you, Thandi. What is on the menu today?')
    expect(text).not.toMatch(/miss|away|while|gap|back/i)
    expect(greeting({ ...base, hour: 21, daysAway: 9 })).toBe(
      'Good to see you, Thandi. What would you like tomorrow to look like?',
    )
  })

  it('greets a new person, who has no last day, as usual', () => {
    expect(greeting({ ...base, daysAway: null })).toContain('Morning, Thandi.')
  })

  it('works without a name', () => {
    expect(greeting({ ...base, name: undefined })).toBe(
      'Morning. What have you eaten so far today?',
    )
  })
})

describe('isEvening', () => {
  it('starts at 18:00', () => {
    expect(isEvening(17)).toBe(false)
    expect(isEvening(18)).toBe(true)
    expect(isEvening(23)).toBe(true)
  })
})

describe('welcomeText', () => {
  const base = {
    name: 'Thandi',
    energy: '1900 to 2300 kcal',
    protein: { min: 105, max: 115 },
    evening: false,
    event: false,
  }

  it('gives both targets as ranges', () => {
    expect(welcomeText(base)).toContain(
      'Your starting target is 1900 to 2300 kcal and 105 to 115 g of protein a day.',
    )
  })

  it('asks for what was eaten before the app was opened', () => {
    const text = welcomeText(base)
    expect(text).toMatch(/^Howzit, Thandi\. What have you eaten so far today\?/)
    expect(text).toContain('tell me as you go')
  })

  it('shows "my usual" once they said what they usually eat', () => {
    expect(welcomeText(base)).not.toContain('my usual')
    expect(welcomeText({ ...base, usual: true })).toContain(
      '“my usual breakfast, then a chicken wrap”',
    )
    expect(welcomeText({ ...base, usual: true, evening: true })).toContain(
      '“my usual” is enough',
    )
  })

  it('points at tomorrow in the evening and keeps today optional', () => {
    const text = welcomeText({ ...base, evening: true })
    expect(text).toContain('tomorrow is a good place to start')
    expect(text).toContain('If you want today counted too')
    expect(text).not.toContain('as you go')
  })

  it('asks about the event when there is one', () => {
    expect(welcomeText({ ...base, event: true })).toMatch(/Which event/)
  })
})
