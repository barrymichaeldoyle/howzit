import { useAction } from 'convex/react'
import { requireOptionalNativeModule } from 'expo'
import { useEffect } from 'react'
import { api } from '@/convex/_generated/api'
import { useDay } from '@/hooks/use-day'
import { useToday } from '@/hooks/use-today'

type HowzitGlance = {
  getKey(): string | null
  setKey(key: string, url: string): void
  reload(): void
}

// The native side lives in `modules/howzit-glance`. It is missing in builds
// from before the widgets and on Android, and then all of this does nothing.
const glance = requireOptionalNativeModule<HowzitGlance>('HowzitGlance')

// The HTTP routes are served from the deployment's `.site` host.
const SITE_URL = (process.env.EXPO_PUBLIC_CONVEX_URL ?? '').replace(
  /\.convex\.cloud\/?$/,
  '.convex.site',
)

/**
 * Gives the home screen widgets and the watch a key of their own, once per
 * install, and hands it over again on each launch in case the watch app
 * was added since. Then keeps the widgets in step with today's log.
 */
export function useGlance() {
  const issue = useAction(api.glance.issue)
  const today = useToday()
  const day = useDay(today)

  useEffect(() => {
    if (glance === null || SITE_URL === '') {
      return
    }
    const existing = glance.getKey()
    if (existing !== null) {
      glance.setKey(existing, SITE_URL)
      return
    }
    issue()
      .then((key) => glance.setKey(key, SITE_URL))
      .catch(() => {})
  }, [issue])

  // What the widgets show, so they reload only when it changes.
  const shown =
    day === undefined || day === null
      ? null
      : `${day.energyKj}|${day.proteinG}|${day.target?.energyKj ?? ''}`
  useEffect(() => {
    if (shown !== null) {
      glance?.reload()
    }
  }, [shown])
}

/** Signs the widgets and the watch out, and stops their key working. */
export function useForgetGlance() {
  const revoke = useAction(api.glance.revoke)
  return async () => {
    const key = glance?.getKey() ?? null
    glance?.setKey('', '')
    if (key !== null) {
      await revoke({ key }).catch(() => {})
    }
  }
}
