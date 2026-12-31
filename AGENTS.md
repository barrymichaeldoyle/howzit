# Howzit conventions

Read this before writing prose, UI copy, commits or code in this repo.
Applies to everyone working here, human or agent. `CLAUDE.md` is a symlink
to this file, so edit this one.

Howzit is a personal health coach for iOS and Android. It is an Expo app
with a Convex backend and Clerk for sign-in.

## Prose and UI copy

Applies to the README, `docs/`, commit messages, PR descriptions, code
comments and every string a user reads in the app.

**Punctuation**

- No em dashes. Use a comma, a colon, brackets, or split the sentence.
- No en dashes in prose. Write "2 to 4 servings", not a dashed range.
  Numeric ranges in tables and specs may use a plain hyphen.
- No semicolons joining two independent clauses. Use a full stop.
- Straight quotes in code, curly quotes in rendered UI copy where the
  surrounding text already uses them. Do not mix within one string.

**Banned constructions**

These read as machine-written. Do not use them, including in commit
bodies:

- "It's not just X, it's Y" and every variant of the negation-then-pivot.
- Rhetorical questions as section openers ("The result?").
- Rule-of-three padding, where the third item exists for rhythm.
- Filler intensifiers and marketing adjectives: seamless, robust,
  powerful, comprehensive, elegant, delightful, blazing, game-changing.
- Verb inflation: leverage, utilise, facilitate, elevate, unlock,
  streamline, delve, dive into, embark. Write "use" and "let".
- Throat-clearing openers and closers: "It's worth noting that", "In
  conclusion", "I hope this helps".
- Transition chains: "Furthermore", "Moreover", "Additionally" stacked
  across consecutive paragraphs.
- Emoji as bullet markers or section decoration.
- Bold lead-ins on every bullet in a list. Use them only when the list is
  a set of defined terms.

**Style**

- Plain declaratives, active voice, present tense.
- Concrete over abstract. "Logged: protein shake, about 500 kJ" beats
  "tracks your nutrition intelligently".
- Short sentences.
- Say the limitation out loud. A photo estimate is an estimate, and the
  app says so.
- British English in prose and UI copy: kilojoules, colour, organise. Code
  identifiers stay US-standard where the ecosystem is.
- Wrap markdown at 80 columns, matching `printWidth` in `.oxfmtrc.json`.

**Health copy**

- The coach is not a doctor. Never write copy that diagnoses, prescribes
  or promises an outcome.
- Do not present an estimate as exact. Entries carry a `source`, and the
  UI prefixes estimates with "About".
- A computed target is a starting point, not a prescription. Say so
  wherever one is shown.
- No rapid weight loss, fasting regimes or deficits for anyone pregnant.
  The rules are in `SYSTEM_PROMPT` and `computeTargets`. Keep the two in
  step.
- Do not comment on how a body looks. Photos of a person get training and
  nutrition advice only.
- Anything medical ends with a pointer to a doctor or dietitian.

## Commit messages

- Subject in the imperative mood, no trailing full stop, under ~60 chars.
- Body wrapped at ~76 columns. Explain why, not what the diff shows.
- Bullets for multi-part changes, each naming the file or area it touches.
- If an agent wrote the change, close with a `Co-Authored-By:` trailer
  naming it.
- Only commit when asked.

## Code

- oxfmt owns formatting: no semicolons, single quotes, 80 columns,
  trailing commas. Run `pnpm check` before calling work done.
- A pre-commit hook (`.githooks/pre-commit`) runs `pnpm precommit`: lint,
  format check, typecheck, knip and unit tests. `pnpm install` wires it up
  through the `prepare` script. Use `git commit -n` to skip the hook, and
  say so in the message when you do.
- CI (`.github/workflows/ci.yml`) runs those same checks as separate
  steps. Add a check to `precommit` and add it to the workflow too.
- Comments explain why. Delete a comment that restates the line below it.
- Data access lives behind the hooks in `src/hooks/`. Screens and
  components do not call Convex directly.
