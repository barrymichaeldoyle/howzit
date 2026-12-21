import { useEffect, useRef, useState, type ComponentRef } from 'react'
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native'
import { Fade } from '@/components/fade'
import { Icon } from '@/components/icon'
import { ThemedText } from '@/components/themed-text'
import { VoiceMeter } from '@/components/voice-meter'
import { Spacing } from '@/constants/theme'
import type { Photo } from '@/hooks/use-coach'
import { useDictation } from '@/hooks/use-dictation'
import { usePhotoPicker } from '@/hooks/use-photo-picker'
import { useTheme } from '@/hooks/use-theme'

function nextFrame() {
  return new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve())
  })
}

// One-tap messages, offered while the box is empty.
const SUGGESTIONS = [
  'What should I eat next?',
  'Plan my training for this week',
  "Plan tomorrow's meals",
  'How is my week going?',
  'I have entered an event',
]

// A chip that starts a sentence for the person to finish.
export type Starter = { label: string; text: string }

type ComposerProps = {
  disabled: boolean
  // Sentence openers shown in place of the one-tap messages.
  starters?: Starter[]
  placeholder?: string
  // Whether to offer one-tap messages above the box.
  suggest: boolean
  // Short answers to the coach's last question. A tap sends one, and they
  // take the place of the usual one-tap messages.
  answers?: string[]
  // Words to put in the box for the person to finish. A new `id` puts
  // them in again, even when the words are the same.
  draft?: { text: string; id: number }
  // Resolves to whether the message was accepted. On false the draft stays.
  onSend: (text: string, photo: Photo | null) => Promise<boolean>
  // Whether the box draws its own soft edge above it. Off when the screen
  // docks something over the box and fades above both instead.
  fade?: boolean
}

// Chips sit docked above the keyboard on every screen with a composer, so
// at the largest text sizes they stop growing before they crowd it out.
const CHIP_TEXT_SCALE = 1.4

