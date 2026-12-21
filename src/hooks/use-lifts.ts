import { useMutation, useQuery } from 'convex/react'
import { useState } from 'react'
import { api } from '@/convex/_generated/api'
import { anyDone, progress } from '@/convex/lib/gym'
import { useDrafts, type Draft } from '@/lib/workout-draft'
import { useToday } from '@/hooks/use-today'

/** Every exercise logged, newest first. Undefined while loading. */
export function useLiftHistory() {
  return useQuery(api.lifts.history, {})
}

/** The person's notes on exercises, by exercise key. */
export function useExerciseNotes(): ReadonlyMap<string, string> {
  const notes = useQuery(api.exerciseNotes.list, {})
  return new Map((notes ?? []).map(({ key, note }) => [key, note]))
}

/** Writes an exercise's note. An empty one removes it. */
export function useSetExerciseNote() {
  return useMutation(api.exerciseNotes.set)
}

/** Saves an exercise's done sets as they are ticked. */
export function useLogSets() {
  return useMutation(api.lifts.logSets)
}

/** Ticks a planned warm-up or other cardio part on or off. */
export function useTickCardio() {
  return useMutation(api.lifts.tickCardio)
}

/** Logs cardio done with no plan behind it, as a workout of its own. */
export function useLogCardio() {
  return useMutation(api.lifts.logCardio)
}

/** Finishes a planned session and ticks its plan off. */
export function useFinishSession() {
  return useMutation(api.lifts.finishSession)
}

/** Finishes a session with no plan, logging it as a workout. */
export function useFinishFree() {
  return useMutation(api.lifts.finishFree)
}

// A session left open longer than this was finished some other way, so
// it stops offering a way back.
const ACTIVE_MS = 6 * 3_600_000

export type ActiveWorkout = {
  planId: string | null
  title: string
  startedAt: number
  // When a set was last ticked on this phone, if one was.
  lastAt?: number
  // Every set ticked, with only Finish left.
  allDone: boolean
}

// What the phone's own copy of the workout adds, when it has one.
function fromDraft(
  draft: Draft | undefined,
): Partial<Pick<ActiveWorkout, 'startedAt'>> &
  Pick<ActiveWorkout, 'lastAt' | 'allDone'> {
  if (draft === undefined) {
    return { allDone: false }
  }
  const counts = progress([...draft.items])
  return {
    // The phone's start counts the first set, the server's is its tick.
    ...(draft.startedAt === null ? {} : { startedAt: draft.startedAt }),
    ...(draft.lastAt === undefined ? {} : { lastAt: draft.lastAt }),
    allDone: counts.total > 0 && counts.done === counts.total,
  }
}

/**
 * A workout started and not finished, for the way back to it: a planned
 * one the server knows was started, or one with no plan begun on this
 * phone. Null when there is none.
 */
export function useActiveWorkout(): ActiveWorkout | null {
  const today = useToday()
  const planned = useQuery(api.plans.active, { today })
  const drafts = useDrafts()
  // Read once, when the screen showing it opens. Good enough to drop a
  // session left open since the morning.
  const [now] = useState(() => Date.now())
  if (planned != null && now - planned.startedAt < ACTIVE_MS) {
    return {
      planId: planned._id,
      title: planned.title,
      startedAt: planned.startedAt,
      ...fromDraft(drafts.get(planned._id)),
    }
  }
  for (const draft of drafts.values()) {
    if (
      draft.planId === null &&
      draft.day === today &&
      draft.startedAt !== null &&
      now - draft.startedAt < ACTIVE_MS &&
      anyDone([...draft.items])
    ) {
      return {
        planId: null,
        title: 'Gym session',
        startedAt: draft.startedAt,
        ...fromDraft(draft),
      }
    }
  }
  return null
}
