import type { AuthConfig } from 'convex/server'

// The Clerk Frontend API URL. Set it on the deployment with
// `npx convex env set CLERK_JWT_ISSUER_DOMAIN https://...`.
const domain = process.env.CLERK_JWT_ISSUER_DOMAIN
if (domain === undefined) {
  throw new Error('CLERK_JWT_ISSUER_DOMAIN is not set on this deployment')
}

export default {
  // `applicationID` must match the `aud` claim of the Clerk JWT template
  // named "convex".
  providers: [{ domain, applicationID: 'convex' }],
} satisfies AuthConfig
