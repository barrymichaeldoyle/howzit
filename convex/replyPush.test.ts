import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import schema from './schema'
import { modules, TEST_NOW } from './test.setup'

const barry = { tokenIdentifier: 'https://clerk.test|barry' }
const at = { day: '2026-12-11', localTime: '08:15' }
const usage = {
  inputTokens: 10,
  outputTokens: 5,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  model: 'claude-haiku-5-5',
  localTime: '08:16',
}

// Fake timers keep the coach action and the push queued, so nothing
// reaches Claude or Expo.
beforeEach(() => {
  vi.useFakeTimers({ now: TEST_NOW })
})
afterEach(() => {
  vi.useRealTimers()
})

async function setUp() {
  const t = convexTest(schema, modules)
  const asBarry = t.withIdentity(barry)
  await asBarry.mutation(api.profiles.ensure, {})
  await asBarry.mutation(api.push.register, {
    token: 'ExponentPushToken[abc]',
    utcOffsetMinutes: 120,
    replies: true,
  })
  await asBarry.mutation(api.messages.send, { text: 'Two eggs', ...at })
  const reply = await t.run((ctx) =>
    ctx.db
      .query('messages')
      .filter((q) => q.eq(q.field('status'), 'pending'))
      .first(),
  )
  if (reply === null) {
    throw new Error('No pending reply')
  }
  const pushes = () =>
    t.run(async (ctx) =>
      (await ctx.db.system.query('_scheduled_functions').collect()).filter(
        (job) => job.name.startsWith('push'),
      ),
    )
  return { t, reply, pushes }
}

describe('coach reply push', () => {
  it('tells the phone when the reply is done, without its words', async () => {
    const { t, reply, pushes } = await setUp()
    await t.mutation(internal.coachData.finish, {
      replyId: reply._id,
      status: 'done',
      text: 'Logged two eggs, 600 kJ.',
      ...usage,
    })
    const sent = await pushes()
    expect(sent).toHaveLength(1)
    expect(sent[0]?.args[0]).toEqual({
      token: 'ExponentPushToken[abc]',
      replyId: reply._id,
    })
    const body = () => t.query(internal.push.replyBody, { replyId: reply._id })
    expect(await body()).toBe('The coach has replied.')

    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.setReplyPreview, { show: true })
    expect(await body()).toBe('Logged two eggs, 600 kJ.')
    await asBarry.mutation(api.profiles.setReplyPreview, { show: false })
    expect(await body()).toBe('The coach has replied.')
  })

  it('sends nothing for a reply that has been deleted', async () => {
    const { t, reply } = await setUp()
    await t.run((ctx) => ctx.db.delete(reply._id))
    expect(
      await t.query(internal.push.replyBody, { replyId: reply._id }),
    ).toBeNull()
  })

  it('skips app versions that would show it over the chat', async () => {
    const { t, reply, pushes } = await setUp()
    await t.withIdentity(barry).mutation(api.push.register, {
      token: 'ExponentPushToken[abc]',
      utcOffsetMinutes: 120,
    })
    await t.mutation(internal.coachData.finish, {
      replyId: reply._id,
      status: 'done',
      text: 'Logged.',
      ...usage,
    })
    expect(await pushes()).toHaveLength(0)
  })

  it('stays quiet when the reply failed', async () => {
    const { t, reply, pushes } = await setUp()
    await t.mutation(internal.coachData.finish, {
      replyId: reply._id,
      status: 'error',
      text: '',
      ...usage,
    })
    expect(await pushes()).toHaveLength(0)
  })
})
