import { describe, expect, it } from 'vitest'
import {
  clock,
  liftsDone,
  prescription,
  restFor,
  startingExercise,
} from './gym'

describe('prescription', () => {
  it('reads sets, reps, weight and rest', () => {
    expect(prescription('4 x 8 at 60 kg, rest 90 s')).toEqual({
      sets: 4,
      reps: 8,
      weightKg: 60,
      restSeconds: 90,
    })
  })

  it('takes the low end of a rep range and minutes of rest', () => {
    expect(prescription('3 sets of 8-12, rest 2 min')).toMatchObject({
      sets: 3,
      reps: 8,
      restSeconds: 120,
    })
  })

  it('turns pounds into kilograms', () => {
    expect(prescription('3 × 10 at 45 lb').weightKg).toBe(20.4)
  })

  it('leaves out what the line does not say', () => {
    expect(prescription('easy pace')).toEqual({
      sets: null,
      reps: null,
      weightKg: null,
      restSeconds: null,
    })
  })
})

describe('startingExercise', () => {
  it('starts from the plan', () => {
    const exercise = startingExercise(
      { name: 'Leg press', rest: '4 x 8 at 60 kg' },
      { weightKg: 50, reps: [10, 10, 9] },
    )
    expect(exercise.weightKg).toBe(60)
    expect(exercise.sets).toEqual(
      Array.from({ length: 4 }, (_, id) => ({ id, reps: 8, done: false })),
    )
  })

  it('falls back to the last session, then three sets of ten', () => {
    expect(
      startingExercise(
        { name: 'Bench press', rest: '' },
        { weightKg: 14, reps: [10, 10, 8] },
      ),
    ).toMatchObject({
      weightKg: 14,
      sets: [{ reps: 10 }, { reps: 10 }, { reps: 8 }],
    })
    expect(startingExercise({ name: 'Plank', rest: '' }, undefined)).toEqual({
      name: 'Plank',
      plan: '',
      weightKg: 0,
      sets: Array.from({ length: 3 }, (_, id) => ({
        id,
        reps: 10,
        done: false,
      })),
    })
  })
})

describe('restFor', () => {
  it('uses the planned rest, or 90 seconds', () => {
    expect(restFor({ plan: '3 x 10, rest 60 s' })).toBe(60)
    expect(restFor({ plan: '3 x 10' })).toBe(90)
  })
})

describe('liftsDone', () => {
  it('keeps only ticked sets and exercises with one', () => {
    expect(
      liftsDone([
        {
          name: 'Squat',
          plan: '',
          weightKg: 40,
          sets: [
            { id: 0, reps: 8, done: true },
            { id: 1, reps: 8, done: true },
            { id: 2, reps: 8, done: false },
          ],
        },
        {
          name: 'Lunge',
          plan: '',
          weightKg: 0,
          sets: [{ id: 0, reps: 10, done: false }],
        },
      ]),
    ).toEqual([{ exercise: 'Squat', weightKg: 40, reps: [8, 8] }])
  })
})

describe('clock', () => {
  it('shows minutes and seconds, rounding up, never below zero', () => {
    expect(clock(65)).toBe('1:05')
    expect(clock(0.2)).toBe('0:01')
    expect(clock(-3)).toBe('0:00')
  })
})
