import { useMutation, useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'
import { trackingOf, type Tracking } from '@/convex/lib/tracking'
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

/**
 * The finer figures the person sees on Today. `undefined` while loading.
 */
export function useTracking(): Tracking | undefined {
  const profile = useProfile()
  return profile === undefined || profile === null
    ? undefined
    : trackingOf(profile)
}

export function useSetTracking() {
  return useMutation(api.profiles.setTracking)
}

export function useSetWeightUnit() {
  return useMutation(api.profiles.setWeightUnit)
}

/** Saves whether the coach's model may be sent the person's data. */
export function useAnswerAiConsent() {
  return useMutation(api.profiles.answerAiConsent)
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

export function useAnswerLater() {
  return useMutation(api.profiles.answerLater)
}

export function useSnoozeLater() {
  return useMutation(api.profiles.snoozeLater)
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
