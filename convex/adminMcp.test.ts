import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from './_generated/api'
import type { Id } from './_generated/dataModel'
import schema from './schema'
import { modules, TEST_NOW } from './test.setup'

// TEST_NOW is 2026-12-11 10:00 UTC.
const ISSUER = 'https://clerk.test'
const barry = { tokenIdentifier: `${ISSUER}|user_barry`, subject: 'user_barry' }
const sam = { tokenIdentifier: `${ISSUER}|user_sam`, subject: 'user_sam' }
const quiet = {
  tokenIdentifier: `${ISSUER}|user_quiet`,
  subject: 'user_quiet',
}

// Clerk, as the endpoint asks it about each OAuth token: who it is for and
// the OAuth app (connector) it was issued to.
const OAUTH: Record<string, { subject: string; client_id: string }> = {
  oat_barry: { subject: 'user_barry', client_id: 'client_admin' },
  oat_barry_personal: { subject: 'user_barry', client_id: 'client_grok' },
  oat_sam: { subject: 'user_sam', client_id: 'client_admin' },
}

beforeEach(() => {
  vi.stubEnv('CLERK_SECRET_KEY', 'sk_test')
  vi.stubEnv('CLERK_JWT_ISSUER_DOMAIN', ISSUER)
  vi.stubEnv('ADMIN_USER_IDS', 'user_barry')
  vi.stubEnv('ADMIN_CLIENT_IDS', 'client_admin')
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => {
      const { access_token } = JSON.parse(String(init.body)) as {
        access_token: string
      }
      const grant = OAUTH[access_token]
      return grant === undefined
        ? new Response('{}', { status: 404 })
        : Response.json(grant)
    }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

type T = ReturnType<typeof convexTest>

let nextId = 1

async function rpc(
  t: T,
  path: '/admin/mcp' | '/mcp',
  token: string | null,
  method: string,
  params?: unknown,
) {
  const response = await t.fetch(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token === null ? {} : { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method, params }),
  })
  return { status: response.status, response }
}

async function toolNames(t: T, path: '/admin/mcp' | '/mcp', token: string) {
  const { response } = await rpc(t, path, token, 'tools/list')
  const body = (await response.json()) as {
    result: {
      tools: { name: string; annotations: { readOnlyHint: boolean } }[]
    }
  }
  return body.result.tools
}

type Called = { error?: string; value?: Record<string, unknown> }

/** A tool's result parsed from its JSON, or its error. */
async function call(
  t: T,
  name: string,
  args: Record<string, unknown> = {},
): Promise<Called> {
  const { response } = await rpc(t, '/admin/mcp', 'oat_barry', 'tools/call', {
    name,
    arguments: args,
  })
  const body = (await response.json()) as {
    result: { content: { text: string }[]; isError?: boolean }
  }
  const text = body.result.content[0]?.text ?? ''
  return body.result.isError === true
    ? { error: text }
    : { value: JSON.parse(text) as Record<string, unknown> }
}

async function profileOf(t: T, identity: typeof barry) {
  await t.withIdentity(identity).mutation(api.profiles.ensure, {})
  return await t.run(async (ctx) => {
    const profiles = await ctx.db.query('profiles').collect()
    const profile = profiles.find(
      (row) => row['tokenIdentifier'] === identity.tokenIdentifier,
    )
    if (profile === undefined) {
      throw new Error('no profile')
    }
    await ctx.db.patch(profile._id, { name: `Name of ${identity.subject}` })
    return profile._id as Id<'profiles'>
  })
}

let clock = 0

/** A message, a second after the one before, so paging has an order. */
async function say(
  t: T,
  profileId: Id<'profiles'>,
  role: 'user' | 'assistant',
  text: string,
  extra: { costUsd?: number; model?: string; photo?: boolean } = {},
) {
  clock += 1
  vi.setSystemTime(TEST_NOW.getTime() + clock * 1000)
  await t.run(async (ctx) => {
    const imageId =
      extra.photo === true
        ? await ctx.storage.store(new Blob(['jpeg']))
        : undefined
    await ctx.db.insert('messages', {
      profileId,
      day: '2026-12-11',
      role,
      text,
      status: 'done',
      ...(imageId === undefined ? {} : { imageId }),
      ...(extra.costUsd === undefined ? {} : { costUsd: extra.costUsd }),
      ...(extra.model === undefined ? {} : { model: extra.model }),
    })
  })
}

