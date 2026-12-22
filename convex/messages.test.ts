import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import { MESSAGES_PER_DAY } from './lib/access'
import schema from './schema'
import { modules, TEST_NOW } from './test.setup'

const barry = { tokenIdentifier: 'https://clerk.test|barry' }
const dad = { tokenIdentifier: 'https://clerk.test|dad' }
const at = { day: '2026-12-11', localTime: '08:15' }

// `send` schedules the coach action, which would call the Claude API. Fake
// timers keep it queued so these tests never run it.
beforeEach(() => {
  vi.useFakeTimers({ now: TEST_NOW })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('messages.send', () => {
  it('stores the message and a pending reply', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.messages.send, { text: ' Two eggs ', ...at })

    const messages = await asBarry.query(api.messages.list, {})
    expect(messages.map((m) => [m.role, m.text, m.status])).toEqual([
      ['user', 'Two eggs', 'done'],
      ['assistant', '', 'pending'],
    ])
  })

  it('keeps each person to their own conversation', async () => {
    const t = convexTest(schema, modules)
    await t.withIdentity(barry).mutation(api.messages.send, {
      text: 'Two eggs',
      ...at,
    })
    expect(await t.withIdentity(dad).query(api.messages.list, {})).toEqual([])
  })

  it('lets a message wait behind a reply that is being written', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.messages.send, { text: 'Two eggs', ...at })
    await asBarry.mutation(api.messages.send, { text: 'And toast', ...at })

    const waiting = await asBarry.query(api.messages.list, {})
    expect(waiting.map((m) => [m.role, m.status])).toEqual([
      ['user', 'done'],
      ['assistant', 'pending'],
      ['user', 'done'],
    ])

    // The first reply sees only what was sent before it was started.
    const profileId = await t.run(async (ctx) => {
      const profile = await ctx.db.query('profiles').first()
      if (profile === null) {
        throw new Error('No profile')
      }
      return profile._id
    })
    const replyId = waiting[1]?._id
    if (replyId === undefined) {
      throw new Error('No reply')
    }
    const state = await t.query(internal.coachData.context, {
      profileId,
      day: at.day,
      now: Date.now(),
      replyId,
    })
    expect(state?.history.map((m) => [m.text, m.unanswered])).toEqual([
      ['Two eggs', true],
    ])

    // When it lands, the reply to the waiting message starts.
    await t.mutation(internal.coachData.finish, {
      replyId,
      status: 'done',
      text: 'Logged two eggs.',
      inputTokens: 1,
      outputTokens: 1,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      model: 'test',
      localTime: at.localTime,
    })
    const after = await asBarry.query(api.messages.list, {})
    expect(after.map((m) => [m.role, m.status])).toEqual([
      ['user', 'done'],
      ['assistant', 'done'],
      ['user', 'done'],
      ['assistant', 'pending'],
    ])
    const next = await t.query(internal.coachData.context, {
      profileId,
      day: at.day,
      now: Date.now(),
      ...(after[3] === undefined ? {} : { replyId: after[3]._id }),
    })
    expect(next?.history.map((m) => [m.text, m.unanswered])).toEqual([
      ['Two eggs', false],
      ['Logged two eggs.', false],
      ['And toast', true],
    ])
  })

  it('refuses another message once enough are waiting', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    for (let sent = 0; sent < 6; sent++) {
      await asBarry.mutation(api.messages.send, { text: 'Two eggs', ...at })
    }
    await expect(
      asBarry.mutation(api.messages.send, { text: 'And toast', ...at }),
    ).rejects.toThrow('still replying')
  })

  it('gives up on a reply that never arrived', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.messages.send, { text: 'Two eggs', ...at })
    vi.setSystemTime(Date.now() + 6 * 60 * 1000)
    await asBarry.mutation(api.messages.send, { text: 'And toast', ...at })

    const messages = await asBarry.query(api.messages.list, {})
    expect(messages.map((m) => m.status)).toEqual([
      'done',
      'error',
      'done',
      'pending',
    ])
  })

  it('times a message when it was sent and a reply when it landed', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    const sentAt = Date.now()
    await asBarry.mutation(api.messages.send, { text: 'Two eggs', ...at })
    const pending = await asBarry.query(api.messages.list, {})
    const replyId = pending[1]?._id
    if (replyId === undefined) {
      throw new Error('No reply')
    }
    vi.setSystemTime(sentAt + 40_000)
    await t.mutation(internal.coachData.finish, {
      replyId,
      status: 'done',
      text: 'Logged two eggs.',
      inputTokens: 1,
      outputTokens: 1,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      model: 'test',
      localTime: at.localTime,
    })

    const messages = await asBarry.query(api.messages.list, {})
    // `_creationTime` can carry a fraction of a millisecond.
    expect(messages.map((m) => Math.round(m.at - sentAt))).toEqual([0, 40_000])
  })

  it('rejects empty, overlong and malformed input', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await expect(
      asBarry.mutation(api.messages.send, { text: '   ', ...at }),
    ).rejects.toThrow('Write a message')
    await expect(
      asBarry.mutation(api.messages.send, { text: 'x'.repeat(2001), ...at }),
    ).rejects.toThrow('under 2000')
    await expect(
      asBarry.mutation(api.messages.send, {
        text: 'Eggs',
        day: 'today',
        localTime: '08:15',
      }),
    ).rejects.toThrow('YYYY-MM-DD')
    await expect(
      asBarry.mutation(api.messages.send, {
        text: 'Eggs',
        day: '2026-12-11',
        localTime: '8am',
      }),
    ).rejects.toThrow('HH:MM')
  })

  it('stops at the limit and starts again a day later', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    const profileId = await asBarry.mutation(api.profiles.ensure, {})
    await t.run(async (ctx) => {
      for (let sent = 0; sent < MESSAGES_PER_DAY.trial; sent++) {
        await ctx.db.insert('messages', {
          profileId,
          day: at.day,
          role: 'user',
          text: 'Eggs',
          status: 'done',
        })
      }
    })
    await expect(
      asBarry.mutation(api.messages.send, { text: 'More eggs', ...at }),
    ).rejects.toThrow('message limit')
    // A different day from the device does not get around the limit.
    await expect(
      asBarry.mutation(api.messages.send, {
        text: 'More eggs',
        day: '2026-12-12',
        localTime: '00:05',
      }),
    ).rejects.toThrow('message limit')
    vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000 + 1000)
    await asBarry.mutation(api.messages.send, {
      text: 'More eggs',
      day: '2026-12-12',
      localTime: '12:00',
    })
  })

  it('gives a free plan 20 messages a day', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    const profileId = await asBarry.mutation(api.profiles.ensure, {})
    await t.mutation(internal.access.set, { profileId, trialEndsAt: 0 })
    await t.run(async (ctx) => {
      for (let sent = 0; sent < 20; sent++) {
        await ctx.db.insert('messages', {
          profileId,
          day: at.day,
          role: 'user',
          text: 'Eggs',
          status: 'done',
        })
      }
    })
    await expect(
      asBarry.mutation(api.messages.send, { text: 'More eggs', ...at }),
    ).rejects.toThrow("today's 20 messages")
  })

  it('reports the plan and what is left of the free coach replies', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    const profileId = await asBarry.mutation(api.profiles.ensure, {})
    expect(await asBarry.query(api.access.status)).toMatchObject({
      plan: 'trial',
      trialDaysLeft: 14,
      coachLeft: null,
    })
    await t.mutation(internal.access.set, { profileId, trialEndsAt: 0 })
    await t.run(async (ctx) => {
      for (const counted of [true, true, false]) {
        await ctx.db.insert('messages', {
          profileId,
          day: at.day,
          role: 'assistant',
          text: 'A plan',
          status: 'done',
          ...(counted ? { counted } : {}),
        })
      }
    })
    expect(await asBarry.query(api.access.status)).toMatchObject({
      plan: 'free',
      coachLeft: 1,
    })
    await t.mutation(internal.access.set, {
      profileId,
      plusUntil: Date.now() + 1000,
    })
    expect(await asBarry.query(api.access.status)).toMatchObject({
      plan: 'plus',
      coachLeft: null,
    })
  })

  it('turns a purchase event into plus, and drops a stale one', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    const profileId = await asBarry.mutation(api.profiles.ensure, {})
    vi.stubEnv('REVENUECAT_WEBHOOK_SECRET', 'shh')
    const send = (expires: number, sentAt: number, secret = 'shh') =>
      t.fetch('/revenuecat', {
        method: 'POST',
        headers: { Authorization: `Bearer ${secret}` },
        body: JSON.stringify({
          event: {
            type: 'RENEWAL',
            app_user_id: profileId,
            aliases: ['$RCAnonymousID:abc', profileId],
            expiration_at_ms: expires,
            event_timestamp_ms: sentAt,
          },
        }),
      })
    const day = 24 * 60 * 60 * 1000
    await t.mutation(internal.access.set, { profileId, trialEndsAt: 0 })

    expect((await send(Date.now() + day, 100, 'wrong')).status).toBe(401)
    expect((await asBarry.query(api.access.status))?.plan).toBe('free')

    expect((await send(Date.now() + day, 100)).status).toBe(200)
    expect((await asBarry.query(api.access.status))?.plan).toBe('plus')

    // An expiry sent after it ends the plan. An older renewal arriving
    // late does not bring it back.
    await send(Date.now() - 1, 200)
    expect((await asBarry.query(api.access.status))?.plan).toBe('free')
    await send(Date.now() + day, 150)
    expect((await asBarry.query(api.access.status))?.plan).toBe('free')
    vi.unstubAllEnvs()
  })

  it('rejects a day far from the server clock', async () => {
    const t = convexTest(schema, modules)
    await expect(
      t.withIdentity(barry).mutation(api.messages.send, {
        text: 'Eggs',
        day: '2026-11-01',
        localTime: '08:00',
      }),
    ).rejects.toThrow('date and time')
  })

  it('rejects a file that is not a usable photo', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.ensure, {})
    const imageId = await t.run((ctx) =>
      ctx.storage.store(new Blob(['%PDF'], { type: 'application/pdf' })),
    )
    await expect(
      asBarry.mutation(api.messages.send, { text: '', imageId, ...at }),
    ).rejects.toThrow('photo could not be used')
  })

  it('does not overwrite a reply that already failed', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.messages.send, { text: 'Two eggs', ...at })
    vi.setSystemTime(Date.now() + 6 * 60 * 1000)
    await asBarry.mutation(api.messages.send, { text: 'And toast', ...at })
    const replyId = await t.run(async (ctx) => {
      const failed = (await ctx.db.query('messages').collect()).find(
        (message) => message.status === 'error',
      )
      if (failed === undefined) {
        throw new Error('No failed reply')
      }
      return failed._id
    })
    await t.mutation(internal.coachData.finish, {
      replyId,
      status: 'done',
      text: 'Logged two eggs.',
      inputTokens: 1,
      outputTokens: 1,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      model: 'claude-opus-5-5',
      localTime: at.localTime,
    })
    const messages = await asBarry.query(api.messages.list, {})
    expect(messages[1]?.status).toBe('error')
  })

  it('rejects a caller who is not signed in', async () => {
    const t = convexTest(schema, modules)
    await expect(
      t.mutation(api.messages.send, { text: 'Eggs', ...at }),
    ).rejects.toThrow('Not signed in')
  })
})

