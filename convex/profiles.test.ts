import { convexTest } from 'convex-test'
import { describe, expect, it } from 'vitest'
import { api, internal } from './_generated/api'
import schema from './schema'
import { modules } from './test.setup'

const barry = { tokenIdentifier: 'https://clerk.test|barry' }
const dad = { tokenIdentifier: 'https://clerk.test|dad' }

describe('profiles', () => {
  it('has no profile before the first ensure', async () => {
    const t = convexTest(schema, modules)
    expect(await t.withIdentity(barry).query(api.profiles.me)).toBeNull()
  })

  it('creates one profile per user, however often ensure runs', async () => {
    const t = convexTest(schema, modules)
    const first = await t.withIdentity(barry).mutation(api.profiles.ensure, {})
    const second = await t.withIdentity(barry).mutation(api.profiles.ensure, {})
    expect(second).toBe(first)

    const other = await t.withIdentity(dad).mutation(api.profiles.ensure, {})
    expect(other).not.toBe(first)
  })

  it('defaults to kilojoules and remembers a change', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.ensure, {})
    expect((await asBarry.query(api.profiles.me))?.energyUnit).toBe('kJ')

    await asBarry.mutation(api.profiles.setEnergyUnit, { energyUnit: 'kcal' })
    expect((await asBarry.query(api.profiles.me))?.energyUnit).toBe('kcal')
  })

  it('rejects a caller who is not signed in', async () => {
    const t = convexTest(schema, modules)
    await expect(t.mutation(api.profiles.ensure, {})).rejects.toThrow(
      'Not signed in',
    )
  })
})

const answers = {
  name: ' Barry ',
  sex: 'male' as const,
  birthYear: new Date().getUTCFullYear() - 35,
  heightCm: 180,
  weightKg: 85,
  activity: 'light' as const,
  goal: 'lose' as const,
  lifeStage: 'none' as const,
  energyUnit: 'kJ' as const,
  notes: ' Allergic to peanuts ',
  day: '2026-12-11',
}
const details = {
  name: answers.name,
  sex: answers.sex,
  birthYear: answers.birthYear,
  heightCm: answers.heightCm,
  weightKg: answers.weightKg,
  activity: answers.activity,
  goal: answers.goal,
  lifeStage: answers.lifeStage,
  day: answers.day,
}

