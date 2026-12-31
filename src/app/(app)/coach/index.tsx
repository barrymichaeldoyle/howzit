import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useHeaderHeight } from 'expo-router/react-navigation'
import { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  type FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  View,
} from 'react-native'
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Fade } from '@/components/fade'
import { BackToToday } from '@/components/back-to-today'
import { HideKeyboard } from '@/components/hide-keyboard'
import { SearchButton } from '@/components/search-button'
import { AssistantSaved, SavedCards } from '@/components/assistant-save'
import { ActiveWorkout } from '@/components/active-workout'
import { Composer } from '@/components/composer'
import { MessageBubble } from '@/components/message-bubble'
import { ReplyPreviewNote } from '@/components/reply-preview-note'
import { ThemedText } from '@/components/themed-text'
import { ARRIVE_MS, EASE_OUT } from '@/constants/motion'
import { Spacing } from '@/constants/theme'
import { MAX_WAITING, waitingBehind } from '@/convex/lib/chat'
import {
  useChat,
  useOnline,
  useSendMessage,
  type Photo,
} from '@/hooks/use-coach'
import { useKeyboardVisible } from '@/hooks/use-keyboard-visible'
import { useTheme } from '@/hooks/use-theme'
import { useCoachOnScreen } from '@/hooks/use-reminders'
import { useClock } from '@/hooks/use-today'
import { onItsWay } from '@/lib/chat-rows'
import { headingAbove, messageTime } from '@/lib/chat-time'
import { problemText } from '@/lib/problem'

// A new message rises into place from the box below.
const ARRIVE = FadeInDown.duration(ARRIVE_MS).easing(EASE_OUT)
const MAKE_ROOM = LinearTransition.duration(ARRIVE_MS).easing(EASE_OUT)

/**
 * Whether a message has only just been written: the person's own while it
 * is on its way, the coach's while it is still a placeholder. Those rise
 * into place. Everything already in the chat appears as it is.
 */
function arriving(message: { _id: string; role: string; status: string }) {
  return message.role === 'user'
    ? onItsWay(message._id)
    : message.status === 'pending'
}

type Row = NonNullable<ReturnType<typeof useChat>['rows']>[number]

/** The message or the save a row draws. */
function contents(row: Row) {
  return row.kind === 'save' ? row.save : row.message
}

/** The line that opens a new day in the chat. */
function DayHeading({ label }: { label: string }) {
  return (
    <ThemedText
      type="small"
      themeColor="textSecondary"
      accessibilityRole="header"
      style={styles.dayHeading}
    >
      {label}
    </ThemedText>
  )
}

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

// Navigation calls the header items as plain functions, so this builds
// them per render rather than defining components inline. The keyboard
// covers the tab bar, so while it is up the header offers the way out of
// the chat and the way to put the keyboard away. Otherwise it offers
// search.
function headerButtons(keyboardVisible: boolean) {
  return {
    headerLeft: () => (keyboardVisible ? <BackToToday /> : null),
    headerRight: () => (keyboardVisible ? <HideKeyboard /> : <SearchButton />),
  }
}

