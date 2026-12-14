import { useRouter } from 'expo-router'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { Bubble } from '@/components/bubble'
import { ThemedText } from '@/components/themed-text'
import { TypingDots } from '@/components/typing-dots'
import { Spacing } from '@/constants/theme'
import { reactionOf } from '@/convex/lib/chat'
import { useSnug } from '@/hooks/use-snug'
import { useTheme } from '@/hooks/use-theme'
import { keepUnits } from '@/lib/format'
import { replyParagraphs } from '@/lib/reply'

type MessageBubbleProps = {
  role: 'user' | 'assistant'
  text: string
  status: 'pending' | 'done' | 'error'
  imageUrl: string | null
  // The reply says the full coach was held back, so Plus is offered.
  heldBack?: boolean
}

export function MessageBubble({
  role,
  text,
  status,
  imageUrl,
  heldBack = false,
}: MessageBubbleProps) {
  const theme = useTheme()
  const router = useRouter()
  const mine = role === 'user'
  // A reply that is one emoji is the coach reacting to the message above
  // it, so it sits against that bubble and not in one of its own.
  const reaction = !mine && status !== 'error' ? reactionOf(text) : null
  const shown = keepUnits(text)
  const paragraphs = mine ? [] : replyParagraphs(shown)
  // A photo sets the width itself.
  const snug = useSnug(
    text,
    mine ? 1 : paragraphs.length,
    status !== 'pending' && imageUrl === null,
  )
  const fitted = snug.width === null ? undefined : { width: snug.width }
  if (reaction !== null) {
    return (
      <View
        accessible
        accessibilityLabel={`Coach reacted ${reaction}`}
        style={[styles.reaction, { backgroundColor: theme.backgroundElement }]}
      >
        <Text style={styles.emoji}>{reaction}</Text>
      </View>
    )
  }
  return (
    <Bubble mine={mine}>
      {imageUrl !== null && (
        <Image
          source={{ uri: imageUrl }}
          style={styles.image}
          accessibilityLabel="Photo you sent"
        />
      )}
      {status === 'pending' && text === '' ? (
        <TypingDots />
      ) : (
        text !== '' &&
        (mine ? (
          <ThemedText
            themeColor="onAccent"
            style={fitted}
            onTextLayout={snug.onTextLayout(0)}
          >
            {shown}
          </ThemedText>
        ) : (
          // One Text per paragraph, so the space between paragraphs is
          // a small gap and not a whole empty line.
          paragraphs.map((lines, index) => (
            <ThemedText
              // Paragraphs only ever grow at the end while a reply is
              // being written, so the position is a stable key.
              // oxlint-disable-next-line react/no-array-index-key
              key={index}
              themeColor={status === 'error' ? 'textSecondary' : 'text'}
              style={fitted}
              onTextLayout={snug.onTextLayout(index)}
            >
              {lines.map((line, at) => (
                // oxlint-disable-next-line react/no-array-index-key
                <Text key={at}>
                  {at > 0 && '\n'}
                  {line.bullet && '\u2022  '}
                  {line.lead !== null && (
                    <Text style={styles.lead}>{line.lead}</Text>
                  )}
                  {line.spans.map((span, place) =>
                    span.bold ? (
                      // oxlint-disable-next-line react/no-array-index-key
                      <Text key={place} style={styles.lead}>
                        {span.text}
                      </Text>
                    ) : (
                      span.text
                    ),
                  )}
                </Text>
              ))}
            </ThemedText>
          ))
        ))
      )}
      {heldBack && (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => router.push('/plus')}
        >
          <ThemedText type="label" themeColor="accent">
            See Plus
          </ThemedText>
        </Pressable>
      )}
    </Bubble>
  )
}

const styles = StyleSheet.create({
  image: { width: 220, height: 220, borderRadius: 12 },
  lead: { fontWeight: 600 },
  // Under the right-hand end of the person's bubble, closer than the gap
  // between messages.
  reaction: {
    alignSelf: 'flex-end',
    marginTop: -Spacing.one,
    marginRight: Spacing.two,
    borderRadius: 14,
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
  },
  emoji: { fontSize: 18 },
})
