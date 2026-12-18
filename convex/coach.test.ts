import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import {
  ALSO_ASKED,
  FULL_MODEL,
  HAND_OVER,
  QUICK_MODEL,
  UNSAVED_CLAIM,
} from './lib/coach'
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

async function send(text: string, { free = false } = {}) {
  const t = convexTest(schema, modules)
  const asBarry = t.withIdentity(barry)
  await asBarry.mutation(api.messages.send, { text, ...at })
  if (free) {
    // A trial that ended a day ago.
    await t.run(async (ctx) => {
      const profile = await ctx.db.query('profiles').first()
      if (profile !== null) {
        await ctx.db.patch(profile._id, {
          trialEndsAt: Date.now() - 24 * 60 * 60 * 1000,
        })
      }
    })
  }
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

function handOver(about: string): ToolCall {
  return { id: 'call-hand', name: HAND_OVER, input: { about } }
}

async function entries(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => await ctx.db.query('entries').collect())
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

  it('hands a message over before logging anything from it', async () => {
    // The quick model logs and hands over in one go. The full model starts
    // again, so the quick model's log must not be saved as well.
    chat
      .mockResolvedValueOnce(reply('', [cappuccino, handOver('other')]))
      .mockResolvedValueOnce({ ...reply('', [cappuccino]), model: FULL_MODEL })
      .mockResolvedValueOnce({
        ...reply('Cappuccino logged. Have it with lunch rather than after.'),
        model: FULL_MODEL,
      })
    const { t, replyId } = await send(
      'Having a cappuccino, when should I have my next one?',
    )

    expect(chat.mock.calls.map(([request]) => request.model)).toEqual([
      QUICK_MODEL,
      FULL_MODEL,
      FULL_MODEL,
    ])
    expect(await entries(t)).toHaveLength(1)
    expect((await stored(t, replyId))?.model).toBe(FULL_MODEL)
  })

  it('sends back a reply that says Logged when nothing was saved', async () => {
    chat
      .mockResolvedValueOnce(reply('Logged a cappuccino, about 95 kcal.'))
      .mockResolvedValueOnce(reply('', [cappuccino]))
      .mockResolvedValueOnce(reply('Logged a cappuccino, about 95 kcal.'))
    const { t, replyId } = await send('Having a low fat cappuccino')

    // The loop keeps adding to one list of turns, so the last request
    // holds the whole exchange: the claim, the note, then the real save.
    const notes = (chat.mock.calls[2]?.[0].turns ?? []).flatMap((turn) =>
      turn.role === 'user'
        ? turn.parts.flatMap((part) =>
            part.type === 'text' ? [part.text] : [],
          )
        : [],
    )
    expect(notes).toContain(UNSAVED_CLAIM)
    expect(await entries(t)).toHaveLength(1)
    expect((await stored(t, replyId))?.logged).toHaveLength(1)
  })

  it('holds back a training plan on the free plan', async () => {
    chat.mockResolvedValueOnce(reply('', [handOver('training_plan')]))
    const { t, replyId } = await send('Write me a 12 week marathon plan', {
      free: true,
    })

    expect(chat).toHaveBeenCalledTimes(1)
    const saved = await stored(t, replyId)
    expect(saved?.heldBack).toBe(true)
    expect(saved?.text).toContain('Training plans are part of Plus.')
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
