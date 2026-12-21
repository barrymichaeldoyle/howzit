import { useState } from 'react'
import { useWindowDimensions, type TextLayoutEvent } from 'react-native'
import { balancedWidth, snugWidth } from '@/lib/snug'

type Measured = {
  key: string
  // Lines and widest line per part, as first laid out at full width.
  parts: Record<number, { lines: number; width: number }>
  // A narrower width on trial, to even out the lines.
  trying: number | null
  width: number | null
}

const fresh = (key: string): Measured => ({
  key,
  parts: {},
  trying: null,
  width: null,
})

/**
 * Fits a box to the text inside it. Wrapped text otherwise leaves its box
 * at full width with a ragged gap down one side. A single short part is
 * also balanced, so no word is left alone on the last line.
 *
 * `text` is the words in the box. `count` is how many Text parts report in. Text that
 * is still being written is left alone with `on` false, or every word
 * would move the box.
 */
export function useSnug(text: string, count: number, on = true) {
  // A width measured at one text size squeezes the words at a larger one,
  // so a change in Settings measures again.
  const { fontScale } = useWindowDimensions()
  const key = `${fontScale} ${text}`
  const [state, setState] = useState(() => fresh(key))
  // New text is measured from scratch.
  const now = state.key === key ? state : fresh(key)

  const onTextLayout = (index: number) => (event: TextLayoutEvent) => {
    const { lines } = event.nativeEvent
    if (!on) {
      return
    }
    setState((was) => {
      const current = was.key === key ? was : fresh(key)
      if (current.width !== null) {
        return current
      }
      if (current.trying !== null) {
        // The trial holds if it did not cost another line.
        const first = current.parts[0]
        const held = first !== undefined && lines.length <= first.lines
        return {
          ...current,
          trying: null,
          width: held ? snugWidth(lines) : (first?.width ?? null),
        }
      }
      const parts = {
        ...current.parts,
        [index]: { lines: lines.length, width: snugWidth(lines) },
      }
      if (Object.keys(parts).length < count) {
        return { ...current, parts }
      }
      const trying = count === 1 ? balancedWidth(lines) : null
      if (trying !== null) {
        return { ...current, parts, trying }
      }
      return {
        ...current,
        parts,
        width: Math.max(...Object.values(parts).map((part) => part.width)),
      }
    })
  }

  return { width: on ? (now.trying ?? now.width) : null, onTextLayout }
}
