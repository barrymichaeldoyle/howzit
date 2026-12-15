import { useMutation, useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'

/** Every exercise logged, newest first. Undefined while loading. */
export function useLiftHistory() {
  return useQuery(api.lifts.history, {})
}

/** Saves a gym-mode session and ticks its plan off. */
export function useFinishSession() {
  return useMutation(api.lifts.finishSession)
}
