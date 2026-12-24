import { describe, expect, it } from 'vitest'
import {
  claimsReported,
  mayNeedReport,
  fatAndFibreTotal,
  whenIs,
  buildContext,
  claimsSaved,
  parseEntryInput as parseEntry,
  parseEventInput,
  parseFoodInput,
  parseGymInput,
  parseGoal,
  parseTargetsInput,
  parseReplaces,
  parseTextField,
  parseWeightInput,
  parseWorkoutChange,
  parseWorkoutInput,
  liftText,
  parseLiftInput,
  pastReply,
  sentOn,
  wholeReply,
  asksSomething,
  styleProblems,
  QUICK_TOOLS,
  TOOLS,
  type ContextInput,
} from './coach'
import { EVAL_CONTEXT, EVAL_DAY } from './evalCases'
import { kcalToKj } from './energy'

const TODAY = '2026-12-11'
const parseEntryInput = (raw: unknown) => parseEntry(raw, TODAY)

const shake = {
  description: 'Protein shake, 1 scoop',
  energy: 120,
  energy_unit: 'kcal',
  protein_g: 24,
  sat_fat_g: 1,
  fibre_g: 0,
  source: 'estimate',
  day: TODAY,
}

describe('parseEntryInput', () => {
  it('converts kilocalories to kilojoules', () => {
    const parsed = parseEntryInput(shake)
    expect(parsed.energyKj).toBeCloseTo(502.08)
    expect(parsed).toMatchObject({
      description: 'Protein shake, 1 scoop',
      proteinG: 24,
      source: 'estimate',
    })
  })

  it('keeps when it was eaten, when known', () => {
    expect(parseEntryInput({ ...shake, time: '07:30' }).time).toBe('07:30')
    expect(parseEntryInput({ ...shake, time: '' })).not.toHaveProperty('time')
    expect(parseEntryInput(shake)).not.toHaveProperty('time')
    expect(() => parseEntryInput({ ...shake, time: '7.30am' })).toThrow('HH:MM')
    expect(() => parseEntryInput({ ...shake, time: '25:00' })).toThrow('HH:MM')
  })

  it('keeps kilojoules as given', () => {
    const parsed = parseEntryInput({ ...shake, energy: 500, energy_unit: 'kJ' })
    expect(parsed.energyKj).toBe(500)
  })

  it('trims the description', () => {
    const parsed = parseEntryInput({ ...shake, description: ' Eggs\n' })
    expect(parsed.description).toBe('Eggs')
  })

  it('accepts zero, for water or black coffee', () => {
    const parsed = parseEntryInput({ ...shake, energy: 0, protein_g: 0 })
    expect(parsed.energyKj).toBe(0)
  })

  it('rejects negative and non-finite amounts', () => {
    expect(() => parseEntryInput({ ...shake, energy: -1 })).toThrow('energy')
    expect(() => parseEntryInput({ ...shake, protein_g: Number.NaN })).toThrow(
      'protein_g',
    )
  })

  it('rejects an entry too large to be one item, in either unit', () => {
    expect(() =>
      parseEntryInput({ ...shake, energy: 20_001, energy_unit: 'kJ' }),
    ).toThrow('too large')
    expect(() => parseEntryInput({ ...shake, energy: 5000 })).toThrow(
      'too large',
    )
    expect(parseEntryInput({ ...shake, energy: 4000 }).energyKj).toBe(16_736)
  })

  it('rejects an unknown unit or source', () => {
    expect(() => parseEntryInput({ ...shake, energy_unit: 'cal' })).toThrow(
      'energy_unit',
    )
    expect(() => parseEntryInput({ ...shake, source: 'guess' })).toThrow(
      'source',
    )
  })

  it('rejects an empty description and non-objects', () => {
    expect(() => parseEntryInput({ ...shake, description: '  ' })).toThrow(
      'description',
    )
    expect(() => parseEntryInput(null)).toThrow('object')
    expect(() => parseEntryInput([shake])).toThrow('object')
  })
})

describe('the day of an entry', () => {
  it('accepts today and up to a week back', () => {
    expect(parseEntryInput(shake).day).toBe(TODAY)
    expect(parseEntryInput({ ...shake, day: '2026-12-04' }).day).toBe(
      '2026-12-04',
    )
  })

  it('rejects the future, older days and things that are not dates', () => {
    expect(() => parseEntryInput({ ...shake, day: '2026-12-12' })).toThrow(
      'after today',
    )
    expect(() => parseEntryInput({ ...shake, day: '2026-12-03' })).toThrow(
      '7 days back',
    )
    expect(() => parseEntryInput({ ...shake, day: 'yesterday' })).toThrow(
      'YYYY-MM-DD',
    )
    expect(() => parseEntryInput({ ...shake, day: '2026-02-30' })).toThrow(
      'YYYY-MM-DD',
    )
  })
})

