import { Alert, Keyboard } from 'react-native'
import { problemText } from '@/lib/problem'

/**
 * Asks for the person's note on an exercise, such as a seat setting, and
 * saves it. An empty note removes it.
 */
export function editExerciseNote(
  name: string,
  current: string | null,
  save: (args: { exercise: string; note: string }) => Promise<unknown>,
): void {
  Keyboard.dismiss()
  Alert.prompt(
    `Note on ${name}`,
    'A seat setting, a grip, anything to remember next time.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Save',
        onPress: (text?: string) => {
          save({ exercise: name, note: text ?? '' }).catch((caught: unknown) =>
            Alert.alert(
              'Note not saved',
              problemText(caught, 'Try again in a moment.'),
            ),
          )
        },
      },
    ],
    'plain-text',
    current ?? '',
  )
}
