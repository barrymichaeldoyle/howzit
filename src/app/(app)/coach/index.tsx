import { useLocalSearchParams, useRouter } from 'expo-router'
import { useHeaderHeight } from 'expo-router/react-navigation'
import { useEffect, useState } from 'react'
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Fade } from '@/components/fade'
import { Composer } from '@/components/composer'
import { MessageBubble } from '@/components/message-bubble'
import { ThemedText } from '@/components/themed-text'
import { Spacing } from '@/constants/theme'
import { MAX_WAITING, waitingBehind } from '@/convex/lib/chat'
import { useMessages, useSendMessage, type Photo } from '@/hooks/use-coach'
import { useKeyboardVisible } from '@/hooks/use-keyboard-visible'
import { useTheme } from '@/hooks/use-theme'
import { problemText } from '@/lib/problem'

const SEND_FAILED = 'That did not send. Check your connection and try again.'

function Welcome() {
  return (
    <View style={styles.empty}>
      <ThemedText type="title">Howzit</ThemedText>
      <ThemedText themeColor="textSecondary">
        Tell me what you ate, in your own words or with a photo. I will keep the
        numbers. Tell me your goals and anything you cannot eat, and I will
        remember.
      </ThemedText>
    </View>
  )
}

export default function CoachScreen() {
  const theme = useTheme()
  const messages = useMessages()
  const sendMessage = useSendMessage()
  const [error, setError] = useState<string | null>(null)
  // Native tabs draw over the screen, and the bottom safe area includes the
  // tab bar. The keyboard covers the bar, so that room is only needed while
  // the keyboard is down.
  const keyboardVisible = useKeyboardVisible()
  const headerHeight = useHeaderHeight()

  // A message sent while the coach is writing waits its turn, so the box
  // stays open until enough are waiting.
  const waiting = waitingBehind(messages ?? [])
  const replying = waiting !== null

  const send = async (text: string, photo: Photo | null) => {
    setError(null)
    try {
      await sendMessage(text, photo)
    } catch (caught) {
      setError(problemText(caught, SEND_FAILED))
      return false
    }
    return true
  }

  // Other screens open the coach with a question to ask straight away.
  const { ask } = useLocalSearchParams<{ ask?: string }>()
  const router = useRouter()
  const ready = messages !== undefined && !replying
  useEffect(() => {
    if (ask === undefined || ask === '' || !ready) {
      return
    }
    // Cleared first, so the question is asked once.
    router.setParams({ ask: '' })
    sendMessage(ask, null).catch((caught: unknown) => {
      setError(problemText(caught, SEND_FAILED))
    })
  }, [ask, ready, router, sendMessage])

  return (
    <SafeAreaView
      edges={keyboardVisible ? [] : ['bottom']}
      style={[styles.screen, { backgroundColor: theme.background }]}
    >
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        // The header sits above this view, so the keyboard's overlap is
        // measured from below it.
        keyboardVerticalOffset={headerHeight}
      >
        <View style={styles.screen}>
          {messages?.length === 0 ? (
            <Welcome />
          ) : (
            // Inverted, newest first: the list stays pinned to the latest
            // message as replies grow and as the keyboard opens.
            <FlatList
              inverted
              data={messages?.toReversed() ?? []}
              keyExtractor={(message) => message._id}
              renderItem={({ item }) => <MessageBubble {...item} />}
              contentContainerStyle={styles.messages}
              keyboardDismissMode="interactive"
            />
          )}
          <Fade color={theme.background} edge="top" />
        </View>
        {error !== null && (
          <ThemedText
            type="label"
            themeColor="accent"
            style={styles.error}
            accessibilityRole="alert"
          >
            {error}
          </ThemedText>
        )}
        <Composer
          disabled={waiting !== null && waiting >= MAX_WAITING}
          suggest={!keyboardVisible}
          onSend={send}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  messages: { padding: Spacing.three, gap: Spacing.two },
  empty: {
    flex: 1,
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
  },
  error: { paddingHorizontal: Spacing.three },
})
