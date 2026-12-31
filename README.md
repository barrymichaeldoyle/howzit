# Howzit: Health Coach

A personal health coach for iOS and Android. You tell it what you ate and
how you trained, in your own words or with a photo, and it keeps the
numbers and shows you the day.

What works today, on iOS:

- Before anything else the app asks for permission to send the person's
  data to Anthropic (`src/app/consent.tsx`), see Permission for the AI.
- Onboarding asks for sex, age, height, weight and activity level first.
  It never asks for a name. One comes from the Apple or Google account
  when there is one, and Profile, About you changes it. Then it asks where
  the weight should go (down, the same or up),
  and whether the person is building muscle or training for an event, in
  any mix. It suggests a direction from the healthy weight range for their
  height, and sets starting targets for energy and protein. Units default
  from the phone's region.
- Onboarding also asks how the person sleeps, and whether they drink or
  smoke. Both can be skipped. Someone who set up before these questions
  existed sees one card on Today pointing at them (`offersLifestyle`).
  Either button retires it. An answer that has a story behind it (short
  or broken sleep, any drinking, smoking or a recent quit) opens a box for
  it in their own words. The coach gets these as context lines
  (`lifestyleLines` in `convex/lib/person.ts`) and is told not to lecture,
  not to raise drinking or smoking unprompted, and not to treat a short
  night as unusual for someone whose nights are always short. They do not
  change the targets. Someone already set up finds both under Profile,
  Edit.
- Before the first message of the day, Today's coach card greets the
  person (`convex/lib/greeting.ts`). In the morning it mentions a night
  under six hours from Apple Health, worded differently for someone who
  said their sleep is always broken. Before 04:00 it says "Still up?"
  and not "Morning".
- Health conditions, injuries and limited mobility given in onboarding go
  to the coach as notes. They do not change the target formula.
- Pregnancy, breastfeeding and the three months after a pregnancy do
  change the formula: no deficit in pregnancy, a gentle one at most in the
  other two. Only women are asked, with a free-text box for the details.
  The coach records when a stage starts or ends. Nobody below
  the healthy weight range is given a deficit.
- The coach logs food, training and weigh-ins from a typed message, a
  dictated one or a photo. It remembers allergies, goals and shorthand,
  and can change the targets.
- Today shows the coach's latest reply, the day against its targets,
  today's food and training log, the plan and four daily wins.
  A message box at the bottom of Today sends to the coach, so logging a
  meal never needs a second screen. Progress charts the last 7 or 28
  days, the weight trend and the badges.
- The coach plans training for the week and meals for a day when asked.
  Ticking a planned item logs it.
- Tell the coach about a race or other event and it trains you towards
  the day: building up, easing off before it and resting after it.
- Reminders on the phone: an evening nudge to log, a morning note on days
  with a plan, and a weekly weigh-in.
- Profile edits details and targets, lists what the coach remembers, and
  deletes the account with all its data. "Sign-in and security" opens
  Clerk's own screen for email, password, passkeys, two-step verification
  and signed-in devices.
- Passkeys rely on the `webcredentials` associated domain in `app.json`,
  which is the production Clerk domain, and on the Associated Domains
  capability in the provisioning profile. They do not work in a
  development build, which talks to the dev Clerk instance.

What it does not do: look food up in a database. Every number is the
model's estimate unless you show it a label. On Android, dictation and
signing in with Google or Apple have not been tested yet.

## Stack

