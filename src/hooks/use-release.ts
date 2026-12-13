import { useQuery } from 'convex/react'
import * as Application from 'expo-application'
import { Platform } from 'react-native'
import { api } from '@/convex/_generated/api'
import { updateNeeded, type UpdateNeeded } from '@/convex/lib/release'
import { BUNDLE } from '@/lib/version'

const platform =
  Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : null

function installedBuild(): number | null {
  const build = Number(Application.nativeBuildVersion)
  return Number.isInteger(build) && build > 0 ? build : null
}

/**
 * Whether this app is too old for the backend, and where a newer one is.
 * Nothing is needed while the answer is loading or cannot be fetched, so
 * a bad connection never locks anyone out.
 */
export function useRelease(): {
  needed: UpdateNeeded
  storeUrl: string | null
} {
  const required = useQuery(
    api.release.requirements,
    // A development build is whatever is on the developer's machine.
    platform === null || __DEV__ ? 'skip' : { platform },
  )
  if (required === undefined) {
    return { needed: 'none', storeUrl: null }
  }
  return {
    needed: updateNeeded({ build: installedBuild(), bundle: BUNDLE }, required),
    storeUrl: required.storeUrl,
  }
}
