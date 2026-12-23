import { useIsFocused } from 'expo-router'
import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { useProfile } from '@/hooks/use-profile'
import { useSetReplyPreview } from '@/hooks/use-reminders'

/**
 * Says once, in the chat, that notifications show what the coach said.
 * Showing this is what switches them on: replies are about a person's
 * health and pass through other companies, so they are told first.
 */
export function ReplyPreviewNote({ visible }: { visible: boolean }) {
  const profile = useProfile()
  // The tab can load before it is opened, which tells nobody anything.
  const focused = useIsFocused()
  if (profile === undefined || profile === null) {
    return null
  }
  return (
    <Note
      untold={profile.replyPreview === undefined}
      visible={visible && focused}
    />
  )
}

function Note({ untold, visible }: { untold: boolean; visible: boolean }) {
  const setPreview = useSetReplyPreview()
  // Kept from the first render, so the note stays up once it has switched
  // replies on and they count as told.
  const [open, setOpen] = useState(untold)

  useEffect(() => {
    if (untold && visible) {
      void setPreview({ show: true }).catch(() => {
        // Still untold on the server, so the next visit says it again.
      })
    }
  }, [untold, visible, setPreview])

  if (!open || !visible) {
    return null
  }
  return (
    <Card style={styles.card}>
      <ThemedText type="label">Notifications now show replies</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        You can read what the coach said without opening the app. It can show on
        your lock screen, and passes through Expo and Apple or Google to reach
        your phone. You can change this in Profile.
      </ThemedText>
      <View style={styles.row}>
        <Button label="Got it" onPress={() => setOpen(false)} />
        <Button
          kind="quiet"
          label="Hide them"
          onPress={() => {
            setOpen(false)
            void setPreview({ show: false })
          }}
        />
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { marginHorizontal: Spacing.three, marginBottom: Spacing.two },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
})
