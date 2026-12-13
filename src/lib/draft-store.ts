import * as SecureStore from 'expo-secure-store'

// The answers include health notes, so they go in the keychain and not in
// a plain file. The keychain outlives a reinstall, which is why a draft
// names its owner and expires.
const KEY = 'onboarding-draft'

/** The stored draft, or null. Never throws: a draft is a convenience. */
export function readDraft(): string | null {
  try {
    return SecureStore.getItem(KEY)
  } catch {
    return null
  }
}

export function writeDraft(draft: string): void {
  try {
    SecureStore.setItem(KEY, draft)
  } catch {
    // Losing a draft costs a few taps. It must not stop the form.
  }
}

export function clearDraft(): void {
  SecureStore.deleteItemAsync(KEY).catch(() => {})
}