describe('parseGymInput', () => {
  const gym = {
    name: 'Home',
    unit: 'kg',
    dumbbell_weights: [7.5, 5, 0],
    bar: 0,
    plates: [],
    machine_step: 5,
    kettlebells: [],
    make_current: true,
  }

  it('keeps what is there and drops what is not', () => {
    expect(parseGymInput(gym)).toEqual({
      name: 'Home',
      unit: 'kg',
      dumbbellsKg: [5, 7.5],
      machineStepKg: 5,
      makeCurrent: true,
    })
  })

  it('takes a pound gym in pounds and stores kilograms', () => {
    const parsed = parseGymInput({ ...gym, unit: 'lb', dumbbell_weights: [25] })
    expect(parsed.dumbbellsKg?.[0]).toBeCloseTo(11.3398)
  })

  it('turns down a weight no gym has', () => {
    expect(() => parseGymInput({ ...gym, dumbbell_weights: [5, 500] })).toThrow(
      /dumbbells/,
    )
    expect(() => parseGymInput({ ...gym, unit: 'stone' })).toThrow(/unit/)
    expect(() => parseGymInput({ ...gym, bar: 60 })).toThrow(/bar/)
  })
})

describe('parseWorkoutInput', () => {
  const run = {
    description: 'Run, 5 km',
    minutes: 30,
    energy: 400,
    energy_unit: 'kcal',
    day: TODAY,
  }

  it('converts energy and keeps the rest', () => {
    const parsed = parseWorkoutInput(run, TODAY)
    expect(parsed.energyKj).toBeCloseTo(1673.6)
    expect(parsed).toMatchObject({
      description: 'Run, 5 km',
      minutes: 30,
      day: TODAY,
    })
  })

  it('accepts zero minutes for an unknown length', () => {
    expect(parseWorkoutInput({ ...run, minutes: 0 }, TODAY).minutes).toBe(0)
  })

  it('rejects a session longer than a day', () => {
    expect(() => parseWorkoutInput({ ...run, minutes: 1441 }, TODAY)).toThrow(
      'minutes',
    )
  })
})

describe('parseWorkoutChange', () => {
  it('takes a new length and energy for a logged workout', () => {
    expect(
      parseWorkoutChange({
        workout_id: 'w1',
        minutes: 70,
        energy: 300,
        energy_unit: 'kcal',
      }),
    ).toEqual({ workoutId: 'w1', minutes: 70, energyKj: kcalToKj(300) })
  })

  it('turns away a length of nothing', () => {
    expect(() =>
      parseWorkoutChange({
        workout_id: 'w1',
        minutes: 0,
        energy: 300,
        energy_unit: 'kJ',
      }),
    ).toThrow('minutes')
  })
})

describe('the watch in the context', () => {
  it('says when their watch records workouts, and only then', () => {
    const watched = buildContext({ ...EVAL_CONTEXT, watch: 'Garmin' })
    expect(watched).toContain(
      'Their watch records their workouts, through Garmin.',
    )
    expect(buildContext(EVAL_CONTEXT)).not.toContain('Their watch records')
  })
})

describe('parseWeightInput', () => {
  it('accepts a plausible weight', () => {
    expect(parseWeightInput({ kg: 84.6, day: TODAY }, TODAY)).toEqual({
      kg: 84.6,
      day: TODAY,
    })
  })

  it('rejects a weight that is probably pounds or a typo', () => {
    expect(() => parseWeightInput({ kg: 8.4, day: TODAY }, TODAY)).toThrow(
      'at least',
    )
    expect(() => parseWeightInput({ kg: 846, day: TODAY }, TODAY)).toThrow(
      'too large',
    )
  })
})

describe('parseTargetsInput', () => {
  it('converts and rounds', () => {
    expect(
      parseTargetsInput({
        energy: 2000,
        energy_unit: 'kcal',
        protein_g: 140.4,
      }),
    ).toEqual({ energyKj: 8368, proteinG: 140 })
  })
})

describe('parseGoal', () => {
  it('reads the weight goal and the focus together', () => {
    expect(parseGoal({ goal: 'lose', focus: ['muscle'] })).toEqual({
      goal: 'lose',
      focus: ['muscle'],
    })
    expect(parseGoal({ goal: 'gain', focus: [] })).toEqual({
      goal: 'gain',
      focus: [],
    })
  })

  it('reads the older train goal as holding steady with an event', () => {
    expect(parseGoal({ goal: 'train' })).toEqual({
      goal: 'maintain',
      focus: ['event'],
    })
  })

  it('refuses anything else', () => {
    expect(() => parseGoal({ goal: 'shred', focus: [] })).toThrow('goal')
    expect(() => parseGoal({ goal: 'lose', focus: ['abs'] })).toThrow('focus')
  })
})

describe('parseTextField', () => {
  it('returns the trimmed field', () => {
    expect(parseTextField({ fact: ' Allergic to peanuts ' }, 'fact')).toBe(
      'Allergic to peanuts',
    )
  })

  it('rejects a missing or overlong field', () => {
    expect(() => parseTextField({}, 'fact')).toThrow('fact')
    expect(() => parseTextField({ fact: 'x'.repeat(501) }, 'fact')).toThrow(
      'at most',
    )
  })
})