- Colours come from `src/constants/theme.ts` through `useTheme`. No hex
  values in components. Orange (`energy`, `accent`) and green (`protein`)
  keep their meanings. `medal` fills earned things and `gold` is the same
  hue made safe for text. `PRODUCT.md` says who the app is for and how it
  should look.
- Text scales with Dynamic Type. Where a box has a fixed size (the rings,
  the message box) cap growth with `maxFontSizeMultiplier` and say why.
  Check a new screen at an accessibility text size before calling it done.
- The app shows no streaks. Days logged are counted and never break, and
  no copy remarks on a missed day.
- `Screen` takes a `footer` that stays above the keyboard. Today uses it
  for the message box.
- Each tab is a folder with its own stack (`TabStack`), which draws the
  system header with a large title. Pass `titled` to `Screen` under one,
  and set a changing title with `Stack.Screen` from the screen itself.
  Do not draw a title in the content.
- The coach writes plain text. `src/lib/reply.ts` sets apart the label a
  line opens with ("Sat 19:"). Do not add markdown rendering.
- Pure logic (units, dates, validation) lives in `convex/lib/` and gets
  tests. The app imports it through the `@/convex/*` alias, so the server
  and the device share one implementation.
- Energy is stored in kilojoules and converted for display only, through
  `formatEnergy` in `convex/lib/energy.ts`.
- A day is a `YYYY-MM-DD` string computed on the device in the user's
  timezone. The server never derives a day from a timestamp.
- Height and weight are stored in centimetres and kilograms. Feet, inches
  and pounds exist only in the form, through `convex/lib/person.ts`. Lift
  and gym weights convert through `convex/lib/weight.ts`.
- Daily targets come from `computeTargets` in `convex/lib/targets.ts`. It
  holds the safety rules (no deficit in pregnancy, a softer one while
  breastfeeding, a floor on energy), so change them there and nowhere
  else, with a test.
- The coach and the evals reach a model only through `chat` in
  `convex/providers/`, in the shapes from `convex/lib/llm.ts`. Import a
  provider's SDK only in its adapter there. A model from a new provider
  needs an adapter, its prefix in `providerOf` and its prices in
  `convex/lib/cost.ts`, then an eval run before it answers anyone.
- The coach's prompt, tool schemas and argument checks live in
  `convex/lib/coach.ts`. Every property is required. Tools are strict,
  except that the API caps the strict grammar across all tools and the
  coach's are past it. A new tool past the cap passes `strict` false to
  `tool`, as `log_lift` and `save_gym` do, and its parser checks every
  range.
  A new tool needs a schema there, a parser that checks ranges, a case in
  `runTool` in `convex/coach.ts`, and a mutation in `convex/coachData.ts`.
  Add a stand-in for it in `convex/evals.ts` and a case in
  `convex/lib/evalCases.ts` as well.
- Two models answer (see the README). The quick model gets the same prompt
  and tools plus `QUICK_NOTE` and `hand_over`. When a new kind of message
  belongs with the full model, say so in `QUICK_NOTE` and give its eval
  case `route: 'full'`.
- Nothing personal goes to the model without `aiAllowed` from
  `convex/lib/consent.ts`. `sendMessage` checks it. A new path to the
  model checks it too.
- A message shown before a system permission request has one button,
  "Continue", that opens the request. No "Skip", "Not now" or "Allow".
  App Review rejected the app for this (guideline 5.1.1(iv)).
- A health figure shown to people has a source in `src/lib/sources.ts`.
- Plans and allowances are decided on the server by `gate` in
  `convex/lib/access.ts`. The app only shows the result. Health is never
  held back: keep that rule in `gate`, and keep the `health-` eval cases
  passing when the hand-over wording changes.
- The system prompt is one cached block shared by everyone. Keep anything
  that changes per person or per day out of it, or every request pays full
  price. Per-person facts go in `buildContext`.
- After a change to the prompt or the tools, run
  `npx convex run evals:run '{"trials":1}'` and compare with the figures
  in the README. It costs about $0.30. Three trials of every case do not
  finish in one call, so run three with `"only"` on the cases you touched.
