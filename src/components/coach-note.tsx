import { useRouter } from 'expo-router'
import { Pressable, StyleSheet, View } from 'react-native'
import { Card } from '@/components/card'
import { Icon } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { TypingDots } from '@/components/typing-dots'
import { Spacing } from '@/constants/theme'
import { reactionOf } from '@/convex/lib/chat'
import { useMessages } from '@/hooks/use-coach'
import { useTheme } from '@/hooks/use-theme'
import { sentenceLines } from '@/lib/format'

type CoachNoteProps = {
  today: string
  name: string | undefined
  // Whether anything is logged today, which changes what the coach asks.
  logged: boolean
}

function greeting(name: string | undefined, logged: boolean): string {
  const hour = new Date().getHours()
  const part = hour < 12 ? 'Morning' : hour < 18 ? 'Afternoon' : 'Evening'
  const hello = name === undefined ? `${part}.` : `${part}, ${name}.`
  return logged
    ? `${hello} Tell me when you eat or train and I will keep count.`
    : `${hello} What have you eaten so far today?`
}

/**
 * The coach's side of the home screen: its latest reply from today, as it
 * is being written, or a greeting before anything has been said. Tapping
 * it opens the whole conversation.
 */
export function CoachNote({ today, name, logged }: CoachNoteProps) {
  const router = useRouter()
  const theme = useTheme()
  const messages = useMessages()
  if (messages === undefined) {
    return null
  }
  // The newest reply, which is not the newest message when the person has
  // sent more while it was being written.
  const last = messages.findLast((message) => message.role === 'assistant')
  // An emoji reaction is not a note to read, so the card keeps the last
  // reply in words and shows the reaction beside the label.
  const reaction =
    last !== undefined && last.status === 'done' ? reactionOf(last.text) : null
  const worded = messages.findLast(
    (message) =>
      message.role === 'assistant' && reactionOf(message.text) === null,
  )
  const reply = worded !== undefined && worded.day === today ? worded : null
  const waiting = last?.status === 'pending' && last.text === ''
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens the conversation with the coach"
      onPress={() => router.navigate('/coach')}
    >
      <Card style={styles.note}>
        <View style={styles.head}>
          <ThemedText type="label" themeColor="accent">
            {reaction === null ? 'Coach' : `Coach ${reaction}`}
          </ThemedText>
          <Icon name="forward" color={theme.textSecondary} size={18} />
        </View>
        {waiting ? (
          <TypingDots />
        ) : (
          <ThemedText
            numberOfLines={4}
            themeColor={reply?.status === 'error' ? 'textSecondary' : 'text'}
          >
            {reply === null
              ? sentenceLines(greeting(name, logged))
              : reply.text}
          </ThemedText>
        )}
      </Card>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  note: { gap: Spacing.one },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
})
