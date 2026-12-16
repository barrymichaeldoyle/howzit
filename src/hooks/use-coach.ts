import { useMutation, useQuery } from 'convex/react'
import { api } from '@/convex/_generated/api'
import type { Id } from '@/convex/_generated/dataModel'
import { localDay, localTime } from '@/convex/lib/day'

export type Photo = {
  uri: string
  mimeType: string
  // Taken with "Scan a label": read by the quick model and saved as a food.
  label?: boolean
}

/** The conversation, oldest first. `undefined` while loading. */
export function useMessages() {
  return useQuery(api.messages.list, { rich: true })
}

/**
 * Sends a message to the coach, uploading the photo first if there is one.
 * The reply arrives through `useMessages`.
 */
export function useSendMessage() {
  const generateUploadUrl = useMutation(api.messages.generateUploadUrl)
  const send = useMutation(api.messages.send)

  return async (text: string, photo: Photo | null) => {
    let imageId: Id<'_storage'> | null = null
    if (photo !== null) {
      const file = await (await fetch(photo.uri)).blob()
      const upload = await fetch(await generateUploadUrl(), {
        method: 'POST',
        headers: { 'Content-Type': photo.mimeType },
        body: file,
      })
      if (!upload.ok) {
        throw new Error('The photo did not upload')
      }
      const body: { storageId: Id<'_storage'> } = await upload.json()
      imageId = body.storageId
    }
    const now = new Date()
    await send({
      text,
      day: localDay(now),
      localTime: localTime(now),
      ...(imageId === null ? {} : { imageId }),
      ...(imageId !== null && photo?.label === true
        ? { scan: 'label' as const }
        : {}),
    })
  }
}