describe('onboarding', () => {
  it('saves the answers, sets targets and greets the person', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, answers)

    const profile = await asBarry.query(api.profiles.me)
    expect(profile).toMatchObject({
      name: 'Barry',
      energyUnit: 'kJ',
      weightKg: 85,
      goal: 'lose',
      targetEnergyKj: 8800,
      targetProteinG: 135,
      notes: 'Allergic to peanuts',
    })
    expect(profile?.onboardedAt).toBeTypeOf('number')
    // Their own words live on the profile, where they can edit them.
    expect(await asBarry.query(api.memories.list)).toEqual([])
    expect(await asBarry.query(api.days.weights)).toEqual([
      { day: '2026-12-11', kg: 85 },
    ])
    const messages = await asBarry.query(api.messages.list, {})
    expect(messages).toHaveLength(1)
    expect(messages[0]?.role).toBe('assistant')
    expect(messages[0]?.text).toContain('Howzit, Barry.')
    expect(messages[0]?.text).toContain('7900 to 9700 kJ and 130 to 140 g')
  })

  it('stores no memory when there are no notes', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, {
      ...answers,
      notes: '  ',
    })
    expect(await asBarry.query(api.memories.list)).toEqual([])
  })

  it('keeps what they usually eat as a memory', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, {
      ...answers,
      usual: ' Oats and coffee most mornings ',
    })
    const memories = await asBarry.query(api.memories.list)
    expect(memories.map(({ text }) => text)).toEqual([
      'What they usually eat, in their words when signing up: Oats and coffee most mornings',
    ])
  })

  it('does not ask on Today what was answered at sign-up', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, {
      ...answers,
      usual: 'Oats',
    })
    expect((await asBarry.query(api.profiles.me))?.laterAsked).toEqual([
      'usual',
    ])
  })

  it('runs once', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, answers)
    await expect(
      asBarry.mutation(api.profiles.completeOnboarding, answers),
    ).rejects.toThrow('already set up')
  })

  it('does without a name, and leaves one alone when an edit omits it', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, {
      ...answers,
      name: ' ',
    })
    expect((await asBarry.query(api.profiles.me))?.name).toBeUndefined()
    const [welcome] = await asBarry.query(api.messages.list, {})
    expect(welcome?.text).toMatch(/^Howzit\. /)

    await asBarry.mutation(api.profiles.updateDetails, details)
    const { name: _, ...unnamed } = details
    await asBarry.mutation(api.profiles.updateDetails, unnamed)
    expect((await asBarry.query(api.profiles.me))?.name).toBe('Barry')

    await asBarry.mutation(api.profiles.updateDetails, { ...details, name: '' })
    expect((await asBarry.query(api.profiles.me))?.name).toBeUndefined()
  })

  it('rejects implausible answers', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    const complete = (change: Partial<typeof answers>) =>
      asBarry.mutation(api.profiles.completeOnboarding, {
        ...answers,
        ...change,
      })
    await expect(complete({ name: 'x'.repeat(200) })).rejects.toThrow('name')
    await expect(complete({ heightCm: 18 })).rejects.toThrow('Height')
    await expect(complete({ weightKg: 850 })).rejects.toThrow('Weight')
    await expect(complete({ birthYear: 2020 })).rejects.toThrow('Age')
    await expect(complete({ day: 'today' })).rejects.toThrow('date and time')
    await expect(complete({ notes: 'x'.repeat(501) })).rejects.toThrow('notes')
  })

  it('ignores a life stage for anyone but a woman', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, {
      ...answers,
      lifeStage: 'pregnant',
    })
    expect((await asBarry.query(api.profiles.me))?.lifeStage).toBe('none')
  })
})

describe('sleep, drinking and smoking', () => {
  it('are saved from onboarding and replaced by an edit', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, {
      ...answers,
      lifestyle: {
        sleep: 'broken',
        sleepNotes: ' Newborn, up every three hours ',
        alcohol: 'weekly',
        smoking: 'no',
      },
    })
    expect(await asBarry.query(api.profiles.me)).toMatchObject({
      sleep: 'broken',
      sleepNotes: 'Newborn, up every three hours',
      alcohol: 'weekly',
      smoking: 'no',
    })

    // An answer left out of an edit is cleared.
    await asBarry.mutation(api.profiles.updateDetails, {
      ...details,
      lifestyle: { sleep: 'fine', sleepNotes: '' },
    })
    const edited = await asBarry.query(api.profiles.me)
    expect(edited?.sleep).toBe('fine')
    expect(edited?.sleepNotes).toBeUndefined()
    expect(edited?.alcohol).toBeUndefined()
  })

  it('are left alone by an app version that does not send them', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, {
      ...answers,
      lifestyle: { smoking: 'quit' },
    })
    await asBarry.mutation(api.profiles.updateDetails, details)
    expect((await asBarry.query(api.profiles.me))?.smoking).toBe('quit')
  })
})

