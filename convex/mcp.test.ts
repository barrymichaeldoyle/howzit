import { convexTest } from 'convex-test'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from './_generated/api'
import schema from './schema'
import { modules } from './test.setup'

// TEST_NOW is 2026-12-11 10:00 UTC.
const ISSUER = 'https://clerk.test'
const barry = { tokenIdentifier: `${ISSUER}|user_barry`, subject: 'user_barry' }

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

type T = ReturnType<typeof convexTest>

async function signUp(t: T) {
  const asBarry = t.withIdentity(barry)
  await asBarry.mutation(api.profiles.ensure, {})
  return asBarry
}

async function tokenFor(t: T) {
  const asBarry = await signUp(t)
  const { token } = await asBarry.action(api.accessTokens.create, {
    name: 'Grok',
  })
  return { asBarry, token }
}

let nextId = 1

async function rpc(
  t: T,
  token: string | null,
  method: string,
  params?: unknown,
) {
  const response = await t.fetch('/mcp', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token === null ? {} : { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method, params }),
  })
  return {
    status: response.status,
    response,
    body: (await response.json()) as { result?: unknown },
  }
}

/** A tool's text, or its error. */
async function call(
  t: T,
  token: string,
  name: string,
  args: Record<string, unknown> = {},
) {
  const { body } = await rpc(t, token, 'tools/call', { name, arguments: args })
  const result = body.result as {
    content: { text: string }[]
    isError?: boolean
  }
  const text = result.content[0]?.text ?? ''
  return result.isError === true ? { error: text } : { text }
}

const TOAST = {
  description: 'Toast with peanut butter',
  energy: 300,
  energy_unit: 'kcal',
  protein_g: 10,
  sat_fat_g: 3,
  fibre_g: 4,
  source: 'estimate',
}

