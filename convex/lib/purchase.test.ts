import { describe, expect, it } from 'vitest'
import { purchaseChange } from './purchase'

const event = {
  type: 'INITIAL_PURCHASE',
  app_user_id: 'profile1',
  original_app_user_id: '$RCAnonymousID:abc',
  aliases: ['profile1', '$RCAnonymousID:abc'],
  expiration_at_ms: 2_000,
  event_timestamp_ms: 1_000,
}

describe('purchaseChange', () => {
  it('reads who bought and until when', () => {
    expect(purchaseChange({ event })).toEqual({
      customerIds: ['profile1', '$RCAnonymousID:abc'],
      plusUntil: 2_000,
      sentAt: 1_000,
    })
  })

  it('ignores an event with no end time, such as a transfer', () => {
    expect(
      purchaseChange({
        event: { type: 'TRANSFER', event_timestamp_ms: 1, transferred_to: [] },
      }),
    ).toBeNull()
  })

  it('ignores anything that is not an event', () => {
    expect(purchaseChange(null)).toBeNull()
    expect(purchaseChange({ event: 'nope' })).toBeNull()
    expect(
      purchaseChange({
        event: {
          ...event,
          app_user_id: 7,
          aliases: 3,
          original_app_user_id: null,
        },
      }),
    ).toBeNull()
  })
})
