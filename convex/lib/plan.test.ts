import { describe, expect, it } from 'vitest'
import { activityOf, loggedName, plannedTwin } from './plan'

describe('loggedName', () => {
  it('drops the meal label and the notes', () => {
    expect(
      loggedName(
        'Lunch: chicken and veg',
        'About 200 g cooked chicken with a good side of vegetables.',
      ),
    ).toBe('Chicken and veg')
    expect(loggedName('Snack: biltong, 2 sticks', '')).toBe('Biltong, 2 sticks')
    expect(loggedName('dinner:gluten free schnitzel', '')).toBe(
      'Gluten free schnitzel',
    )
  })

  it('leaves a name without a meal label alone', () => {
    expect(
      loggedName(
        'Protein shake, 1 scoop with full cream milk',
        '1 full scoop protein powder mixed with full cream milk, after the run.',
      ),
    ).toBe('Protein shake, 1 scoop with full cream milk')
    expect(loggedName('Steak: 300 g sirloin', '')).toBe('Steak: 300 g sirloin')
  })

  it('keeps the food from the notes when the title only names the meal', () => {
    expect(loggedName('Dinner', 'Chicken stir-fry')).toBe(
      'Dinner: Chicken stir-fry',
    )
    expect(loggedName('Lunch:', '')).toBe('Lunch:')
  })
})

describe('activityOf', () => {
  it('reads the kind of training from coach, Apple Health and Garmin names', () => {
    expect(activityOf('Run, 4 km easy')).toBe('run')
    expect(activityOf('Run')).toBe('run')
    expect(activityOf('Trail run')).toBe('run')
    expect(activityOf('Gym, full body')).toBe('strength')
    expect(activityOf('Strength training')).toBe('strength')
    expect(activityOf('Swim, 0.8 km easy')).toBe('swim')
    expect(activityOf('Pool swim')).toBe('swim')
    expect(activityOf('Indoor ride')).toBe('ride')
    expect(activityOf('Walk, 1.6 km')).toBe('walk')
  })

  it('goes by the first kind named', () => {
    expect(activityOf('Run, then a walk to cool down')).toBe('run')
  })

  it('names nothing for a workout of no known kind', () => {
    expect(activityOf('Workout')).toBeNull()
    expect(activityOf('Tennis')).toBeNull()
  })
})

describe('plannedTwin', () => {
  const plan = (
    title: string,
    extra: { kind?: 'workout' | 'meal'; doneAt?: number } = {},
  ): { title: string; kind: 'workout' | 'meal'; doneAt?: number } => ({
    title,
    kind: 'workout',
    ...extra,
  })

  it('finds the one open plan of the same kind', () => {
    const run = plan('Run, 4 km easy')
    expect(plannedTwin([run, plan('Gym, full body')], 'Run, 4.2 km')).toBe(run)
  })

  it('leaves plans alone when the session is of another kind', () => {
    expect(plannedTwin([plan('Run, 4 km easy')], 'Walk, 1.6 km')).toBeNull()
  })

  it('ignores plans already ticked off, and meals', () => {
    expect(
      plannedTwin(
        [
          plan('Run, 4 km easy', { doneAt: 1 }),
          plan('Run club breakfast', { kind: 'meal' }),
        ],
        'Run',
      ),
    ).toBeNull()
  })

  it('picks none when two plans could be the one', () => {
    expect(
      plannedTwin([plan('Run, easy'), plan('Run, intervals')], 'Run'),
    ).toBeNull()
  })
})
