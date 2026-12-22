import {
  insertAtTop,
  useConvexConnectionState,
  useMutation,
  usePaginatedQuery,
  useQuery,
  type PaginatedQueryItem,
} from 'convex/react'
import { ConvexError } from 'convex/values'
import { Alert } from 'react-native'
import { api } from '@/convex/_generated/api'
import type { Id } from '@/convex/_generated/dataModel'
import { localDay, localTime } from '@/convex/lib/day'
import { chatRows, reach } from '@/lib/chat-rows'
import { addOutgoing, settleOutgoing, useOutgoing } from '@/lib/outgoing'
import { problemText } from '@/lib/problem'

export type Photo = {
  uri: string
  mimeType: string
  // Taken with "Scan a label": read by the quick model and saved as a food.
  label?: boolean
}

type Message = PaginatedQueryItem<typeof api.messages.page>

// A screen and a bit of chat. Each message reads its cards fresh, so a
// page costs a few reads per message.
const PAGE_SIZE = 30

/**
 * The conversation, oldest first, with any photo still uploading at the
 * end. `messages` is `undefined` while the first page loads. `loadOlder`
 * fetches the page before the oldest one shown, back to the very first
 * message.
 */
function useMessages() {
  const { results, status, loadMore } = usePaginatedQuery(
    api.messages.page,
    { rich: true },
    { initialNumItems: PAGE_SIZE },
  )
  const { outgoing, local } = useOutgoing()
  const loadOlder = () => {
    loadMore(PAGE_SIZE)
  }
  return {
    messages:
      status === 'LoadingFirstPage'
        ? undefined
        : withOutgoing(results.toReversed(), outgoing, local),
    status,
    loadOlder,
  }
}

/**
 * The whole chat, oldest first: the messages, and what AI assistants saved
 * set among them. `rows` is what to draw, and `undefined` until both have
 * loaded, so a save does not push in above the messages. `messages` is
 * every message loaded.
 */
export function useChat() {
  const { messages, status, loadOlder } = useMessages()
  const saves = usePaginatedQuery(
    api.assistant.saves,
    {},
    { initialNumItems: PAGE_SIZE },
  )
  if (messages === undefined || saves.status === 'LoadingFirstPage') {
    return {
      messages: undefined,
      rows: undefined,
      status: 'LoadingFirstPage' as const,
      loadOlder,
    }
  }
  const said = { items: messages, done: status === 'Exhausted' }
  const saved = {
    items: saves.results.toReversed(),
    done: saves.status === 'Exhausted',
  }
  return {
    messages,
    rows: chatRows(said, saved),
    status:
      status === 'LoadingMore' || saves.status === 'LoadingMore'
        ? ('LoadingMore' as const)
        : said.done && saved.done
          ? ('Exhausted' as const)
          : ('CanLoadMore' as const),
    // Only the list that stops short needs its next page.
    loadOlder: () => {
      if (!said.done && reach(said) >= reach(saved)) {
        loadOlder()
      } else {
        saves.loadMore(PAGE_SIZE)
      }
    },
  }
}

/** One record of what an AI assistant saved. */
export type AssistantSave = PaginatedQueryItem<typeof api.assistant.saves>

/**
 * The newest few messages, oldest first and without their cards. Enough
 * for the Today screen to show the last reply and to know whether one is
 * being written. `undefined` while loading.
 */
export function useRecentMessages() {
  return useQuery(api.messages.recent)
}

function withOutgoing(
  messages: Message[],
  outgoing: ReturnType<typeof useOutgoing>['outgoing'],
  local: ReturnType<typeof useOutgoing>['local'],
): Message[] {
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

// An optimistic update runs again whenever the server sends news while the
// message is on its way. Keyed on the arguments, which stay the same object
// each time, the stand-in keeps one id and its bubble is not drawn twice.
const waitingIds = new WeakMap<object, Id<'messages'>>()
let waitingCount = 0

function waitingId(args: object): Id<'messages'> {
  const known = waitingIds.get(args)
  if (known !== undefined) {
    return known
  }
  waitingCount += 1
  const made = `waiting-${waitingCount}` as Id<'messages'>
  waitingIds.set(args, made)
  return made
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
      if (args.imageId !== undefined) {
        return
      }
      const _id = waitingId(args)
      const text = args.text.trim()
      insertAtTop({
        paginatedQuery: api.messages.page,
        argsToMatch: { rich: true },
        localQueryStore: store,
        item: {
          _id,
          day: args.day,
          // The phone's own clock at sending, read back from what it sent.
          at: new Date(`${args.day}T${args.localTime}:00`).getTime(),
          role: 'user',
          text,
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
      })
      // The Today screen counts waiting messages from its own short list.
      const recent = store.getQuery(api.messages.recent, {})
      if (recent !== undefined) {
        store.setQuery(api.messages.recent, {}, [
          ...recent,
          { _id, day: args.day, role: 'user', text, status: 'pending' },
        ])
      }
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

/**
 * The person's messages that match the words, best match first. `allowed`
 * is false off Plus, decided on the server. `undefined` while loading.
 */
export function useSearchMessages(words: string) {
  return useQuery(api.messages.search, { words })
}
