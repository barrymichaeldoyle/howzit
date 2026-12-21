import * as SecureStore from 'expo-secure-store'
import { useSyncExternalStore } from 'react'
import type { GymItem } from '@/convex/lib/gym'

/**
 * The workout open in the gym screen, kept here rather than in the
 * screen so the person can leave it, look something up or talk to the
 * coach, and come back to it as it was. Done sets are also saved to the
 * server as they are ticked. The draft itself is kept on the phone too,
 * so iOS closing the app on the drive home keeps when the last set was
 * ticked, and a session with no plan.
 */
type Rest = { endsAt: number; next: string }

// A held set being timed, such as a plank. Ticked off when time is up.
// The end is worked out from the set's seconds, so a number typed just
// before starting still counts.
type Hold = { index: number; setId: number; startedAt: number; name: string }

export type Draft = {
  // The plan it came from, or null for a session with no plan.
  planId: string | null
  day: string
  items: readonly GymItem[]
  rest: Rest | null
  hold?: Hold | null
  // When the first thing was ticked off. Null until then.
  startedAt: number | null
  // When the last set or part was ticked, so a session finished long
  // after its last set does not count the wait as training.
  lastAt?: number
  // Cardio logged on its own in a session with no plan, by name, so
  // untick can take it back off.
  cardioWorkouts: Readonly<Record<string, string>>
  // Exercises with a set ticked here, by key, so a session with no plan
  // is named for what was done in it and not for the whole day's log.
  ticked?: readonly string[]
  // Today's lifts on the server when last looked at, and what this screen
  // saved itself, by exercise key. Sets saved elsewhere meanwhile, such
  // as through the coach, are brought in by comparing the two.
  seen?: Readonly<Record<string, string>>
  sent?: Readonly<Record<string, readonly string[]>>
}

const STORE_KEY = 'workout-drafts'
// A workout is over well within this. Anything older is dropped on load.
const KEEP_MS = 12 * 60 * 60_000

type Stored = { savedAt: number; drafts: [string, Draft][] }

// Never throws: a lost draft costs the rest timer and the session length,
// and the sets are on the server anyway.
function load(): ReadonlyMap<string, Draft> {
  try {
    const raw = SecureStore.getItem(STORE_KEY)
    if (raw === null) {
      return new Map()
    }
    const stored = JSON.parse(raw) as Stored
    if (Date.now() - stored.savedAt > KEEP_MS) {
      return new Map()
    }
    return new Map(stored.drafts)
  } catch {
    return new Map()
  }
}

function store(next: ReadonlyMap<string, Draft>) {
  try {
    if (next.size === 0) {
      SecureStore.deleteItemAsync(STORE_KEY).catch(() => {})
      return
    }
    const stored: Stored = { savedAt: Date.now(), drafts: [...next] }
    SecureStore.setItem(STORE_KEY, JSON.stringify(stored))
  } catch {
    // Kept in memory still. Only a restart loses it.
  }
}

let drafts: ReadonlyMap<string, Draft> = load()
const listeners = new Set<() => void>()

function changed(next: ReadonlyMap<string, Draft>) {
  drafts = next
  store(next)
  for (const listener of listeners) {
    listener()
  }
}

/** Forgets every draft, on signing out, so the next person starts clean. */
export function forgetWorkouts(): void {
  changed(new Map())
}

/** The key a workout's draft is kept under. */
export function draftKey(planId: string | null, day: string): string {
  return planId ?? `free:${day}`
}

/** Keeps a new draft, or replaces one. */
function putDraft(key: string, draft: Draft): void {
  const next = new Map(drafts)
  next.set(key, draft)
  changed(next)
}

/**
 * Changes the kept draft, or `start` when none is kept yet. Reads the
 * store each time, so two changes from one tap both land.
 */
export function changeDraft(
  key: string,
  start: Draft,
  change: (draft: Draft) => Draft,
): void {
  putDraft(key, change(drafts.get(key) ?? start))
}

/**
 * Changes a kept draft. Does nothing when there is none, or when the
 * change gives the same draft back.
 */
export function patchDraft(key: string, change: (draft: Draft) => Draft) {
  const found = drafts.get(key)
  if (found === undefined) {
    return
  }
  const next = change(found)
  // A change that keeps the draft as it was tells no screen to redraw.
  if (next !== found) {
    putDraft(key, next)
  }
}

/** Drops a draft, once its workout is finished. */
export function dropDraft(key: string): void {
  if (drafts.has(key)) {
    const next = new Map(drafts)
    next.delete(key)
    changed(next)
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const snapshot = () => drafts

/** Every kept draft, by key. */
export function useDrafts(): ReadonlyMap<string, Draft> {
  return useSyncExternalStore(subscribe, snapshot, snapshot)
}
