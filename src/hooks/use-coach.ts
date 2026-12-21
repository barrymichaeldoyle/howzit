import { useConvexConnectionState, useMutation, useQuery } from 'convex/react'
import { ConvexError } from 'convex/values'
import { Alert } from 'react-native'
import { api } from '@/convex/_generated/api'
import type { Id } from '@/convex/_generated/dataModel'
import { localDay, localTime } from '@/convex/lib/day'
import { addOutgoing, settleOutgoing, useOutgoing } from '@/lib/outgoing'
import { problemText } from '@/lib/problem'

export type Photo = {
  uri: string
  mimeType: string
  // Taken with "Scan a label": read by the quick model and saved as a food.
  label?: boolean
}

type Message = NonNullable<
  ReturnType<typeof useQuery<typeof api.messages.list>>
>[number]

/**
 * The conversation, oldest first, with any photo still uploading at the
 * end. `undefined` while loading.
 */
export function useMessages() {
  const messages = useQuery(api.messages.list, { rich: true })
  const { outgoing, local } = useOutgoing()
  if (messages === undefined) {
    return messages
  }
  const shown =
    local.size === 0
      ? messages
      : messages.map((message) => {
          const uri = local.get(message._id)
          return uri === undefined ? message : { ...message, imageUrl: uri }
        })
  if (outgoing.length === 0) {
    return shown
  }
  return [
    ...shown,
    ...outgoing.map((message): Message => ({
      _id: `outgoing-${message.id}` as Id<'messages'>,
      day: message.day,
      at: message.at,
      role: 'user',
      text: message.text.trim(),
      status: 'pending',
      activity: null,
      thinking: null,
      heldBack: false,
      imageUrl: message.uri,
      replies: [],
      logged: null,
      workouts: [],
      plans: [],
      weights: [],
    })),
  ]
}

/** Whether the app can reach the server right now. */
export function useOnline() {
  return useConvexConnectionState().isWebSocketConnected
}

/**
 * Sends a message to the coach, uploading the photo first if there is one.
 * The reply arrives through `useMessages`.
 */
export function useSendMessage() {
  const generateUploadUrl = useMutation(api.messages.generateUploadUrl)
  // The message shows at once, marked as waiting, and stays put while the
  // client holds the mutation for a lost connection. A user message is
  // never pending on the server, so the mark cannot be mistaken.
  const send = useMutation(api.messages.send).withOptimisticUpdate(
    (store, args) => {
      const list = store.getQuery(api.messages.list, { rich: true })
      if (list === undefined || args.imageId !== undefined) {
        return
      }
      store.setQuery(api.messages.list, { rich: true }, [
        ...list,
        {
          _id: `waiting-${list.length}` as Id<'messages'>,
          day: args.day,
          // The phone's own clock at sending, read back from what it sent.
          at: new Date(`${args.day}T${args.localTime}:00`).getTime(),
          role: 'user',
          text: args.text.trim(),
          status: 'pending',
          activity: null,
          thinking: null,
          heldBack: false,
          imageUrl: null,
          replies: [],
          logged: null,
          workouts: [],
          plans: [],
          weights: [],
        },
      ])
    },
  )
  const connected = useOnline()

  return async (text: string, photo: Photo | null) => {
    if (photo !== null && !connected) {
      throw new ConvexError(
        'No signal. Your photo is still here, so send it again once you are connected.',
      )
    }
    if (photo === null && !connected) {
      // Held by the client and sent when the connection is back, so the
      // box clears now instead of waiting on a signal.
      const now = new Date()
      send({ text, day: localDay(now), localTime: localTime(now) }).catch(
        (caught: unknown) => {
          Alert.alert(
            'A message did not send',
            problemText(caught, 'Try it again.'),
          )
        },
      )
      return
    }
    if (photo === null) {
      const now = new Date()
      await send({ text, day: localDay(now), localTime: localTime(now) })
      return
    }
    // In the chat at once, while the photo goes up. By the time `send`
    // resolves, the list from the server has the message, so it does not
    // blink out and back.
    const sentAt = new Date()
    const outgoingId = addOutgoing({
      text,
      uri: photo.uri,
      day: localDay(sentAt),
      at: sentAt.getTime(),
    })
    let messageId: Id<'messages'> | null = null
    try {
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
      const now = new Date()
      messageId = await send({
        text,
        day: localDay(now),
        localTime: localTime(now),
        imageId: body.storageId,
        ...(photo.label === true ? { scan: 'label' as const } : {}),
      })
    } finally {
      settleOutgoing(outgoingId, messageId)
    }
  }
}
