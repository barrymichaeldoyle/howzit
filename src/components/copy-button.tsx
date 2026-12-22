import * as Clipboard from 'expo-clipboard'
import * as Haptics from 'expo-haptics'
import { useEffect, useState } from 'react'
import { AccessibilityInfo } from 'react-native'
import { Button } from '@/components/button'

type CopyButtonProps = {
  text: string
  label: string
  // Read out to a screen reader once the copy lands, e.g. "Address copied".
  announcement: string
  kind?: 'primary' | 'quiet'
}

// Long enough to read, short enough that a second tap soon after still
// says Copy.
const COPIED_FOR_MS = 2000

/**
 * Copies text in one tap and says so on the button itself. Android 13 and
 * later also show their own clipboard notice, which is fine alongside it.
 */
export function CopyButton({
  text,
  label,
  announcement,
  kind = 'quiet',
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) {
      return
    }
    const timer = setTimeout(() => setCopied(false), COPIED_FOR_MS)
    return () => clearTimeout(timer)
  }, [copied])

  const copy = async () => {
    await Clipboard.setStringAsync(text)
    setCopied(true)
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    AccessibilityInfo.announceForAccessibility(announcement)
  }

  return (
    <Button
      kind={kind}
      label={copied ? 'Copied' : label}
      accessibilityHint="Copies to the clipboard"
      onPress={() => void copy()}
    />
  )
}
