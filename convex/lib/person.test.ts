import { describe, expect, it } from 'vitest'
import { lifestyleLines } from './person'

describe('lifestyleLines', () => {
  it('says nothing when nothing was answered', () => {
    expect(lifestyleLines({})).toEqual([])
  })

  it('gives sleep with the reason in their words', () => {
    expect(
      lifestyleLines({ sleep: 'broken', sleepNotes: 'Newborn, up every 3 h' }),
    ).toEqual([
      'Sleep: usually sleeps short or broken nights. In their words: Newborn, up every 3 h',
    ])
  })

  it('puts drinking and smoking on one line', () => {
    expect(
      lifestyleLines({
        alcohol: 'weekly',
        smoking: 'quit',
        habitNotes: 'Beers at the weekend',
      }),
    ).toEqual([
      'Drinking and smoking: drinks most weeks, quit smoking or vaping recently. In their words: Beers at the weekend',
    ])
    expect(lifestyleLines({ alcohol: 'none' })).toEqual([
      'Drinking and smoking: does not drink.',
    ])
  })
})
