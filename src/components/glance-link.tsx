import { useGlance } from '@/hooks/use-glance'

/**
 * Keeps the widgets and the watch signed in and up to date. Rendered only
 * once the person is signed in and onboarded, so the key is never issued
 * to a profile without targets.
 */
export function GlanceLink() {
  useGlance()
  return null
}