describe('coach data', () => {
  const shake = {
    description: 'Shake',
    energyKj: 500,
    proteinG: 24,
    source: 'estimate' as const,
  }

  it('logs, corrects and deletes entries, reporting the day total', async () => {
    const t = convexTest(schema, modules)
    const profileId = await t
      .withIdentity(barry)
      .mutation(api.profiles.ensure, {})
    const scope = { profileId, day: at.day }

    const logged = await t.mutation(internal.coachData.logFood, {
      ...scope,
      ...shake,
    })
    // The id comes back at once, so the coach can correct the entry in the
    // same reply.
    const entryId = /^Logged as \[([^\]]+)\]\. /.exec(logged)?.[1] ?? ''
    expect(logged).toBe(
      `Logged as [${entryId}]. Total for 2026-12-11: 500 kJ, 24 g protein.`,
    )
    const state = await t.query(internal.coachData.context, {
      ...scope,
      now: Date.now(),
    })
    expect(state?.today.entries[0]?.id).toBe(entryId)
    expect(
      await t.mutation(internal.coachData.updateEntry, {
        ...scope,
        entryId,
        ...shake,
        description: 'Shake, 2 scoops',
        energyKj: 1000,
        proteinG: 48,
      }),
    ).toBe('Updated. Total for 2026-12-11: 1000 kJ, 48 g protein.')

    expect(
      await t.mutation(internal.coachData.deleteEntry, { profileId, entryId }),
    ).toBe('Deleted. Total for 2026-12-11: 0 kJ, 0 g protein.')
  })

  it('moves an entry to another day and shows yesterday with ids', async () => {
    const t = convexTest(schema, modules)
    const profileId = await t
      .withIdentity(barry)
      .mutation(api.profiles.ensure, {})
    const scope = { profileId, day: at.day }
    await t.mutation(internal.coachData.logFood, { ...scope, ...shake })
    const before = await t.query(internal.coachData.context, {
      ...scope,
      now: Date.now(),
    })
    const entryId = before?.today.entries[0]?.id ?? ''

    expect(
      await t.mutation(internal.coachData.updateEntry, {
        profileId,
        entryId,
        ...shake,
        day: '2026-12-10',
      }),
    ).toBe('Updated. Total for 2026-12-10: 500 kJ, 24 g protein.')

    const after = await t.query(internal.coachData.context, {
      ...scope,
      now: Date.now(),
    })
    expect(after?.today.entries).toEqual([])
    expect(after?.yesterday.entries.map((entry) => entry.id)).toEqual([entryId])
  })

  it("cannot touch another person's entry", async () => {
    const t = convexTest(schema, modules)
    const mine = await t.withIdentity(barry).mutation(api.profiles.ensure, {})
    const theirs = await t.withIdentity(dad).mutation(api.profiles.ensure, {})
    await t.mutation(internal.coachData.logFood, {
      profileId: theirs,
      day: at.day,
      ...shake,
    })
    const state = await t.query(internal.coachData.context, {
      now: Date.now(),
      profileId: theirs,
      day: at.day,
    })
    const entryId = state?.today.entries[0]?.id ?? ''

    expect(
      await t.mutation(internal.coachData.deleteEntry, {
        profileId: mine,
        entryId,
      }),
    ).toContain('No food entry')
    expect(
      await t.mutation(internal.coachData.deleteEntry, {
        profileId: mine,
        entryId: 'not-an-id',
      }),
    ).toContain('No food entry')
  })

  it('logs and deletes workouts per person', async () => {
    const t = convexTest(schema, modules)
    const mine = await t.withIdentity(barry).mutation(api.profiles.ensure, {})
    const theirs = await t.withIdentity(dad).mutation(api.profiles.ensure, {})
    const scope = { profileId: mine, day: at.day }
    expect(
      await t.mutation(internal.coachData.logWorkout, {
        ...scope,
        description: 'Run, 5 km',
        minutes: 30,
        energyKj: 1650,
      }),
    ).toBe('Workout logged.')
    const state = await t.query(internal.coachData.context, {
      ...scope,
      now: Date.now(),
    })
    const workoutId = state?.today.workouts[0]?.id ?? ''
    expect(state?.today.workouts[0]).toMatchObject({
      description: 'Run, 5 km',
      minutes: 30,
    })

    expect(
      await t.mutation(internal.coachData.deleteWorkout, {
        profileId: theirs,
        workoutId,
      }),
    ).toContain('No workout')
    expect(
      await t.mutation(internal.coachData.deleteWorkout, {
        profileId: mine,
        workoutId,
      }),
    ).toBe('Workout deleted.')
  })

  it('summarises the days before yesterday', async () => {
    const t = convexTest(schema, modules)
    const profileId = await t
      .withIdentity(barry)
      .mutation(api.profiles.ensure, {})
    await t.mutation(internal.coachData.logFood, {
      profileId,
      ...shake,
      day: '2026-12-08',
    })
    await t.mutation(internal.coachData.logWorkout, {
      profileId,
      day: '2026-12-08',
      description: 'Walk',
      minutes: 40,
      energyKj: 600,
    })
    const state = await t.query(internal.coachData.context, {
      now: Date.now(),
      profileId,
      day: at.day,
    })
    expect(state?.week.map((past) => past.day)).toEqual([
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
    ])
    expect(state?.week[4]).toMatchObject({
      day: '2026-12-08',
      energyKj: 500,
      proteinG: 24,
      minutes: 40,
    })
    expect(state?.week[4]?.log.entries).toHaveLength(1)
    expect(state?.week[4]?.log.workouts).toHaveLength(1)
  })

  it('saves, updates and removes events per person', async () => {
    const t = convexTest(schema, modules)
    const profileId = await t
      .withIdentity(barry)
      .mutation(api.profiles.ensure, {})
    const race = {
      profileId,
      today: at.day,
      day: '2027-03-14',
      title: 'City Marathon',
      details: '42.2 km',
    }

    expect(await t.mutation(internal.coachData.addEvent, race)).toContain(
      'Event saved for 2027-03-14',
    )
    expect(
      await t.mutation(internal.coachData.addEvent, {
        ...race,
        title: 'city marathon',
        details: '42.2 km, under 4 hours',
      }),
    ).toContain('Already saved')

    const mine = await t
      .withIdentity(barry)
      .query(api.events.upcoming, { today: at.day })
    expect(mine).toMatchObject([
      { day: '2027-03-14', details: '42.2 km, under 4 hours' },
    ])
    const state = await t.query(internal.coachData.context, {
      now: Date.now(),
      profileId,
      day: at.day,
    })
    expect(state?.events).toHaveLength(1)

    const eventId = mine[0]?._id
    if (eventId === undefined) {
      throw new Error('No event')
    }
    await expect(
      t.withIdentity(dad).mutation(api.events.remove, { eventId }),
    ).rejects.toThrow('not one of your events')
    expect(
      await t.mutation(internal.coachData.removeEvent, {
        profileId,
        eventId,
      }),
    ).toBe('Event removed.')
    expect(
      await t.withIdentity(barry).query(api.events.upcoming, { today: at.day }),
    ).toEqual([])
  })

  it('stops saving events at the limit', async () => {
    const t = convexTest(schema, modules)
    const profileId = await t
      .withIdentity(barry)
      .mutation(api.profiles.ensure, {})
    for (let index = 0; index < 12; index++) {
      await t.mutation(internal.coachData.addEvent, {
        profileId,
        today: at.day,
        day: '2027-03-14',
        title: `Race ${index}`,
        details: '',
      })
    }
    expect(
      await t.mutation(internal.coachData.addEvent, {
        profileId,
        today: at.day,
        day: '2027-03-15',
        title: 'One more',
        details: '',
      }),
    ).toContain('Not saved')
  })

  it('remembers and forgets facts per person', async () => {
    const t = convexTest(schema, modules)
    const mine = await t.withIdentity(barry).mutation(api.profiles.ensure, {})
    const theirs = await t.withIdentity(dad).mutation(api.profiles.ensure, {})
    await t.mutation(internal.coachData.remember, {
      profileId: mine,
      text: 'Allergic to peanuts',
    })

    const scope = { profileId: mine, day: at.day }
    const state = await t.query(internal.coachData.context, {
      ...scope,
      now: Date.now(),
    })
    expect(state?.memories.map((memory) => memory.text)).toEqual([
      'Allergic to peanuts',
    ])
    const memoryId = state?.memories[0]?.id ?? ''

    expect(
      await t.mutation(internal.coachData.forget, {
        profileId: theirs,
        memoryId,
      }),
    ).toContain('No memory')
    expect(
      await t.mutation(internal.coachData.forget, {
        profileId: mine,
        memoryId,
      }),
    ).toBe('Forgotten.')
    expect(
      (
        await t.query(internal.coachData.context, {
          ...scope,
          now: Date.now(),
        })
      )?.memories,
    ).toEqual([])
  })

  it('merges a new memory over the ones it covers', async () => {
    const t = convexTest(schema, modules)
    const mine = await t.withIdentity(barry).mutation(api.profiles.ensure, {})
    const theirs = await t.withIdentity(dad).mutation(api.profiles.ensure, {})
    await t.mutation(internal.coachData.remember, {
      profileId: mine,
      text: 'Gluten free',
    })
    await t.mutation(internal.coachData.remember, {
      profileId: theirs,
      text: 'Vegetarian',
    })
    const scope = { profileId: mine, day: at.day, now: Date.now() }
    const before = await t.query(internal.coachData.context, scope)
    const glutenId = before?.memories[0]?.id ?? ''
    const theirScope = { profileId: theirs, day: at.day, now: Date.now() }
    const theirId =
      (await t.query(internal.coachData.context, theirScope))?.memories[0]
        ?.id ?? ''

    expect(
      await t.mutation(internal.coachData.remember, {
        profileId: mine,
        text: 'Gluten free for years. Do not warn about gluten.',
        replaces: [glutenId, theirId],
      }),
    ).toBe(
      `Remembered, in place of 1 older memory. No memory with id ${theirId}.`,
    )
    expect(
      (await t.query(internal.coachData.context, scope))?.memories.map(
        (memory) => memory.text,
      ),
    ).toEqual(['Gluten free for years. Do not warn about gluten.'])
    // Someone else's memory is never touched.
    expect(
      (await t.query(internal.coachData.context, theirScope))?.memories.map(
        (memory) => memory.text,
      ),
    ).toEqual(['Vegetarian'])
  })

  it('gives the model finished messages only, oldest first', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.messages.send, { text: 'Two eggs', ...at })
    const profileId = await asBarry.mutation(api.profiles.ensure, {})

    const state = await t.query(internal.coachData.context, {
      now: Date.now(),
      profileId,
      day: at.day,
    })
    expect(state?.history).toEqual([
      {
        role: 'user',
        text: 'Two eggs',
        day: at.day,
        imageId: null,
        scan: null,
        unanswered: true,
      },
    ])
  })
})

