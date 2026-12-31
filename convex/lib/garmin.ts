import { v, type Infer } from 'convex/values'
import { healthFigures, type HealthFigures, type Night } from './health'
import { healthWeight, healthWorkout } from './healthImport'

// Reading what Garmin sends. Garmin pushes each kind of summary as JSON,
// keyed by its type, with every record naming the Garmin user it belongs
// to. Nothing here trusts the shape: a field that is missing or odd is
// left out, never guessed.

const KJ_PER_KCAL = 4.184

export const GARMIN_AUTH_URL = 'https://connect.garmin.com/oauth2Confirm'
export const GARMIN_TOKEN_URL =
  'https://diauth.garmin.com/di-oauth2-service/oauth/token'
export const GARMIN_API = 'https://apis.garmin.com/partner-gateway/rest'

const garminUpdate = v.object({
  userId: v.string(),
  // Only the figures this push carried. The rest of the day stays as it was.
  days: v.array(
    v.object({ day: v.string(), figures: v.object(healthFigures) }),
  ),
  // A workout, with the Garmin device that recorded it when Garmin says.
  workouts: v.array(healthWorkout.extend({ device: v.optional(v.string()) })),
  weights: v.array(healthWeight),
})

/** What is kept of a push. Small enough to hand to a mutation, unlike it. */
export const garminPush = v.object({
  updates: v.array(garminUpdate),
  // Garmin users who disconnected Howzit, from Garmin Connect or through us.
  deregistered: v.array(v.string()),
  permissions: v.array(
    v.object({ userId: v.string(), permissions: v.array(v.string()) }),
  ),
})

/** One Garmin user's share of a push. */
type GarminUpdate = Infer<typeof garminUpdate>
export type GarminWorkout = GarminUpdate['workouts'][number]
type GarminPush = Infer<typeof garminPush>

