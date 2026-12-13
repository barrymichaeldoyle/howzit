import { describe, expect, it } from 'vitest'
import { activityName, workoutName } from './health-names'

describe('activityName', () => {
  it('uses the short name people say', () => {
    expect(activityName('running')).toBe('Run')
    expect(activityName('traditionalStrengthTraining')).toBe(
      'Strength training',
    )
  })

  it('spells out an activity it has no short name for', () => {
    expect(activityName('paddleSports')).toBe('Paddle sports')
    expect(activityName('yoga')).toBe('Yoga')
  })

  it('falls back to a plain word', () => {
    expect(activityName(undefined)).toBe('Workout')
    expect(activityName('other')).toBe('Workout')
  })
})

describe('workoutName', () => {
  it('adds the distance when there is one', () => {
    expect(workoutName('running', 5234)).toBe('Run, 5.2 km')
    expect(workoutName('cycling', 40_000)).toBe('Ride, 40 km')
  })

  it('leaves out a missing or tiny distance', () => {
    expect(workoutName('yoga', undefined)).toBe('Yoga')
    expect(workoutName('walking', 40)).toBe('Walk')
  })
})
