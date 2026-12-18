import { ConvexError, v } from 'convex/values'
import { mutation, query } from './_generated/server'
import { findProfile, requireProfile } from './lib/auth'
import { exerciseFor } from './lib/exercises'

const MAX_NOTES = 300
const MAX_NOTE = 200
const MAX_NAME = 80

function noteKey(exercise: string): string {
  return exerciseFor(exercise)?.id ?? exercise.trim().toLowerCase()
}

/** Every exercise note the person has written, by exercise key. */
export const list = query({
  args: {},
  handler: async (ctx) => {
    const profile = await findProfile(ctx)
    if (profile === null) {
      return []
    }
    const notes = await ctx.db
      .query('exerciseNotes')
      .withIndex('by_profile_and_key', (q) => q.eq('profileId', profile._id))
      .take(MAX_NOTES)
    return notes.map(({ key, note }) => ({ key, note }))
  },
})

/** Writes the note on an exercise. An empty note removes it. */
export const set = mutation({
  args: { exercise: v.string(), note: v.string() },
  handler: async (ctx, { exercise, note }) => {
    const profile = await requireProfile(ctx)
    const name = exercise.trim()
    const text = note.trim()
    if (name === '' || name.length > MAX_NAME) {
      throw new ConvexError('That exercise name does not look right.')
    }
    if (text.length > MAX_NOTE) {
      throw new ConvexError(`Keep the note under ${MAX_NOTE} characters.`)
    }
    const key = noteKey(name)
    const found = await ctx.db
      .query('exerciseNotes')
      .withIndex('by_profile_and_key', (q) =>
        q.eq('profileId', profile._id).eq('key', key),
      )
      .unique()
    if (text === '') {
      if (found !== null) {
        await ctx.db.delete(found._id)
      }
      return
    }
    if (found !== null) {
      await ctx.db.patch(found._id, { note: text })
      return
    }
    const count = await ctx.db
      .query('exerciseNotes')
      .withIndex('by_profile_and_key', (q) => q.eq('profileId', profile._id))
      .take(MAX_NOTES)
    if (count.length >= MAX_NOTES) {
      throw new ConvexError('That is as many exercise notes as can be kept.')
    }
    await ctx.db.insert('exerciseNotes', {
      profileId: profile._id,
      key,
      note: text,
    })
  },
})
