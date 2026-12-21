import { describe, expect, it } from 'vitest'
import { watchSource } from './healthImport'
import { gymLike, pairWithGym, watchTwin } from './watchSession'

const lift = { id: 'HK-1', description: 'Strength training' }
const run = { id: 'HK-2', description: 'Run, 5.2 km' }

describe('gymLike', () => {
  it('takes strength training and leaves other sports', () => {
    expect(gymLike('Strength training')).toBe(true)
    expect(gymLike('Gym: Bench press, Squat')).toBe(true)
    expect(gymLike('Run, 5.2 km')).toBe(false)
    expect(gymLike('Workout')).toBe(false)
  })
})

describe('pairWithGym', () => {
  it('gives a gym session the watch strength workout of the day', () => {
    const logged = [{}, { gym: true }]
    expect(pairWithGym(logged, [run, lift])).toEqual({
      pairs: [{ logged: 1, incoming: lift }],
      rest: [run],
    })
  })

  it('passes over a gym session the watch has already measured', () => {
    expect(pairWithGym([{ gym: true, fromHealth: true }], [lift])).toEqual({
      pairs: [],
      rest: [lift],
    })
  })

  it('pairs each gym session once', () => {
    const second = { ...lift, id: 'HK-3' }
    expect(pairWithGym([{ gym: true }], [lift, second]).rest).toEqual([second])
  })
})

describe('watchTwin', () => {
  it('finds the watch strength workout no gym session has claimed', () => {
    const watched = { ...lift, fromHealth: true }
    expect(watchTwin([{ ...run, fromHealth: true }, watched])).toBe(watched)
    expect(watchTwin([{ ...watched, gym: true }])).toBeUndefined()
    expect(watchTwin([{ description: 'Gym, legs' }])).toBeUndefined()
  })
})

describe('watchSource', () => {
  it('names where workouts come from, Apple Health first', () => {
    expect(watchSource({ appleHealth: true, garminActivities: true })).toBe(
      'Apple Health',
    )
    expect(watchSource({ appleHealth: false, garminActivities: true })).toBe(
      'Garmin',
    )
    expect(
      watchSource({ appleHealth: undefined, garminActivities: false }),
    ).toBeNull()
  })
})
