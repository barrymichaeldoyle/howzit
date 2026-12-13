import { v } from 'convex/values'
import { query } from './_generated/server'
import { floorFrom } from './lib/release'

/**
 * The oldest app this backend still serves, and where to get a newer one.
 * Open to anyone, because the check runs before sign-in. The floors are
 * deployment settings, so raising one needs no deploy:
 *
 *   npx convex env set MIN_IOS_BUILD 12 --prod
 */
export const requirements = query({
  args: { platform: v.union(v.literal('ios'), v.literal('android')) },
  handler: (_ctx, args) => {
    const ios = args.platform === 'ios'
    return {
      minBuild: floorFrom(
        ios ? process.env.MIN_IOS_BUILD : process.env.MIN_ANDROID_BUILD,
      ),
      minBundle: floorFrom(process.env.MIN_BUNDLE),
      storeUrl:
        (ios ? process.env.IOS_UPDATE_URL : process.env.ANDROID_UPDATE_URL) ??
        null,
    }
  },
})