export function Composer({
  disabled,
  suggest,
  starters,
  placeholder = 'What did you eat?',
  draft,
  answers,
  onSend,
  fade = true,
}: ComposerProps) {
  const theme = useTheme()
  const [text, setText] = useState('')
  const [photo, setPhoto] = useState<Photo | null>(null)
  const [sending, setSending] = useState(false)
  const input = useRef<ComponentRef<typeof TextInput>>(null)
  const [choosing, setChoosing] = useState(false)
  const pickPhoto = usePhotoPicker(setPhoto)
  const dictation = useDictation(setText)
  const [drafted, setDrafted] = useState(draft?.id)
  if (draft !== undefined && draft.id !== drafted) {
    setDrafted(draft.id)
    setText(draft.text)
  }
  useEffect(() => {
    if (drafted !== undefined) {
      input.current?.focus()
    }
  }, [drafted])

  const blocked = disabled || sending
  const empty = text.trim() === '' && photo === null

  const submit = async (message: string) => {
    // Words still on their way from the recogniser would otherwise land in
    // the box after it has been cleared.
    dictation.discard()
    setSending(true)
    // Cleared at once, as a chat app does. The message shows in the chat
    // while it goes, and comes back here if it does not.
    const outgoingPhoto = photo
    setText('')
    setPhoto(null)
    // Clearing through the native command as well makes iOS measure the
    // box again. With the state change alone a tall box stays tall.
    input.current?.clear()
    // The message joins the chat a frame later, so the box is seen to
    // empty first and the words read as moving up into the conversation.
    await nextFrame()
    const sent = await onSend(message, outgoingPhoto)
    if (!sent) {
      // Unless they have started on something else meanwhile.
      setText((typed) => (typed === '' ? message : typed))
      setPhoto((chosen) => chosen ?? outgoingPhoto)
    }
    setSending(false)
  }

  return (
    <View style={styles.composer}>
      {fade && <Fade color={theme.background} edge="above" />}
      {photo !== null && (
        <View style={styles.preview}>
          <Image
            source={{ uri: photo.uri }}
            style={styles.thumbnail}
            accessibilityLabel={
              photo.label === true ? 'Nutrition label to send' : 'Photo to send'
            }
          />
          {photo.label === true && (
            <ThemedText type="label" themeColor="textSecondary">
              Nutrition label
            </ThemedText>
          )}
          <Pressable
            accessibilityRole="button"
            onPress={() => setPhoto(null)}
            hitSlop={8}
          >
            <ThemedText type="label" themeColor="accent">
              Remove photo
            </ThemedText>
          </Pressable>
        </View>
      )}
      {suggest && empty && !blocked && !choosing && !dictation.listening && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          // Out to the screen edges, so a chip that is cut off reads as
          // more to scroll to and not as a clipped row.
          style={styles.bleed}
          contentContainerStyle={[styles.sources, styles.inset]}
        >
          {(answers === undefined ? starters : undefined)?.map((starter) => (
            <Pressable
              key={starter.label}
              accessibilityRole="button"
              accessibilityHint="Starts a message for you to finish"
              onPress={() => {
                setText(starter.text)
                input.current?.focus()
              }}
              style={[
                styles.source,
                { backgroundColor: theme.backgroundElement },
              ]}
            >
              <ThemedText type="label" maxFontSizeMultiplier={CHIP_TEXT_SCALE}>
                {starter.label}
              </ThemedText>
            </Pressable>
          ))}
          {answers?.map((answer) => (
            <Pressable
              key={answer}
              accessibilityRole="button"
              accessibilityHint="Sends this answer"
              onPress={() => void submit(answer)}
              style={[styles.source, { backgroundColor: theme.accent }]}
            >
              <ThemedText
                type="label"
                themeColor="onAccent"
                maxFontSizeMultiplier={CHIP_TEXT_SCALE}
              >
                {answer}
              </ThemedText>
            </Pressable>
          ))}
          {starters === undefined &&
            answers === undefined &&
            SUGGESTIONS.map((suggestion) => (
              <Pressable
                key={suggestion}
                accessibilityRole="button"
                onPress={() => void submit(suggestion)}
                style={[
                  styles.source,
                  { backgroundColor: theme.backgroundElement },
                ]}
              >
                <ThemedText
                  type="label"
                  maxFontSizeMultiplier={CHIP_TEXT_SCALE}
                >
                  {suggestion}
                </ThemedText>
              </Pressable>
            ))}
        </ScrollView>
      )}
      {choosing && (
        <View style={[styles.sources, styles.wrap]}>
          {(
            [
              ['camera', 'Take photo'],
              ['library', 'Choose from library'],
              ['label', 'Scan a label'],
            ] as const
          ).map(([source, label]) => (
            <Pressable
              key={source}
              accessibilityRole="button"
              onPress={() => {
                setChoosing(false)
                void pickPhoto(source)
              }}
              style={[
                styles.source,
                { backgroundColor: theme.backgroundElement },
              ]}
            >
              <ThemedText type="label">{label}</ThemedText>
            </Pressable>
          ))}
        </View>
      )}
      {dictation.listening && (
        <VoiceMeter
          hint={
            text.trim() === ''
              ? 'Say it as you would to a friend, like “two eggs on toast and a flat white”.'
              : null
          }
        />
      )}
      {dictation.error !== null && (
        <ThemedText type="small" themeColor="accent" accessibilityRole="alert">
          {dictation.error}
        </ThemedText>
      )}
      <View style={styles.row}>
        {dictation.listening ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel dictation"
            accessibilityHint="Puts back what was in the box before"
            onPress={dictation.cancel}
            style={[styles.round, { backgroundColor: theme.backgroundElement }]}
          >
            <Icon name="close" color={theme.textSecondary} />
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add a photo"
            accessibilityState={{ expanded: choosing }}
            onPress={() => setChoosing(!choosing)}
            disabled={blocked}
            style={[styles.round, { backgroundColor: theme.backgroundElement }]}
          >
            <Icon name="plus" color={theme.textSecondary} />
          </Pressable>
        )}
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={dictation.listening ? 'Listening…' : placeholder}
          placeholderTextColor={theme.textSecondary}
          selectionColor={theme.accent}
          accessibilityLabel="Message"
          multiline
          // The row has a fixed height until the text wraps, and an
          // empty box does not grow for a tall placeholder.
          maxFontSizeMultiplier={1.25}
          maxLength={2000}
          ref={input}
          // Tapping into the box while listening is to fix a word, so the
          // listening stops and nothing is sent.
          onFocus={dictation.stop}
          style={[
            styles.input,
            { color: theme.text, backgroundColor: theme.backgroundElement },
          ]}
        />
        {/* One slot, as in Messages: the microphone while the box is
            empty, the send button once there is something to send. */}
        {dictation.listening || empty ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              dictation.listening ? 'Send' : 'Dictate a message'
            }
            accessibilityHint={
              dictation.listening
                ? 'Stops listening and sends what you said'
                : undefined
            }
            onPress={() =>
              dictation.listening
                ? dictation.stopThen((said) => {
                    if (said.trim() !== '' || photo !== null) {
                      void submit(said)
                    }
                  })
                : void dictation.start(text)
            }
            disabled={blocked}
            style={[
              styles.round,
              {
                backgroundColor: dictation.listening
                  ? theme.accent
                  : theme.backgroundElement,
              },
            ]}
          >
            <Icon
              name={dictation.listening ? 'send' : 'mic'}
              color={dictation.listening ? theme.onAccent : theme.textSecondary}
            />
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send"
            accessibilityState={{ disabled: blocked }}
            onPress={() => void submit(text)}
            disabled={blocked}
            style={[
              styles.round,
              { backgroundColor: theme.accent },
              blocked && styles.dimmed,
            ]}
          >
            <Icon name="send" color={theme.onAccent} />
          </Pressable>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  composer: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    gap: Spacing.two,
  },
  preview: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  thumbnail: { width: 56, height: 56, borderRadius: 10 },
  sources: { flexDirection: 'row', gap: Spacing.two },
  wrap: { flexWrap: 'wrap' },
  bleed: { marginHorizontal: -Spacing.three },
  inset: { paddingHorizontal: Spacing.three },
  source: {
    minHeight: 44,
    borderRadius: 22,
    paddingHorizontal: Spacing.three,
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 140,
    borderRadius: 22,
    paddingHorizontal: Spacing.three,
    paddingTop: 11,
    paddingBottom: 11,
    fontSize: 17,
    lineHeight: 22,
  },
  dimmed: { opacity: 0.4 },
})
