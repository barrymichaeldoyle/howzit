// Garmin's sign-in page ends on `howzit://garmin?result=…`.
const GARMIN_RETURN = /^(?:howzit:\/\/)?\/*garmin\/?(?:\?|$)/

/**
 * Where a link from outside opens the app. Android hands Garmin's return
 * link to the router as well as to the code waiting for it, and it is not
 * a screen. The app stays where it was, so onboarding keeps its place.
 * When Android closed the app meanwhile, nothing is waiting, so it opens on
 * the screen that shows the connection.
 */
export function openingPath(path: string, initial: boolean): string | null {
  if (!GARMIN_RETURN.test(path)) {
    return path
  }
  return initial ? '/profile/garmin' : null
}