describe('buildContext', () => {
  const empty: ContextInput = {
    day: TODAY,
    localTime: '08:15',
    energyUnit: 'kcal',
    person: null,
    targets: null,
    memories: [],
    routines: [],
    today: { entries: [], workouts: [] },
    yesterday: { entries: [], workouts: [] },
    week: [],
    weights: [],
    plans: [],
    events: [],
    lifts: [],
    health: [],
    daysLogged: { total: 0, thisWeek: 0 },
  }

  it('lists the gyms and the weights there for next time', () => {
    const text = buildContext({
      ...empty,
      gyms: [
        { name: 'Home', unit: 'kg', dumbbellsKg: [5, 7.5], current: true },
        { name: 'Hotel', unit: 'lb', current: false },
      ],
      lifts: [
        {
          id: 'l1',
          day: '2026-12-01',
          exercise: 'Concentration curl',
          weightKg: 5,
          reps: [12, 12, 12],
        },
      ],
    })
    expect(text).toContain('- Home (where they train now): dumbbells 5, 7.5 kg')
    expect(text).toContain('- Hotel: nothing saved')
    expect(text).toContain(
      'Concentration curl: 5 kg, 12/12/12. Next at Home: 5 or 7.5 kg',
    )
  })

  it('says nothing of gyms when none are saved', () => {
    const text = buildContext({
      ...empty,
      lifts: [
        {
          id: 'l1',
          day: '2026-12-01',
          exercise: 'Concentration curl',
          weightKg: 5,
          reps: [12],
        },
      ],
    })
    expect(text).not.toContain('Gyms')
    expect(text).not.toContain('Next at')
  })

  it('asks for pounds only when the person weighs in pounds', () => {
    expect(buildContext(empty)).not.toContain('Preferred weight unit')
    expect(buildContext({ ...empty, weightUnit: 'lb' })).toContain(
      'Preferred weight unit: lb',
    )
  })

  it('names the country when the phone gave one', () => {
    expect(buildContext(empty)).not.toContain('Lives in')
    expect(buildContext({ ...empty, region: 'ZA' })).toContain(
      'Lives in: South Africa',
    )
  })

  it('says so when nothing is known or logged', () => {
    const context = buildContext(empty)
    expect(context).toContain('Local date and time: 2026-12-11 08:15')
    expect(context).toContain('Preferred energy unit: kcal')
    expect(context.match(/\(nothing yet\)/g)).toHaveLength(3)
    expect(context).toContain('Total today: 0 kJ (0 kcal), 0 g protein')
    expect(context).not.toContain('Daily targets')
    expect(context).not.toContain('Weigh-ins')
  })

  it('gives the shape of the night beside its total', () => {
    const context = buildContext({
      ...empty,
      health: [
        {
          day: '2026-12-11',
          sleepMinutes: 424,
          night: {
            bedTime: '23:10',
            wakeTime: '06:40',
            awakeMinutes: 80,
            wakeCount: 4,
          },
        },
      ],
    })
    expect(context).toContain(
      '- 2026-12-11 (today so far): slept 7 h 4 min, 23:10 to 06:40, awake 1 h 20 min across 4 wake-ups',
    )
  })

  it('gives the usual sleep and HRV only when there is one', () => {
    expect(buildContext(empty)).not.toContain('Their usual')
    const context = buildContext({
      ...empty,
      healthUsual: { nights: 6, sleepMinutes: 410, hrvMs: 105 },
    })
    expect(context).toContain(
      'Their usual, averaged over 6 of the last 7 nights: sleep 6 h 50 min, HRV 105 ms.',
    )
  })

  it('lists memories and entries with ids and totals', () => {
    const context = buildContext({
      ...empty,
      memories: [{ id: 'm1', text: 'Allergic to peanuts' }],
      today: {
        entries: [
          {
            id: 'e1',
            description: 'Shake',
            energyKj: 502.08,
            proteinG: 24,
            source: 'estimate',
          },
          {
            id: 'e2',
            description: 'Wrap',
            energyKj: 1800,
            proteinG: 30.4,
            source: 'label',
            time: '12:40',
          },
        ],
        workouts: [
          { id: 'w1', description: 'Run, 5 km', minutes: 30, energyKj: 1650 },
          { id: 'w2', description: 'Gym', minutes: 0, energyKj: 900 },
        ],
      },
    })
    expect(context).toContain('- [m1] Allergic to peanuts')
    expect(context).toContain('- [e1] Shake: 502 kJ, 24 g protein (estimate)')
    expect(context).toContain(
      '- [e2] at 12:40, Wrap: 1800 kJ, 30.4 g protein (label)',
    )
    expect(context).toContain(
      '- [w1] Workout, Run, 5 km: 30 min, 1650 kJ burned',
    )
    expect(context).toContain('- [w2] Workout, Gym: 900 kJ burned')
    expect(context).toContain('Total today: 2302 kJ (550 kcal), 54 g protein')
  })

  it('passes on what the person wrote on their profile', () => {
    const context = buildContext({
      ...empty,
      person: {
        name: 'Barry',
        age: 35,
        sex: 'male',
        heightCm: 180,
        weightKg: 85,
        activity: 'light',
        goal: 'lose',
        lifeStage: 'none',
        notes: 'No pork',
        moves: 'Padel on Tuesdays',
      },
    })
    expect(context).toContain('They want you to know: No pork')
    expect(context).toContain('How they like to exercise: Padel on Tuesdays')
  })

  it('says when a recorded life stage has outlasted itself', () => {
    const woman = {
      name: 'Thandi',
      age: 31,
      sex: 'female' as const,
      heightCm: 166,
      weightKg: 72,
      activity: 'light' as const,
      goal: 'maintain' as const,
      lifeStage: 'pregnant' as const,
    }
    const fresh = buildContext({
      ...empty,
      day: '2026-12-12',
      person: { ...woman, lifeStageSince: '2026-06-01' },
    })
    expect(fresh).toContain('(recorded 2026-06-01)')
    const stale = buildContext({
      ...empty,
      day: '2026-12-12',
      person: { ...woman, lifeStageSince: '2025-10-05' },
    })
    expect(stale).toContain(
      '(recorded 2025-10-05, 14 months ago, so probably out of date)',
    )
  })

  it("gives a label's tenths and keeps estimates and the total whole", () => {
    const figures = { energyKj: 500, proteinG: 10.4, satFatG: 1.5, fibreG: 0.4 }
    const context = buildContext({
      ...empty,
      today: {
        entries: [
          { ...figures, id: 'e1', description: 'Bar', source: 'label' },
          { ...figures, id: 'e2', description: 'Toast', source: 'estimate' },
        ],
        workouts: [],
      },
    })
    expect(context).toContain(
      '10.4 g protein, 1.5 g saturated fat, 0.4 g fibre (label)',
    )
    expect(context).toContain(
      '10 g protein, 2 g saturated fat, under 1 g fibre (estimate)',
    )
    expect(context).toContain('21 g protein, 3 g saturated fat, 1 g fibre')
  })

  it('describes the person, their targets and what is left', () => {
    const context = buildContext({
      ...empty,
      person: {
        name: 'Barry',
        age: 35,
        sex: 'male',
        heightCm: 180,
        weightKg: 84.64,
        activity: 'light',
        goal: 'lose',
        lifeStage: 'none',
      },
      targets: { energyKj: 8800, proteinG: 135 },
      today: {
        entries: [
          {
            id: 'e1',
            description: 'Shake',
            energyKj: 500,
            proteinG: 24,
            source: 'estimate',
          },
        ],
        workouts: [],
      },
    })
    expect(context).toContain(
      'About Barry: male, 35 years old, 180 cm, 84.6 kg.',
    )
    expect(context).toContain('Activity: on my feet a bit. Aim: lose weight.')
    expect(context).toContain(
      'Daily targets: 8800 kJ (2103 kcal) a day on average, 135 g protein.',
    )
    expect(context).toContain('Left today: 8300 kJ (1984 kcal), 111 g protein')
  })

  it("gives today's own target and range, and counts down to it", () => {
    const context = buildContext({
      ...empty,
      targets: { energyKj: 8800, proteinG: 135 },
      todayTarget: {
        load: 'training',
        energyKj: 9240,
        minKj: 8300,
        maxKj: 10_200,
      },
    })
    expect(context).toContain(
      "Today is a training day, so today's energy target is 9240 kJ (2208 kcal). From 8300 to 10200 kJ (1984 to 2438 kcal) counts as on target.",
    )
    expect(context).toContain('Left today: 9240 kJ (2208 kcal), 135 g protein')
    expect(context).not.toContain('adds')
  })

  it('says how much of the target training added', () => {
    const context = buildContext({
      ...empty,
      targets: { energyKj: 8800, proteinG: 135 },
      todayTarget: {
        load: 'long',
        energyKj: 9800,
        minKj: 8800,
        maxKj: 10_800,
        creditKj: 1750,
      },
    })
    expect(context).toContain(
      "Today is a hard training day, so today's energy target is 9800 kJ (2342 kcal). From 8800 to 10800 kJ (2103 to 2581 kcal) counts as on target. Training logged or planned today adds 1750 kJ of that.",
    )
  })

  it('names the life stage and leaves out an unspecified sex', () => {
    const context = buildContext({
      ...empty,
      person: {
        name: 'Sam',
        age: 33,
        sex: 'female',
        heightCm: 165,
        weightKg: 68,
        activity: 'light',
        goal: 'maintain',
        lifeStage: 'breastfeeding',
      },
    })
    expect(context).toContain('165 cm, 68 kg, breastfeeding.')
    expect(
      buildContext({
        ...empty,
        person: {
          name: 'Sam',
          age: 33,
          sex: 'unspecified',
          heightCm: 165,
          weightKg: 68,
          activity: 'light',
          goal: 'maintain',
          lifeStage: 'none',
        },
      }),
    ).toContain('About Sam: 33 years old')
  })

  it('lists yesterday, earlier logged days and weigh-ins', () => {
    const context = buildContext({
      ...empty,
      yesterday: {
        entries: [
          {
            id: 'e9',
            description: 'Braai',
            energyKj: 4000,
            proteinG: 60,
            source: 'estimate',
          },
        ],
        workouts: [],
      },
      week: [
        {
          day: '2026-12-08',
          energyKj: 0,
          proteinG: 0,
          minutes: 0,
          log: { entries: [], workouts: [] },
        },
        {
          day: '2026-12-09',
          energyKj: 9100.4,
          proteinG: 120,
          minutes: 45,
          log: {
            entries: [
              {
                id: 'e4',
                description: 'Pizza',
                energyKj: 9100.4,
                proteinG: 120,
                source: 'estimate',
              },
            ],
            workouts: [],
          },
        },
      ],
      weights: [
        { day: '2026-12-11', kg: 84.6 },
        { day: '2026-12-04', kg: 85.2 },
      ],
      plans: [],
      daysLogged: { total: 40, thisWeek: 3 },
    })
    expect(context).toContain('- [e9] Braai: 4000 kJ, 60 g protein (estimate)')
    expect(context).toContain(
      '2026-12-09: 9100 kJ, 120 g protein, 45 min training',
    )
    expect(context).toContain('- [e4] Pizza: 9100 kJ, 120 g protein (estimate)')
    expect(context).not.toContain('2026-12-08')
    expect(context).toContain(
      'Weigh-ins, newest first: 2026-12-11 84.6 kg, 2026-12-04 85.2 kg',
    )
  })
})

