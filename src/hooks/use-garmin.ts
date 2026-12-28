import { useAction, useQuery } from 'convex/react'
import * as WebBrowser from 'expo-web-browser'
import { api } from '@/convex/_generated/api'
import { useToday } from '@/hooks/use-today'

// Where the server sends the phone back to once Garmin is done.
const RETURN_URL = 'howzit://garmin'

/** Whether Garmin is connected. `undefined` while loading. */
export function useGarminStatus() {
  return useQuery(api.garmin.status)
}

/** What has arrived from Garmin. Null when not connected. */
export function useGarminShared() {
  const today = useToday()
  return useQuery(api.garmin.shared, { today })
}

/**
 * Opens Garmin's own page, where the person signs in and chooses what to
 * share. Resolves to what happened, so the screen can say so.
 */
export function useConnectGarmin() {
  const start = useAction(api.garmin.start)
  return async (): Promise<'connected' | 'failed' | 'cancelled'> => {
    const url = await start()
    const result = await WebBrowser.openAuthSessionAsync(url, RETURN_URL)
    if (result.type !== 'success') {
      return 'cancelled'
    }
    return new URL(result.url).searchParams.get('result') === 'connected'
      ? 'connected'
      : 'failed'
  }
}

/** Stops reading Garmin, deletes its figures and tells Garmin. */
export function useDisconnectGarmin() {
  return useAction(api.garmin.disconnect)
}

/** Puts a planned workout on the person's Garmin watch, on its day. */
export function useSendToGarmin() {
  return useAction(api.garminWorkouts.send)
}
