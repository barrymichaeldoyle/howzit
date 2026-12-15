import { useAction, useMutation, useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'

/** The person's tokens for AI assistants, newest first. */
export function useAccessTokens() {
  return useQuery(api.accessTokens.list)
}

/** Makes a token and returns it, the only time it is ever shown. */
export function useCreateAccessToken() {
  return useAction(api.accessTokens.create)
}

export function useRevokeAccessToken() {
  return useMutation(api.accessTokens.revoke)
}