describe('parseEventInput', () => {
  const race = {
    title: ' Two Oceans Half Marathon ',
    day: '2027-04-03',
    details: '21.1 km, hoping for under 2 hours',
  }

  it('trims the title and keeps the day and details', () => {
    expect(parseEventInput(race, TODAY)).toEqual({
      title: 'Two Oceans Half Marathon',
      day: '2027-04-03',
      details: '21.1 km, hoping for under 2 hours',
    })
  })

  it('accepts today and empty details', () => {
    const parsed = parseEventInput({ ...race, day: TODAY, details: '' }, TODAY)
    expect(parsed).toMatchObject({ day: TODAY, details: '' })
  })

  it('rejects the past, the far future and things that are not dates', () => {
    expect(() =>
      parseEventInput({ ...race, day: '2026-12-10' }, TODAY),
    ).toThrow('before today')
    expect(() =>
      parseEventInput({ ...race, day: '2029-01-01' }, TODAY),
    ).toThrow('two years')
    expect(() => parseEventInput({ ...race, day: 'April' }, TODAY)).toThrow(
      'YYYY-MM-DD',
    )
  })

  it('rejects an empty or overlong title', () => {
    expect(() => parseEventInput({ ...race, title: ' ' }, TODAY)).toThrow(
      'title',
    )
    expect(() =>
      parseEventInput({ ...race, title: 'x'.repeat(81) }, TODAY),
    ).toThrow('title')
  })
})