- Every mutation that writes an entry, a workout or a weigh-in calls
  `refreshDay` from `convex/lib/stats.ts` for each day it touched. The
  days logged, level and badges read `dayStats` only, so a write that skips
  it shows stale wins. Add a table that holds per-person data and add it
  to the purge in `convex/account.ts` too.
- A routine repeats a plan weekly. `fillRoutine` in `convex/lib/plan.ts`
  writes its `plans` rows and never looks behind `plannedThrough`, which
  is what lets a person skip one week. Do not fill from a query path.
- Game rules (wins, points, levels, badges) live in `convex/lib/game.ts`.
  The energy win must never reward eating far under the target.
- Server tests run with the clock pinned to `TEST_NOW` in
  `convex/test.setup.ts`, because mutations reject a day far from the
  server's date. Write test days relative to it.
- `exactOptionalPropertyTypes` is on. Leave an empty optional field absent
  instead of passing `undefined`.
- `noUncheckedIndexedAccess` is on. Handle the `undefined` an index can
  return. Do not reach for `!`.
- Named exports everywhere. `import/no-default-export` is on. The
  exemptions are files whose loader demands a default export: routes in
  `src/app/`, root `*.config.ts` files, `convex/schema.ts`,
  `convex/crons.ts`, `convex/auth.config.ts` and `convex/http.ts`.
- Braces on every `if`, `else`, `for` and `while` body.
- No `useMemo`, `useCallback` or `memo`. The React Compiler is on (see
  `app.json`) and memoises for us. oxlint blocks the imports.

## Expo

Expo ships breaking changes every SDK release. Before writing code that
touches an Expo, EAS or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching docs: `https://docs.expo.dev/versions/v<major>.0.0/`.
3. For anything else, fetch `https://docs.expo.dev/llms.txt` and follow its
   links. Do not answer from memory.

Rules:

- Add packages with `npx expo install <package>`, which resolves versions
  that match the SDK. Plain `pnpm add` is for packages Expo does not track.
- Routes live in `src/app/`. Every file there is a screen, and
  `_layout.tsx` files define navigators. Keep other code outside it.
- The app needs a development build, not Expo Go, because Clerk's native
  sign-in screens ship native code. Build with `pnpm ios` or
  `pnpm android`.
- `ios/` and `android/` are generated and ignored by git. Never edit them
  by hand. Configure native behaviour in `app.json` and config plugins,
  then rebuild.
- There is no web target. Clerk's native components do not render on web.
- Route types are generated by Metro. After adding a file under
  `src/app/`, run the bundler once before `pnpm typecheck`, or the new
  route is not a valid `href`.
- A config plugin can remove a permission another plugin needs.
  `expo-image-picker` with `microphonePermission: false` strips the
  microphone string that dictation needs, and iOS then kills the app when
  it asks. Check `ios/Howzit/Info.plist` after changing plugin options.
- Local typecheck reads `expo-env.d.ts`, which Expo generates and git
  ignores. It adds React Native Web's style types, so a web-only style
  prop passes on your machine and fails in CI. Reanimated's CSS
  transition props go in a constant typed `CSSTransitionProperties`, not
  in `StyleSheet.create`.
- Hermes, the JS engine on the phone, lacks `Array.prototype.toSorted`.
  It passes typecheck and tests, then crashes on the device. Sort a copy
  with `.sort` in anything under `src/`.
- Reminders are local notifications. `useReminderSchedule` cancels and
  reschedules all of them whenever its inputs change, so keep
  `planReminders` in `src/lib/reminders.ts` pure and cheap.
- Icons are drawn in `src/components/icon.tsx` with `react-native-svg`, so
  both platforms match. Tab bar icons are the exception: they use SF
  Symbols and Material names.

## Clerk

- Sign-in uses `AuthView` from `@clerk/expo/native-components`, which is
  in beta. It renders every method enabled on the Clerk instance, so
  change sign-in options in the Clerk Dashboard, not in code.
- Convex verifies the Clerk JWT template named `convex`. Its `aud` claim
  must stay `convex` to match `convex/auth.config.ts`.

<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

`node_modules/convex/docs/index.md` lists every page.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->
