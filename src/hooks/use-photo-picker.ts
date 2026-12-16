import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'
import { Alert } from 'react-native'
import type { Photo } from '@/hooks/use-coach'

const OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  quality: 1,
}

// The longest side sent to the coach, in pixels. Enough to read a label,
// and it keeps a photo from any camera well under the model's 5 MB and
// 8000 pixel limits. A 48 megapixel photo would otherwise be refused.
const MAX_SIDE = 1568

/** Shrinks the photo if it is large and saves it as a JPEG. */
async function prepare(asset: ImagePicker.ImagePickerAsset): Promise<Photo> {
  const context = ImageManipulator.manipulate(asset.uri)
  if (Math.max(asset.width, asset.height) > MAX_SIDE) {
    context.resize(
      asset.width >= asset.height ? { width: MAX_SIDE } : { height: MAX_SIDE },
    )
  }
  const image = await context.renderAsync()
  const saved = await image.saveAsync({
    format: SaveFormat.JPEG,
    compress: 0.7,
  })
  return { uri: saved.uri, mimeType: 'image/jpeg' }
}

async function toPhoto(
  result: ImagePicker.ImagePickerResult,
): Promise<Photo | null> {
  const asset = result.canceled ? undefined : result.assets[0]
  if (asset === undefined) {
    return null
  }
  try {
    return await prepare(asset)
  } catch {
    Alert.alert('That photo could not be used', 'Try another one.')
    return null
  }
}

async function takePhoto(): Promise<Photo | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync()
  if (!permission.granted) {
    Alert.alert(
      'Camera access is off',
      'Allow camera access for Howzit in Settings to take a photo.',
    )
    return null
  }
  return toPhoto(await ImagePicker.launchCameraAsync(OPTIONS))
}

async function choosePhoto(): Promise<Photo | null> {
  return toPhoto(await ImagePicker.launchImageLibraryAsync(OPTIONS))
}

type PhotoSource = 'camera' | 'library' | 'label'

/**
 * Opens the camera or the library and hands back the chosen photo. The
 * choice between the two is made inline by the caller, so no system alert
 * has to close before the picker can open.
 */
export function usePhotoPicker(onPicked: (photo: Photo) => void) {
  return async (source: PhotoSource) => {
    const photo = await (source === 'library' ? choosePhoto() : takePhoto())
    if (photo !== null) {
      onPicked(source === 'label' ? { ...photo, label: true } : photo)
    }
  }
}