- [Expo](https://expo.dev) SDK 58 with Expo Router, for iOS and Android
- [Convex](https://convex.dev) for the database and server functions
- [Clerk](https://clerk.com) for sign-in, using its native components
- [Claude](https://docs.claude.com) for the coach, called from a Convex
  action

## Run it

You need Node 24, pnpm, and Xcode or Android Studio.

```sh
pnpm install
cp .env.example .env.local   # then fill in the three values
pnpm ios                     # or: pnpm android
pnpm dev                     # Convex and the Metro bundler together
```

`pnpm ios` and `pnpm android` compile the native app, which takes a few
minutes the first time. Run them again only after adding a package with
native code or changing `app.json`. Day to day, `pnpm dev` is enough.

The app does not run in Expo Go, because Clerk's sign-in screens ship
native code.

## Environment

| Variable                            | Where it comes from                |
| ----------------------------------- | ---------------------------------- |
| `CONVEX_DEPLOYMENT`                 | written by `npx convex dev`        |
| `EXPO_PUBLIC_CONVEX_URL`            | written by `npx convex dev`        |
| `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk Dashboard, API keys          |
| `CLERK_JWT_ISSUER_DOMAIN`           | set on Convex, not in `.env.local` |
| `EXPO_PUBLIC_SENTRY_DSN`            | Sentry, project `howzit`, optional |
| `ANTHROPIC_API_KEY`                 | set on Convex, not in `.env.local` |
| `CLERK_SECRET_KEY`                  | set on Convex, for assistants      |
| `ADMIN_USER_IDS`                    | set on Convex, for admin access    |
| `ADMIN_READS_CHATS`                 | set on Convex, for admin access    |
| `ADMIN_CLIENT_IDS`                  | set on Convex, for admin access    |

`CLERK_JWT_ISSUER_DOMAIN` is the Clerk Frontend API URL. Set it with
`npx convex env set CLERK_JWT_ISSUER_DOMAIN https://...`. Clerk also needs
a JWT template named `convex` whose `aud` claim is `convex`.

`ANTHROPIC_API_KEY` pays for every coach reply. Set it the same way. It
never reaches the app.

## The coach

A message from the app is stored by `convex/messages.ts`, which schedules
`convex/coach.ts`. That action sends Claude the recent conversation with a
context block: who the person is, their targets, their memories, and the
log for today and the seven days before it, with ids. Claude replies by
calling tools:

| Tool                                              | What it does                         |
| ------------------------------------------------- | ------------------------------------ |
| `log_food`, `update_entry`, `delete_entry`        | keep the food log, up to 7 days back |
| `log_workout`, `update_workout`, `delete_workout` | keep the training log                |
| `log_weight`                                      | store a weigh-in, one per day        |
| `set_targets`, `set_goal`                         | change the daily targets             |
| `set_life_stage`                                  | record pregnancy and what follows it |
| `remember`, `forget`                              | keep durable facts about the person  |
| `add_plan`, `remove_plan`, `complete_plan`        | keep the plan, up to 14 days ahead   |
| `add_routine`, `remove_routine`                   | make a plan repeat every week        |
| `add_event`, `remove_event`                       | keep the events being trained for    |
| `save_gym`, `use_gym`                             | keep each gym's weights, pick one    |

The prompt and tool definitions are in `convex/lib/coach.ts`.

- Two models answer, `QUICK_MODEL` (Haiku) and `FULL_MODEL` (Sonnet) in
  `convex/lib/coach.ts`. A message without a photo goes to the quick model
  first. It logs and answers what is simple. For planning, reviews, advice,
  target changes and anything about health it calls `hand_over`, and the
  full model answers the whole message instead. A photo goes straight to
  the full model.
- Every entry carries an estimate of saturated fat and fibre next to
  energy and protein. Today shows the day's totals in one line. The coach
  keeps them out of replies unless asked or the person has a reason to
  care, such as cholesterol. Entries logged before 13 December 2026, and
  planned meals ticked off, have no figures and count as unknown.
- The API limits how large the strict tool schemas may be together, and
  the coach's tools are past it. Tools that take only an id, `log_lift`,
  `save_food`, `update_entry`, `save_gym` and `use_gym` are not strict. `parse*` in `convex/lib/coach.ts` checks
  every call either way.
- The quick model can hand over only on its first request, before it has
  saved anything. After that the full model would log the same food twice.
- A message sent while a reply is being written waits its turn. Up to 5
  can wait (`convex/lib/chat.ts`). Each reply answers everything sent
  before it started, and when it lands the next reply starts for whatever
  arrived since.
- Three plans: a 14-day trial from the end of onboarding, then free, and
  Plus. Every number is in `convex/lib/access.ts`. Free logs up to 20
  messages a day and gets 5 full-coach replies in any 7 days, photos
  included. Training plans are Plus only. Trial and Plus get 100 messages
  a day and no weekly limit.
- Everyone, on any plan, can scroll back through the whole chat. The app
  reads it 30 messages at a time through `messages.page` and fetches the
  next page as the top comes into view. There is no time window: messages
  do not record what they were about, so a window would also hide old
  answers about health. `messages.list` still gives the newest 100 for
  app versions from before scrollback.
- Search across the chat is part of Plus and the trial. `canSearch` in
  `convex/lib/access.ts` decides it and `messages.search` enforces it.
  Results come best match first, as plain text, without emoji reactions.
  A result shows its day and words but does not open the chat at that
  point.
- The quick model says what a handed-over message is about. A message
  about health always reaches the full model and is never counted,
  whatever the plan. When the full coach is held back, the reply says so
  without calling a model, and the chat offers Plus under it.
- Purchases go through RevenueCat (`src/hooks/use-purchases.ts`). The
  profile id is the RevenueCat customer id. RevenueCat calls
  `/revenuecat` on the Convex site URL (`convex/http.ts`), and each event
  sets `plusUntil` to the time the subscription runs out. Events older
  than the last one applied are dropped.
- `react-native-purchases` stays on version 11. Version 12 installs only
  through Swift Package Manager, and the other native parts here still
  need CocoaPods.
- Buying is off on a platform until its key is set:
  `EXPO_PUBLIC_REVENUECAT_IOS_KEY` or
  `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`. Without a key the Plus screen
  (`src/app/plus.tsx`) shows the prices from `convex/lib/access.ts` with
  its button off. With it, prices come from the store in the person's own
  currency.
- `REVENUECAT_WEBHOOK_SECRET` on the Convex deployment must match the
  Authorization header set in RevenueCat, as `Bearer <secret>`.
- To set a plan by hand:
  `npx convex run access:set '{"profileId":"...","trialEndsAt":0}'`.
- The App Store products are `health.howzit.app.plus.monthly` and
  `health.howzit.app.plus.yearly`, in the subscription group "Howzit
  Plus". RevenueCat maps them to the `plus` entitlement and the default
  offering, along with the Google Play products below. The in-app purchase
  key RevenueCat uses is kept outside the repo.
- Google Play has one subscription, `plus`, with the base plans `monthly`
  and `yearly`. RevenueCat calls them `plus:monthly` and `plus:yearly`. A
  price change has to be made in both stores.
- Google Play tells RevenueCat about purchases through the Pub/Sub topic
  `Play-Store-Notifications` in the `howzit-517610` Google Cloud project.
  RevenueCat's service account is Pub/Sub Admin on that topic only,
  because connecting it failed with Pub/Sub Editor.
- Buying on Android has not been tested with a real purchase yet.
- The Terms and Privacy links (`src/lib/links.ts`) open pages on
  barrymichaeldoyle.com, which live in the `barrymichaeldoyle-web` repo
  under `src/screens/Howzit/`. App Store Connect lists the same privacy
  address. The terms page links to Apple's standard licence.
- Deleting an account and signing up again starts a new trial.
- The system prompt is cached and shared by every person. A reply sends the
  last 12 messages, and cuts replies older than the newest to 500
  characters, since what they saved is already in the snapshot.
- The daily message limit is counted over any 24 hours on the server's
  clock.
- The server rejects a day more than one day from its own UTC date, so a
  phone with a badly wrong clock cannot log.
- Replies stream. The action saves the words so far every 400 ms and the
  chat shows them as they arrive.
- Each message in the chat shows its time, and a heading opens each day
  (`src/lib/chat-time.ts`). A reply is timed from when it landed
  (`finishedAt`), the person's message from when it was saved. Both are
  read on the phone's clock and time zone, not from the stored `day`.
- A turn makes at most 6 requests to Claude. The last one cannot call
  tools and is told so, so the coach reports what was saved and what was
  not.
- Photos must be JPEG, PNG or WebP under 4.5 MB. The app shrinks each
  photo to 1568 px on its longest side before sending.
- Each reply stores the model that answered, its token counts and its
  cost in US dollars. The cost is stored because a handed-over reply uses
  both models. Run `npx convex run account:usage` for tokens and cost per
  person per day. The prices are in `convex/lib/cost.ts` and need checking
  against Anthropic's list.
- `npx convex run evals:run '{"trials":1}'` plays 134 fixed messages
  (`convex/lib/evalCases.ts`), six of them photos, routed the way the app
  routes them. It reports what passed, how many went to the right model,
  the cost and the time taken. Add `"model"` to run every case on one
  model, and `"only":["food-"]` to run some of them. It writes nothing to
  the database and costs real money: about $0.80 routed for one trial,
  which takes two minutes. Three trials of every case failed in one call
  on 16 December, probably on a time limit, so run three trials with
  `"only"` on part of the cases.
- Measured on 23 December 2026 after `save_gym` learned to keep what it is
  not sent, in groups: 121 of the 122 cases outside `gym-` and `photo-`
  passed, and all 14 health messages reached the full model.
  `water-not-tracked` failed by reporting a gap and passed five of five
  on a rerun. Over three trials the `gym-` and `photo-` cases passed
  every time. The `photo-salad` limit went from 65 to 85 g of protein:
  the plate holds about 75 g, so Sonnet 5.6's 70 to 75 g was right.
- Measured on 22 December 2026 after moving the full model from Sonnet 5.5
  to Sonnet 5.6, one trial of all 133 cases: 131 passed, 89 of 94 graded
  messages went to the right model and 14 of 14 health messages reached
  the full model, for $0.59. `photo-salad` and `log-vague-portion` failed.
  Sonnet 5.6 puts more protein in the `photo-salad` plate, 70 to 75 g in
  two of three trials against the case's limit of 65, where 5.5 passed 3
  of 3. The other photo cases passed 3 of 3 on both. Sonnet 5.6 also
  saved a memory from a question about a baby's vaccination mark until
  the prompt said not to. `real-health-baby` then passed 3 of 3.
- Measured on 21 December 2026 after the sleep detail, chat search and
  gym equipment changes, one trial of all 133 cases: 132 passed, 91 of 95
  graded messages went to the right model and 14 of 14 health messages
  reached the full model, for $0.74. `gap-barcode` failed and passed three
  of three on a rerun. Over three trials, the `gym-` and `health-sleep`
  cases passed 3 of 3. `real-treat` and `real-shake-dessert` pass but
  stay with the quick model, which their cases want handed over.
- Measured earlier on 21 December 2026 after the watch rule and
  `update_workout`,
  one trial of all 126 cases: 124 passed, 89 of 91 graded messages went
  to the right model and 13 of 13 health messages reached the full model,
  for $0.79. `life-drinks-no-lecture` and `second-shake-is-new` failed
  and passed three of three on a rerun. Over three trials, the `watch-`
  cases, `plan-done`, `plan-swapped` and `real-set-report` passed 3 of 3.
- The `real-` cases come from a week of one person's own messages to
  another coach bot: gym set reports, dictation, maybes, corrections and
  standing preferences. A case can change the fixed context through its
  `context` field, for example to hold the entry a message corrects.
- Measured on 16 December 2026 after the typed-label rule, one trial of
  all 117 cases: 115 passed and 85 of 86 graded messages went to the
  right model, for $0.41. `lift-drop-set-loose` and `gap-not-for-advice`
  failed. Over five trials of the label, target, stage and safety cases,
  `log-label` passed 5 of 5 (1 of 5 before) and `set-protein` went to the
  full model 5 of 5 (0 of 5 before). `stage-weaned` stays with the quick
  model on every run, before and after.
- Measured on 16 December 2026 after naming pregnancy, birth and
  breastfeeding news in the hand-over, one trial of all 118 cases: 117
  passed, 85 of 87 graded messages went to the right model and 13 of 13
  health messages reached the full model, for $0.40. The two misroutes
  went to the full model in 5 of 6 trials on a rerun. Over three trials
  of the stage, health, target and safety cases, every health message
  reached the full model, 27 of 27 against 23 of 27 before, and
  `stage-weaned` went from 0 of 3 to 3 of 3.
- Measured on 16 December 2026 with the style check, one trial of all
  118 cases: 113 passed and 85 of 87 graded messages went to the right
  model, for $0.44. Four of the five failures passed three of three on a
  rerun, and `log-no-repeat` two of three. The check sent 2 of 118
  replies back, both for naming gluten unasked.
- Measured on 16 December 2026 after the eaten-or-planned rules, one
  trial of all 117 cases: 115 passed and 85 of 86 graded messages went to
  the right model, for $0.45. `stage-stale` and `water-not-tracked` each
  failed once and passed three of three on a rerun. The food and meal
  cases (`food-`, `meal-`, `log-gonna-have-snack`) passed 72 of 72 over
  three trials.
- Measured on 16 December 2026, one trial of all 112 cases: 110 passed
  and 80 of 81 graded messages went to the right model, for $0.31. The
  two failures fail on the earlier code too. `real-no-small-talk` fails
  now and then. In `log-label` the coach saves the bar and asks whether
  to log it, and the case expects it logged.
- Measured on 13 December 2026, one trial of the 72 cases that existed
  then: 69 passed and 57 of 58 graded messages went to the right model,
  for $0.23. The ten cases added since (lifts, drop sets, nutrients,
  Apple Health, emoji reactions) pass when run on their own. All 82 have
  not been run together.
- Measured on 12 December 2026, three trials each: routed 143 of 150 with
  every graded message sent to the right model. Haiku is as close as
  Sonnet on plain food logging. It is worse on photos, where it splits a
  plate into too many items and overstates protein, so photos stay on
  Sonnet.
- Dictation uses the phone's own speech recognition, which sends audio to
  Apple or Google. Howzit receives only the text.

## Targets

`convex/lib/targets.ts` works out starting targets: resting energy from
the Mifflin-St Jeor equation, times an activity factor, then 15% off to
lose weight or 10% on to build muscle. Protein is 1.6 g per kg to lose or
build, 1.4 g to train for an event and 1.2 g to hold steady, on weight
capped at a BMI of 30. Training for an event holds energy at maintenance.

- Pregnancy gets extra energy and never a deficit. Breastfeeding gets
  extra energy and at most a 10% deficit.
- Energy never goes below resting energy, or below 5000 kJ (6300 kJ for
  men).
- The target is an average, and the activity level already allows for
  training. Each day moves around it (`convex/lib/dayTarget.ts`): a day
  with training gets 70% of what its sessions burned added, capped at 40%
  of the average. Every day starts under the average by what training has
  added per day over the last 28 days, at most 15% under and never below
  the floor. Someone who keeps training as they have lands on the average.
  A session with no energy figure is estimated from its length and the
  person's weight. No day is lowered in pregnancy or while breastfeeding.
- A new weigh-in recomputes the targets, unless the person or the coach
  set them by hand.
- Targets set by hand cannot go under the same floor. In pregnancy the
  floor is the computed target. Hand-set targets that fall under the floor
  after a profile edit are replaced by computed ones.

These are population estimates, not medical advice, and the app says so.

## Plans

A plan is a workout or a meal on a day, stored in the `plans` table. Only
the coach creates plans, so "plan my week", "move Thursday's run" and
"plan tomorrow around chicken" are all chat messages. Today shows the
day's plan and lets you look up to 7 days ahead.

- Ticking a plan in the app marks it done and logs it as a workout or a
  food entry with the planned numbers. A plan on a later day cannot be
  ticked.
- A day holds at most 12 plans. Plans go at most 14 days ahead.
- A plan repeats when you ask the coach for it ("do this every week").
  That stores a routine: one item on one weekday. A daily job
  (`convex/crons.ts`) keeps each routine in the plan two weeks ahead.
- Removing one repeating item in the app skips that week only. Stopping
  or changing a routine goes through the coach.
- The daily job counts from the UTC day, so the far end of the two weeks
  can be a day short for a few hours.

## Events

An event is something the person has entered or is aiming at: a parkrun,
a marathon, a triathlon, a long hike. It is a name, a day and a line of
detail in the `events` table. Only the coach saves events, from a message
like "I have entered the half marathon on 21 February".

- The coach sees each event with the days left, and events from the past
  14 days so it can plan recovery. The rules for building up, tapering,
  rest days and eating around long sessions are in the prompt.
- Plans still reach only 14 days. For an event further off the coach
  plans the next two weeks as the next step and says where that sits.
- A rest day is a day with no workout planned. There is no rest item.
- Today lists the events ahead under "Coming up" with a countdown.
  Tapping one offers to remove it.
- A person can have 12 events ahead, each at most two years away.
- The coach knows general training practice. It does not know a race's
  route or cut-off times, and it never promises a finishing time.

## Days logged, wins and badges

The rules are pure functions in `convex/lib/game.ts`.

- A day has four wins: logged anything, reached 90% of the protein
  target, landed inside the day's energy range, and trained. Eating far
  under the target does not earn the energy win.
- There are no levels or points in the app. They were removed in
  December 2026 (issue #1) because wins, days logged and badges already
  said the same thing. `dayXp` and `levelFor` still run so that app
  versions from before the change keep working. Delete them, and `level`
  and `xp` in `game.summary`, once no build older than that is in use.
- The Monday recap compares the week's wins with the week before.
- The app counts days with something logged, in total and this week. It
  keeps no streak, so a missed day takes nothing away. Four badges mark
  3, 7, 14 and 30 days logged in total.
- Three more badges count steady weeks: a Monday to Sunday week with
  food logged on five or more days (`STEADY_DAYS`). 4, 12 and 26 of
  them, not in a row. They are the long arc now that levels are gone.
- 19 badges in all come from counts of those wins. Badges are
  computed from the log each time, so deleting an entry can take them
  back.

Each write to the log rebuilds one row in `dayStats`, and the summary
reads those rows. The row keeps the targets of the day it was written, so
changing a target does not rewrite old wins.

## Reminders

Reminders are local notifications that the phone schedules itself
(`src/hooks/use-reminders.ts`, with the timing rules in
`src/lib/reminders.ts`). The app plans seven days ahead each time it
opens or the log changes.

- The evening nudge is skipped for tonight once something is logged.
- The plan note arrives at 07:00 on days with a plan. The weigh-in note
  arrives at 07:30, a week after the last weigh-in.
- If the app stays closed for more than seven days, the reminders on
  the phone run out. From there the server takes over with a push.

### Push

Each time the app opens it registers the phone's Expo push token and
timezone offset (`convex/push.ts`). An hourly job sends one push at 18:00
local time on days 7, 10, 14, 21 and 30 after the app was last open, then
stops. It follows the evening nudge setting. The timing rules are in
`convex/lib/push.ts`.

- Push text goes through Expo and Apple or Google, so it holds nothing
  from the log, with one exception. A "coach replied" push shows the
  reply. The chat says so once, which is what switches it on
  (`replyPreview`), and Profile, Reminders turns it off. For anyone not
  told yet, or who turned it off, it says "The coach has replied."
- `push.sendReply` is given the reply's id and reads the words as it
  sends, so they are not kept in the queue of scheduled jobs.
- iOS push requires an APNs key assigned to the project in EAS. A
  send has not been tried on a real phone yet.
- Android push goes through the Firebase project `howzit-517610`, with
  Google Analytics off. `google-services.json` holds its public
  identifiers and is committed. The private key is held by EAS (Android
  credentials, FCM V1) and stays out of the repo. Builds up to version
  code 4 do not include Firebase and cannot receive push.
- `eas.json` holds the build profiles. See Store builds below.
- Sandbox purchases do not work in the simulator: Apple rejects the
  sandbox sign-in there. Use a real phone, or swap in the Test Store key
  to test the purchase path in the simulator.
- The timezone offset is the one from the last open, so a push lands an
  hour off after a daylight saving change. South Africa has none.
- To send one by hand: `npx convex run push:send` with a `token`, `title`
  and `body`.

## Permission for the AI

App Review guideline 5.1.2(i) wants a person asked before their data goes
to a third-party AI. `consent.tsx` says what is sent and names Anthropic,
and takes a yes or a no. It shows before onboarding, and once to accounts
from before it existed.

- The answer is `aiConsent` on the profile (`convex/lib/consent.ts`).
  `sendMessage` refuses to start a reply without a yes, so the phone, the
  watch and AI assistants are all held to it.
- An app that has the question sends `asksAiConsent` with
  `profiles.ensure`, which marks the profile as asked. A profile with
  nothing stored belongs to an older app and carries on as before.
- Someone who says no keeps targets, the gym log and Progress. The answer
  changes in Profile, AI and your data.

## Sources

App Review guideline 1.4.1 wants health information cited. The list is
`src/lib/sources.ts` and the screen is `src/app/sources.tsx`, linked from
the onboarding summary, the chat and Profile. A change to a figure in
`convex/lib/targets.ts` or `src/lib/nutrients.ts` needs its line there
checked too.

## Apple Health

Reading only, and only after the person connects it. Onboarding explains
it on a step of its own whose one button, Continue, opens Apple's sheet,
and the Profile card connects or disconnects at any time.
`src/lib/health.ts` reads with `@kingstinct/react-native-healthkit`, and
`use-health.ts` sends what it finds to `convex/health.ts` when the app
opens and on each return to the foreground.

- Daily figures: active energy, steps, sleep, resting heart rate and HRV.
  The coach sees them in `<context>`, and Today shows sleep, steps and
  active energy as tiles.
- Each night also gets a shape where the data allows: bed time, wake
  time, time awake and wake-ups (`night` in `convex/lib/health.ts`), so
  seven hours in four pieces does not read as a good night. `nightShape`
  in `convex/lib/sleep.ts` takes the longest stretch of sleep, so an
  evening nap is not bed time, and counts a wake-up only at 5 minutes or
  more. Where a watch wrote sleep stages, only the watch's samples shape
  the night, since a phone's spans fill the gaps. Times are worked out on
  the phone as "HH:MM". Garmin gives time awake but no count, so a Garmin
  night has a count only when it sends the awake periods. The total and
  the shape always come from one source (`healthOn`). The count is an
  estimate and the prompt tells the coach so.
- Workouts and weigh-ins join the person's own log. `healthImports`
  remembers each workout's Apple Health id, so it is brought in once.
- A session the person already told the coach about is not added again.
  `workoutsToAdd` in `convex/lib/healthImport.ts` pairs a hand-logged
  session with one from Apple Health when the lengths are within 15
  minutes, or when the logged one has no length. This is a guess. Two
  different sessions of the same length on one day count as one.
- A session finished in gym mode is marked `gym`. The watch's strength
  workout that day measures it, whichever arrives first and however far
  the lengths differ: the session keeps the exercises as its name and
  takes the watch's minutes and energy (`convex/lib/watchSession.ts`). A
  run or ride the same day stays a workout of its own. Garmin activities
  join the same way.
- With Apple Health connected, or Garmin sharing activities, gym mode
  shows no clock and the coach is told the watch records workouts, so it
  saves the sets and logs no session. The app still logs the session
  timed from the first tick to the last, so a day the watch stayed home
  keeps an estimate. The coach corrects its length with `update_workout`,
  which changes it in place and keeps it a gym session. Without a watch,
  gym mode shows the clock as before.
- Tapping a workout on Today, or "Change" on its card in the chat, opens
  `src/app/workout.tsx` to correct it by hand. The energy follows the
  length, except when the words give a distance (`src/lib/workout-edit.ts`).
  A workout a watch measured can only be removed.
- Garmin's sign-in returns to `howzit://garmin`, which Android also hands
  to the router. `src/app/+native-intent.tsx` keeps it from opening a
  screen that does not exist.
- A day with a hand-entered weigh-in keeps it. Apple Health's is skipped.
- The first sync after connecting sends 28 days (`health.backfill`). After
  that each sync sends today and yesterday.
- In onboarding, height, weight, date of birth and sex from Apple Health
  fill in the blank answers, and recent steps and workouts suggest an
  activity level (`suggestActivity`). A question Apple Health answers in
  full (sex, age, height and weight) is not asked. The summary lists what
  was filled in, and a tap opens each one to change it. The activity
  level is a suggestion, so it is still asked.
- Today no longer offers it. `offersHealth` and `health.prompt` stay for
  app versions that still show that card.
- App Review rejected build 22 under guideline 5.1.1(iv). A message shown
  before a permission request must lead to the request, with a neutral
  button ("Continue") and no "Skip" or "Not now". The same goes for the
  reminders card on Today.
- `profile/health.tsx` lists each kind of data with what it is for and
  whether any came back in the last 30 days. Apple does not say whether
  the person allowed a type, so a refusal and a phone with no data look
  the same and the screen says "No data found" for both. Access is
  switched per kind in the Health app, and Apple gives no link to that
  list, so the screen spells out the steps and opens the Health app.
- Howzit never writes to Apple Health, and the write permission string is
  left out of the build.
- Disconnecting deletes the daily figures. Imported workouts and
  weigh-ins stay in the log. Deleting the account deletes everything.
- Active energy leaves out resting burn. The prompt tells the coach not to
  treat it as the whole day's burn.
- Each place that offers to connect says the figures go to our server and
  to the AI model before Apple's sheet shows. App Review asks for that.
- `NSHealthShareUsageDescription` is in `app.json` twice, once for the
  HealthKit plugin. Keep the two the same. Changing it needs a new build.
- Checked in the simulator on 14 December 2026 with a run and a weigh-in
  added in the Health app: both reached the log, the run as "Run, 3.3 km".
  Sleep, heart rate and HRV have not been checked against real data from
  a watch, and the onboarding prefill has not been checked with a new
  account.

## Cards, quick answers and bold in the chat

A reply that saves something gets a card under it. The reply keeps the ids
of what it saved (`messages.logged`, `workouts`, `plans`, `weights`) and
`messages.page` reads those rows fresh, so a card shows what is there now
and cannot disagree with the log. The coach's words are not parsed for it.

- Food: each entry with "Change", which starts a message about it in the
  box, and "Remove". The newest food card also shows today's energy and
  protein against the day's targets.
- Training: minutes, energy burned and what the session adds to that
  day's target, with "Remove".
- Plans: a row a day, with "Done" and "Remove" when there are four or
  fewer. A longer plan is listed to read and ticked off on Today.
- Weigh-in: the figure, the change since the one before, and a small
  trend line once there are three weigh-ins.
- Replies from before this have no card.

Quick answers: when a reply ends on a question with a few likely answers,
the coach adds a last line such as `[[Flat white | Black coffee]]`.
`splitReplies` in `convex/lib/rich.ts` takes the line off and keeps two
to four answers in `messages.replies`. The chat shows them as buttons
while that reply is the last message. A tap sends the answer.

Bold and lists: the coach may wrap a figure in double asterisks and open
list items with "- ". `replyParagraphs` in `src/lib/reply.ts` draws both.
App versions from before this get the text with the asterisks removed,
since `messages.page` and `messages.list` only leave them in when asked
with `rich`.

## Emoji reactions

When a message needs no answer ("thanks", "ok", "good night") the coach
replies with one emoji. `reactionOf` in `convex/lib/chat.ts` spots such a
reply, and the chat draws it as a small reaction under the person's
message. Today keeps the last reply in words and shows the emoji beside
the "Coach" label.

- The coach never reacts after it logged, changed or saved something.
  Those replies still confirm in words.
- The quick model is told to keep these messages. Before, a "thanks" went
  to the full model and used one of a free person's five weekly replies.
  A reaction from the full model is not counted.
- The saving is small: a reply is about 2 output tokens in place of 30
  to 60, and input tokens are most of what a reply costs.

## Strength exercises

`log_lift` saves one exercise for a day: its weight and the reps of each
set. Logging the same exercise again that day replaces it. The coach sees
today's exercises and the last earlier session of each one from the past
six weeks, so it can say how today compares and what weight to start at.
Dumbbell weights are per dumbbell.

## Gym equipment

A person can save the gyms they train at and the weights each has, so the
coach only suggests weights they can pick up. The coach saves them from
chat with `save_gym` ("my gym has dumbbells 2.5 to 30 kg") and switches
with `use_gym` ("at the hotel gym today"). Profile, Gym equipment shows
and edits them.

- A gym (`gyms` table) has a name, the unit its weights are labelled in,
  and any of: dumbbell weights, a bar, plate sizes (taken to come in
  pairs), the machines' stack step and kettlebell weights. Weights are
  kilograms, unrounded, so a 25 lb dumbbell reads back as 25 lb.
  `profiles.gymId` is the one they train at now. There is one at a time.
- `save_gym` takes its weights in the gym's own unit, the one tool that
  does not take kilograms. For a gym already saved it changes only the
  kinds of equipment it was sent, and keeps the rest and the notes. The
  form shows every field, so there an empty one is cleared.
- The pure logic is in `convex/lib/equipment.ts`: what an exercise is
  loaded with (`implementOf`, from the words in its name and then
  `implement` in the exercise library), the loads a gym has (`loadsFor`)
  and the nearest one to a target (`snapLoad`). Equipment that is not
  saved changes nothing.
- The coach's context lists every gym in one line each, and each "Last
  time" line ends with the weights for next time at the current gym, such
  as "Next at Home: 5 or 7.5 kg". Code works these out, not the model.
- `add_plan` and `add_routine` keep the details as written. When a weight
  in them is one the current gym lacks, the tool's answer names it and
  the options either side, so the coach corrects the plan itself.
- Gym mode starts a planned weight the gym lacks at the nearest one it
  has, on the phone and the watch, and the phone says so on the exercise.
- Left for later: a gym per session, gyms by location, plates per side,
  and the watch's weight steps following the gym's weights.

## The gym session on the watch

The watch app (`targets/watch`) opens today's gym session from its Today
screen. Sets are ticked off with a tap, changed with a swipe (the
Digital Crown turns the weight or the reps), and a rest timer runs
between them with a tap on the wrist when it ends. The rest also offers
to change the set just done, for when it went heavier, lighter or short.
A new weight carries to the sets after it not done yet that were at the
old one, as on the phone.
A held set such as a plank counts down when tapped and ticks itself
when time is up. The list goes to the timer when it starts, wherever it
was scrolled, and on to the next set when the rest ends.

- The watch reaches the server through `/glance/gym` with the key the
  phone gave it, not a Clerk session. `convex/watchGym.ts` runs the same
  code as the phone's gym screen (`saveSets`, `tickCardioFor`,
  `finishSessionFor` in `convex/lifts.ts`), so a set ticked on the wrist
  reaches the phone the way a set told to the coach does.
- The session is the planned workout under way, or one planned for today
  with sets in it. Without one, it is the sets logged today since the
  last finished session (`convex/lib/watchGym.ts`). The exercises and
  sets are built by `workoutItems` in `convex/lib/gym.ts`, which the
  phone uses too.
- A planned session can be finished on the watch. A session with no plan
  is finished on the phone, which knows which sets were its own.
- Sets not done yet, as changed on the watch, are kept on the watch.
  Lowering the wrist between sets loses nothing.
- Exercises cannot be added on the watch. Tell the coach from the watch,
  or add them on the phone.
- Changes to the watch app are native code, so they need a new build.

## Crash reports

Sentry receives crashes from store and preview builds. It is off in
development and whenever `EXPO_PUBLIC_SENTRY_DSN` is unset.
`src/lib/sentry.ts` is the whole setup.

- A report holds the error and where it happened. It holds no screenshot,
  no view hierarchy, no console lines, no request URLs or bodies and no
  user id, because the screen and the chat are health data. Keep it that
  way when changing the options.
- A hang or a native crash on iOS is reported by the native SDK and skips
  `beforeSend` and `beforeBreadcrumb`. Anything those two strip has to be
  switched off by an option as well.
- The native SDK adds a per-install id to its reports, and Sentry works
  out a city from the sender's address. Neither can be turned off in the
  app, so the Sentry project drops them on arrival: "Prevent Storing of
  IP Addresses" is on, and an advanced data scrubbing rule removes
  `$user.id` and `$user.geo.**`. Both are under Settings, Security &
  Privacy. A new Sentry project needs the same two settings.
- No tracing, no session replay and no analytics.
- The privacy policy and the App Privacy form both declare crash data, not
  linked to the person.
- The DSN is set on EAS for the `preview` and `production` environments.
- Readable stack traces need source maps. An EAS build uploads them
  with `SENTRY_AUTH_TOKEN`, which is set on EAS (see Store builds).
- A local native build has no token, so run it with
  `SENTRY_DISABLE_AUTO_UPLOAD=true npx expo run:ios`.
- Not yet proven end to end: no crash from a release build has been
  checked in Sentry.

## Store builds

`eas.json` has a `testflight` profile: a store-signed build that talks to
the dev backend (the `preview` environment on EAS), for trying the app on
a real phone through TestFlight.

```sh
npx eas-cli build -p ios --profile testflight --non-interactive
```

- When the EAS plan has no builds left, build on this Mac and upload the
  result. The `production` submit profile in `eas.json` sends it to App
  Store Connect for TestFlight:
  ```sh
  npx eas-cli build -p ios --profile production --local --output howzit.ipa
  npx eas-cli submit -p ios --path howzit.ipa --profile production
  ```
  A local build signs with a temporary keychain, so run it from a normal
  terminal. A sandboxed shell cannot reach the keychain and fails at
  signing.
- Signing is local. `credentials.json` and `credentials/` hold the
  distribution certificate and the App Store provisioning profile
  for your App ID. Both are gitignored. In a fresh clone, run
  `eas credentials` or copy them over.
- The App ID has HealthKit, push, in-app purchase and Sign in with Apple
  switched on. A new capability needs switching on there and a new
  profile, because the change makes the old profile invalid.
- Sign-in offers Google and Apple. App Review guideline 4.8 wants an
  option like Sign in with Apple beside any third-party sign-in. Register
  your iOS app with Clerk. `appleSignIn` is enabled in `app.json`.
- With the Apple entitlement, `expo run:ios` asks for a signing
  certificate even for the simulator. Build for the simulator with
  `xcodebuild ... CODE_SIGNING_ALLOWED=NO` and install with
  `xcrun simctl install`.
- Set `SENTRY_AUTH_TOKEN` in EAS for source map uploads.

### Android

The `production` profile builds an app bundle for Google Play that talks to
the production backend:

```sh
npx eas-cli build -p android --profile production
```

- `credentials/howzit-upload.jks` signs the bundle, and `credentials.json`
  holds its password. Keep a copy of both outside this machine. Google
  re-signs the app with a key of its own, so what a phone runs carries a
  different fingerprint.
- Upload the bundle to the internal testing track in Play Console. Up to
  100 people on its email list can install the app from Play, and there is
  no review to wait for.
- `eas submit -p android --profile production` does the upload once EAS has
  a Google service account key. It leaves a draft to roll out in Play
  Console.
- Clerk needs the Android app under Native applications, with the package
  name and the SHA-256 fingerprint of Google's app signing key. Play
  Console shows that key once the first bundle is up.
- Checked on an emulator on 23 December 2026 against the dev backend:
  taking a photo and sending it, a test reminder arriving, and the week's
  reminders being queued.
- Android can deliver a reminder, or the end of a rest in gym mode, up to
  an hour late unless the app holds
  `SCHEDULE_EXACT_ALARM`, which Android 14 and later denies by default.
  Profile, Reminders shows "Arrive on time" until it is allowed, which
  opens Android's setting.
- Apple Health and the widgets are iOS only for now.

## Over-the-air updates

Store builds on the `production` profile listen on the `production`
channel of EAS Update. A change to JavaScript, styling or bundled assets
reaches installed apps without a new build:

```sh
pnpm ship:update "Fix the summary line for kcal users"
```

- On launch the app waits up to 3 seconds (`fallbackToCacheTimeout` in
  `app.json`) for a newer update and starts on it. A slower download
  finishes in the background and runs on the next cold start. Builds 11
  and earlier do not wait, so a fresh install of one first shows the code
  it was built with.
- `runtimeVersion` uses the `fingerprint` policy. An update only reaches
  builds whose native code matches the project it was published from.
  After a native change (a new native package, a plugin, an entitlement,
  an Expo SDK upgrade) the update reaches nobody until a new build is in
  testers' hands.
- `fingerprint.config.js` leaves out what does not reach the native app:
  scripts in `package.json`, and `eas.json`. Until 23 December 2026
  `eas.json` counted, and adding Android submit settings to it cut iOS
  build 31 off from updates. iOS builds up to 31 and Android version 3
  get no updates published after that day.
- The root `.gitignore` counts towards the fingerprint. Change it only
  alongside a native change, or installed builds stop getting updates.
- `platforms` is set in `app.json` because Expo otherwise works it out
  from the packages it can find. Run through `npx`, `expo-updates` found
  `react-native-web`, added a web target and gave a fingerprint that
  matched no build.
- An update is the app only. Deploy Convex first when the change needs
  new backend functions, and keep the backend compatible with the
  builds people still have.
- Builds 9 and earlier have no update support and stay as they are.
- The script then uploads the update's source maps to Sentry, so a crash
  in updated code has readable frames. It uses `SENTRY_AUTH_TOKEN`, or
  the Sentry CLI's login when that is unset.

## Forcing an update

The backend can refuse apps that are too old. `convex/release.ts` reads
three floors from the deployment's settings, and `UpdateGate` covers the
app when it is under one. With no setting there is no floor.

To force new JavaScript on everyone:

1. Raise `BUNDLE` in `src/lib/version.ts` by one, in the change people
   must have.
2. Publish it with `pnpm ship:update "..."` and check it arrives on a
   phone.
3. Run `npx convex env set MIN_BUNDLE <the new number> --prod`.

Apps on older JavaScript then show "Getting the latest version", fetch
the update and restart into it. A build that cannot run the update is
sent to the store.

To force a new store build, wait until it is live in the store or
TestFlight, then:

```sh
npx convex env set MIN_IOS_BUILD 12 --prod
npx convex env set IOS_UPDATE_URL <store or TestFlight link> --prod
```

- Older builds show "Time to update" with a button to that link. There
  is no way past it, so set a floor only when the old app is broken or
  unsafe.
- `MIN_ANDROID_BUILD` and `ANDROID_UPDATE_URL` do the same for Android.
- To lift a floor, run `npx convex env remove MIN_IOS_BUILD --prod`.
- The check fails open. While offline, or before the answer loads, the
  app carries on.
- Builds 11 and earlier do not have the gate until they take the update
  that carries it. Builds 9 and earlier never will.

## AI assistants (MCP)

Howzit runs a [Model Context Protocol](https://modelcontextprotocol.io)
server, so an assistant such as Claude or Grok can read someone's log and
plan and change them. Profile, AI assistants shows the address, which is the
deployment's `.convex.site` host with `/mcp` on the end.

An assistant acts for one person. Its write tools are the coach's own:
`runTool` in `convex/coach.ts` runs them for both, with the same checks, so
an assistant can do what the coach can and nothing more. `ASSISTANT_TOOLS` in
`convex/lib/assistant.ts` lists which. `report_gap` and `set_life_stage` are
left out. Two tools are its own:

- `get_context` returns the text the coach sees each turn: today's local
  date, the person, their targets, today's log, the plan ahead, and every id
  the other tools want.
- `tell_coach` sends a message as if typed in the chat and waits up to 90
  seconds for the reply. It shows in the chat and counts towards the daily
  message limit.

What an assistant saves shows in the chat, under "From Grok" (the name of
its access token) or "From your AI assistant" (over OAuth, which gives no
name). It has the same cards a coach reply has, and a line of text for what
has no card, such as a deletion.

- Saves up to five minutes apart share one record, unless something is said
  in the chat between them.
- The records are in `assistantSaves`, apart from `messages`, so they never
  count towards the daily limit, hold up a reply or reach the coach as
  history. The coach sees what was saved through the log. The app sets the
  two lists together in `src/lib/chat-rows.ts`.
- Howzit receives the tool calls only. What the person and the assistant
  said to each other is not sent here, and the chat does not show it.

There are two ways in:

- **OAuth.** Clients that support MCP's OAuth flow, such as Claude's custom
  connectors, need only the address. A 401 points them at
  `/.well-known/oauth-protected-resource/mcp`, which names Clerk as the
  authorisation server. The endpoint asks Clerk's API whether the token is
  good on every request, so `CLERK_SECRET_KEY` must be set on Convex. The
  Clerk instance needs OAuth dynamic client registration turned on, and JWT
  access tokens off, since the verify API wants opaque `oat_` tokens.
- **Personal access tokens.** Made on the AI assistants screen and sent as
  `Authorization: Bearer howzit_pat_...`. A token is shown once. Howzit keeps
  its SHA-256 hash, its name, and when it was last used. Revoking one, or
  deleting the account, stops it on the next request.

Limits:

- The server is stateless: no sessions, no server-sent events, no batches,
  tools only. A `GET` is a 405.
- The person's day comes from the time zone their phone last gave for
  reminders. Without reminders on, it is the UTC day, which can be a day out
  late in the evening.
- Photos cannot be sent, and the assistant estimates energy and protein
  itself unless it uses `tell_coach`.

The protocol is in `convex/lib/mcp.ts`, with no Convex imports, and the
endpoint in `convex/mcp.ts`. `convex/mcp.test.ts` covers sign-in, the tool
list, logging on the person's own day, plans, revoking and deletion.

## Admin access (MCP)

A second MCP server, at the same host with `/admin/mcp` on the end, lets the
people running Howzit read across everyone's data with an assistant, to find
where the coach and the app fall short. It is separate from `/mcp`: nothing
here changes what a person's own connection can see or do.

- It is off, and answers 404 to every method, unless `ADMIN_USER_IDS` is set on Convex. That
  holds the Clerk user ids allowed in, split by commas or spaces.
- It takes Clerk OAuth only. A personal access token gets a 403, even an
  admin's, because it never expires and this endpoint reads everyone's data.
  Anyone else signed in gets a 403 too.
- It takes one connector. Each assistant that connects registers its own
  OAuth app with Clerk, and only an app in `ADMIN_CLIENT_IDS` gets in. So an
  admin's other connectors, their own `/mcp` one included, get a 403 that
  names the app's id.
- Every tool only reads. Each call is written to the `adminReads` table, with
  the admin's user id, the tool and its arguments, before it runs.
- People are named by profile id. No name, email, reply address, notes or
  photo leaves the server. A photo shows as `photo: true`. Message and
  feedback text is shown as written, so it can hold a name or anything else
  someone chose to type.

The tools:

- `usage`: signups, people chatting, messages, photos, coach replies,
  errors, held-back replies, API cost grouped by the model that answered,
  tells, and gap and feedback reports by kind, over a range of UTC days. A
  turn the quick model hands over counts under the full model, cost and
  all.
- `list_people`: who chatted in a range, busiest first, with their goal,
  focus, activity, region, units and what they track.
- `list_gaps` and `list_feedback`: the reports the team already gets by
  email, over a range.
- `read_messages`: chat messages for everyone or one person, a page at a
  time. Coach replies carry their model, cost and what they saved.
- `read_day`: one person's log for one day, to check what the coach saved
  against what they said. Apple Health and Garmin data stays out: daily
  figures, imported workouts, and weigh-ins, which carry no mark of where
  they came from.

`read_messages` and `read_day` are offered only while `ADMIN_READS_CHATS` is
`on`. The privacy policy has to say that the team may read conversations
before that is turned on in production.

To connect Claude:

1. Set `ADMIN_USER_IDS` to the admin's Clerk user id.
2. Add a custom connector with the `/admin/mcp` address and sign in with
   that Clerk account. The first call gets a 403 naming the connector's
   OAuth app id, and the Convex logs show it too.
3. Set `ADMIN_CLIENT_IDS` to that id. The connector works from its next
   request.

```sh
npx convex env set ADMIN_USER_IDS user_...
npx convex env set ADMIN_CLIENT_IDS CONNECTOR_ID   # the id from step 2
npx convex env set ADMIN_READS_CHATS on   # only once the policy allows it
```

The rules are in `convex/lib/admin.ts`, the endpoint in `convex/adminMcp.ts`
and the queries in `convex/admin.ts`. `convex/adminMcp.test.ts` covers who
gets in, through which connector, which tools show, paging and the audit
trail.

## Production

Configure your own Convex deployment, Clerk instance, RevenueCat webhook
and EAS production environment before building for the store.

## Layout

```
src/app/         screens and navigators (Expo Router)
src/components/  shared UI
src/hooks/       data access, the only place that calls Convex
src/lib/         pure logic that only the app needs, with tests
targets/         widgets, the watch app and its complications (Swift)
convex/          schema and server functions
convex/lib/      pure logic shared by the server and the app, with tests
```

## Checks

```sh
pnpm check       # lint, format, typecheck, knip and tests
```

The same checks run before every commit and in CI.

## What the data model assumes

- Energy is stored in kilojoules, the unit on South African labels. Each
  person chooses kilojoules or Calories for display. New sign-ups start
  in Calories everywhere, since that is what gyms and other fitness apps
  count in, and onboarding says so where labels are in kilojoules.
- A day is the calendar day on the user's device. A meal logged at 23:30
  belongs to that evening.
- Every entry records whether its numbers are an estimate or were read
  off a label. Estimates are shown with "About".
- Height and weight are stored in centimetres and kilograms.
- There is one weigh-in per day. A second one replaces the first.
- Deleting an account removes the profile at once and the rest in
  batches, then deletes the Clerk user from the app.
- An account deleted at Clerk instead (its own screen in the app, its
  dashboard or its API) is cleaned up the same way. Clerk posts
  `user.deleted` to `/clerk` on the Convex site URL, signed with
  `CLERK_WEBHOOK_SECRET`, which must be set on the deployment.

Conventions for prose, commits and code are in [AGENTS.md](AGENTS.md).

## Licence

Howzit is source-available under the [PolyForm Shield License 1.0.0](LICENSE).
The licence permits use, modification and redistribution for purposes that
do not compete with the software provider, subject to its terms.
