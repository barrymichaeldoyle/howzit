// The fingerprint is the runtime version that pairs an over-the-air
// update with the builds that can run it. Scripts in package.json and the
// build and submit settings in eas.json do not reach the native app, so
// editing one must not cut installed builds off from updates.
/** @type {import('expo/fingerprint').Config} */
module.exports = {
  sourceSkips: ['PackageJsonScriptsAll'],
  ignorePaths: ['eas.json'],
}
