import { convexTest } from 'convex-test'
import { describe, expect, it } from 'vitest'
import { api } from './_generated/api'
import schema from './schema'
import { modules } from './test.setup'

const barry = { tokenIdentifier: 'https://clerk.test|barry' }
const wife = { tokenIdentifier: 'https://clerk.test|wife' }

describe('exerciseNotes', () => {
  it('keeps one note an exercise, found by another name for it', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.ensure, {})
    await asBarry.mutation(api.exerciseNotes.set, {
      exercise: 'Leg press',
      note: ' Seat on 4 ',
    })
    await asBarry.mutation(api.exerciseNotes.set, {
      exercise: 'leg press machine',
      note: 'Seat on 5',
    })
    expect(await asBarry.query(api.exerciseNotes.list, {})).toEqual([
      { key: 'leg-press', note: 'Seat on 5' },
    ])
  })

  it('removes a note set to nothing', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.ensure, {})
    await asBarry.mutation(api.exerciseNotes.set, {
      exercise: 'Cable thing',
      note: 'Third pin',
    })
    await asBarry.mutation(api.exerciseNotes.set, {
      exercise: 'Cable thing',
      note: '  ',
    })
    expect(await asBarry.query(api.exerciseNotes.list, {})).toEqual([])
  })

  it('shows each person only their own notes', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    const asWife = t.withIdentity(wife)
    await asBarry.mutation(api.profiles.ensure, {})
    await asWife.mutation(api.profiles.ensure, {})
    await asBarry.mutation(api.exerciseNotes.set, {
      exercise: 'Plank',
      note: 'Elbows under shoulders',
    })
    expect(await asWife.query(api.exerciseNotes.list, {})).toEqual([])
  })

  it('refuses a note too long to be a note', async () => {
    const t = convexTest(schema, modules)
    const asBarry = t.withIdentity(barry)
    await asBarry.mutation(api.profiles.ensure, {})
    await expect(
      asBarry.mutation(api.exerciseNotes.set, {
        exercise: 'Plank',
        note: 'x'.repeat(201),
      }),
    ).rejects.toThrow(/under 200/)
  })
})
