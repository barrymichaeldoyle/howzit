import { describe, expect, it } from 'vitest'
import { lifestyleLines, offersLifestyle } from './person'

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

describe('offersLifestyle', () => {
  it('asks someone who set up before the questions existed', () => {
    expect(offersLifestyle({})).toBe(true)
  })

  it('does not ask twice', () => {
    expect(offersLifestyle({ lifestyleAsked: true })).toBe(false)
  })

  it('leaves alone anyone with an answer', () => {
    expect(offersLifestyle({ alcohol: 'none' })).toBe(false)
    expect(offersLifestyle({ sleepNotes: 'Night shifts' })).toBe(false)
  })
})
