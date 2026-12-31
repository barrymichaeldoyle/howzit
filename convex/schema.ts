import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'
import { aiConsent } from './lib/consent'
import { energyUnit } from './lib/energy'
import { weightUnit } from './lib/weight'
import { equipmentFields } from './lib/equipment'
import { feedbackKind } from './lib/feedback'
import { gapKind } from './lib/gap'
import { healthFigures } from './lib/health'
import {
  later,
  activity,
  alcohol,
  focus,
  goal,
  lifeStage,
  reminders,
  sex,
  sleepKind,
  smoking,
} from './lib/person'
import { planKind, weekday } from './lib/plan'
import { tracking } from './lib/tracking'

export default defineSchema({
  profiles: defineTable({
    // Clerk's `tokenIdentifier`, stable per user and issuer.
    tokenIdentifier: v.string(),
    energyUnit,
    // Absent on profiles from before it was asked, which read in kilograms.
    weightUnit: v.optional(weightUnit),
    // The gym they train at now, whose equipment the coach plans with.
    gymId: v.optional(v.id('gyms')),
    // The phone's timezone as minutes east of UTC, as of the last launch.
    // Requests from an assistant carry no clock, so this sets their day.
    utcOffsetMinutes: v.optional(v.number()),
    // The phone's region as an ISO 3166 country code, as of the last
    // launch. The coach uses it for local brands, pack sizes and dishes.
    region: v.optional(v.string()),
    // Everything below is filled in by onboarding. `onboardedAt` marks it
    // done, and the app shows onboarding until it is set.
    onboardedAt: v.optional(v.number()),
    name: v.optional(v.string()),
    sex: v.optional(sex),
    birthYear: v.optional(v.number()),
    heightCm: v.optional(v.number()),
    // The most recent weigh-in, mirrored from `weights`.
    weightKg: v.optional(v.number()),
    activity: v.optional(activity),
    goal: v.optional(goal),
    // What they train for beside the weight goal, see `aimOf`.
    focus: v.optional(v.array(focus)),
    lifeStage: v.optional(lifeStage),
    // The day the life stage was last changed, so a stale one can be
    // noticed. Absent for `none` and on older profiles.
    lifeStageSince: v.optional(v.string()),
    // In their own words, from onboarding and editable in Profile: what
    // the coach should know, and how they like to exercise.
    notes: v.optional(v.string()),
    moves: v.optional(v.string()),
    // How they sleep, drink and smoke, with their own words on each. Asked
    // so the coach has the context, never to score them.
    sleep: v.optional(sleepKind),
    sleepNotes: v.optional(v.string()),
    alcohol: v.optional(alcohol),
    smoking: v.optional(smoking),
    habitNotes: v.optional(v.string()),
    // Daily targets, see `lib/targets.ts`. `targetsCustom` is set once the
    // person or the coach overrides the computed figures, and stops later
    // weigh-ins from recomputing them.
    targetEnergyKj: v.optional(v.number()),
    targetProteinG: v.optional(v.number()),
    targetsCustom: v.optional(v.boolean()),
    // Whether the coach's model may be sent their data, see `lib/consent.ts`.
    aiConsent: v.optional(aiConsent),
    // Which nudges the phone should schedule. Unset until the person has
    // been asked.
    reminders: v.optional(reminders),
    // Whether a "coach replied" push shows what the coach said. The app
    // sets it to true as it tells the person so. Left out until then, which
    // counts as no.
    replyPreview: v.optional(v.boolean()),
    // See `lib/access.ts`. The trial ends 14 days after onboarding unless
    // this says otherwise. `plusUntil` is when the paid time runs out.
    trialEndsAt: v.optional(v.number()),
    plusUntil: v.optional(v.number()),
    // When the store sent the last purchase event that was applied.
    purchaseEventAt: v.optional(v.number()),
    // True once the person has chosen to share Apple Health with the coach.
    appleHealth: v.optional(v.boolean()),
    // When the first import of recent history from Apple Health ran.
    healthBackfilledAt: v.optional(v.number()),
    // The offer to connect on Today: how often it was turned down, and the
    // day of the last time.
    healthAsked: v.optional(v.object({ times: v.number(), day: v.string() })),
    // Set once the sleep and habit questions were put to them, answered
    // or not. Someone from before those questions has it unset.
    lifestyleAsked: v.optional(v.boolean()),
    // Today's questions from after signing up, see `laterQuestion`: the
    // ones answered or skipped, and the last day one was answered or put
    // off. None is asked again that day.
    laterAsked: v.optional(v.array(later)),
    laterSnoozed: v.optional(v.string()),
    // What they see past energy and protein. Left out by profiles from
    // before it was a choice, see `lib/tracking.ts`.
    tracking: v.optional(tracking),
  }).index('by_token', ['tokenIdentifier']),

  entries: defineTable({
    profileId: v.id('profiles'),
    // `YYYY-MM-DD` in the user's timezone, see `lib/day.ts`.
    day: v.string(),
    description: v.string(),
    energyKj: v.number(),
    proteinG: v.number(),
    // An estimate comes from the coach's judgement. A label is read off the
    // packaging, so the dashboard can show it as exact.
    source: v.union(v.literal('estimate'), v.literal('label')),
    // Estimated with every entry the coach logs. Missing on older entries,
    // which count as unknown and not as zero.
    satFatG: v.optional(v.number()),
    fibreG: v.optional(v.number()),
    // When it was eaten, `HH:MM` on the person's clock, so the coach can
    // see how the day's food was spread. Absent when there was no telling
    // and on entries from before it was asked for.
    time: v.optional(v.string()),
  }).index('by_profile_and_day', ['profileId', 'day']),

  // One exercise in a gym session: the weight and the reps of each set.
  // At most one row per exercise per day. Logging it again replaces it.
  // Water drunk, one row per drink, for people who track it.
  drinks: defineTable({
    profileId: v.id('profiles'),
    // YYYY-MM-DD on the person's own clock.
    day: v.string(),
    ml: v.number(),
  }).index('by_profile_and_day', ['profileId', 'day']),

  lifts: defineTable({
    profileId: v.id('profiles'),
    day: v.string(),
    exercise: v.string(),
    // The heaviest set. Zero for a bodyweight exercise.
    weightKg: v.number(),
    reps: v.array(v.number()),
    // The weight of each set, in order, only when it changed between sets
    // (a drop after struggling). Absent means every set used weightKg.
    setWeightsKg: v.optional(v.array(v.number())),
    // Each set was held for a time, such as a plank, so `reps` are seconds.
    timed: v.optional(v.boolean()),
  }).index('by_profile_and_day', ['profileId', 'day']),

  // The person's own note on an exercise, such as a machine's seat
  // setting, kept by exercise so another name for it finds the same note.
  exerciseNotes: defineTable({
    profileId: v.id('profiles'),
    // The library id, or the name in lower case when it is not known.
    key: v.string(),
    note: v.string(),
  }).index('by_profile_and_key', ['profileId', 'key']),

  workouts: defineTable({
    profileId: v.id('profiles'),
    day: v.string(),
    description: v.string(),
    // Zero when the person did not say and the coach could not tell.
    minutes: v.number(),
    // Energy burned: the coach's estimate, or Apple Health's figure. Part
    // of it is added to that day's energy target, see `lib/dayTarget.ts`.
    energyKj: v.number(),
    // Set when it was read from Apple Health or Garmin and not told to the
    // coach. `fromGarmin` says which.
    fromHealth: v.optional(v.boolean()),
    fromGarmin: v.optional(v.boolean()),
    // The Garmin device that recorded it, such as "Forerunner 265", shown
    // with the workout as Garmin's terms ask.
    garminDevice: v.optional(v.string()),
    // Set when it was finished in gym mode. A watch's recording of the
    // same session gives it a measured time and energy, see
    // `lib/watchSession.ts`.
    gym: v.optional(v.boolean()),
  }).index('by_profile_and_day', ['profileId', 'day']),

  // What the phone read from Apple Health for a day, see `health.ts`. Only
  // kept while the person has it connected.
  healthDays: defineTable({
    profileId: v.id('profiles'),
    day: v.string(),
    ...healthFigures,
  }).index('by_profile_and_day', ['profileId', 'day']),

  // What Garmin sent for a day, see `garmin.ts`. Kept apart from Apple
  // Health's figures so disconnecting one leaves the other. Only kept while
  // the person has Garmin connected.
  garminDays: defineTable({
    profileId: v.id('profiles'),
    day: v.string(),
    ...healthFigures,
  }).index('by_profile_and_day', ['profileId', 'day']),

  // A Garmin account the person connected, and the tokens to act for it.
  // Garmin pushes data keyed by its own user id, hence the second index.
  garminConnections: defineTable({
    profileId: v.id('profiles'),
    garminUserId: v.string(),
    accessToken: v.string(),
    refreshToken: v.string(),
    accessExpiresAt: v.number(),
    refreshExpiresAt: v.number(),
    // What the person let Howzit read, as Garmin last reported it.
    permissions: v.array(v.string()),
    // When they agreed to the coach reading their Garmin data.
    consentedAt: v.number(),
    // When Garmin last sent anything for them. Unset until it first does,
    // which is how a connection that never delivers shows itself.
    lastPushAt: v.optional(v.number()),
  })
    .index('by_profile', ['profileId'])
    .index('by_garmin_user', ['garminUserId']),

  // A connection started on the phone and not yet finished at Garmin. The
  // state comes back on the redirect and the verifier proves it is ours.
  garminStarts: defineTable({
    profileId: v.id('profiles'),
    state: v.string(),
    verifier: v.string(),
    consentedAt: v.number(),
  })
    .index('by_state', ['state'])
    .index('by_profile', ['profileId']),

  // Every Apple Health workout already looked at, whether it was added to
  // the log or left out as a twin of one the person logged. Kept so a
  // workout the person removes is not brought back by the next sync.
  healthImports: defineTable({
    profileId: v.id('profiles'),
    day: v.string(),
    healthId: v.string(),
  })
    .index('by_profile_and_day', ['profileId', 'day'])
    .index('by_profile_and_health', ['profileId', 'healthId']),

  // Something the person has entered or is aiming at: a race, a triathlon,
  // a long hike. The coach shapes training, rest and eating around its day.
  events: defineTable({
    profileId: v.id('profiles'),
    day: v.string(),
    title: v.string(),
    // Free text: the distance and any goal. May be ''.
    details: v.string(),
  }).index('by_profile_and_day', ['profileId', 'day']),

  // At most one weigh-in per day. A second one that day replaces the first.
  weights: defineTable({
    profileId: v.id('profiles'),
    day: v.string(),
    kg: v.number(),
  }).index('by_profile_and_day', ['profileId', 'day']),

  // Something the person means to do: a training session or a meal, on a
  // day up to two weeks ahead. Ticking it off logs it.
  plans: defineTable({
    profileId: v.id('profiles'),
    day: v.string(),
    kind: planKind,
    title: v.string(),
    // Free text: the sets of a gym session, the parts of a meal. May be ''.
    details: v.string(),
    // Estimates, used when the plan is logged as done. Zero when unknown or
    // not applicable (protein on a workout, minutes on a meal).
    minutes: v.number(),
    energyKj: v.number(),
    proteinG: v.number(),
    doneAt: v.optional(v.number()),
    // Set when a routine put it there.
    routineId: v.optional(v.id('routines')),
    // Set once the person sent it to their Garmin, see `garminWorkouts.ts`.
    garminWorkoutId: v.optional(v.number()),
    // When the first set of a workout was ticked off in the gym screen, so
    // the time it took and the way back to it survive leaving the screen.
    startedAt: v.optional(v.number()),
    // The parts done in minutes rather than sets, such as a warm-up on the
    // rower, ticked off in the gym screen. Sets go straight into `lifts`.
    cardioDone: v.optional(
      v.array(v.object({ name: v.string(), minutes: v.number() })),
    ),
  }).index('by_profile_and_day', ['profileId', 'day']),

  // Something that repeats every week on one weekday. Each routine keeps
  // the next two weeks of `plans` filled in, see `fillRoutine`.
  routines: defineTable({
    profileId: v.id('profiles'),
    weekday,
    kind: planKind,
    title: v.string(),
    details: v.string(),
    minutes: v.number(),
    energyKj: v.number(),
    proteinG: v.number(),
    // The last day already considered. Filling starts the day after, so a
    // plan the person removed for one week is not put back.
    plannedThrough: v.string(),
  }).index('by_profile', ['profileId']),

  // One row per day with anything logged, kept by `lib/stats.ts`. Days logged,
  // wins, levels and badges are worked out from these.
  dayStats: defineTable({
    profileId: v.id('profiles'),
    day: v.string(),
    energyKj: v.number(),
    proteinG: v.number(),
    entries: v.number(),
    workouts: v.number(),
    minutes: v.number(),
    weighed: v.boolean(),
    // The day's own energy target, see `lib/dayTarget.ts`, and the range
    // that counts as on target. Rows from before day targets hold the
    // profile's average here and no range.
    targetEnergyKj: v.optional(v.number()),
    energyMinKj: v.optional(v.number()),
    energyMaxKj: v.optional(v.number()),
    targetProteinG: v.optional(v.number()),
  }).index('by_profile_and_day', ['profileId', 'day']),

  // Keys that let the home screen widgets and the watch read today's
  // figures and send the coach a message, without a Clerk session. Only a
  // hash is kept. Kept by `glance.ts`.
  glanceKeys: defineTable({
    profileId: v.id('profiles'),
    // SHA-256 of the key, base64url.
    hash: v.string(),
    usedAt: v.optional(v.number()),
  })
    .index('by_profile', ['profileId'])
    .index('by_hash', ['hash']),

  // One row per phone that can receive pushes. Kept by `push.ts`.
  pushTokens: defineTable({
    profileId: v.id('profiles'),
    // An Expo push token. It names a phone, not a person.
    token: v.string(),
    // The phone's timezone as minutes east of UTC, so a push can arrive at
    // a sensible hour.
    utcOffsetMinutes: v.number(),
    // When the app was last open on this phone.
    seenAt: v.number(),
    nudgedAt: v.optional(v.number()),
    // Set by app versions that hide a "coach replied" push while the chat
    // is open. Older ones would show it mid-conversation, so get none.
    replies: v.optional(v.boolean()),
  })
    .index('by_profile', ['profileId'])
    .index('by_token', ['token']),

  // Push tokens WidgetKit hands the home screen widgets and the watch
  // complications, so a change on the server reloads them at once. Kept by
  // `widgetPush.ts`.
  widgetTokens: defineTable({
    profileId: v.id('profiles'),
    // Hex APNs token. It names one device's widgets, not a person.
    token: v.string(),
    device: v.union(v.literal('phone'), v.literal('watch')),
    // Debug builds get their pushes from the APNs sandbox.
    sandbox: v.boolean(),
    updatedAt: v.number(),
    // Set while a push is waiting to go, so a burst of edits sends one.
    queuedAt: v.optional(v.number()),
    sentAt: v.optional(v.number()),
  })
    .index('by_profile', ['profileId'])
    .index('by_token', ['token']),

  // The signed APNs provider token, reused for up to 40 minutes. Apple
  // turns away a sender that signs a new one too often.
  apnsAuth: defineTable({
    jwt: v.string(),
    issuedAt: v.number(),
  }),

  // Durable facts the coach has learned about a person: goals, allergies,
  // what "my usual shake" means. Sent to the model on every turn.
  memories: defineTable({
    profileId: v.id('profiles'),
    text: v.string(),
  }).index('by_profile', ['profileId']),

  // Packaged foods read off a nutrition label, so the same can or bar is
  // logged with the label's figures every time after. Values are for the
  // serving named, usually the whole pack.
  foods: defineTable({
    profileId: v.id('profiles'),
    name: v.string(),
    serving: v.string(),
    energyKj: v.number(),
    proteinG: v.number(),
    satFatG: v.number(),
    fibreG: v.number(),
  }).index('by_profile', ['profileId']),

  // The gyms a person trains at and the weights each has, so the coach
  // and gym mode only offer weights they can pick up. `unit` is what the
  // gym's labels use. Weights are kilograms, unrounded.
  gyms: defineTable({
    profileId: v.id('profiles'),
    name: v.string(),
    unit: weightUnit,
    ...equipmentFields,
    notes: v.optional(v.string()),
  }).index('by_profile', ['profileId']),

  // Personal access tokens, which let an AI assistant act for one person
  // through the MCP endpoint, see `mcp.ts`. Only a hash is stored: the
  // token itself is shown once, when it is made.
  accessTokens: defineTable({
    profileId: v.id('profiles'),
    name: v.string(),
    // SHA-256 of the token, hex. What a request is matched on.
    hash: v.string(),
    // The last few characters, so a list of tokens can be told apart.
    hint: v.string(),
    lastUsedAt: v.optional(v.number()),
  })
    .index('by_profile', ['profileId'])
    .index('by_hash', ['hash']),

  // What an AI assistant saved, for the chat to show, see `lib/cards.ts`.
  // Kept out of `messages`: those are what the coach answers, what the
  // daily limit counts and what the coach reads back as history.
  assistantSaves: defineTable({
    profileId: v.id('profiles'),
    // The name given to its access token. Unset over OAuth, which gives
    // only an app id.
    assistant: v.optional(v.string()),
    // The last save in it. Saves close together share a row.
    savedAt: v.number(),
    logged: v.optional(v.array(v.id('entries'))),
    workouts: v.optional(v.array(v.id('workouts'))),
    plans: v.optional(v.array(v.id('plans'))),
    weights: v.optional(v.array(v.id('weights'))),
    // What has no card, in words: "Removed a workout".
    notes: v.optional(v.array(v.string())),
  }).index('by_profile', ['profileId']),

  // What people send from Profile's feedback form, see `feedback.ts`.
  feedback: defineTable({
    profileId: v.id('profiles'),
    kind: feedbackKind,
    text: v.string(),
    // Their email, when they chose to let us reply.
    replyTo: v.optional(v.string()),
    app: v.optional(v.string()),
    sentAt: v.optional(v.number()),
  }).index('by_profile', ['profileId']),

  // What the coach could not do for someone, filed with report_gap and
  // sent to the team in a weekly email. The text holds no personal
  // details. The profile is kept only so deleting an account removes them.
  gaps: defineTable({
    profileId: v.id('profiles'),
    day: v.string(),
    kind: gapKind,
    summary: v.string(),
    want: v.string(),
    // Set once the report has gone out in a digest.
    sentAt: v.optional(v.number()),
  })
    .index('by_profile', ['profileId'])
    .index('by_sent', ['sentAt']),

  // One row per call to the admin MCP endpoint, see `adminMcp.ts`: the
  // admin's Clerk user id, the OAuth app (connector) they came through,
  // the tool and its arguments as JSON. Written before the tool runs, so a
  // read that fails is on record too. The arguments can name a person by
  // profile id, never by name.
  adminReads: defineTable({
    userId: v.string(),
    clientId: v.string(),
    tool: v.string(),
    args: v.string(),
  }),

  messages: defineTable({
    profileId: v.id('profiles'),
    day: v.string(),
    role: v.union(v.literal('user'), v.literal('assistant')),
    text: v.string(),
    imageId: v.optional(v.id('_storage')),
    // The photo was taken with "Scan a label", so the quick model reads it
    // and it does not use up a coach reply.
    scan: v.optional(v.literal('label')),
    // An assistant message is inserted as `pending` when the user sends, and
    // filled in when the coach action finishes.
    status: v.union(
      v.literal('pending'),
      v.literal('done'),
      v.literal('error'),
    ),
    // When a reply stopped being pending, so the chat shows the time it
    // landed and not the time it was started. Unset on older replies and
    // on the person's own messages, which use `_creationTime`.
    finishedAt: v.optional(v.number()),
    // Token counts for the whole reply, for working out cost per person.
    // `inputTokens` is every input token. The two cache counts are the
    // parts of it billed at the cache prices.
    inputTokens: v.optional(v.number()),
    outputTokens: v.optional(v.number()),
    cacheReadTokens: v.optional(v.number()),
    cacheWriteTokens: v.optional(v.number()),
    // The model that wrote the reply, as the API named it.
    model: v.optional(v.string()),
    // What the reply cost in US dollars. A turn can use two models, so
    // this cannot be worked out from the counts above alone.
    costUsd: v.optional(v.number()),
    // Set on a full-coach reply that used one of a free person's weekly
    // allowance.
    counted: v.optional(v.boolean()),
    // Set on a reply that says the full coach was held back, so the chat
    // can offer Plus under it.
    heldBack: v.optional(v.boolean()),
    // The food entries this reply logged or changed, so the chat can show
    // them as a card under it. An entry deleted since is simply not found.
    logged: v.optional(v.array(v.id('entries'))),
    // The same for the other things a reply can save.
    workouts: v.optional(v.array(v.id('workouts'))),
    plans: v.optional(v.array(v.id('plans'))),
    weights: v.optional(v.array(v.id('weights'))),
    // What the coach is doing while a pending reply has no words yet,
    // e.g. "Logging food". See `lib/activity.ts`.
    activity: v.optional(v.string()),
    // A summary of the full coach's thinking, shown while it works and
    // folded away under the reply after.
    thinking: v.optional(v.string()),
    // Short answers the coach offered to its own question, shown as
    // buttons under the newest reply. See `lib/rich.ts`.
    replies: v.optional(v.array(v.string())),
    // What gave the reply away as machine-written, see `lib/voice.ts`.
    // Kept so how often each model slips can be counted.
    tells: v.optional(v.array(v.string())),
  })
    .index('by_profile', ['profileId'])
    .index('by_profile_and_day', ['profileId', 'day'])
    // Search across the whole chat, one person at a time. Plus only, see
    // `canSearch`.
    .searchIndex('search_text', {
      searchField: 'text',
      filterFields: ['profileId'],
    }),
})
