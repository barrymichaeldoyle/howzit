import { useMutation, useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'
import type { Id } from '@/convex/_generated/dataModel'

/** What is planned for `count` days from `from`, one item per day. */
export function usePlans(from: string, count: number) {
  return useQuery(api.plans.range, { from, count })
}

/** One planned item, or null once it is gone. Undefined with no id. */
export function usePlan(planId: Id<'plans'> | null) {
  return useQuery(api.plans.get, planId === null ? 'skip' : { planId })
}

export function useCompletePlan() {
  return useMutation(api.plans.complete)
}

export function useRemovePlan() {
  return useMutation(api.plans.remove)
}
