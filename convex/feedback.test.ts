import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from './_generated/api'
import schema from './schema'
import { modules } from './test.setup'

const barry = { tokenIdentifier: 'https://clerk.test|barry' }

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-15T10:00:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('feedback.send', () => {
  it('stores it and emails it with the reply address', async () => {
    vi.stubEnv('RESEND_API_KEY', 're_test')
    vi.stubEnv('GAP_DIGEST_TO', 'team@example.com')
    vi.stubEnv('GAP_DIGEST_FROM', 'Howzit <howzit@example.com>')
    const sent: unknown[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        sent.push(JSON.parse(String(init.body)))
        return new Response('{}', { status: 200 })
      }),
    )
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.ensure, {})
    await asBarry.mutation(api.feedback.send, {
      kind: 'idea',
      text: '  Track water please  ',
      replyTo: 'barry@example.com',
    })
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(sent).toMatchObject([
      {
        to: ['team@example.com'],
        reply_to: 'barry@example.com',
        subject: 'Howzit idea: Track water please',
      },
    ])
    const rows = await t.run(async (ctx) => ctx.db.query('feedback').collect())
    expect(rows).toMatchObject([{ text: 'Track water please' }])
    expect(rows[0]?.sentAt).toBeTypeOf('number')
  })

  it('keeps it unsent where mail is not set up', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.ensure, {})
    await asBarry.mutation(api.feedback.send, { kind: 'other', text: 'Hi' })
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    const rows = await t.run(async (ctx) => ctx.db.query('feedback').collect())
    expect(rows[0]?.sentAt).toBe(undefined)
  })

  it('refuses an empty message, a bad address and a flood', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.ensure, {})
    await expect(
      asBarry.mutation(api.feedback.send, { kind: 'idea', text: ' ' }),
    ).rejects.toThrow(/few words/)
    await expect(
      asBarry.mutation(api.feedback.send, {
        kind: 'idea',
        text: 'Hi',
        replyTo: 'not an email',
      }),
    ).rejects.toThrow(/email/)
    for (let i = 0; i < 10; i++) {
      await asBarry.mutation(api.feedback.send, { kind: 'idea', text: `${i}` })
    }
    await expect(
      asBarry.mutation(api.feedback.send, { kind: 'idea', text: 'more' }),
    ).rejects.toThrow(/tomorrow/)
  })
})
