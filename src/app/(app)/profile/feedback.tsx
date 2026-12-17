import { useUser } from '@clerk/expo'
import * as Application from 'expo-application'
import { Stack, useRouter } from 'expo-router'
import { useState } from 'react'
import {
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native'
import { Button } from '@/components/button'
import { Icon } from '@/components/icon'
import { Screen } from '@/components/screen'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import type { FeedbackKind } from '@/convex/lib/feedback'
import { dictationEngineName } from '@/hooks/use-dictation'
import { useSendFeedback } from '@/hooks/use-feedback'
import { useTheme } from '@/hooks/use-theme'
import { problemText } from '@/lib/problem'

const KINDS: { kind: FeedbackKind; label: string; prompt: string }[] = [
  {
    kind: 'idea',
    label: 'Idea',
    prompt: 'What would make Howzit better for you?',
  },
  {
    kind: 'problem',
    label: 'Something’s wrong',
    prompt: 'What happened, and what did you expect?',
  },
  {
    kind: 'other',
    label: 'Other',
    prompt: 'What’s on your mind?',
  },
]

function appDetails(): string {
  const version = Application.nativeApplicationVersion ?? '?'
  const build = Application.nativeBuildVersion ?? '?'
  const system = Platform.OS === 'ios' ? 'iOS' : Platform.OS
  return `${version} (${build}), ${system} ${String(Platform.Version)}, dictation: ${dictationEngineName()}`
}

/**
 * A short form that goes straight to the people who make Howzit. The
 * person's email goes with it only when they leave the reply switch on.
 */
export default function FeedbackScreen() {
  const theme = useTheme()
  const router = useRouter()
  const { user } = useUser()
  const send = useSendFeedback()
  const email = user?.primaryEmailAddress?.emailAddress ?? null
  const [kind, setKind] = useState<FeedbackKind>('idea')
  const [text, setText] = useState('')
  const [reply, setReply] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const chosen = KINDS.find((option) => option.kind === kind) ?? KINDS[0]

  const submit = async () => {
    setError(null)
    setBusy(true)
    try {
      await send({
        kind,
        text,
        app: appDetails(),
        ...(reply && email !== null ? { replyTo: email } : {}),
      })
      setSent(true)
    } catch (caught) {
      setError(problemText(caught, 'That did not send. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  if (sent) {
    return (
      <Screen titled>
        <Stack.Screen options={{ title: 'Feedback' }} />
        <View style={styles.done}>
          <View
            style={[styles.badge, { backgroundColor: `${theme.accent}22` }]}
          >
            <Icon name="check" color={theme.accent} size={30} />
          </View>
          <ThemedText type="title" style={styles.centre}>
            Thanks, it’s on its way
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.centre}>
            {reply && email !== null
              ? `We read every message. If there’s something to say back, we’ll write to ${email}.`
              : 'We read every message.'}
          </ThemedText>
          <Button label="Done" onPress={() => router.back()} />
        </View>
      </Screen>
    )
  }

  return (
    <Screen
      titled
      footer={
        <View style={styles.footer}>
          <Button
            label={busy ? 'Sending…' : 'Send'}
            disabled={busy || text.trim() === ''}
            onPress={() => void submit()}
          />
        </View>
      }
    >
      <Stack.Screen options={{ title: 'Feedback' }} />
      <View style={styles.page}>
        <ThemedText themeColor="textSecondary">
          Tell us what to build, what’s broken, or what you like. It goes
          straight to the people who make Howzit.
        </ThemedText>

        <View style={styles.kinds} accessibilityRole="radiogroup">
          {KINDS.map((option) => {
            const on = option.kind === kind
            return (
              <Pressable
                key={option.kind}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                onPress={() => setKind(option.kind)}
                style={[
                  styles.kind,
                  {
                    backgroundColor: on
                      ? theme.accent
                      : theme.backgroundElement,
                  },
                ]}
              >
                <ThemedText
                  type="label"
                  style={on ? { color: theme.background } : undefined}
                >
                  {option.label}
                </ThemedText>
              </Pressable>
            )
          })}
        </View>

        <TextInput
          accessibilityLabel={chosen?.prompt ?? 'Your feedback'}
          placeholder={chosen?.prompt}
          placeholderTextColor={theme.textSecondary}
          selectionColor={theme.accent}
          multiline
          autoFocus
          value={text}
          onChangeText={setText}
          maxLength={4000}
          style={[
            styles.box,
            { backgroundColor: theme.backgroundElement, color: theme.text },
          ]}
        />

        {email !== null && (
          <View style={styles.reply}>
            <View style={styles.replyText}>
              <ThemedText type="label">Let us reply</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {reply
                  ? `Sends ${email} with your message`
                  : 'Your email stays out of it'}
              </ThemedText>
            </View>
            <Switch
              accessibilityLabel="Let us reply by email"
              value={reply}
              onValueChange={setReply}
              trackColor={{ true: theme.accent }}
            />
          </View>
        )}

        {/* Sent with the message too, so a report says which build and
            which dictation the phone was on. */}
        <ThemedText type="small" themeColor="textSecondary" selectable>
          {`Sent with it: Howzit ${appDetails()}`}
        </ThemedText>

        {error !== null && (
          <ThemedText
            type="small"
            themeColor="danger"
            accessibilityRole="alert"
          >
            {error}
          </ThemedText>
        )}
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  page: { gap: Spacing.four },
  footer: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  kind: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 18,
    borderCurve: 'continuous',
  },
  box: {
    minHeight: 180,
    borderRadius: 20,
    borderCurve: 'continuous',
    padding: Spacing.three,
    fontSize: 17,
    lineHeight: 23,
    textAlignVertical: 'top',
  },
  reply: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  replyText: { flex: 1, gap: 2 },
  done: {
    alignItems: 'center',
    gap: Spacing.three,
    paddingTop: Spacing.five,
  },
  badge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centre: { textAlign: 'center' },
})
