// Reads a RevenueCat webhook. See
// https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields

export type PurchaseChange = {
  // Every id the store knows the customer by. One of them is a profile id.
  customerIds: string[]
  plusUntil: number
  // When the store sent it, so an older event cannot undo a newer one.
  sentAt: number
}

function field(source: unknown, key: string): unknown {
  return typeof source === 'object' && source !== null && key in source
    ? (source as Record<string, unknown>)[key]
    : undefined
}

/**
 * What an event changes, or null when it changes nothing. Every event
 * about a subscription carries the time it runs out, so that time is the
 * whole of the entitlement: a purchase and a renewal move it forward, an
 * expiry or a refund leaves it in the past.
 */
export function purchaseChange(body: unknown): PurchaseChange | null {
  const event = field(body, 'event')
  const plusUntil = field(event, 'expiration_at_ms')
  const sentAt = field(event, 'event_timestamp_ms')
  if (typeof plusUntil !== 'number' || typeof sentAt !== 'number') {
    return null
  }
  const aliases = field(event, 'aliases')
  const customerIds = [
    field(event, 'app_user_id'),
    field(event, 'original_app_user_id'),
    ...(Array.isArray(aliases) ? aliases : []),
  ].filter((id): id is string => typeof id === 'string')
  return customerIds.length === 0
    ? null
    : { customerIds: [...new Set(customerIds)], plusUntil, sentAt }
}