describe('events in the context', () => {
  const base: ContextInput = {
    day: TODAY,
    localTime: '08:15',
    energyUnit: 'kJ',
    person: null,
    targets: null,
    memories: [],
    routines: [],
    today: { entries: [], workouts: [] },
    yesterday: { entries: [], workouts: [] },
    week: [],
    weights: [],
    plans: [],
    events: [],
    lifts: [],
    health: [],
    daysLogged: { total: 0, thisWeek: 0 },
  }

  it('leaves the sections out when there are none', () => {
    expect(buildContext(base)).not.toContain('Events')
  })

  it('lists what is ahead with the days left, and what is just done', () => {
    const context = buildContext({
      ...base,
      events: [
        { id: 'e0', day: '2026-12-06', title: 'Parkrun', details: '5 km' },
        {
          id: 'e1',
          day: '2027-01-22',
          title: 'City Marathon',
          details: '',
        },
      ],
    })
    expect(context).toContain(
      'Events ahead:\n- [e1] 2027-01-22, in 42 days, 6 full weeks: City Marathon',
    )
    expect(context).toContain(
      'Events just done:\n- [e0] 2026-12-06, 5 days ago: Parkrun (5 km)',
    )
  })
})

describe('TOOLS', () => {
  it('have closed schemas that require every property', () => {
    for (const tool of TOOLS) {
      expect(tool.input_schema.additionalProperties).toBe(false)
      expect((tool.input_schema.required ?? []).toSorted()).toEqual(
        Object.keys(tool.input_schema.properties ?? {}).toSorted(),
      )
    }
  })

  it('keeps every tool that writes figures strict', () => {
    // Strict mode has a size limit across all tools, so the ones that take
    // only an id, or text and ids, go without. See `tool` in `coach.ts`.
    const loose = TOOLS.filter((tool) => tool.strict !== true).map(
      (tool) => tool.name,
    )
    expect(loose.toSorted()).toEqual([
      'delete_entry',
      'delete_lift',
      'delete_workout',
      'forget',
      'forget_food',
      'log_lift',
      'remember',
      'remove_event',
      'remove_plan',
      'remove_water',
      'report_gap',
      // Over the grammar limit as strict. parseFoodInput checks its figures.
      'save_food',
      // Over the limit too. parseGymInput checks every weight.
      'save_gym',
      'send_to_garmin',
      // Over the limit once entries took a time. parseEntryInput checks it.
      'update_entry',
      'use_gym',
    ])
  })
})