type Json = Record<string, unknown>

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function number(record: Json, key: string): number | undefined {
  const value = record[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function text(record: Json, key: string): string | undefined {
  const value = record[key]
  return typeof value === 'string' && value !== '' ? value : undefined
}

function records(body: Json, key: string): Json[] {
  const list = body[key]
  return Array.isArray(list) ? list.filter(isObject) : []
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

function calendarDay(record: Json): string | undefined {
  const day = text(record, 'calendarDate')
  return day !== undefined && DAY.test(day) ? day : undefined
}

/** The day on the device's own clock when something started. */
export function deviceDay(record: Json): string | undefined {
  const start = number(record, 'startTimeInSeconds')
  if (start === undefined) {
    return undefined
  }
  const offset = number(record, 'startTimeOffsetInSeconds') ?? 0
  return new Date((start + offset) * 1000).toISOString().slice(0, 10)
}

const ACTIVITY_NAMES: Record<string, string> = {
  RUNNING: 'Run',
  TREADMILL_RUNNING: 'Treadmill run',
  TRAIL_RUNNING: 'Trail run',
  CYCLING: 'Ride',
  INDOOR_CYCLING: 'Indoor ride',
  MOUNTAIN_BIKING: 'Mountain bike ride',
  WALKING: 'Walk',
  HIKING: 'Hike',
  LAP_SWIMMING: 'Pool swim',
  OPEN_WATER_SWIMMING: 'Open water swim',
  STRENGTH_TRAINING: 'Strength training',
  YOGA: 'Yoga',
  PILATES: 'Pilates',
  ROWING: 'Row',
  INDOOR_ROWING: 'Indoor row',
  ELLIPTICAL: 'Elliptical',
  HIIT: 'HIIT',
}

/** "TRAIL_RUNNING" as "Trail run", or tidied when it is not one we know. */
export function activityName(type: string): string {
  const known = ACTIVITY_NAMES[type]
  if (known !== undefined) {
    return known
  }
  const words = type.toLowerCase().replaceAll('_', ' ').trim()
  return words === '' ? 'Workout' : words[0]?.toUpperCase() + words.slice(1)
}

function activity(record: Json): GarminWorkout | undefined {
  const id = text(record, 'summaryId')
  const day = deviceDay(record)
  const seconds = number(record, 'durationInSeconds')
  if (id === undefined || day === undefined || seconds === undefined) {
    return undefined
  }
  const type = text(record, 'activityType') ?? ''
  const kcal = number(record, 'activeKilocalories') ?? 0
  const device = text(record, 'deviceName')?.trim().slice(0, 60)
  return {
    ...(device === undefined || device === '' ? {} : { device }),
    // Kept apart from Apple Health's ids in the record of what was seen.
    id: `garmin:${id}`.slice(0, 64),
    day,
    description: activityName(type),
    minutes: Math.round(seconds / 60),
    energyKj: Math.round(kcal * KJ_PER_KCAL),
  }
}

/** "HH:MM" on the device's own clock, from seconds with its UTC offset. */
function clockTime(seconds: number): string {
  return new Date(seconds * 1000).toISOString().slice(11, 16)
}

// Shorter than this is a roll-over, not a wake-up, as for Apple Health.
const WAKE_MIN_SECONDS = 5 * 60

/**
 * The shape of a night from a sleep summary. Garmin gives the time awake
 * but no count of wake-ups, so the count comes from the awake periods in
 * `sleepLevelsMap` and is left out when Garmin sent none.
 */
function garminNight(record: Json, asleepSeconds: number): Night | undefined {
  const start = number(record, 'startTimeInSeconds')
  const awake = number(record, 'awakeDurationInSeconds')
  if (start === undefined || awake === undefined) {
    return undefined
  }
  const offset = number(record, 'startTimeOffsetInSeconds') ?? 0
  const end = start + asleepSeconds + awake
  const levels = isObject(record.sleepLevelsMap) ? record.sleepLevelsMap : {}
  const spans = (key: string) =>
    (Array.isArray(levels[key]) ? levels[key] : [])
      .filter(isObject)
      .map((span) => ({
        start: number(span, 'startTimeInSeconds'),
        end: number(span, 'endTimeInSeconds'),
      }))
      .filter(
        (span): span is { start: number; end: number } =>
          span.start !== undefined &&
          span.end !== undefined &&
          span.end > span.start,
      )
  const lastAsleep = Math.max(
    ...['deep', 'light', 'rem'].flatMap((key) =>
      spans(key).map((span) => span.end),
    ),
  )
  const wakeCount =
    Array.isArray(levels.awake) && Number.isFinite(lastAsleep)
      ? spans('awake').filter(
          (span) =>
            span.end - span.start >= WAKE_MIN_SECONDS &&
            // The wake after the last sleep is getting up.
            span.start < lastAsleep,
        ).length
      : undefined
  return {
    bedTime: clockTime(start + offset),
    wakeTime: clockTime(end + offset),
    awakeMinutes: awake / 60,
    ...(wakeCount === undefined ? {} : { wakeCount }),
  }
}

/** Every user's figures, workouts and weigh-ins in one push from Garmin. */
export function parsePush(body: unknown): GarminPush {
  const push: GarminPush = { updates: [], deregistered: [], permissions: [] }
  if (!isObject(body)) {
    return push
  }
  const byUser = new Map<string, GarminUpdate>()
  const updateFor = (record: Json): GarminUpdate | undefined => {
    const userId = text(record, 'userId')
    if (userId === undefined) {
      return undefined
    }
    let update = byUser.get(userId)
    if (update === undefined) {
      update = { userId, days: [], workouts: [], weights: [] }
      byUser.set(userId, update)
    }
    return update
  }
  const addDay = (record: Json, figures: HealthFigures) => {
    const day = calendarDay(record)
    const update = updateFor(record)
    if (day !== undefined && update !== undefined) {
      update.days.push({ day, figures })
    }
  }

  for (const record of records(body, 'dailies')) {
    const kcal = number(record, 'activeKilocalories')
    const steps = number(record, 'steps')
    const restingHr = number(record, 'restingHeartRateInBeatsPerMinute')
    addDay(record, {
      ...(kcal === undefined ? {} : { activeKj: kcal * KJ_PER_KCAL }),
      ...(steps === undefined ? {} : { steps }),
      ...(restingHr === undefined ? {} : { restingHr }),
    })
  }
  for (const record of records(body, 'sleeps')) {
    // Garmin's duration already leaves out time awake.
    const seconds = number(record, 'durationInSeconds')
    if (seconds !== undefined) {
      const night = garminNight(record, seconds)
      addDay(record, {
        sleepMinutes: seconds / 60,
        ...(night === undefined ? {} : { night }),
      })
    }
  }
  for (const record of records(body, 'hrv')) {
    const hrvMs = number(record, 'lastNightAvg')
    if (hrvMs !== undefined) {
      addDay(record, { hrvMs })
    }
  }
  for (const key of ['activities', 'manuallyUpdatedActivities']) {
    for (const record of records(body, key)) {
      const workout = activity(record)
      const update = updateFor(record)
      if (workout !== undefined && update !== undefined) {
        update.workouts.push(workout)
      }
    }
  }
  for (const record of records(body, 'bodyComps')) {
    const grams = number(record, 'weightInGrams')
    const at = number(record, 'measurementTimeInSeconds')
    const update = updateFor(record)
    if (grams === undefined || at === undefined || update === undefined) {
      continue
    }
    const offset = number(record, 'measurementTimeOffsetInSeconds') ?? 0
    update.weights.push({
      day: new Date((at + offset) * 1000).toISOString().slice(0, 10),
      kg: grams / 1000,
    })
  }

  for (const record of records(body, 'deregistrations')) {
    const userId = text(record, 'userId')
    if (userId !== undefined) {
      push.deregistered.push(userId)
    }
  }
  for (const record of records(body, 'userPermissionsChange')) {
    const userId = text(record, 'userId')
    const list = record.permissions
    if (userId !== undefined && Array.isArray(list)) {
      push.permissions.push({
        userId,
        permissions: list.filter(
          (one): one is string => typeof one === 'string',
        ),
      })
    }
  }

  push.updates = [...byUser.values()].filter(
    (update) =>
      update.days.length > 0 ||
      update.workouts.length > 0 ||
      update.weights.length > 0,
  )
  return push
}

function base64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary)
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}

/** A random string for the PKCE verifier and the state. */
export function randomToken(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return base64Url(bytes)
}

/** The PKCE challenge Garmin checks the verifier against. */
export async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(verifier),
  )
  return base64Url(new Uint8Array(digest))
}

