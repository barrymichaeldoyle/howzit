/**
 * Pairs each item with a React key built from its content. A repeat of the
 * same content gets a count after it, so two identical lines still have
 * different keys without falling back to their place in the list.
 */
export function keyedByContent<T>(
  items: readonly T[],
  content: (item: T) => string,
): { item: T; key: string }[] {
  const seen = new Map<string, number>()
  return items.map((item) => {
    const text = content(item)
    const count = seen.get(text) ?? 0
    seen.set(text, count + 1)
    return { item, key: `${text}#${String(count)}` }
  })
}
