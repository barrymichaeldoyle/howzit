import { useMutation } from 'convex/react'
import { useEffect } from 'react'
import { AppState } from 'react-native'
import { api } from '@/convex/_generated/api'
import { localDay, shiftDay } from '@/convex/lib/day'
import { askForHealth, healthAvailable, readHealthDay } from '@/lib/health'

/** Asks Apple for access, then marks Apple Health as shared with the coach. */
export function useConnectHealth() {
  const connect = useMutation(api.health.connect)
  return async () => {
    await askForHealth()
    await connect()
  }
}

/** Stops sharing and deletes what was stored. */
export function useDisconnectHealth() {
  return useMutation(api.health.disconnect)
}

/**
 * While Apple Health is connected, sends today's and yesterday's figures
 * when the app opens and each time it comes back to the foreground.
 */
export function useHealthSync(connected: boolean) {
  const sync = useMutation(api.health.sync)
  useEffect(() => {
    if (!connected || !healthAvailable()) {
      return
    }
    const run = async () => {
      try {
        // A no-op once asked. Needed again on a new phone, where a query
        // without it would crash.
        await askForHealth()
        const today = localDay(new Date())
        await sync({
          days: [
            await readHealthDay(shiftDay(today, -1)),
            await readHealthDay(today),
          ],
        })
      } catch {
        // The coach works without these figures. The next foreground
        // tries again.
      }
    }
    void run()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void run()
      }
    })
    return () => subscription.remove()
  }, [connected, sync])
}
