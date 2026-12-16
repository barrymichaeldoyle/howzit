// Rules for the pushes that reload the home screen widgets and the watch
// complications when today's figures change on the server.

const DAY_MS = 24 * 60 * 60 * 1000

// Gather the edits from one message into one push.
export const GATHER_MS = 5 * 1000
// The widgets fetch on each push and the system budgets them, so space
// them out.
export const SPACING_MS = 30 * 1000
// A queued push that never went out stops blocking new ones after this.
export const STUCK_MS = 5 * 60 * 1000
// One person's phones, watches and spares.
export const MAX_DEVICES = 6

const APP_ID = 'health.howzit.app'

export type Device = 'phone' | 'watch'

/** APNs device tokens are 32 bytes today. Allow room for longer ones. */
export function isApnsToken(value: string): boolean {
  return /^[0-9a-f]{64,200}$/.test(value)
}

/** The topic APNs expects for a widget push to this kind of device. */
export function topicFor(device: Device): string {
  const app = device === 'watch' ? `${APP_ID}.watchkitapp` : APP_ID
  return `${app}.push-type.widgets`
}

export function apnsHost(sandbox: boolean): string {
  return sandbox ? 'api.sandbox.push.apple.com' : 'api.push.apple.com'
}

/**
 * The widgets show today. The server does not know the person's timezone,
 * so any day within one of today's UTC date might be their today.
 */
export function mightBeToday(day: string, now: number): boolean {
  const at = Date.parse(`${day}T00:00:00Z`)
  if (Number.isNaN(at)) {
    return false
  }
  const today = Math.floor(now / DAY_MS) * DAY_MS
  return Math.abs(at - today) <= DAY_MS
}

type Slot = { queuedAt?: number; sentAt?: number }

/**
 * How long to wait before pushing, or null when a push is already waiting
 * and will pick this change up.
 */
export function pushDelay(tokens: Slot[], now: number): number | null {
  if (tokens.length === 0) {
    return null
  }
  const queued = tokens.some(
    (t) => t.queuedAt !== undefined && now - t.queuedAt < STUCK_MS,
  )
  if (queued) {
    return null
  }
  const lastSent = Math.max(0, ...tokens.map((t) => t.sentAt ?? 0))
  return Math.max(GATHER_MS, lastSent + SPACING_MS - now)
}

/** APNs answers that mean the token will never work again. */
export function isDeadToken(
  status: number,
  reason: string | undefined,
): boolean {
  return (
    status === 410 ||
    (status === 400 &&
      (reason === 'BadDeviceToken' || reason === 'DeviceTokenNotForTopic'))
  )
}
