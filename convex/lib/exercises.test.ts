import { describe, expect, it } from 'vitest'
import {
  EXERCISES,
  exerciseFor,
  MUSCLES,
  muscleLoad,
  sessionLines,
} from './exercises'

describe('exerciseFor', () => {
  it.each([
    ['Squat or leg press', 'squat'],
    ['Romanian deadlift', 'romanian-deadlift'],
    ['Dumbbell bench press', 'dumbbell-bench-press'],
    ['Seated row or lat pulldown', 'seated-row'],
    ['Walking lunges', 'lunge'],
    ['Plank', 'plank'],
    ['Side plank', 'side-plank'],
    ['Incline dumbbell press', 'incline-press'],
    ['Close-grip bench press', 'close-grip-bench'],
    ['Bench dips', 'dips'],
    ['Seated leg curl', 'leg-curl'],
    ['DB curl', 'bicep-curl'],
    ['Hammer curls', 'hammer-curl'],
    ['Concentration curl', 'concentration-curl'],
    ['Preacher curls', 'preacher-curl'],
    ['Incline dumbbell curl', 'incline-curl'],
    ['Vertical traction', 'lat-pulldown'],
    ['Rowing machine', 'rowing-machine'],
    ['Seated row', 'seated-row'],
    ['Walking lunges', 'lunge'],
    ['Treadmill walk', 'treadmill'],
    ['Bicycle crunches', 'crunch'],
    ['Exercise bike', 'bike'],
    ['Cross trainer', 'cross-trainer'],
    ['Wall sit', 'wall-sit'],
    ['Rope pushdown', 'triceps-pushdown'],
    ['Overhead triceps extension', 'triceps-extension'],
    ['Dumbbell shoulder press', 'overhead-press'],
    ['Lat pulldown', 'lat-pulldown'],
    ['Lateral raises', 'lateral-raise'],
    ['Rear delt fly', 'rear-delt-fly'],
    ['Cable fly', 'chest-fly'],
    ['Bulgarian split squat', 'split-squat'],
    ['Goblet squat', 'goblet-squat'],
    ['RDL', 'romanian-deadlift'],
    ['Pull-ups', 'pull-up'],
    ['Push ups', 'push-up'],
    ['Hip thrust', 'hip-thrust'],
    ['Seated calf raise', 'calf-raise'],
    ['Kettlebell swings', 'kettlebell-swing'],
    ["Farmer's walk", 'farmers-carry'],
    ['One-arm dumbbell row', 'dumbbell-row'],
    ['Face pulls', 'face-pull'],
    ['Leg extensions', 'leg-extension'],
  ])('reads %s as %s', (name, id) => {
    expect(exerciseFor(name)?.id).toBe(id)
  })

  it('knows nothing of a run', () => {
    expect(exerciseFor('Run, 5 km easy')).toBeNull()
  })

  it('gives every exercise a cue and a main muscle', () => {
    for (const exercise of EXERCISES) {
      expect(exercise.cues.length).toBeGreaterThan(0)
      expect(exercise.primary.length).toBeGreaterThan(0)
      for (const muscle of [...exercise.primary, ...exercise.secondary]) {
        expect(MUSCLES).toContain(muscle)
      }
    }
  })

  it('has unique ids', () => {
    const ids = EXERCISES.map((exercise) => exercise.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('sessionLines', () => {
  it('reads the lines of a planned session', () => {
    const lines = sessionLines(
      '1. Squat or leg press: 4 x 8 at 60 kg\n2. Romanian deadlift: 3 x 10\n- Plank: 3 x 45 seconds\nRest 60 to 90 seconds between sets.',
    )
    expect(
      lines.map((line) => [line.name, line.rest, line.exercise?.id]),
    ).toEqual([
      ['Squat or leg press', '4 x 8 at 60 kg', 'squat'],
      ['Romanian deadlift', '3 x 10', 'romanian-deadlift'],
      ['Plank', '3 x 45 seconds', 'plank'],
    ])
  })

  it('splits the numbers off a line with no colon', () => {
    const lines = sessionLines(
      'Concentration curl 3 x 12\nPlank 3x45 seconds\nRowing machine, 10 min\nLat pulldown - 45 kg, 3 x 10\nGoblet squat 12 reps',
    )
    expect(lines.map((line) => [line.name, line.rest])).toEqual([
      ['Concentration curl', '3 x 12'],
      ['Plank', '3x45 seconds'],
      ['Rowing machine', '10 min'],
      ['Lat pulldown', '45 kg, 3 x 10'],
      ['Goblet squat', '12 reps'],
    ])
  })

  it('keeps a labelled line it does not know', () => {
    expect(sessionLines('Warm-up: 5 min easy bike')[0]).toEqual({
      name: 'Warm-up',
      rest: '5 min easy bike',
      exercise: null,
    })
  })
})

describe('muscleLoad', () => {
  it('scales the busiest muscle to 1 and counts helpers at half', () => {
    const squat = exerciseFor('squat')
    const plank = exerciseFor('plank')
    if (squat === null || plank === null) {
      throw new Error('missing')
    }
    const load = muscleLoad([
      { exercise: squat, sets: 4 },
      { exercise: plank, sets: 2 },
    ])
    // Glutes: 4 sets from the squat and half of 2 from the plank.
    expect(load.glutes).toBe(1)
    expect(load.quads).toBe(0.8)
    expect(load.hamstrings).toBe(0.4)
    expect(load.abs).toBe(0.4)
  })

  it('is empty with nothing', () => {
    expect(muscleLoad([])).toEqual({})
  })
})
