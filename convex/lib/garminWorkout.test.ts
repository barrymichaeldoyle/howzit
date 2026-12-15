import { describe, expect, it } from 'vitest'
import { garminWorkout, setsOf, sportOf } from './garminWorkout'

describe('sportOf', () => {
  it('reads the sport from the title', () => {
    expect(sportOf('Easy run', '')).toBe('RUNNING')
    expect(sportOf('Saturday parkrun', '')).toBe('RUNNING')
    expect(sportOf('Long ride', '')).toBe('CYCLING')
    expect(sportOf('Morning yoga', '')).toBe('YOGA')
    expect(sportOf('Swim', '1.5 km')).toBe('CARDIO_TRAINING')
  })

  it('treats a list of known exercises as strength', () => {
    expect(sportOf('Session A', '1. Squat: 3 x 5 at 80 kg')).toBe(
      'STRENGTH_TRAINING',
    )
    expect(sportOf('Leg day', '')).toBe('STRENGTH_TRAINING')
    expect(sportOf('Walk', 'Around the park')).toBe('CARDIO_TRAINING')
  })
})

describe('setsOf', () => {
  it('reads sets, reps, weight and rest', () => {
    expect(setsOf('4 x 8 at 60 kg, rest 2 min')).toEqual({
      sets: 4,
      reps: 8,
      weightKg: 60,
      unit: 'KILOGRAM',
      restS: 120,
    })
    expect(setsOf('3×10 at 135 lb')).toEqual({
      sets: 3,
      reps: 10,
      weightKg: 61.23,
      unit: 'POUND',
      restS: 90,
    })
    expect(setsOf('3 x 12, rest 45 s')?.weightKg).toBe(null)
    expect(setsOf('3 x 12, rest 45 s')?.restS).toBe(45)
  })

  it('is null without sets', () => {
    expect(setsOf('to failure')).toBe(null)
    expect(setsOf('')).toBe(null)
  })
})

describe('garminWorkout', () => {
  it('turns a strength session into a block of sets per exercise', () => {
    const workout = garminWorkout({
      title: 'Upper body',
      details:
        '1. Bench press: 4 x 8 at 60 kg\n2. Seated row: 3 x 10\n3. Plank: hold to failure\nGo easy on the shoulder.',
      minutes: 50,
    })
    expect(workout.sport).toBe('STRENGTH_TRAINING')
    const steps = workout.segments[0]?.steps ?? []
    expect(steps).toHaveLength(3)
    expect(steps[0]).toMatchObject({
      type: 'WorkoutRepeatStep',
      stepOrder: 1,
      repeatValue: 4,
      steps: [
        {
          stepOrder: 2,
          durationType: 'REPS',
          durationValue: 8,
          weightValue: 60,
          description: 'Bench press: 4 x 8 at 60 kg',
        },
        { stepOrder: 3, intensity: 'REST', durationValue: 90 },
      ],
    })
    expect(steps[1]).toMatchObject({ stepOrder: 4, repeatValue: 3 })
    expect(steps[2]).toMatchObject({
      type: 'WorkoutStep',
      stepOrder: 7,
      durationType: 'OPEN',
      description: 'Plank: hold to failure',
    })
  })

  it('makes a run one step of the planned length', () => {
    const workout = garminWorkout({
      title: 'Easy run',
      details: '5 km at conversation pace',
      minutes: 30,
    })
    expect(workout).toMatchObject({
      workoutName: 'Easy run',
      sport: 'RUNNING',
      workoutProvider: 'Howzit',
      segments: [
        {
          sport: 'RUNNING',
          steps: [
            {
              durationType: 'TIME',
              durationValue: 1800,
              description: '5 km at conversation pace',
            },
          ],
        },
      ],
    })
  })

  it('leaves the length open when it is not known', () => {
    const step = garminWorkout({ title: 'Ride', details: '', minutes: 0 })
      .segments[0]?.steps[0]
    expect(step).toMatchObject({
      durationType: 'OPEN',
      durationValue: null,
      description: null,
    })
  })
})
