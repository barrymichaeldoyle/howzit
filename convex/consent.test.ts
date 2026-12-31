import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import { AI_CONSENT_NEEDED } from './lib/consent'
import schema from './schema'
import { modules, TEST_NOW } from './test.setup'

const barry = { tokenIdentifier: 'https://clerk.test|barry' }
const message = { text: 'Two eggs', day: '2026-12-11', localTime: '08:15' }

// Sending schedules the coach, which would call the model. Fake timers keep
// it queued.
beforeEach(() => {
  vi.useFakeTimers({ now: TEST_NOW })
})
afterEach(() => {
  vi.useRealTimers()
})

function setup() {
  const t = convexTest(schema, modules)
  return { t, asBarry: t.withIdentity(barry) }
}

describe('permission to send data to the model', () => {
  it('sends nothing until an app that asks has a yes', async () => {
    const { t, asBarry } = setup()
    const profileId = await asBarry.mutation(api.profiles.ensure, {
      asksAiConsent: true,
    })
    await expect(asBarry.mutation(api.messages.send, message)).rejects.toThrow(
      AI_CONSENT_NEEDED,
    )
    // The watch and AI assistants go through the same check.
    await expect(
      t.mutation(internal.glance.say, { profileId, ...message }),
    ).rejects.toThrow(AI_CONSENT_NEEDED)
    await expect(
      t.mutation(internal.assistant.send, { profileId, ...message }),
    ).rejects.toThrow(AI_CONSENT_NEEDED)
    expect(await asBarry.query(api.messages.list, {})).toEqual([])

    await asBarry.mutation(api.profiles.answerAiConsent, { answer: 'agreed' })
    await asBarry.mutation(api.messages.send, message)
    expect(await asBarry.query(api.messages.list, {})).toHaveLength(2)
  })

  it('keeps an answer through later launches', async () => {
    const { asBarry } = setup()
    await asBarry.mutation(api.profiles.answerAiConsent, { answer: 'declined' })
    await asBarry.mutation(api.profiles.ensure, { asksAiConsent: true })
    const profile = await asBarry.query(api.profiles.me)
    expect(profile?.aiConsent?.answer).toBe('declined')
  })

  it('leaves apps from before the question working', async () => {
    const { asBarry } = setup()
    await asBarry.mutation(api.profiles.ensure, {})
    await asBarry.mutation(api.messages.send, message)
    expect(await asBarry.query(api.messages.list, {})).toHaveLength(2)
  })

  it('does not answer a waiting message once permission is withdrawn', async () => {
    const { t, asBarry } = setup()
    await asBarry.mutation(api.profiles.answerAiConsent, { answer: 'agreed' })
    await asBarry.mutation(api.messages.send, message)
    await asBarry.mutation(api.messages.send, { ...message, text: 'And toast' })
    await asBarry.mutation(api.profiles.answerAiConsent, { answer: 'declined' })
    const pending = (await asBarry.query(api.messages.list, {})).find(
      (one) => one.status === 'pending',
    )
    if (pending === undefined) {
      throw new Error('No reply was started')
    }
    await t.mutation(internal.coachData.finish, {
      replyId: pending._id,
      text: 'Logged.',
      status: 'done',
      model: 'test',
      inputTokens: 1,
      outputTokens: 1,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      localTime: '08:16',
    })
    const after = await asBarry.query(api.messages.list, {})
    expect(after.some((one) => one.status === 'pending')).toBe(false)
  })
})