describe('sentOn', () => {
  it('dates a message from an earlier day', () => {
    expect(sentOn('2026-12-13', '2026-12-15')).toBe('(Sent 2026-12-13.) ')
  })

  it('leaves today alone', () => {
    expect(sentOn('2026-12-15', '2026-12-15')).toBe('')
  })
})

describe('pastReply', () => {
  const long = 'Mon 14: easy run, 30 minutes. '.repeat(40)

  it('keeps the newest reply whole', () => {
    expect(pastReply(long, 1)).toBe(long)
  })

  it('cuts an older long reply short', () => {
    const cut = pastReply(long, 3)
    expect(cut.length).toBeLessThan(520)
    expect(cut.endsWith('(cut short)')).toBe(true)
  })

  it('leaves an older short reply alone', () => {
    expect(pastReply('Logged: banana, about 450 kJ.', 9)).toBe(
      'Logged: banana, about 450 kJ.',
    )
  })
})

describe('the quick tools', () => {
  it('are the full tools plus the hand-over', () => {
    expect(QUICK_TOOLS.map((tool) => tool.name)).toEqual([
      ...TOOLS.map((tool) => tool.name),
      'hand_over',
    ])
  })
})

describe('wholeReply', () => {
  it('keeps an answer written before a tool call', () => {
    const answer = 'Metformin can change how you handle carbohydrate. '.repeat(
      5,
    )
    expect(wholeReply([answer], 'Saved.')).toBe(`${answer}\n\nSaved.`)
  })

  it('drops a first draft that the last part says again', () => {
    const draft =
      'Coffee, marshmallow, bar and Nesquik are logged. Nesquik is a guess at a glass made with milk. Tell me if it was something else. That brings you to about **81 g protein**, so **49 g** to go, and about 935 kcal left.'
    const final =
      'Coffee, marshmallow, bar and Nesquik are logged. The Nesquik is a guess at a 250 ml glass made with milk, so tell me if it was something else. That brings you to about **82 g protein**, so **48 g** to go, and about 935 kcal left.'
    expect(wholeReply([draft], final)).toBe(final)
  })

  it('drops a short line written before a tool call', () => {
    expect(wholeReply(['Let me log that.', ''], 'Logged: two eggs.')).toBe(
      'Logged: two eggs.',
    )
  })
})

describe('parseLiftInput', () => {
  const press = {
    exercise: ' Dumbbell bench press ',
    weights_kg: [14, 14, 14],
    reps: [10, 10, 8],
    day: TODAY,
  }

  it('keeps the weight and every set', () => {
    expect(parseLiftInput(press, TODAY)).toEqual({
      day: TODAY,
      exercise: 'Dumbbell bench press',
      weightKg: 14,
      reps: [10, 10, 8],
    })
  })

  it('keeps a weight for each set when it dropped', () => {
    expect(
      parseLiftInput({ ...press, weights_kg: [60, 50, 50] }, TODAY),
    ).toEqual({
      day: TODAY,
      exercise: 'Dumbbell bench press',
      weightKg: 60,
      reps: [10, 10, 8],
      setWeightsKg: [60, 50, 50],
    })
  })

  it('spreads one weight over every set', () => {
    const lift = parseLiftInput({ ...press, weights_kg: [20] }, TODAY)
    expect(lift.weightKg).toBe(20)
    expect(lift).not.toHaveProperty('setWeightsKg')
  })

  it('still takes the single weight_kg old tool lists send', () => {
    const { weights_kg: _, ...old } = press
    const lift = parseLiftInput({ ...old, weight_kg: 14 }, TODAY)
    expect(lift.weightKg).toBe(14)
    expect(lift).not.toHaveProperty('setWeightsKg')
  })

  it('rejects a weight list that does not match the sets', () => {
    expect(() =>
      parseLiftInput({ ...press, weights_kg: [60, 50] }, TODAY),
    ).toThrow('one weight for each set')
    expect(() =>
      parseLiftInput({ ...press, weights_kg: [60, -5, 50] }, TODAY),
    ).toThrow('weights_kg')
  })

  it('accepts bodyweight and rejects empty or broken sets', () => {
    expect(parseLiftInput({ ...press, weights_kg: [0] }, TODAY).weightKg).toBe(
      0,
    )
    expect(() => parseLiftInput({ ...press, reps: [] }, TODAY)).toThrow('reps')
    expect(() => parseLiftInput({ ...press, reps: [10, 0] }, TODAY)).toThrow(
      'whole number',
    )
  })
})

describe('liftText', () => {
  it('reads one weight once', () => {
    expect(liftText({ weightKg: 14, reps: [10, 10, 8] })).toBe('14 kg, 10/10/8')
    expect(liftText({ weightKg: 0, reps: [12, 10] })).toBe('bodyweight, 12/10')
  })

  it('reads each change of weight in order', () => {
    expect(
      liftText({ weightKg: 60, reps: [10, 8, 6], setWeightsKg: [60, 50, 50] }),
    ).toBe('60 kg, 10 then 50 kg, 8/6')
  })
})

