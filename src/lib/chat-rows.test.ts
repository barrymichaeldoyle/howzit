import { describe, expect, it } from 'vitest'
import { chatRows } from './chat-rows'

const message = (at: number, _id = `m${at}`) => ({ _id, at })
const save = (at: number) => ({ at })
const order = (rows: ReturnType<typeof chatRows>) =>
  rows.map((row) => `${row.kind} ${row.at}`)

describe('chatRows', () => {
  it('sets saves among the messages by time', () => {
    const rows = chatRows(
      { items: [message(1), message(5)], done: true },
      { items: [save(3), save(9)], done: true },
    )
    expect(order(rows)).toEqual(['message 1', 'save 3', 'message 5', 'save 9'])
  })

  it('holds back saves from before the oldest message loaded', () => {
    const rows = chatRows(
      { items: [message(5)], done: false },
      { items: [save(3), save(6)], done: true },
    )
    expect(order(rows)).toEqual(['message 5', 'save 6'])
  })

  it('holds back messages from before the oldest save loaded', () => {
    const rows = chatRows(
      { items: [message(1), message(5)], done: true },
      { items: [save(4)], done: false },
    )
    expect(order(rows)).toEqual(['save 4', 'message 5'])
  })

  it('keeps a message on its way at the end', () => {
    const rows = chatRows(
      { items: [message(5, 'waiting-1')], done: true },
      { items: [save(6)], done: true },
    )
    expect(order(rows)).toEqual(['save 6', 'message 5'])
  })

  it('shows saves in a chat with no messages', () => {
    const rows = chatRows(
      { items: [], done: true },
      { items: [save(1)], done: true },
    )
    expect(order(rows)).toEqual(['save 1'])
  })
})
