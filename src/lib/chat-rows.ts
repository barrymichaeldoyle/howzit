/** Where a list that loads a page at a time has got to. */
type Loaded<Item> = { items: Item[]; done: boolean }

export type ChatRow<Message, Save> =
  | { kind: 'message'; at: number; message: Message }
  | { kind: 'save'; at: number; save: Save }

/** Whether a message is the phone's own copy, still on its way out. */
export function onItsWay(id: string): boolean {
  return id.startsWith('waiting-') || id.startsWith('outgoing-')
}

/**
 * The chat with what AI assistants saved set among the messages, oldest
 * first. Both lists come oldest first and load backwards on their own, so
 * one can reach further back than the other. Rows older than the shorter
 * one goes are held back until it catches up. Shown early, they would
 * move when the rest arrived between them.
 */
export function chatRows<
  Message extends { _id: string; at: number },
  Save extends { at: number },
>(messages: Loaded<Message>, saves: Loaded<Save>): ChatRow<Message, Save>[] {
  const from = Math.max(reach(messages), reach(saves))
  const rows: ChatRow<Message, Save>[] = []
  const waiting = saves.items.filter((save) => save.at >= from)
  let next = 0
  const addSaves = (before: number) => {
    for (; next < waiting.length; next++) {
      const save = waiting[next]
      if (save === undefined || save.at >= before) {
        return
      }
      rows.push({ kind: 'save', at: save.at, save })
    }
  }
  for (const message of messages.items) {
    if (message.at < from) {
      continue
    }
    // A message on its way has only the minute it was sent, and is always
    // the last thing said.
    addSaves(onItsWay(message._id) ? Infinity : message.at)
    rows.push({ kind: 'message', at: message.at, message })
  }
  addSaves(Infinity)
  return rows
}

/** The time a list goes back to: its oldest item, or all the way. */
export function reach(list: Loaded<{ at: number }>): number {
  if (list.done) {
    return -Infinity
  }
  return list.items[0]?.at ?? Infinity
}
