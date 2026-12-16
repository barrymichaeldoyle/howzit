// Adds targets/_app/*.swift to the main app target only. @bacons/apple-targets
// puts targets/_shared in every target, and Siri reads App Shortcuts from
// the app's own bundle, so they need a home that is the app's alone.
const fs = require('node:fs')
const path = require('node:path')
const {
  IOSConfig,
  withDangerousMod,
  withXcodeProject,
} = require('expo/config-plugins')

const SOURCE = path.join(__dirname, '..', 'targets', '_app')

function swiftFiles() {
  return fs.readdirSync(SOURCE).filter((name) => name.endsWith('.swift'))
}

module.exports = function withAppShortcuts(config) {
  config = withDangerousMod(config, [
    'ios',
    (mod) => {
      const target = path.join(
        mod.modRequest.platformProjectRoot,
        mod.modRequest.projectName,
      )
      for (const name of swiftFiles()) {
        fs.copyFileSync(path.join(SOURCE, name), path.join(target, name))
      }
      return mod
    },
  ])
  return withXcodeProject(config, (mod) => {
    const name = mod.modRequest.projectName
    for (const file of swiftFiles()) {
      const filepath = `${name}/${file}`
      if (!mod.modResults.hasFile(filepath)) {
        IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
          filepath,
          groupName: name,
          project: mod.modResults,
        })
      }
    }
    return mod
  })
}