describe('targets', () => {
  it('follow edited details until they are set by hand', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, answers)

    await asBarry.mutation(api.profiles.updateDetails, {
      ...details,
      goal: 'maintain',
    })
    expect((await asBarry.query(api.profiles.me))?.targetProteinG).toBe(100)

    await asBarry.mutation(api.profiles.setTargets, {
      energyKj: 9000,
      proteinG: 150,
    })
    await asBarry.mutation(api.profiles.updateDetails, details)
    expect(await asBarry.query(api.profiles.me)).toMatchObject({
      goal: 'lose',
      targetEnergyKj: 9000,
      targetProteinG: 150,
      targetsCustom: true,
    })

    await asBarry.mutation(api.profiles.resetTargets)
    expect(await asBarry.query(api.profiles.me)).toMatchObject({
      targetEnergyKj: 8800,
      targetProteinG: 135,
      targetsCustom: false,
    })
  })

  it('reject hand-set figures outside plausible limits', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, answers)
    await expect(
      asBarry.mutation(api.profiles.setTargets, {
        energyKj: 2000,
        proteinG: 100,
      }),
    ).rejects.toThrow('Energy target')
  })

  it('reject a hand-set energy target under the safety floor', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, answers)
    await expect(
      asBarry.mutation(api.profiles.setTargets, {
        energyKj: 5500,
        proteinG: 100,
      }),
    ).rejects.toThrow('at least 6300 kJ')

    const profileId = await asBarry.mutation(api.profiles.ensure, {})
    expect(
      await t.mutation(internal.coachData.setTargets, {
        profileId,
        energyKj: 5500,
        proteinG: 100,
      }),
    ).toContain('Not changed. Energy target must be at least 6300 kJ')
    expect((await asBarry.query(api.profiles.me))?.targetEnergyKj).toBe(8800)
  })

  it('drop a hand-set deficit when the person becomes pregnant', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    const woman = { ...details, sex: 'female' as const }
    await asBarry.mutation(api.profiles.completeOnboarding, {
      ...answers,
      sex: 'female',
    })
    await asBarry.mutation(api.profiles.setTargets, {
      energyKj: 5500,
      proteinG: 100,
    })
    await asBarry.mutation(api.profiles.updateDetails, {
      ...woman,
      lifeStage: 'pregnant',
    })
    const profile = await asBarry.query(api.profiles.me)
    expect(profile?.targetsCustom).toBe(false)
    expect(profile?.targetEnergyKj).toBeGreaterThan(9000)
    await expect(
      asBarry.mutation(api.profiles.setTargets, {
        energyKj: 7000,
        proteinG: 100,
      }),
    ).rejects.toThrow('while pregnant')
  })

  it('what they write about a stage in an edit becomes a memory', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, {
      ...answers,
      sex: 'female',
    })
    const woman = { ...details, sex: 'female' as const }
    await asBarry.mutation(api.profiles.updateDetails, {
      ...woman,
      lifeStage: 'postpartum',
      stageNotes: '  Born 20 November, caesarean.  ',
    })
    const memories = await asBarry.query(api.memories.list)
    expect(memories.map((memory) => memory.text)).toContain(
      `Told me on ${woman.day}, when updating their details as recently pregnant and not breastfeeding: Born 20 November, caesarean.`,
    )
    // Notes with no stage have nothing to describe.
    await asBarry.mutation(api.profiles.updateDetails, {
      ...woman,
      lifeStage: 'none',
      stageNotes: 'ignored',
    })
    expect(await asBarry.query(api.memories.list)).toHaveLength(memories.length)
  })

  it('are a round hundred in the unit the person reads', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, answers)
    await asBarry.mutation(api.profiles.setEnergyUnit, { energyUnit: 'kcal' })
    // 2100 kcal, where 8800 kJ would have read as 2103.
    expect((await asBarry.query(api.profiles.me))?.targetEnergyKj).toBe(8786)
    await asBarry.mutation(api.profiles.setTargets, {
      energyKj: 9000,
      proteinG: 140,
    })
    await asBarry.mutation(api.profiles.setEnergyUnit, { energyUnit: 'kJ' })
    // Set by hand, so a change of unit leaves it alone.
    expect((await asBarry.query(api.profiles.me))?.targetEnergyKj).toBe(9000)
  })

  it('their own words are kept on the profile and can be edited', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, {
      ...answers,
      moves: ' Padel, Gym membership ',
    })
    expect((await asBarry.query(api.profiles.me))?.moves).toBe(
      'Padel, Gym membership',
    )
    // An older build sends neither field, which changes nothing.
    await asBarry.mutation(api.profiles.updateDetails, details)
    expect((await asBarry.query(api.profiles.me))?.moves).toBe(
      'Padel, Gym membership',
    )
    await asBarry.mutation(api.profiles.updateDetails, {
      ...details,
      moves: 'Running',
      notes: '',
    })
    const profile = await asBarry.query(api.profiles.me)
    expect(profile?.moves).toBe('Running')
    expect(profile?.notes).toBeUndefined()
  })

  it('signup notes kept as memories move onto the profile', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, {
      ...answers,
      notes: '',
    })
    const profileId = await asBarry.mutation(api.profiles.ensure, {})
    await t.run(async (ctx) => {
      await ctx.db.insert('memories', {
        profileId,
        text: 'Told me when signing up: No pork',
      })
      await ctx.db.insert('memories', {
        profileId,
        text: 'Told me when signing up, about exercise: Padel',
      })
      await ctx.db.insert('memories', { profileId, text: 'Likes oats' })
    })
    expect(await t.mutation(internal.profiles.liftSignupNotes)).toBe(2)
    expect(await asBarry.query(api.profiles.me)).toMatchObject({
      notes: 'No pork',
      moves: 'Padel',
    })
    expect(await asBarry.query(api.memories.list)).toMatchObject([
      { text: 'Likes oats' },
    ])
  })

  it('a changed weight in the details is stored as a weigh-in', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, answers)
    await asBarry.mutation(api.profiles.updateDetails, {
      ...details,
      weightKg: 83,
      day: '2026-12-12',
    })
    expect(await asBarry.query(api.days.weights)).toEqual([
      { day: '2026-12-11', kg: 85 },
      { day: '2026-12-12', kg: 83 },
    ])
  })

  it('the coach can change the goal and the targets', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, answers)
    const profileId = await asBarry.mutation(api.profiles.ensure, {})

    expect(
      await t.mutation(internal.coachData.setTargets, {
        profileId,
        energyKj: 9500,
        proteinG: 160,
      }),
    ).toBe('Daily targets are now 9500 kJ and 160 g protein.')
    expect((await asBarry.query(api.profiles.me))?.targetsCustom).toBe(true)

    expect(
      await t.mutation(internal.coachData.setGoal, {
        profileId,
        goal: 'lose',
        focus: ['muscle'],
      }),
    ).toContain('Goal changed. Daily targets are now')
    expect(await asBarry.query(api.profiles.me)).toMatchObject({
      goal: 'lose',
      focus: ['muscle'],
      targetsCustom: false,
    })
  })

  it('setLifeStage dates the stage and works the targets out again', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, answers)
    const profileId = await asBarry.mutation(api.profiles.ensure, {})
    const day = answers.day

    // Not for a profile that says male.
    expect(
      await t.mutation(internal.coachData.setLifeStage, {
        profileId,
        lifeStage: 'pregnant',
        day,
      }),
    ).toContain('Not recorded')
    await asBarry.mutation(api.profiles.updateDetails, {
      ...details,
      sex: 'female',
      day,
    })

    expect(
      await t.mutation(internal.coachData.setLifeStage, {
        profileId,
        lifeStage: 'postpartum',
        day,
      }),
    ).toContain('Recorded. Daily targets are now')
    expect(await asBarry.query(api.profiles.me)).toMatchObject({
      lifeStage: 'postpartum',
      lifeStageSince: day,
      targetsCustom: false,
    })

    await t.mutation(internal.coachData.setLifeStage, {
      profileId,
      lifeStage: 'none',
      day,
    })
    const after = await asBarry.query(api.profiles.me)
    expect(after?.lifeStage).toBe('none')
    expect(after?.lifeStageSince).toBeUndefined()
  })

  it('setGoal explains itself before onboarding', async () => {
    const t = convexTest(schema, modules)
    const profileId = await t
      .withIdentity(barry)
      .mutation(api.profiles.ensure, {})
    expect(
      await t.mutation(internal.coachData.setGoal, {
        profileId,
        goal: 'gain',
        focus: [],
      }),
    ).toContain('not finished')
  })
})