describe('strength exercises in the context', () => {
  it('shows today and the last time for each exercise', () => {
    const text = buildContext({
      ...EVAL_CONTEXT,
      lifts: [
        {
          id: 'l3',
          day: EVAL_DAY,
          exercise: 'Squat',
          weightKg: 60,
          reps: [5, 5],
        },
        {
          id: 'l2',
          day: '2026-12-09',
          exercise: 'Squat',
          weightKg: 57.5,
          reps: [5, 5, 5],
        },
        {
          id: 'l1',
          day: '2026-12-02',
          exercise: 'squat',
          weightKg: 55,
          reps: [5],
        },
        {
          id: 'l0',
          day: '2026-12-09',
          exercise: 'Pull-up',
          weightKg: 0,
          reps: [8, 6],
        },
      ],
    })
    expect(text).toContain('- [l3] Squat: 60 kg, 5/5')
    expect(text).toContain('- 2026-12-09 Squat: 57.5 kg, 5/5/5')
    expect(text).toContain('- 2026-12-09 Pull-up: bodyweight, 8/6')
    expect(text).not.toContain('55 kg')
  })
})

describe('parseReplaces', () => {
  it('treats a missing field as none', () => {
    expect(parseReplaces({ fact: 'Gluten free' })).toEqual([])
  })

  it('trims, drops blanks and repeats', () => {
    expect(parseReplaces({ replaces: [' a ', 'a', '', 'b'] })).toEqual([
      'a',
      'b',
    ])
  })

  it('rejects anything but a short list of strings', () => {
    expect(() => parseReplaces({ replaces: 'a' })).toThrow('list')
    expect(() => parseReplaces({ replaces: [1] })).toThrow('list')
    expect(() =>
      parseReplaces({ replaces: ['a', 'b', 'c', 'd', 'e', 'f'] }),
    ).toThrow('at most')
  })
})

describe('claimsSaved', () => {
  it.each([
    'Logged.\n406 kcal and 22 g of protein.',
    'Burger and chips are in, about 5300 kJ with the chips.',
    "Done, it's in.",
    'Added the lasagne to tonight.',
    'Saved that for next time.',
    "I've logged the burger.",
    'Your lunch is logged.',
    "Shake's in with the 1.5 scoops and full cream milk.",
    "Shake's in as a second one, on top of the 14:20 shake.",
    'Your shake has been logged.',
    'Logged your protein shake.',
  ])('catches a claimed save: %s', (text) => {
    expect(claimsSaved(text)).toBe(true)
  })

  it.each([
    "Water tracking isn't on yet, so I haven't logged the 2 litres.",
    "I'll count it once you've had it.",
    'Want me to log it?',
    "You're in a good spot for the day.",
    'Nothing was saved.',
    'That is a good choice. Tell me what you had for lunch.',
    'It is in range for today.',
    'Energy: the days with figures logged average 1800 kJ.',
    "Your profile still says you're pregnant, recorded 14 months ago.",
    'Most of it came from what you logged at lunch.',
  ])('leaves alone: %s', (text) => {
    expect(claimsSaved(text)).toBe(false)
  })
})

describe('saved foods', () => {
  it('reads a save_food call into one pack', () => {
    expect(
      parseFoodInput({
        name: 'Steri Stumpi chocolate',
        serving: '350 ml bottle',
        energy: 250,
        energy_unit: 'kcal',
        protein_g: 12,
        sat_fat_g: 3,
        fibre_g: 0,
      }),
    ).toEqual({
      name: 'Steri Stumpi chocolate',
      serving: '350 ml bottle',
      energyKj: kcalToKj(250),
      proteinG: 12,
      satFatG: 3,
      fibreG: 0,
    })
  })

  it('refuses a food without a serving', () => {
    expect(() =>
      parseFoodInput({
        name: 'Bar',
        serving: ' ',
        energy: 800,
        energy_unit: 'kJ',
        protein_g: 1,
        sat_fat_g: 1,
        fibre_g: 1,
      }),
    ).toThrow('serving')
  })
})

