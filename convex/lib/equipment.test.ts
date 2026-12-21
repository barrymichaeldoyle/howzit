import { describe, expect, it } from 'vitest'
import {
  equipmentText,
  implementOf,
  loadsFor,
  missingWeights,
  nextWeights,
  snapLoad,
  typedWeights,
  type Equipment,
} from './equipment'
import { toKg } from './weight'

const home: Equipment = {
  dumbbellsKg: [2.5, 5, 7.5, 10, 12.5, 15],
  barKg: 20,
  platesKg: [1.25, 2.5, 5, 10, 20],
  machineStepKg: 5,
  kettlebellsKg: [8, 12, 16],
}

const lb = (pounds: number) => toKg(pounds, 'lb')

const hotel: Equipment = {
  dumbbellsKg: [10, 15, 20, 25, 30, 35, 40, 45, 50].map(lb),
}

describe('implementOf', () => {
  it('reads the words in a name first', () => {
    expect(implementOf('DB shoulder press')).toBe('dumbbell')
    expect(implementOf('Barbell curl')).toBe('barbell')
    expect(implementOf('Cable curl')).toBe('machine')
    expect(implementOf('Kettlebell goblet squat')).toBe('kettlebell')
  })

  it('falls back to the exercise library', () => {
    expect(implementOf('Concentration curls')).toBe('dumbbell')
    expect(implementOf('Squat')).toBe('barbell')
    expect(implementOf('Leg press')).toBe('machine')
    expect(implementOf('Kettlebell swing')).toBe('kettlebell')
  })

  it('says nothing when there is no telling', () => {
    expect(implementOf('EZ bar curl')).toBeNull()
    expect(implementOf('Smith machine squat')).toBeNull()
    expect(implementOf('Goblet squat')).toBeNull()
    expect(implementOf('Push-up')).toBeNull()
  })
})

describe('loadsFor', () => {
  it('lists dumbbells and kettlebells lightest first', () => {
    expect(loadsFor({ dumbbellsKg: [7.5, 5, 5] }, 'dumbbell')).toEqual([5, 7.5])
    expect(loadsFor(home, 'kettlebell')).toEqual([8, 12, 16])
  })

  it('adds plate pairs to the bar', () => {
    const loads = loadsFor({ barKg: 20, platesKg: [2.5, 5] }, 'barbell')
    expect(loads?.slice(0, 5)).toEqual([20, 25, 30, 35, 40])
    expect(loadsFor({ barKg: 15 }, 'barbell')).toEqual([15])
  })

  it('steps a machine stack', () => {
    expect(loadsFor(home, 'machine')?.slice(0, 3)).toEqual([5, 10, 15])
  })

  it('is null for anything not saved', () => {
    expect(loadsFor(null, 'dumbbell')).toBeNull()
    expect(loadsFor({}, 'dumbbell')).toBeNull()
    expect(loadsFor({ dumbbellsKg: [] }, 'dumbbell')).toBeNull()
    expect(loadsFor({ platesKg: [5] }, 'barbell')).toBeNull()
    expect(loadsFor(home, null)).toBeNull()
  })
})

describe('snapLoad', () => {
  it('keeps a weight the gym has', () => {
    expect(snapLoad(7.5, home, 'dumbbell')).toEqual({
      kg: 7.5,
      exact: true,
      below: null,
      above: null,
    })
  })

  it('offers the weights either side of one it lacks', () => {
    expect(snapLoad(6, home, 'dumbbell')).toEqual({
      kg: 5,
      exact: false,
      below: 5,
      above: 7.5,
    })
    expect(snapLoad(7, home, 'dumbbell').kg).toBe(7.5)
    expect(snapLoad(20, home, 'dumbbell')).toMatchObject({
      kg: 15,
      below: 15,
      above: null,
    })
  })

  it('finds a pound weight told in tenths of a kilogram', () => {
    // A planned "25 lb" reads as 11.3 kg.
    const snapped = snapLoad(11.3, hotel, 'dumbbell')
    expect(snapped.exact).toBe(true)
    expect(snapped.kg).toBeCloseTo(lb(25))
  })

  it('loads a bar to the nearest pair', () => {
    expect(snapLoad(62.5, home, 'barbell').exact).toBe(true)
    expect(snapLoad(61, home, 'barbell')).toMatchObject({
      exact: false,
      below: 60,
      above: 62.5,
    })
  })

  it('leaves everything alone without equipment or weight', () => {
    expect(snapLoad(6, null, 'dumbbell')).toMatchObject({ kg: 6, exact: true })
    expect(snapLoad(6, home, null)).toMatchObject({ kg: 6, exact: true })
    expect(snapLoad(0, home, 'dumbbell')).toMatchObject({ kg: 0, exact: true })
  })
})

describe('nextWeights', () => {
  it('gives the same again and the next up', () => {
    expect(
      nextWeights('Concentration curl', 5, { dumbbellsKg: [5, 7.5] }),
    ).toEqual([5, 7.5])
  })

  it('gives the two either side of a weight this gym lacks', () => {
    expect(nextWeights('Concentration curl', 6, home)).toEqual([5, 7.5])
  })

  it('is null without equipment for it', () => {
    expect(nextWeights('Push-up', 0, home)).toBeNull()
    expect(nextWeights('Concentration curl', 5, {})).toBeNull()
  })
})

describe('equipmentText', () => {
  it('writes one compact line', () => {
    expect(equipmentText(home, 'kg')).toBe(
      'dumbbells 2.5 to 15 every 2.5 kg, a 20 kg bar with 1.25, 2.5, 5, 10, 20 kg plates in pairs, machines in 5 kg steps, kettlebells 8, 12, 16 kg',
    )
  })

  it('writes a pound gym in pounds', () => {
    expect(equipmentText(hotel, 'lb')).toBe('dumbbells 10 to 50 every 5 lb')
  })

  it('is empty for a gym with nothing saved', () => {
    expect(equipmentText({}, 'kg')).toBe('')
  })
})

describe('missingWeights', () => {
  it('notes each planned weight the gym lacks', () => {
    expect(
      missingWeights(
        [
          { name: 'Concentration curl', weightKg: 6 },
          { name: 'Squat', weightKg: 60 },
          { name: 'Plank', weightKg: null },
        ],
        home,
        'kg',
      ),
    ).toEqual(['Concentration curl 6 kg: this gym has 5 or 7.5 kg'])
  })

  it('gives kilograms beside pounds', () => {
    expect(
      missingWeights([{ name: 'Dumbbell row', weightKg: 12 }], hotel, 'lb'),
    ).toEqual([
      'Dumbbell row 26.5 lb (12 kg): this gym has 25 or 30 lb (11.34 or 13.61 kg)',
    ])
  })
})

describe('typedWeights', () => {
  it('reads a list', () => {
    expect(typedWeights('5, 7.5, 10')).toEqual([5, 7.5, 10])
    expect(typedWeights('5 7,5 10')).toEqual([5, 7.5, 10])
    expect(typedWeights('')).toEqual([])
  })

  it('reads a range with a step', () => {
    expect(typedWeights('2.5 to 10 every 2.5')).toEqual([2.5, 5, 7.5, 10])
    expect(typedWeights('4-12 by 4')).toEqual([4, 8, 12])
  })

  it('is null for anything else', () => {
    expect(typedWeights('light ones')).toBeNull()
    expect(typedWeights('5, -2')).toBeNull()
    expect(typedWeights('1 to 1000 every 1')).toBeNull()
  })
})
