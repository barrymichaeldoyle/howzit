import { useMutation, useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'

/** The signed-in user's profile. `undefined` while loading. */
export function useProfile() {
  return useQuery(api.profiles.me)
}

export function useEnsureProfile() {
  return useMutation(api.profiles.ensure)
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
