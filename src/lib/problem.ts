import { ConvexError } from 'convex/values'

/**
 * The message to show for a failed mutation. A ConvexError carries one
 * written for the user. Anything else is a fault they cannot act on.
 */
export function problemText(caught: unknown, fallback: string): string {
  return caught instanceof ConvexError && typeof caught.data === 'string'
    ? caught.data
    : fallback
}