describe('what a reply logged', () => {
  it('comes back with the reply, as the log has it now', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.messages.send, { text: 'Two eggs', ...at })
    const { profileId, replyId } = await t.run(async (ctx) => {
      const reply = await ctx.db
        .query('messages')
        .filter((q) => q.eq(q.field('role'), 'assistant'))
        .first()
      if (reply === null) {
        throw new Error('No reply')
      }
      return { profileId: reply.profileId, replyId: reply._id }
    })
    const food = {
      profileId,
      replyId,
      day: at.day,
      energyKj: 700,
      proteinG: 12,
      source: 'estimate' as const,
    }
    await t.mutation(internal.coachData.logFood, {
      ...food,
      description: 'Boiled egg, 2 eggs',
    })
    await t.mutation(internal.coachData.logFood, {
      ...food,
      description: 'Toast, 1 slice',
      fibreG: 2,
      satFatG: 0.5,
    })

    const logged = async () =>
      (await asBarry.query(api.messages.list, {})).map((m) => m.logged)
    const [mine, reply] = await logged()
    expect(mine).toBeNull()
    expect(reply?.entries.map((entry) => entry.description)).toEqual([
      'Boiled egg, 2 eggs',
      'Toast, 1 slice',
    ])
    expect(reply?.removed).toBe(0)
    // The finer figures come along, and food logged without them says so.
    expect(
      reply?.entries.map(({ fibreG, satFatG }) => ({ fibreG, satFatG })),
    ).toEqual([
      { fibreG: null, satFatG: null },
      { fibreG: 2, satFatG: 0.5 },
    ])

    const toast = reply?.entries[1]
    if (toast === undefined) {
      throw new Error('No toast')
    }
    await asBarry.mutation(api.log.removeEntry, { entryId: toast._id })
    const after = (await logged())[1]
    expect(after?.entries.map((entry) => entry.description)).toEqual([
      'Boiled egg, 2 eggs',
    ])
    expect(after?.removed).toBe(1)
  })
})

