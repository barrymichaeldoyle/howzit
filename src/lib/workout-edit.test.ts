import { describe, expect, it } from 'vitest'
import {
  hasDistance,
  withMinutes,
  workoutDraftOf,
  workoutEditOf,
} from './workout-edit'

const run = { description: 'Run, 5 km easy', minutes: 32, energyKj: 1600 }
const gym = { description: 'Gym, upper body', minutes: 40, energyKj: 800 }

describe('hasDistance', () => {
  it('finds a distance and nothing that only looks like one', () => {
    for (const text of ['Run, 5 km', '5k', '3 miles', 'Swim 1500 m']) {
      expect(hasDistance(text)).toBe(true)
    }
    for (const text of ['Run, 30 min', 'Squats 80 kg', 'Easy run']) {
      expect(hasDistance(text)).toBe(false)
    }
  })
})

describe('withMinutes', () => {
  it('keeps the energy when the distance is known', () => {
    const draft = workoutDraftOf(run, 'kJ')
    expect(withMinutes(draft, '40', run, 'kJ')).toMatchObject({
      minutes: '40',
      energy: '1600',
    })
  })

  it('scales from the logged figures, not from each keystroke', () => {
    const typed = withMinutes(workoutDraftOf(gym, 'kJ'), '6', gym, 'kJ')
    expect(typed.energy).toBe('120')
    expect(withMinutes(typed, '60', gym, 'kJ').energy).toBe('1200')
    expect(withMinutes(typed, '', gym, 'kJ').energy).toBe('800')
  })

  it('leaves energy the person typed alone', () => {
    const own = {
      ...workoutDraftOf(gym, 'kJ'),
      energy: '1000',
      ownEnergy: true,
    }
    expect(withMinutes(own, '60', gym, 'kJ').energy).toBe('1000')
  })
})

describe('workoutEditOf', () => {
  it('converts to kJ and takes empty figures as unknown', () => {
    const draft = { ...workoutDraftOf(run, 'kcal'), energy: '400' }
    expect(workoutEditOf(draft, 'kcal')).toEqual({
      edit: { ...run, energyKj: 1674 },
    })
    expect(
      workoutEditOf({ ...draft, minutes: '', energy: '' }, 'kJ'),
    ).toMatchObject({ edit: { minutes: 0, energyKj: 0 } })
  })

  it('says what to fix', () => {
    const draft = workoutDraftOf(run, 'kJ')
    for (const change of [
      { description: ' ' },
      { minutes: '32:10' },
      { energy: 'lots' },
    ]) {
      expect(workoutEditOf({ ...draft, ...change }, 'kJ')).toHaveProperty(
        'problem',
      )
    }
  })
})
