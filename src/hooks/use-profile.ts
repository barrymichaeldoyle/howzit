import { useMutation, useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'
import { unitOf } from '@/convex/lib/weight'

/** The signed-in user's profile. `undefined` while loading. */
export function useProfile() {
  return useQuery(api.profiles.me)
}

/**
 * The average energy target as a range. `undefined` while loading or when
 * the backend is from before ranges, null before targets are set.
 */
export function useEnergyRange() {
  return useQuery(api.profiles.energyRange)
}

export function useEnsureProfile() {
  return useMutation(api.profiles.ensure)
}

/** Kilograms or pounds, for showing and typing weights. */
export function useWeightUnit() {
  return unitOf(useProfile())
}

export function useSetWeightUnit() {
  return useMutation(api.profiles.setWeightUnit)
}

export function useSetEnergyUnit() {
  return useMutation(api.profiles.setEnergyUnit)
}

export function useCompleteOnboarding() {
  return useMutation(api.profiles.completeOnboarding)
}

export function useUpdateDetails() {
  return useMutation(api.profiles.updateDetails)
}

export function useDismissLifestylePrompt() {
  return useMutation(api.profiles.dismissLifestylePrompt)
}

export function useSetTargets() {
  return useMutation(api.profiles.setTargets)
}

export function useResetTargets() {
  return useMutation(api.profiles.resetTargets)
}

/** Deletes everything Howzit stores about the signed-in user. */
export function useDeleteEverything() {
  return useMutation(api.account.deleteEverything)
}
