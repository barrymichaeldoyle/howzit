import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { ALSO_ASKED, QUICK_MODEL } from './lib/coach'
import { noUsage } from './lib/cost'
import type { ChatReply, ChatRequest, ToolCall } from './lib/llm'
import schema from './schema'
import { modules, TEST_NOW } from './test.setup'

// The whole reply action with the model faked, so the order of requests,
// tool results and saves is tested without paying for a reply.
const chat = vi.hoisted(() =>
  vi.fn<(request: ChatRequest) => Promise<ChatReply>>(),
)
vi.mock('./providers', () => ({
  chat,
  apiErrorText: () => null,
  checkModel: () => undefined,
}))

const barry = { tokenIdentifier: 'https://clerk.test|barry' }
const at = { day: '2026-12-11', localTime: '07:40' }

function reply(text: string, calls: ToolCall[] = []): ChatReply {
  return {
    model: QUICK_MODEL,
    stop: calls.length > 0 ? 'tools' : 'done',
    reason: calls.length > 0 ? 'tool_use' : 'end_turn',
    text,
    calls,
    turn: { role: 'assistant', text, calls },
    usage: { ...noUsage(), inputTokens: 100, outputTokens: 20 },
  }
}

const cappuccino: ToolCall = {
  id: 'call-1',
  name: 'log_food',
  input: {
    day: at.day,
    description: 'Cappuccino with low fat milk',
    energy: 95,
    energy_unit: 'kcal',
    protein_g: 6,
    sat_fat_g: 1,
    fibre_g: 0,
    source: 'estimate',
  },
}

async function send(text: string) {
  const t = convexTest(schema, modules)
  const asBarry = t.withIdentity(barry)
  await asBarry.mutation(api.messages.send, { text, ...at })
  const ids = await t.run(async (ctx) => {
    const profile = await ctx.db.query('profiles').first()
    const pending = await ctx.db
      .query('messages')
      .filter((q) => q.eq(q.field('status'), 'pending'))
      .first()
    if (profile === null || pending === null) {
      throw new Error('Nothing to reply to')
    }
    return { profileId: profile._id, replyId: pending._id }
  })
  await t.action(internal.coach.reply, { ...ids, ...at })
  return { t, ...ids }
}

async function stored(t: ReturnType<typeof convexTest>, id: Id<'messages'>) {
  return await t.run(async (ctx) => await ctx.db.get(id))
}

/** The text parts of the last user turn a request sent. */
function lastUserText(request: ChatRequest | undefined): string[] {
  const last = request?.turns.at(-1)
  if (last?.role !== 'user') {
    return []
  }
  return last.parts.flatMap((part) => (part.type === 'text' ? [part.text] : []))
}

beforeEach(() => {
  vi.useFakeTimers({ now: TEST_NOW })
  chat.mockReset()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('coach.reply', () => {
  it('reminds the model of a question asked beside a log', async () => {
    chat
      .mockResolvedValueOnce(reply('', [cappuccino]))
      .mockResolvedValueOnce(
        reply('You got about 6 h 40 min. Cappuccino logged, about 95 kcal.'),
      )
    const { t, replyId } = await send(
      'Morning, how did I sleep?\n\nAlso I’m having a low fat milk cappuccino now',
    )

    expect(chat).toHaveBeenCalledTimes(2)
    const second = chat.mock.calls[1]?.[0]
    const results = second?.turns.at(-1)
    expect(results?.role === 'user' && results.parts[0]?.type).toBe(
      'tool_result',
    )
    expect(lastUserText(second)).toEqual([ALSO_ASKED])

    const saved = await stored(t, replyId)
    expect(saved?.status).toBe('done')
    expect(saved?.text).toContain('6 h 40 min')
    expect(saved?.logged).toHaveLength(1)
  })

  it('adds nothing to a plain log', async () => {
    chat
      .mockResolvedValueOnce(reply('', [cappuccino]))
      .mockResolvedValueOnce(reply('Cappuccino logged, about 95 kcal.'))
    await send('I’m having a low fat milk cappuccino')

    const second = chat.mock.calls[1]?.[0]
    expect(lastUserText(second)).toEqual([])
  })

  it('reports an error to the person when the model fails', async () => {
    chat.mockRejectedValue(new Error('overloaded'))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { t, replyId } = await send('Two eggs')

    const saved = await stored(t, replyId)
    expect(saved?.status).toBe('error')
    expect(saved?.text).toBe('I could not reply just now. Please try again.')
  })
})
