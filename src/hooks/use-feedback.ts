import { useMutation } from 'convex/react'
import { api } from '@/convex/_generated/api'

/** Sends feedback from Profile to the people who make Howzit. */
export function useSendFeedback() {
  return useMutation(api.feedback.send)
}
