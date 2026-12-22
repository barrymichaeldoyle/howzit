// Reads the app's colours as Display P3 on iOS, as the widgets and the
// watch already do, so the same hex value looks the same on all three.
// React Native's default is sRGB, which draws them duller.
const { withAppDelegate } = require('expo/config-plugins')

const ANCHOR = '  // Extension point for config-plugins\n'
const OVERRIDE = `
  override func defaultColorSpace() -> RCTColorSpace {
    .displayP3
  }
`

module.exports = function withWideColour(config) {
  return withAppDelegate(config, (mod) => {
    const { contents } = mod.modResults
    if (contents.includes('defaultColorSpace')) {
      return mod
    }
    if (!contents.includes(ANCHOR)) {
      throw new Error('with-wide-colour: AppDelegate has changed shape')
    }
    mod.modResults.contents = contents.replace(ANCHOR, ANCHOR + OVERRIDE)
    return mod
  })
}
