import { httpRouter } from 'convex/server'
import { internal } from './_generated/api'
import { httpAction } from './_generated/server'
import { purchaseChange } from './lib/purchase'

const http = httpRouter()

// RevenueCat calls this when a subscription starts, renews or ends. It
// sends the secret set in its dashboard as the Authorization header.
http.route({
  path: '/revenuecat',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    const secret = process.env.REVENUECAT_WEBHOOK_SECRET
    if (secret === undefined || secret === '') {
      return new Response('Not set up', { status: 503 })
    }
    if (request.headers.get('Authorization') !== `Bearer ${secret}`) {
      return new Response('Not allowed', { status: 401 })
    }
    let body: unknown
    try {
      body = await request.json()
    } catch {
      return new Response('Not JSON', { status: 400 })
    }
    const change = purchaseChange(body)
    if (change !== null) {
      await ctx.runMutation(internal.access.fromPurchase, change)
    }
    // Anything not understood is acknowledged, or it is sent again for days.
    return new Response(null, { status: 200 })
  }),
})

export default http
