import type { Doc, Id } from '../_generated/dataModel'
import type { MutationCtx, QueryCtx } from '../_generated/server'
import { sessionLines } from './exercises'

/*
 * The cards in the chat: what a coach reply or an AI assistant saved. Only
 * ids are kept, and the log is read fresh, so a card shows it as it is now.
 */

// The most of one kind a card lists. A reply that saves more still saves
// them all.
const MAX_CARD_ENTRIES = 20
const MAX_NOTES = 20

// Saves this close together are one visit to the assistant. A meal goes in
// as several calls, and each on its own line would fill the chat.
const TOGETHER_MS = 5 * 60 * 1000

/** The assistant behind a call. Its name is known only for a token. */
export type Assistant = { name?: string }

export type Saved =
  | { field: 'logged'; id: Id<'entries'> }
  | { field: 'workouts'; id: Id<'workouts'> }
  | { field: 'plans'; id: Id<'plans'> }
  | { field: 'weights'; id: Id<'weights'> }

type Cards = Pick<Doc<'messages'>, 'logged' | 'workouts' | 'plans' | 'weights'>

// A card's ids with one more on the end, or null when it is already there
// or the card is full, so the row is left unpatched.
function add<Table extends 'entries' | 'workouts' | 'plans' | 'weights'>(
  before: Id<Table>[] | undefined,
  id: Id<Table>,
): Id<Table>[] | null {
  return before?.includes(id) === true ||
    (before?.length ?? 0) >= MAX_CARD_ENTRIES
    ? null
    : [...(before ?? []), id]
}

/**
 * The change that puts one more thing on a row's cards, or null for none.
 * Ids are kept as written, so one field per table keeps them typed.
 */
export function withSaved(row: Cards, saved: Saved): Cards | null {
  switch (saved.field) {
    case 'logged': {
      const logged = add(row.logged, saved.id)
      return logged === null ? null : { logged }
    }
    case 'workouts': {
      const workouts = add(row.workouts, saved.id)
      return workouts === null ? null : { workouts }
    }
    case 'plans': {
      const plans = add(row.plans, saved.id)
      return plans === null ? null : { plans }
    }
    case 'weights': {
      const weights = add(row.weights, saved.id)
      return weights === null ? null : { weights }
    }
  }
}

/**
 * Records what an AI assistant did, for the chat. It joins the last record
 * when that is the same assistant moments ago, unless something was said
 * since, which would leave it above words it came after.
 */
export async function noteAssistant(
  ctx: MutationCtx,
  profileId: Id<'profiles'>,
  assistant: Assistant,
  what: Saved | { note: string },
): Promise<void> {
  const now = Date.now()
  const last = await ctx.db
    .query('assistantSaves')
    .withIndex('by_profile', (q) => q.eq('profileId', profileId))
    .order('desc')
    .first()
  const said = await ctx.db
    .query('messages')
    .withIndex('by_profile', (q) => q.eq('profileId', profileId))
    .order('desc')
    .first()
  const joins =
    last !== null &&
    last.assistant === assistant.name &&
    now - last.savedAt < TOGETHER_MS &&
    (said === null ||
      (said.finishedAt ?? said._creationTime) < last._creationTime)
  const row = joins ? last : null
  const notes = row?.notes ?? []
  const change =
    'note' in what
      ? notes.length >= MAX_NOTES
        ? null
        : { notes: [...notes, what.note] }
      : withSaved(row ?? {}, what)
  if (row === null) {
    await ctx.db.insert('assistantSaves', {
      profileId,
      savedAt: now,
      ...(assistant.name === undefined ? {} : { assistant: assistant.name }),
      ...change,
    })
    return
  }
  await ctx.db.patch(row._id, { savedAt: now, ...change })
}

/** The cards of a row as the chat draws them. Removed things are counted. */
export async function readCards(
  ctx: QueryCtx,
  row: Cards & { profileId: Id<'profiles'> },
) {
  const read = async <Table extends 'entries' | 'workouts' | 'plans'>(
    ids: Id<Table>[] | undefined,
  ) => {
    const found = await Promise.all((ids ?? []).map((id) => ctx.db.get(id)))
    const kept = found.filter((one) => one !== null)
    return { kept, removed: found.length - kept.length }
  }
  const entries = await read(row.logged)
  const workouts = await read(row.workouts)
  const plans = await read(row.plans)
  const weights = await Promise.all(
    (row.weights ?? []).map(async (id) => {
      const weight = await ctx.db.get(id)
      if (weight === null) {
        return null
      }
      const before = await ctx.db
        .query('weights')
        .withIndex('by_profile_and_day', (q) =>
          q.eq('profileId', row.profileId).lt('day', weight.day),
        )
        .order('desc')
        .first()
      return {
        _id: weight._id,
        day: weight.day,
        kg: weight.kg,
        before: before === null ? null : { day: before.day, kg: before.kg },
      }
    }),
  )
  return {
    logged:
      row.logged === undefined
        ? null
        : {
            entries: entries.kept.map((entry) => ({
              _id: entry._id,
              day: entry.day,
              description: entry.description,
              energyKj: entry.energyKj,
              proteinG: entry.proteinG,
              // Null for food logged before these were estimated.
              fibreG: entry.fibreG ?? null,
              satFatG: entry.satFatG ?? null,
              estimate: entry.source === 'estimate',
            })),
            removed: entries.removed,
          },
    workouts: workouts.kept.map((workout) => ({
      _id: workout._id,
      day: workout.day,
      description: workout.description,
      minutes: workout.minutes,
      energyKj: workout.energyKj,
    })),
    plans: plans.kept.map((plan) => ({
      _id: plan._id,
      day: plan.day,
      kind: plan.kind,
      title: plan.title,
      minutes: plan.minutes,
      energyKj: plan.energyKj,
      proteinG: plan.proteinG,
      done: plan.doneAt !== undefined,
      // Whether the gym screen can lay out its sets, so the card can
      // offer to log them.
      loggable:
        plan.kind === 'workout' && sessionLines(plan.details).length > 0,
    })),
    weights: weights.filter((weight) => weight !== null),
  }
}