describe('weigh-ins', () => {
  it('keep one per day and move the profile weight and targets', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, answers)

    await asBarry.mutation(api.log.logWeight, { kg: 84, day: '2026-12-12' })
    await asBarry.mutation(api.log.logWeight, { kg: 75, day: '2026-12-12' })
    expect(await asBarry.query(api.days.weights)).toEqual([
      { day: '2026-12-11', kg: 85 },
      { day: '2026-12-12', kg: 75 },
    ])
    // 75 kg * 1.6 g = 120 g
    expect(await asBarry.query(api.profiles.me)).toMatchObject({
      weightKg: 75,
      targetProteinG: 120,
    })
  })

  it('an older weigh-in does not move the profile weight', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, answers)
    const profileId = await asBarry.mutation(api.profiles.ensure, {})
    await t.mutation(internal.coachData.logWeight, {
      profileId,
      kg: 90,
      day: '2026-12-05',
    })
    expect((await asBarry.query(api.profiles.me))?.weightKg).toBe(85)
  })

  it('by hand are only taken for today', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, answers)
    await expect(
      asBarry.mutation(api.log.logWeight, { kg: 90, day: '2027-01-01' }),
    ).rejects.toThrow('date and time')
  })

  it('leave hand-set targets alone', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, answers)
    await asBarry.mutation(api.profiles.setTargets, {
      energyKj: 9000,
      proteinG: 150,
    })
    const profileId = await asBarry.mutation(api.profiles.ensure, {})
    expect(
      await t.mutation(internal.coachData.logWeight, {
        profileId,
        day: '2026-12-12',
        kg: 70,
      }),
    ).toBe('Weight logged.')
    expect(await asBarry.query(api.profiles.me)).toMatchObject({
      weightKg: 70,
      targetProteinG: 150,
    })
  })

  it('tell the coach when the targets moved', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, answers)
    const profileId = await asBarry.mutation(api.profiles.ensure, {})
    expect(
      await t.mutation(internal.coachData.logWeight, {
        profileId,
        day: '2026-12-12',
        kg: 75,
      }),
    ).toMatch(
      /^Weight logged\. Daily targets are now \d+ kJ and 120 g protein\.$/,
    )
  })

  it('reject an implausible weight', async () => {
    const t = convexTest(schema, modules)
    await expect(
      t
        .withIdentity(barry)
        .mutation(api.log.logWeight, { kg: 8, day: '2026-12-12' }),
    ).rejects.toThrow('Weight must be')
  })
})