/** Where the phone sends the person to let Howzit read their Garmin data. */
export function authUrl(options: {
  clientId: string
  challenge: string
  redirectUri: string
  state: string
}): string {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: options.clientId,
    code_challenge: options.challenge,
    code_challenge_method: 'S256',
    redirect_uri: options.redirectUri,
    state: options.state,
  })
  return `${GARMIN_AUTH_URL}?${params.toString()}`
}

/** Tokens from Garmin's token endpoint, or null when the reply is not one. */
export function parseTokens(
  body: unknown,
  now: number,
): {
  accessToken: string
  refreshToken: string
  accessExpiresAt: number
  refreshExpiresAt: number
} | null {
  if (!isObject(body)) {
    return null
  }
  const accessToken = text(body, 'access_token')
  const refreshToken = text(body, 'refresh_token')
  const expiresIn = number(body, 'expires_in')
  if (
    accessToken === undefined ||
    refreshToken === undefined ||
    expiresIn === undefined
  ) {
    return null
  }
  const refreshIn = number(body, 'refresh_token_expires_in') ?? 89 * 86_400
  // Ten minutes early, as Garmin advises, so a token never lapses mid-call.
  return {
    accessToken,
    refreshToken,
    accessExpiresAt: now + (expiresIn - 600) * 1000,
    refreshExpiresAt: now + (refreshIn - 600) * 1000,
  }
}