describe('MCP endpoint', () => {
  it('refuses a request with no token, pointing at OAuth discovery', async () => {
    const t = convexTest(schema, modules)
    const { status, response } = await rpc(t, null, 'tools/list')
    expect(status).toBe(401)
    expect(response.headers.get('WWW-Authenticate')).toMatch(
      /^Bearer resource_metadata=".*\/\.well-known\/oauth-protected-resource\/mcp"$/,
    )
  })

  it('refuses a token it does not know', async () => {
    const t = convexTest(schema, modules)
    const { status } = await rpc(t, 'howzit_pat_made_up', 'tools/list')
    expect(status).toBe(401)
  })

  it('lists the coach tools an assistant may use, in its own words', async () => {
    const t = convexTest(schema, modules)
    const { token } = await tokenFor(t)
    const { body } = await rpc(t, token, 'tools/list')
    const tools = (body.result as { tools: { name: string }[] }).tools
    const names = tools.map((tool) => tool.name)
    expect(names).toEqual(
      expect.arrayContaining([
        'get_context',
        'tell_coach',
        'log_food',
        'add_plan',
        'remove_plan',
      ]),
    )
    expect(names).not.toContain('report_gap')
    expect(names).not.toContain('set_life_stage')
    expect(JSON.stringify(tools)).not.toContain('<context>')
  })

  it('uses the offset the app sent at launch, with no push token', async () => {
    const t = convexTest(schema, modules)
    const { asBarry, token } = await tokenFor(t)
    await asBarry.mutation(api.profiles.ensure, {
      utcOffsetMinutes: 14 * 60,
    })

    const tooLate = await call(t, token, 'log_food', {
      ...TOAST,
      day: '2026-12-13',
    })
    expect(tooLate.error).toMatch(/after today, 2026-12-12/)
  })

  it('logs food on the person’s own day and reads it back', async () => {
    const t = convexTest(schema, modules)
    const { asBarry, token } = await tokenFor(t)
    // UTC+14, where it is already 12 December.
    await asBarry.mutation(api.push.register, {
      token: 'ExponentPushToken[phone]',
      utcOffsetMinutes: 14 * 60,
    })

    const tooLate = await call(t, token, 'log_food', {
      ...TOAST,
      day: '2026-12-13',
    })
    expect(tooLate.error).toMatch(/after today, 2026-12-12/)

    const logged = await call(t, token, 'log_food', {
      ...TOAST,
      day: '2026-12-12',
    })
    expect(logged.text).toMatch(/^Logged/)

    const day = await asBarry.query(api.days.get, { day: '2026-12-12' })
    expect(day?.entries.map((entry) => entry.description)).toEqual([
      'Toast with peanut butter',
    ])

    const context = await call(t, token, 'get_context')
    expect(context.text).toContain('Local date and time: 2026-12-12 00:00')
    expect(context.text).toContain('Toast with peanut butter')
  })

  it('plans ahead and removes a plan by the id get_context gives', async () => {
    const t = convexTest(schema, modules)
    const { asBarry, token } = await tokenFor(t)
    const added = await call(t, token, 'add_plan', {
      day: '2026-12-13',
      kind: 'workout',
      title: 'Run, 5 km easy',
      details: '',
      minutes: 30,
      energy: 1200,
      energy_unit: 'kJ',
      protein_g: 0,
    })
    const id = added.text?.match(/id (\S+)\.$/)?.[1]
    expect(id).toBeDefined()
    const context = await call(t, token, 'get_context')
    expect(context.text).toContain(`[${id}]`)

    const removed = await call(t, token, 'remove_plan', { plan_id: id })
    expect(removed.text).toBe('Removed from the plan.')
    const plans = await asBarry.query(api.plans.range, {
      from: '2026-12-13',
      count: 1,
    })
    expect(plans[0]?.plans).toEqual([])
  })

  it('shows what an assistant saved in the chat, and not as messages', async () => {
    const t = convexTest(schema, modules)
    const { asBarry, token } = await tokenFor(t)
    const page = async () =>
      (
        await asBarry.query(api.assistant.saves, {
          paginationOpts: { numItems: 10, cursor: null },
        })
      ).page
    const day = '2026-12-11'
    // Twice on purpose: a second helping is not a repeat.
    await call(t, token, 'log_food', { ...TOAST, day })
    await call(t, token, 'log_food', { ...TOAST, day })
    await call(t, token, 'log_water', { ml: 250, day })
    // Nothing changed, so nothing is said.
    await call(t, token, 'delete_workout', { workout_id: 'made up' })

    const [first, ...rest] = await page()
    expect(rest).toEqual([])
    expect(first?.assistant).toBe('Grok')
    expect(first?.logged?.entries).toHaveLength(2)
    expect(first?.notes).toEqual(['Logged 250 ml of water'])
    expect(await asBarry.query(api.messages.list, {})).toEqual([])

    // Once something is said, the next save goes below it.
    await asBarry.run(async (ctx) => {
      const profile = await ctx.db.query('profiles').first()
      if (profile !== null) {
        await ctx.db.insert('messages', {
          profileId: profile._id,
          day,
          role: 'user',
          text: 'Hi',
          status: 'done',
        })
      }
    })
    const id = first?.logged?.entries[0]?._id
    await call(t, token, 'delete_entry', { entry_id: id })
    const after = await page()
    expect(after.map((save) => save.notes)).toEqual([
      ['Removed a food entry'],
      ['Logged 250 ml of water'],
    ])
    expect(after[1]?.logged).toMatchObject({ removed: 1 })
  })

  it('stops a token once it is revoked', async () => {
    const t = convexTest(schema, modules)
    const { asBarry, token } = await tokenFor(t)
    const [row] = await asBarry.query(api.accessTokens.list)
    expect(row?.name).toBe('Grok')
    if (row === undefined) {
      return
    }
    await asBarry.mutation(api.accessTokens.revoke, { id: row._id })
    const { status } = await rpc(t, token, 'tools/list')
    expect(status).toBe(401)
  })

  it('stops a token once the account is deleted', async () => {
    const t = convexTest(schema, modules)
    const { asBarry, token } = await tokenFor(t)
    await asBarry.mutation(api.account.deleteEverything)
    const { status } = await rpc(t, token, 'tools/list')
    expect(status).toBe(401)
  })

  it('accepts a Clerk OAuth token for the person it names', async () => {
    vi.stubEnv('CLERK_SECRET_KEY', 'sk_test')
    vi.stubEnv('CLERK_JWT_ISSUER_DOMAIN', ISSUER)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        const { access_token } = JSON.parse(String(init.body)) as {
          access_token: string
        }
        return access_token === 'oat_good'
          ? Response.json({ subject: 'user_barry' })
          : new Response('{}', { status: 404 })
      }),
    )
    const t = convexTest(schema, modules)
    await signUp(t)
    expect((await rpc(t, 'oat_good', 'tools/list')).status).toBe(200)
    expect((await rpc(t, 'oat_bad', 'tools/list')).status).toBe(401)
  })
})