describe("Today's later questions", () => {
  it('saves one answer without touching the others', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, {
      ...answers,
      moves: 'Padel',
      lifestyle: { alcohol: 'weekly', habitNotes: 'Beers on Fridays' },
    })
    await asBarry.mutation(api.profiles.answerLater, {
      question: 'sleep',
      lifestyle: { sleep: 'broken', sleepNotes: ' Newborn ' },
      day: '2026-12-17',
    })
    const profile = await asBarry.query(api.profiles.me)
    expect(profile).toMatchObject({
      sleep: 'broken',
      sleepNotes: 'Newborn',
      alcohol: 'weekly',
      habitNotes: 'Beers on Fridays',
      moves: 'Padel',
      laterAsked: ['sleep'],
      laterSnoozed: '2026-12-17',
    })
  })

  it('keeps usual meals as a memory and counts a skip as asked', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, answers)
    await asBarry.mutation(api.profiles.answerLater, {
      question: 'usual',
      text: ' Oats and coffee ',
    })
    await asBarry.mutation(api.profiles.answerLater, {
      question: 'moves',
      text: ' ',
    })
    await asBarry.mutation(api.profiles.answerLater, {
      question: 'moves',
      text: '',
    })
    const memories = await asBarry.query(api.memories.list)
    expect(memories.map(({ text }) => text)).toEqual([
      'What they usually eat, in their own words: Oats and coffee',
    ])
    const profile = await asBarry.query(api.profiles.me)
    expect(profile?.laterAsked).toEqual(['usual', 'moves'])
    expect(profile?.moves).toBeUndefined()
  })

  it('remembers the day of "Not now"', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.completeOnboarding, answers)
    await asBarry.mutation(api.profiles.snoozeLater, { day: '2026-12-17' })
    expect((await asBarry.query(api.profiles.me))?.laterSnoozed).toBe(
      '2026-12-17',
    )
    await expect(
      asBarry.mutation(api.profiles.snoozeLater, { day: 'today' }),
    ).rejects.toThrow('date and time')
  })
})
