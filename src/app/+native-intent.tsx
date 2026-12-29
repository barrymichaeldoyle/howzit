import { openingPath } from '@/lib/return-link'

export function redirectSystemPath({
  path,
  initial,
}: {
  path: string
  initial: boolean
}): string | null {
  return openingPath(path, initial)
}