// Days counted back from the server's date.
function dayBefore(days: number) {
  return new Date(TEST_NOW.getTime() - days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10)
}

function pageOf(cursor: string | null, numItems = 30) {
  return {
    rich: true,
    paginationOpts: { numItems, cursor },
  }
}

async function seed(t: ReturnType<typeof convexTest>, count: number) {
  const profileId = await t
    .withIdentity(barry)
    .mutation(api.profiles.ensure, {})
  await t.run(async (ctx) => {
    for (let index = 0; index < count; index++) {
      await ctx.db.insert('messages', {
        profileId,
        day: dayBefore(Math.floor((count - index) / 10)),
        role: index % 2 === 0 ? 'user' : 'assistant',
        text: `Message ${index}`,
        status: 'done',
      })
    }
  })
  return profileId
}

describe('messages.page', () => {
  it('gives an empty chat as one finished page', async () => {
    const t = convexTest(schema, modules)
    await t.withIdentity(barry).mutation(api.profiles.ensure, {})
    const first = await t
      .withIdentity(barry)
      .query(api.messages.page, pageOf(null))
    expect(first.page).toEqual([])
    expect(first.isDone).toBe(true)
  })

  it('reads back to the first message, newest first', async () => {
    const t = convexTest(schema, modules)
    await seed(t, 45)
    const asBarry = t.withIdentity(barry)
    const first = await asBarry.query(api.messages.page, pageOf(null))
    expect(first.page).toHaveLength(30)
    expect(first.page[0]?.text).toBe('Message 44')
    expect(first.isDone).toBe(false)
    const second = await asBarry.query(
      api.messages.page,
      pageOf(first.continueCursor),
    )
    expect(second.page.map((message) => message.text).at(-1)).toBe('Message 0')
    expect(second.page).toHaveLength(15)
    expect(second.isDone).toBe(true)
  })

  it('ends cleanly when the chat is an exact number of pages', async () => {
    const t = convexTest(schema, modules)
    await seed(t, 60)
    const asBarry = t.withIdentity(barry)
    const first = await asBarry.query(api.messages.page, pageOf(null))
    const second = await asBarry.query(
      api.messages.page,
      pageOf(first.continueCursor),
    )
    expect(second.page).toHaveLength(30)
    expect(second.page.at(-1)?.text).toBe('Message 0')
    // The client asks once more when the last page was full. That page
    // is empty and finished.
    const third = await asBarry.query(
      api.messages.page,
      pageOf(second.continueCursor),
    )
    expect(third.page).toEqual([])
    expect(third.isDone).toBe(true)
  })

  it('keeps each person to their own chat', async () => {
    const t = convexTest(schema, modules)
    await seed(t, 5)
    await t.withIdentity(dad).mutation(api.profiles.ensure, {})
    const theirs = await t
      .withIdentity(dad)
      .query(api.messages.page, pageOf(null))
    expect(theirs.page).toEqual([])
    expect(theirs.isDone).toBe(true)
  })

  it('gives a signed-out caller an empty, finished page', async () => {
    const t = convexTest(schema, modules)
    const none = await t.query(api.messages.page, pageOf(null))
    expect(none).toEqual({ page: [], isDone: true, continueCursor: '' })
  })

  it('shows a reply still being written on the first page', async () => {
    const t = convexTest(schema, modules)
    await seed(t, 40)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.messages.send, {
      text: 'Two eggs',
      day: TEST_NOW.toISOString().slice(0, 10),
      localTime: '10:00',
    })
    const first = await asBarry.query(api.messages.page, pageOf(null))
    expect(
      first.page.slice(0, 2).map((message) => [message.role, message.status]),
    ).toEqual([
      ['assistant', 'pending'],
      ['user', 'done'],
    ])
  })

  it('counts an entry deleted since as removed, as the list does', async () => {
    const t = convexTest(schema, modules)
    const profileId = await seed(t, 2)
    const day = dayBefore(0)
    await t.run(async (ctx) => {
      const kept = await ctx.db.insert('entries', {
        profileId,
        day,
        description: 'Toast',
        energyKj: 400,
        proteinG: 4,
        source: 'estimate',
      })
      const gone = await ctx.db.insert('entries', {
        profileId,
        day,
        description: 'Egg',
        energyKj: 300,
        proteinG: 6,
        source: 'estimate',
      })
      await ctx.db.insert('messages', {
        profileId,
        day,
        role: 'assistant',
        text: 'Logged toast and an egg.',
        status: 'done',
        logged: [kept, gone],
      })
      await ctx.db.delete(gone)
    })
    const asBarry = t.withIdentity(barry)
    const first = await asBarry.query(api.messages.page, pageOf(null))
    const list = await asBarry.query(api.messages.list, { rich: true })
    expect(first.page[0]?.logged).toEqual({
      entries: [expect.objectContaining({ description: 'Toast' })],
      removed: 1,
    })
    // Both queries give a message the same shape.
    expect(first.page[0]).toEqual(list.at(-1))
  })
})