describe('styleProblems', () => {
  const glutenFree = [
    { text: 'Gluten free for over 10 years. No gluten warnings.' },
  ]

  it('finds a closing caveat about water or going slowly', () => {
    const caveat = 'a closing caveat about water or going slowly'
    expect(
      styleProblems('Raise fibre gradually and drink plenty of water.', [], ''),
    ).toEqual([caveat])
    expect(styleProblems('Have more water with it.', [], 'fibre tips')).toEqual(
      [caveat],
    )
    expect(
      styleProblems('Drink more water, about 2 litres.', [], 'How much water?'),
    ).toEqual([])
    expect(styleProblems('Lentils, half a cup: 7 g fibre', [], '')).toEqual([])
  })

  it('passes a plain reply', () => {
    expect(
      styleProblems(
        'Logged your yoghurt. **62 g protein** to go.',
        glutenFree,
        '',
      ),
    ).toEqual([])
  })

  it('catches banned phrases and the science behind a food', () => {
    expect(
      styleProblems(
        'Oats are packed with fibre. The beta-glucan in them helps.',
        [],
        '',
      ),
    ).toEqual(['the science behind a food', 'marketing words ("packed with")'])
  })

  it('sends back every tell the evals fail, with the words found', () => {
    expect(
      styleProblems(
        'Saved the marathon. Let me know if you have a time in mind.',
        [],
        '',
      ),
    ).toEqual(['a sign-off ("Let me know if")'])
    expect(
      styleProblems('Short night, but that is nothing to worry about.', [], ''),
    ).toEqual(['a reassurance ("nothing to worry about")'])
  })

  it("catches tomorrow's plan in a reply to a log", () => {
    expect(
      styleProblems(
        "Logged your biltong. You've got 89 g protein to go. Tomorrow's chicken bowl covers 45 g of it.",
        [],
        'biltong',
      ),
    ).toHaveLength(1)
    expect(
      styleProblems(
        "Logged your oats. Tomorrow's run is planned.",
        [],
        'oats, and move my run to tomorrow',
      ),
    ).toEqual([])
    expect(
      styleProblems('Tomorrow is a rest day, so eat as usual.', [], 'hi'),
    ).toEqual([])
  })

  it('catches an opening reaction', () => {
    expect(styleProblems('Perfect, logged.', [], '')).toHaveLength(1)
    expect(styleProblems('Logged. Perfect portion.', [], '')).toEqual([])
  })

  it('catches naming what they avoid when they did not ask', () => {
    expect(
      styleProblems('Cheap ways in, all gluten free:', glutenFree, 'fibre?'),
    ).toHaveLength(1)
  })

  it('reads profile notes like a memory', () => {
    expect(
      styleProblems(
        'Three pork-free dinners:',
        [{ text: 'Halal, no pork' }],
        '',
      ),
    ).toHaveLength(1)
  })

  it('allows it when they asked, or when no memory says they avoid it', () => {
    expect(
      styleProblems(
        'Yes, most rice cakes are gluten free.',
        glutenFree,
        'are rice cakes gluten free?',
      ),
    ).toEqual([])
    expect(styleProblems('Oats can carry gluten.', [], '')).toEqual([])
  })
})

describe('fatAndFibreTotal', () => {
  it('adds up entries that have both figures', () => {
    expect(
      fatAndFibreTotal([
        { satFatG: 2.4, fibreG: 4 },
        { satFatG: 1, fibreG: 3.2 },
      ]),
    ).toBe('3 g saturated fat, 7 g fibre')
  })

  it('never reports an unknown entry as 0 g', () => {
    expect(fatAndFibreTotal([{}, { satFatG: null, fibreG: null }])).toMatch(
      /^saturated fat and fibre not recorded for any entry/,
    )
    expect(fatAndFibreTotal([{ satFatG: 2, fibreG: 4 }, {}])).toBe(
      '2 g saturated fat, 4 g fibre from the entries that have them, plus 1 entry with none recorded, so estimate that one from the description before you give a total',
    )
  })
})

describe('whenIs', () => {
  it('names the day beside a plan', () => {
    expect(whenIs('2026-12-17', '2026-12-17')).toBe('today')
    expect(whenIs('2026-12-18', '2026-12-17')).toBe('tomorrow')
    expect(whenIs('2026-12-16', '2026-12-17')).toBe('yesterday')
    expect(whenIs('2026-12-20', '2026-12-17')).toBe('Sunday')
    expect(whenIs('2026-12-14', '2026-12-17')).toBe('last Monday')
  })
})

describe('claimsReported', () => {
  it('finds a claim to have passed something on', () => {
    expect(
      claimsReported("I've passed the barcode request on to the team."),
    ).toBe(true)
    expect(claimsReported("I've let the team know about it.")).toBe(true)
    expect(claimsReported('I flagged it for the developers.')).toBe(true)
  })

  it('leaves ordinary replies alone', () => {
    expect(claimsReported('Pass the salt on, and log the chips.')).toBe(false)
    expect(claimsReported('Oats are in. Your team training is tonight.')).toBe(
      false,
    )
  })
})

describe('mayNeedReport', () => {
  it('holds for messages about the app', () => {
    for (const said of [
      'is there a way to scan the barcode on this yoghurt instead of typing it',
      'my protein ring says 18 g but I logged way more than that today, something is off',
      'can I export my log?',
      'the widget is not updating',
    ]) {
      expect(mayNeedReport(said)).toBe(true)
    }
  })

  it('does not hold for a plain food log', () => {
    for (const said of [
      'a boerewors roll at the rugby',
      'salmon roll and miso soup for lunch',
      'had 2 beef patties for supper',
    ]) {
      expect(mayNeedReport(said)).toBe(false)
    }
  })
})

describe('asksSomething', () => {
  it('finds a question with a question mark', () => {
    expect(
      asksSomething(
        'Morning, how did I sleep?\n\nAlso I’m having a low fat milk cappuccino now',
      ),
    ).toBe(true)
  })

  it('finds a question without one', () => {
    expect(asksSomething('Having toast. How did I sleep')).toBe(true)
    expect(asksSomething('tell me my HRV and log 2 eggs')).toBe(true)
  })

  it('leaves a plain log alone', () => {
    expect(asksSomething('Two eggs and toast')).toBe(false)
    expect(asksSomething('I’m having another cappuccino')).toBe(false)
    expect(asksSomething('Ran 5 km this morning, felt good')).toBe(false)
  })
})