describe('admin MCP endpoint', () => {
  it('is not there at all without ADMIN_USER_IDS', async () => {
    vi.stubEnv('ADMIN_USER_IDS', '')
    const t = convexTest(schema, modules)
    expect((await rpc(t, '/admin/mcp', 'oat_barry', 'tools/list')).status).toBe(
      404,
    )
    const metadata = await t.fetch(
      '/.well-known/oauth-protected-resource/admin/mcp',
    )
    expect(metadata.status).toBe(404)
    expect((await t.fetch('/admin/mcp', { method: 'GET' })).status).toBe(404)
    expect((await t.fetch('/admin/mcp', { method: 'OPTIONS' })).status).toBe(
      404,
    )
  })

  it('points a client with no token at its own OAuth discovery', async () => {
    const t = convexTest(schema, modules)
    const { status, response } = await rpc(t, '/admin/mcp', null, 'tools/list')
    expect(status).toBe(401)
    expect(response.headers.get('WWW-Authenticate')).toMatch(
      /^Bearer resource_metadata=".*\/\.well-known\/oauth-protected-resource\/admin\/mcp"$/,
    )
    const metadata = await t.fetch(
      '/.well-known/oauth-protected-resource/admin/mcp',
    )
    const body = (await metadata.json()) as {
      resource: string
      authorization_servers: string[]
    }
    expect(body.resource).toMatch(/\/admin\/mcp$/)
    expect(body.authorization_servers).toEqual([ISSUER])
  })

  it('refuses a personal access token, even the admin’s own', async () => {
    const t = convexTest(schema, modules)
    await profileOf(t, barry)
    const { token } = await t
      .withIdentity(barry)
      .action(api.accessTokens.create, { name: 'Claude' })
    expect((await rpc(t, '/admin/mcp', token, 'tools/list')).status).toBe(403)
  })

  it('refuses someone signed in who is not an admin', async () => {
    const t = convexTest(schema, modules)
    await profileOf(t, sam)
    expect((await rpc(t, '/admin/mcp', 'oat_sam', 'tools/list')).status).toBe(
      403,
    )
    // An expired token gets the way back to sign-in, as no token does.
    const expired = await rpc(t, '/admin/mcp', 'oat_bad', 'tools/list')
    expect(expired.status).toBe(401)
    expect(expired.response.headers.get('WWW-Authenticate')).toMatch(
      /^Bearer resource_metadata=".*\/admin\/mcp"$/,
    )
  })

  it('refuses the admin through any connector but the admin one', async () => {
    const t = convexTest(schema, modules)
    const { status, response } = await rpc(
      t,
      '/admin/mcp',
      'oat_barry_personal',
      'tools/list',
    )
    expect(status).toBe(403)
    expect(JSON.stringify(await response.json())).toContain('client_grok')

    vi.stubEnv('ADMIN_CLIENT_IDS', '')
    expect((await rpc(t, '/admin/mcp', 'oat_barry', 'tools/list')).status).toBe(
      403,
    )
  })

  it('offers read-only tools, and chats only once they are turned on', async () => {
    const t = convexTest(schema, modules)
    const tools = await toolNames(t, '/admin/mcp', 'oat_barry')
    expect(tools.map((tool) => tool.name)).toEqual([
      'usage',
      'list_people',
      'list_gaps',
      'list_feedback',
    ])
    expect(tools.every((tool) => tool.annotations.readOnlyHint)).toBe(true)
    const hidden = await rpc(t, '/admin/mcp', 'oat_barry', 'tools/call', {
      name: 'read_messages',
      arguments: { from: '2026-12-11' },
    })
    expect(await hidden.response.json()).toMatchObject({
      error: { message: 'Unknown tool: read_messages' },
    })

    vi.stubEnv('ADMIN_READS_CHATS', 'on')
    const withChats = await toolNames(t, '/admin/mcp', 'oat_barry')
    expect(withChats.map((tool) => tool.name)).toContain('read_messages')
    expect(withChats.map((tool) => tool.name)).toContain('read_day')
  })

  it('leaves a person’s own connection as it was', async () => {
    const t = convexTest(schema, modules)
    await profileOf(t, barry)
    const tools = await toolNames(t, '/mcp', 'oat_barry')
    const names = tools.map((tool) => tool.name)
    expect(names).toContain('get_context')
    expect(names).not.toContain('read_messages')
    expect(names).not.toContain('usage')
  })

  it('reads everyone’s chats by profile id, without names or photos', async () => {
    vi.stubEnv('ADMIN_READS_CHATS', 'on')
    const t = convexTest(schema, modules)
    const barryId = await profileOf(t, barry)
    const samId = await profileOf(t, sam)
    await say(t, barryId, 'user', 'Had oats', { photo: true })
    await say(t, barryId, 'assistant', 'Logged: oats', {
      costUsd: 0.02,
      model: 'quick',
    })
    await say(t, samId, 'user', 'Ran 5 km')

    const first = await call(t, 'read_messages', {
      from: '2026-12-11',
      limit: 2,
    })
    const page = first.value as {
      messages: { person: string; text: string; photo?: boolean }[]
      next: number | null
    }
    expect(page.messages.map((message) => message.text)).toEqual([
      'Had oats',
      'Logged: oats',
    ])
    expect(page.messages[0]?.person).toBe(barryId)
    expect(page.messages[0]?.photo).toBe(true)
    expect(JSON.stringify(page)).not.toContain('Name of')
    expect(JSON.stringify(page)).not.toContain('imageId')

    const second = await call(t, 'read_messages', {
      from: '2026-12-11',
      limit: 2,
      after: page.next,
    })
    expect(second.value?.['messages']).toEqual([
      expect.objectContaining({ person: samId, text: 'Ran 5 km' }),
    ])
    expect(second.value?.['next']).toBeNull()

    const sams = await call(t, 'read_messages', {
      from: '2026-12-11',
      person: samId,
    })
    expect(sams.value?.['messages']).toHaveLength(1)

    const early = await call(t, 'read_messages', {
      from: '2026-12-11',
      after: Date.parse('2026-12-01T00:00:00Z'),
    })
    expect(early.error).toMatch(/after must be/)

    const unknown = await call(t, 'read_messages', {
      from: '2026-12-11',
      person: 'nobody',
    })
    expect(unknown.error).toMatch(/Nobody has the id nobody/)
  })

  it('adds up usage and lists who chatted', async () => {
    const t = convexTest(schema, modules)
    const barryId = await profileOf(t, barry)
    const samId = await profileOf(t, sam)
    await say(t, barryId, 'user', 'Had oats')
    await say(t, barryId, 'assistant', 'Logged: oats', {
      costUsd: 0.02,
      model: 'quick',
    })
    await say(t, samId, 'user', 'Ran 5 km')
    // Onboarding greets everyone, so someone who never wrote has one.
    const quietId = await profileOf(t, quiet)
    await say(t, quietId, 'assistant', 'Welcome')

    const usage = await call(t, 'usage', { from: '2026-12-11' })
    expect(usage.value).toMatchObject({
      signedUp: 3,
      peopleChatting: 2,
      messagesFromPeople: 2,
      coachReplies: 1,
      costUsd: 0.02,
    })

    const people = await call(t, 'list_people', { from: '2026-12-11' })
    expect(people.value?.['people']).toEqual([
      expect.objectContaining({ person: barryId, messages: 1 }),
      expect.objectContaining({ person: samId, messages: 1 }),
    ])
    expect(JSON.stringify(people.value)).not.toContain('Name of')

    expect((await call(t, 'usage', {})).error).toMatch(/from is needed/)
  })

  it('reads a day’s log without Apple Health, Garmin or weigh-ins', async () => {
    vi.stubEnv('ADMIN_READS_CHATS', 'on')
    const t = convexTest(schema, modules)
    const barryId = await profileOf(t, barry)
    await t.run(async (ctx) => {
      const day = '2026-12-11'
      await ctx.db.insert('workouts', {
        profileId: barryId,
        day,
        description: 'Gym',
        minutes: 45,
        energyKj: 900,
      })
      await ctx.db.insert('workouts', {
        profileId: barryId,
        day,
        description: 'Walk',
        minutes: 30,
        energyKj: 400,
        fromHealth: true,
      })
      await ctx.db.insert('lifts', {
        profileId: barryId,
        day,
        exercise: 'Plank',
        weightKg: 0,
        reps: [60, 45],
        timed: true,
      })
      await ctx.db.insert('weights', { profileId: barryId, day, kg: 80 })
    })
    const read = await call(t, 'read_day', {
      person: barryId,
      day: '2026-12-11',
    })
    expect(read.value?.['workouts']).toEqual([
      { description: 'Gym', minutes: 45, energyKj: 900 },
    ])
    expect(read.value?.['lifts']).toEqual([
      expect.objectContaining({ exercise: 'Plank', repsAreSeconds: true }),
    ])
    // The 80 kg weigh-in appears nowhere, under any key.
    expect(read.value).not.toHaveProperty('weighInKg')
    expect(JSON.stringify(read.value)).not.toContain(':80')
  })

  it('says when a day’s log was cut, after leaving out imports', async () => {
    vi.stubEnv('ADMIN_READS_CHATS', 'on')
    const t = convexTest(schema, modules)
    const barryId = await profileOf(t, barry)
    await t.run(async (ctx) => {
      const day = '2026-12-11'
      for (let index = 0; index < 200; index += 1) {
        await ctx.db.insert('workouts', {
          profileId: barryId,
          day,
          description: 'Imported walk',
          minutes: 1,
          energyKj: 10,
          fromGarmin: true,
        })
        await ctx.db.insert('entries', {
          profileId: barryId,
          day,
          description: 'Almond',
          energyKj: 30,
          proteinG: 1,
          source: 'estimate',
        })
      }
      await ctx.db.insert('workouts', {
        profileId: barryId,
        day,
        description: 'Gym',
        minutes: 45,
        energyKj: 900,
      })
    })
    const read = await call(t, 'read_day', {
      person: barryId,
      day: '2026-12-11',
    })
    expect(read.value?.['workouts']).toEqual([
      { description: 'Gym', minutes: 45, energyKj: 900 },
    ])
    expect(read.value?.['note']).toBe(
      'Only the first 200 food entries were read.',
    )
  })

  it('records every call before it runs', async () => {
    const t = convexTest(schema, modules)
    await call(t, 'usage', { from: '2026-12-11' })
    await call(t, 'list_gaps', { from: 'last week' })
    await call(t, 'usage', { padding: 'x'.repeat(2000), from: '2026-12-11' })
    const reads = await t.run(
      async (ctx) => await ctx.db.query('adminReads').collect(),
    )
    expect(
      reads.map(({ userId, clientId, tool, args }) => ({
        userId,
        clientId,
        tool,
        args,
      })),
    ).toEqual([
      {
        userId: 'user_barry',
        clientId: 'client_admin',
        tool: 'usage',
        args: '{"from":"2026-12-11"}',
      },
      {
        userId: 'user_barry',
        clientId: 'client_admin',
        tool: 'list_gaps',
        args: '{"from":"last week"}',
      },
      {
        userId: 'user_barry',
        clientId: 'client_admin',
        tool: 'usage',
        args: '{"from":"2026-12-11","ignored":["padding"]}',
      },
    ])
  })
})
