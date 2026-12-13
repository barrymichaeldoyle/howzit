import { ConvexError } from 'convex/values'
import type { Doc } from '../_generated/dataModel'
import type { MutationCtx, QueryCtx } from '../_generated/server'

async function tokenIdentifier(ctx: QueryCtx | MutationCtx): Promise<string> {
  const identity = await ctx.auth.getUserIdentity()
  if (identity === null) {
    throw new ConvexError('Not signed in')
  }
  return identity.tokenIdentifier
}

/**
 * The caller's profile, or null before their first `profiles.ensure`. Also
 * null for a caller who is not signed in: queries run for a moment on a
 * signed-out screen, and a throw there is a red error screen on launch.
 */
export async function findProfile(
  ctx: QueryCtx | MutationCtx,
): Promise<Doc<'profiles'> | null> {
  const identity = await ctx.auth.getUserIdentity()
  if (identity === null) {
    return null
  }
  return await ctx.db
    .query('profiles')
    .withIndex('by_token', (q) =>
      q.eq('tokenIdentifier', identity.tokenIdentifier),
    )
    .unique()
}

export async function requireProfile(
  ctx: MutationCtx,
): Promise<Doc<'profiles'>> {
  const existing = await findProfile(ctx)
  if (existing !== null) {
    return existing
  }
  const id = await ctx.db.insert('profiles', {
    tokenIdentifier: await tokenIdentifier(ctx),
    // Kilojoules by default, since that is what local labels print.
    energyUnit: 'kJ',
  })
  const created = await ctx.db.get(id)
  if (created === null) {
    throw new ConvexError('Profile was not created')
  }
  return created
}