describe('messages.recent', () => {
  it('gives the newest messages, oldest first, and nothing of anyone else', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.messages.send, { text: 'Two eggs', ...at })
    expect(
      (await asBarry.query(api.messages.recent, {})).map((m) => [
        m.role,
        m.status,
      ]),
    ).toEqual([
      ['user', 'done'],
      ['assistant', 'pending'],
    ])
    expect(await t.withIdentity(dad).query(api.messages.recent, {})).toEqual([])
  })
})

async function said(
  t: ReturnType<typeof convexTest>,
  who: typeof barry,
  texts: string[],
) {
  const profileId = await t.withIdentity(who).mutation(api.profiles.ensure, {})
  await t.run(async (ctx) => {
    for (const text of texts) {
      await ctx.db.insert('messages', {
        profileId,
        day: at.day,
        role: 'assistant',
        text,
        status: 'done',
      })
    }
  })
  return profileId
}

describe('messages.search', () => {
  it('is part of Plus and the trial, not the free plan', async () => {
    const t = convexTest(schema, modules)
    const profileId = await said(t, barry, ['Try oats with **Greek** yoghurt.'])
    const asBarry = t.withIdentity(barry)
    // A new profile is on its trial.
    const trial = await asBarry.query(api.messages.search, { words: 'oats' })
    expect(trial.allowed).toBe(true)
    expect(trial.results.map((result) => result.text)).toEqual([
      'Try oats with Greek yoghurt.',
    ])

    await t.mutation(internal.access.set, { profileId, trialEndsAt: 0 })
    expect(await asBarry.query(api.messages.search, { words: 'oats' })).toEqual(
      { allowed: false, results: [] },
    )

    await t.mutation(internal.access.set, {
      profileId,
      plusUntil: Date.now() + 1000,
    })
    const plus = await asBarry.query(api.messages.search, { words: 'oats' })
    expect(plus.results).toHaveLength(1)
  })

  it('finds only the caller’s own messages and drops reactions', async () => {
    const t = convexTest(schema, modules)
    await said(t, barry, ['Oats are a good start.', '👍'])
    await said(t, dad, ['Oats again for me.'])
    const mine = await t
      .withIdentity(barry)
      .query(api.messages.search, { words: 'oats' })
    expect(mine.results.map((result) => result.text)).toEqual([
      'Oats are a good start.',
    ])
    const reactions = await t
      .withIdentity(barry)
      .query(api.messages.search, { words: '👍' })
    expect(reactions.results).toEqual([])
  })

  it('gives nothing for blank words or a signed-out caller', async () => {
    const t = convexTest(schema, modules)
    await said(t, barry, ['Oats'])
    expect(
      await t.withIdentity(barry).query(api.messages.search, { words: '  ' }),
    ).toEqual({ allowed: true, results: [] })
    expect(await t.query(api.messages.search, { words: 'oats' })).toEqual({
      allowed: false,
      results: [],
    })
  })
})
