import { useRouter } from 'expo-router'
import { Pressable, StyleSheet, View } from 'react-native'
import { Card } from '@/components/card'
import { Icon } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { TypingDots } from '@/components/typing-dots'
import { Spacing } from '@/constants/theme'
import { reactionOf } from '@/convex/lib/chat'
import { greeting } from '@/convex/lib/greeting'
import type { SleepKind } from '@/convex/lib/person'
import { useRecentMessages } from '@/hooks/use-coach'
import { useTheme } from '@/hooks/use-theme'
import { sentenceLines } from '@/lib/format'
import { keyedByContent } from '@/lib/keys'
import { previewSpans } from '@/lib/reply'

type CoachNoteProps = {
  today: string
  name: string | undefined
  // The hour on the person's clock.
  hour: number
  // Whether anything is logged today, which changes what the coach asks.
  logged: boolean
  // Days since anything was last logged. Null when nothing ever was.
  daysAway: number | null
  // Last night's sleep from Apple Health, and how they usually sleep.
  sleepMinutes: number | null
  sleep?: SleepKind
}

/**
 * The coach's side of the home screen: its latest reply from today, as it
 * is being written, or a greeting before anything has been said. Tapping
 * it opens the whole conversation.
 */
export function CoachNote({
  today,
  name,
  hour,
  logged,
  daysAway,
  sleepMinutes,
  sleep,
}: CoachNoteProps) {
  const router = useRouter()
  const theme = useTheme()
  const messages = useRecentMessages()
  if (messages === undefined) {
    return null
  }
  // The newest reply, which is not the newest message when the person has
  // sent more while it was being written.
  const last = messages.findLast((message) => message.role === 'assistant')
  // An emoji reaction is not a note to read, so the card keeps the last
  // reply in words and shows the reaction beside the label.
  const reaction =
    last !== undefined && last.status === 'done' && last.day === today
      ? reactionOf(last.text)
      : null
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
              ? sentenceLines(
                  greeting({
                    name,
                    hour,
                    logged,
                    daysAway,
                    sleepMinutes,
                    sleep,
                  }),
                )
              : keyedByContent(
                  previewSpans(reply.text),
                  (span) => span.text,
                ).map(({ item: span, key }) =>
                  span.bold || span.tone !== undefined ? (
                    <ThemedText
                      key={key}
                      style={[
                        span.bold && styles.bold,
                        span.tone !== undefined && {
                          color: theme[`${span.tone}Ink`],
                          fontWeight: 600,
                        },
                      ]}
                    >
                      {span.text}
                    </ThemedText>
                  ) : (
                    span.text
                  ),
                )}
          </ThemedText>
        )}
      </Card>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  note: { gap: Spacing.one },
  bold: { fontWeight: 700 },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
})
