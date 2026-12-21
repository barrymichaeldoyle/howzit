import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { Bubble } from '@/components/bubble'
import { Icon } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { TypingDots } from '@/components/typing-dots'
import { Spacing } from '@/constants/theme'
import { reactionOf } from '@/convex/lib/chat'
import { useSnug } from '@/hooks/use-snug'
import { useTheme } from '@/hooks/use-theme'
import { keepUnits } from '@/lib/format'
import { keyedByContent } from '@/lib/keys'
import { replyParagraphs, standsAlone, type ReplyLine } from '@/lib/reply'

type MessageBubbleProps = {
  role: 'user' | 'assistant'
  text: string
  status: 'pending' | 'done' | 'error'
  imageUrl: string | null
  // The reply says the full coach was held back, so Plus is offered.
  heldBack?: boolean
  // What the coach is doing while the reply has no words yet.
  activity?: string | null
  // A summary of the coach's thinking, live while it works.
  thinking?: string | null
  // When it was said, on the phone's clock. Null on a reply still being
  // written.
  time?: string | null
}

/** The paragraph being thought now, which is what the wait shows. */
function latestThought(thinking: string): string {
  return (
    thinking
      .trim()
      .split(/\n\s*\n/)
      .at(-1)
      ?.trim() ?? ''
  )
}

export function MessageBubble({
  role,
  text,
  status,
  imageUrl,
  heldBack = false,
  activity = null,
  thinking = null,
  time = null,
}: MessageBubbleProps) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  const thought = thinking === null ? '' : latestThought(thinking)
  const router = useRouter()
  const mine = role === 'user'
  // A reply that is one emoji is the coach reacting to the message above
  // it, so it sits against that bubble and not in one of its own.
  const reaction = !mine && status !== 'error' ? reactionOf(text) : null
  const shown = keepUnits(text)
  const paragraphs = mine ? [] : replyParagraphs(shown)
  // A reply with lists, steps or tips takes the full width. Fitting it
  // would mean measuring every row.
  const rich = paragraphs.some((lines) => lines.some(standsAlone))
  // A photo sets the width itself.
  const snug = useSnug(
    text,
    mine ? 1 : paragraphs.length,
    status !== 'pending' && imageUrl === null && !rich,
  )
  const fitted = snug.width === null ? undefined : { width: snug.width }
  if (reaction !== null) {
    return (
      <View
        accessible
        accessibilityLabel={
          time === null
            ? `Coach reacted ${reaction}`
            : `Coach reacted ${reaction} at ${time}`
        }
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
      {!mine && thinking !== null && !(status === 'pending' && text === '') && (
        <View style={[styles.thinking, { borderBottomColor: theme.separator }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            hitSlop={8}
            onPress={() => setOpen(!open)}
          >
            <ThemedText type="small" themeColor="textSecondary">
              {open ? 'Hide my thinking' : 'See my thinking'}
            </ThemedText>
          </Pressable>
          {open && (
            <ThemedText type="small" themeColor="textSecondary">
              {thinking.trim()}
            </ThemedText>
          )}
        </View>
      )}
      {/* A photo of their own still uploading has no words, and no dots. */}
      {!mine && status === 'pending' && text === '' ? (
        <View style={styles.wait}>
          <View style={styles.working}>
            <TypingDots />
            <ThemedText type="small" themeColor="textSecondary">
              {activity ?? 'Thinking'}
            </ThemedText>
          </View>
          {thought !== '' && (
            <ThemedText
              type="small"
              themeColor="textSecondary"
              accessibilityLiveRegion="polite"
            >
              {thought}
            </ThemedText>
          )}
        </View>
      ) : (
        text !== '' &&
        (mine ? (
          <ThemedText
            themeColor="onMine"
            style={fitted}
            onTextLayout={snug.onTextLayout(0)}
          >
            {shown}
          </ThemedText>
        ) : (
          // One Text per paragraph, so the space between paragraphs is
          // a small gap and not a whole empty line. List items, steps and
          // tips get rows of their own, so wrapped lines hang under the
          // words and not under the marker.
          paragraphs.map((lines, index) =>
            rich ? (
              // oxlint-disable-next-line react/no-array-index-key
              <View key={index} style={styles.block}>
                {lines.map((line, at) => (
                  <ReplyRow
                    // oxlint-disable-next-line react/no-array-index-key
                    key={at}
                    line={line}
                    faded={status === 'error'}
                  />
                ))}
              </View>
            ) : (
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
                    <LineWords line={line} />
                  </Text>
                ))}
              </ThemedText>
            ),
          )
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
      {time !== null && (
        <ThemedText
          type="small"
          themeColor={mine ? 'onMine' : 'textSecondary'}
          numeric
          style={[styles.time, mine && styles.timeMine]}
        >
          {time}
        </ThemedText>
      )}
    </Bubble>
  )
}

/** A line's label and words, with the bold parts drawn bold. */
function LineWords({ line }: { line: ReplyLine }) {
  const theme = useTheme()
  return (
    <>
      {line.lead !== null && <Text style={styles.lead}>{line.lead}</Text>}
      {keyedByContent(line.spans, (span) => span.text).map(
        ({ item: span, key }) =>
          span.bold || span.tone !== undefined ? (
            <Text
              key={key}
              style={[
                span.bold && styles.lead,
                span.tone !== undefined && {
                  color: theme[`${span.tone}Ink`],
                  fontWeight: 600,
                },
              ]}
            >
              {span.text}
            </Text>
          ) : (
            span.text
          ),
      )}
    </>
  )
}

/** One line of a rich reply: plain, a list item, a step or a tip. */
function ReplyRow({ line, faded }: { line: ReplyLine; faded: boolean }) {
  const theme = useTheme()
  const tone = faded ? 'textSecondary' : 'text'
  if (line.tip) {
    return (
      <View style={[styles.tip, { backgroundColor: `${theme.accent}1F` }]}>
        <Icon name="sparkles" color={theme.accent} size={16} />
        <ThemedText themeColor={tone} style={styles.words}>
          <LineWords line={line} />
        </ThemedText>
      </View>
    )
  }
  if (line.bullet || line.step !== null) {
    return (
      <View style={styles.item}>
        <ThemedText
          themeColor={line.step === null ? 'textSecondary' : 'accent'}
          numeric
          style={[styles.marker, line.step !== null && styles.lead]}
          accessibilityElementsHidden
          importantForAccessibility="no"
        >
          {line.step === null ? '\u2022' : `${line.step}.`}
        </ThemedText>
        <ThemedText themeColor={tone} style={styles.words}>
          <LineWords line={line} />
        </ThemedText>
      </View>
    )
  }
  return (
    <ThemedText themeColor={tone}>
      <LineWords line={line} />
    </ThemedText>
  )
}

const styles = StyleSheet.create({
  block: { gap: Spacing.one },
  working: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  wait: { gap: Spacing.two },
  thinking: {
    gap: Spacing.one,
    paddingBottom: Spacing.two,
    marginBottom: Spacing.one,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  item: { flexDirection: 'row', gap: Spacing.two },
  marker: { minWidth: 16 },
  words: { flex: 1 },
  tip: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.two + 2,
    marginVertical: 2,
  },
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
  // Tucked under the words, closer than the gap between parts of a bubble.
  time: {
    alignSelf: 'flex-end',
    marginTop: -Spacing.one,
    fontSize: 12,
    lineHeight: 16,
  },
  // `textSecondary` falls under 4.5:1 on the dark `mine`. The bubble's own
  // ink at 75% clears it in both modes.
  timeMine: { opacity: 0.75 },
})