export default function CoachScreen() {
  const theme = useTheme()
  useCoachOnScreen()
  const { messages, rows, status, loadOlder } = useChat()
  const sendMessage = useSendMessage()
  const online = useOnline()
  const clock = useClock()
  const [error, setError] = useState<string | null>(null)
  // A message started for the person, such as a change to an entry.
  const [draft, setDraft] = useState<{ text: string; id: number } | null>(null)
  // Only the newest card says where the day stands. On an older one the
  // figures would be today's, beside a meal from another moment.
  // The coach's own answers to its last question, while it is still the
  // last thing said.
  const newest = messages?.at(-1)
  const answers =
    newest?.role === 'assistant' && newest.status === 'done'
      ? newest.replies
      : []
  // Newest first, for the inverted list.
  const shown = rows?.toReversed() ?? []
  const newestRow = shown.find(
    (row) => (contents(row).logged?.entries.length ?? 0) > 0,
  )
  const newestCard = newestRow === undefined ? null : contents(newestRow)._id
  const change = (description: string) => {
    setDraft((before) => ({
      text: `Change the ${description}: `,
      id: (before?.id ?? 0) + 1,
    }))
  }
  // Native tabs draw over the screen, and the bottom safe area includes the
  // tab bar. The keyboard covers the bar, so that room is only needed while
  // the keyboard is down.
  const keyboardVisible = useKeyboardVisible()
  const headerHeight = useHeaderHeight()

  // A message sent while the coach is writing waits its turn, so the box
  // stays open until enough are waiting.
  const waiting = waitingBehind(messages ?? [])
  const replying = waiting !== null

  // A message sent from further up the chat should still be seen going
  // in, so the list goes back to the newest first. Inverted, that is the
  // top of the list.
  const list = useRef<FlatList<(typeof shown)[number]>>(null)

  const send = async (text: string, photo: Photo | null) => {
    setError(null)
    list.current?.scrollToOffset({ offset: 0, animated: true })
    try {
      await sendMessage(text, photo)
    } catch (caught) {
      setError(problemText(caught, SEND_FAILED))
      return false
    }
    return true
  }

  // A page can come back empty with more behind it, when every message on
  // it was removed. Nothing is drawn to scroll to, so ask for the next.
  const emptyPage = rows?.length === 0 && status === 'CanLoadMore'
  useEffect(() => {
    if (emptyPage) {
      loadOlder()
    }
  }, [emptyPage, loadOlder])

  // Other screens open the coach with a question to ask straight away.
  const { ask } = useLocalSearchParams<{ ask?: string }>()
  const router = useRouter()
  const ready = messages !== undefined && !replying
  const asked = useRef<string | null>(null)
  useEffect(() => {
    if (ask === undefined || ask === '') {
      asked.current = null
      return
    }
    if (!ready) {
      return
    }
    // Clearing the param takes a render or two, and this effect can run
    // again before it lands. Without the note the question went out twice.
    if (asked.current === ask) {
      return
    }
    asked.current = ask
    router.setParams({ ask: '' })
    list.current?.scrollToOffset({ offset: 0, animated: true })
    sendMessage(ask, null).catch((caught: unknown) => {
      setError(problemText(caught, SEND_FAILED))
    })
  }, [ask, ready, router, sendMessage])

  return (
    <SafeAreaView
      // Android's tab bar takes its own room, so an inset would double it.
      edges={keyboardVisible || Platform.OS === 'android' ? [] : ['bottom']}
      style={[styles.screen, { backgroundColor: theme.background }]}
    >
      <Stack.Screen options={headerButtons(keyboardVisible)} />
      <KeyboardAvoidingView
        style={styles.screen}
        behavior="padding"
        // The header sits above this view, so the keyboard's overlap is
        // measured from below it.
        keyboardVerticalOffset={headerHeight}
      >
        <View style={styles.screen}>
          {rows?.length === 0 && status === 'Exhausted' ? (
            <Welcome />
          ) : (
            // Inverted, newest first: the list stays pinned to the latest
            // message as replies grow and as the keyboard opens.
            <Animated.FlatList
              ref={list}
              inverted
              // The messages already there slide up to make room for a new
              // one, rather than jumping.
              itemLayoutAnimation={MAKE_ROOM}
              data={shown}
              // Labels move on with the day and follow the phone's clock
              // settings.
              extraData={clock}
              keyExtractor={(row) => contents(row)._id}
              renderItem={({ item: row, index }) => {
                // The list is inverted, so the message said before this
                // one comes next in the data. The heading is drawn inside
                // the cell, above the bubble, so it moves with it.
                const heading = headingAbove(
                  row.at,
                  shown[index + 1]?.at,
                  clock.today,
                )
                if (row.kind === 'save') {
                  return (
                    <View style={styles.turn}>
                      {heading !== null && <DayHeading label={heading} />}
                      <AssistantSaved
                        save={row.save}
                        time={messageTime(row.at, clock.hour24)}
                        latest={row.save._id === newestCard}
                        onChange={change}
                      />
                    </View>
                  )
                }
                const item = row.message
                return (
                  <Animated.View
                    style={styles.turn}
                    {...(arriving(item) ? { entering: ARRIVE } : {})}
                  >
                    {heading !== null && <DayHeading label={heading} />}
                    <MessageBubble
                      role={item.role}
                      text={item.text}
                      status={item.status}
                      imageUrl={item.imageUrl}
                      heldBack={item.heldBack}
                      activity={item.activity}
                      thinking={item.thinking ?? null}
                      // A reply still being written has no time until it
                      // lands.
                      time={
                        item.role === 'assistant' && item.status === 'pending'
                          ? null
                          : messageTime(item.at, clock.hour24)
                      }
                    />
                    {!online &&
                      item.role === 'user' &&
                      item.status === 'pending' && (
                        <ThemedText
                          type="small"
                          themeColor="textSecondary"
                          style={styles.waiting}
                        >
                          Waiting for signal
                        </ThemedText>
                      )}
                    {item.status === 'done' && (
                      <SavedCards
                        saved={item}
                        latest={item._id === newestCard}
                        onChange={change}
                      />
                    )}
                  </Animated.View>
                )
              }}
              // Inverted, the end is the top: scrolling up to the oldest
              // message shown fetches the page before it.
              onEndReached={() => {
                if (status === 'CanLoadMore') {
                  loadOlder()
                }
              }}
              onEndReachedThreshold={1}
              // At the top when inverted, while an older page loads.
              {...(status === 'LoadingMore'
                ? {
                    ListFooterComponent: (
                      <ActivityIndicator
                        color={theme.textSecondary}
                        accessibilityLabel="Loading older messages"
                        style={styles.older}
                      />
                    ),
                  }
                : {})}
              contentContainerStyle={styles.messages}
              keyboardDismissMode="interactive"
            />
          )}
          <Fade color={theme.background} edge="top" />
        </View>
        {/* One soft edge above everything docked under the chat, so the
            way back to a workout is never faded out by the box's own. */}
        <View>
          <Fade color={theme.background} edge="above" />
          <View style={styles.workout}>
            <ActiveWorkout />
          </View>
          <ReplyPreviewNote
            visible={
              newest?.role === 'assistant' &&
              newest.status === 'done' &&
              !keyboardVisible
            }
          />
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
          {/* App Review guideline 1.4.1: sources within reach of the
              advice. Gone while typing, when the room is needed. */}
          {!keyboardVisible && (
            <ThemedText
              type="small"
              themeColor="textSecondary"
              accessibilityRole="link"
              accessibilityLabel="General guidance from an AI, not medical advice. Opens the sources"
              onPress={() => router.push('/sources')}
              style={styles.guidance}
            >
              General guidance from an AI, not medical advice.{' '}
              <ThemedText type="small" themeColor="accent">
                Sources
              </ThemedText>
            </ThemedText>
          )}
          <Composer
            fade={false}
            disabled={waiting !== null && waiting >= MAX_WAITING}
            suggest={!keyboardVisible}
            {...(draft === null ? {} : { draft })}
            {...(answers.length === 0 ? {} : { answers })}
            onSend={send}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  waiting: { alignSelf: 'flex-end' },
  screen: { flex: 1 },
  messages: { padding: Spacing.three, gap: Spacing.two },
  turn: { gap: Spacing.two },
  dayHeading: {
    alignSelf: 'center',
    fontWeight: 600,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.one,
  },
  empty: {
    flex: 1,
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
  },
  error: { paddingHorizontal: Spacing.three },
  guidance: { textAlign: 'center', paddingHorizontal: Spacing.three },
  older: { paddingVertical: Spacing.three },
  workout: { paddingHorizontal: Spacing.three },
})
