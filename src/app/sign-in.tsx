import { AuthView, useAuthViewState } from '@clerk/expo/native-components'
import { Redirect } from 'expo-router'

export default function SignInScreen() {
  // Gate on the native flow finishing. `isSignedIn` flips earlier, before
  // session tasks are done, and would unmount the view mid-flow.
  const { isLoaded, isAuthFlowComplete } = useAuthViewState()
  if (!isLoaded) {
    return null
  }
  if (isAuthFlowComplete) {
    return <Redirect href="/" />
  }
  return <AuthView isDismissible={false} />
}
