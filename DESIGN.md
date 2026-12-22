---
name: 'Howzit: Health Coach'
description: A personal health coach built into a daily fitness dashboard.
colors:
  background-dark: '#000000'
  background-element-dark: '#1C1C1E'
  raised-dark: '#2C2C2E'
  separator-dark: '#38383A'
  text-dark: '#FFFFFF'
  text-secondary-dark: '#A1A1A8'
  accent-dark: '#FF7A2E'
  on-accent-dark: '#1A0A00'
  energy-dark: '#FF6A1A'
  protein-dark: '#A8F000'
  energy-from-dark: '#FF4000'
  energy-to-dark: '#FF9500'
  protein-from-dark: '#59E600'
  protein-to-dark: '#C6FF00'
  track-dark: '#2C2C2E'
  gold-dark: '#FFD60A'
  gold-soft-dark: '#332B00'
  medal-dark: '#FFD60A'
  on-medal-dark: '#1F1700'
  training-dark: '#4DA3FF'
  planned-dark: '#B48CFF'
  weighed-dark: '#3DD6C4'
  background-light: '#F2F2F7'
  background-element-light: '#FFFFFF'
  raised-light: '#E9E9EE'
  separator-light: '#D1D1D6'
  text-light: '#000000'
  text-secondary-light: '#5E5E63'
  accent-light: '#C23A05'
  on-accent-light: '#FFFFFF'
  energy-light: '#FF5A0A'
  protein-light: '#1E9E3A'
  energy-from-light: '#E03C00'
  energy-to-light: '#FF5A0A'
  protein-from-light: '#13802F'
  protein-to-light: '#1FA63C'
  track-light: '#E5E5EA'
  gold-light: '#946000'
  gold-soft-light: '#FFF1CC'
  medal-light: '#FFCC00'
  on-medal-light: '#3D2A00'
  training-light: '#0B62D1'
  planned-light: '#6A3FD0'
  weighed-light: '#0A7D71'
typography:
  title:
    fontFamily: 'SF Pro (system font)'
    fontSize: '34px'
    fontWeight: 700
    lineHeight: '41px'
    letterSpacing: '0.3px'
  figure:
    fontFamily: 'SF Pro Rounded (ui-rounded), system font on Android'
    fontSize: '30px'
    fontWeight: 700
    lineHeight: '34px'
    fontFeature: 'tnum'
  heading:
    fontFamily: 'SF Pro (system font)'
    fontSize: '20px'
    fontWeight: 700
    lineHeight: '25px'
  body:
    fontFamily: 'SF Pro (system font)'
    fontSize: '17px'
    fontWeight: 400
    lineHeight: '23px'
  label:
    fontFamily: 'SF Pro (system font)'
    fontSize: '15px'
    fontWeight: 600
    lineHeight: '20px'
  small:
    fontFamily: 'SF Pro (system font)'
    fontSize: '13px'
    fontWeight: 400
    lineHeight: '18px'
rounded:
  bar: '4px'
  thumb: '10px'
  segment: '11px'
  image: '12px'
  segmented: '14px'
  field: '16px'
  bubble: '18px'
  card: '20px'
  pill: '9999px'
spacing:
  one: '4px'
  two: '8px'
  three: '16px'
  four: '24px'
  five: '32px'
components:
  card:
    backgroundColor: '{colors.background-element-dark}'
    rounded: '{rounded.card}'
    padding: '16px'
  button-primary:
    backgroundColor: '{colors.accent-dark}'
    textColor: '{colors.on-accent-dark}'
    typography: '{typography.label}'
    rounded: '{rounded.pill}'
    padding: '0 24px'
    height: '52px'
  button-primary-disabled:
    backgroundColor: '{colors.raised-dark}'
    textColor: '{colors.text-secondary-dark}'
  button-quiet:
    textColor: '{colors.accent-dark}'
    typography: '{typography.label}'
    height: '44px'
  chip-on-page:
    backgroundColor: '{colors.background-element-dark}'
    textColor: '{colors.text-dark}'
    typography: '{typography.label}'
    rounded: '{rounded.pill}'
    padding: '0 16px'
    height: '44px'
  chip-on-card:
    backgroundColor: '{colors.raised-dark}'
    textColor: '{colors.text-dark}'
    typography: '{typography.label}'
    rounded: '{rounded.pill}'
    height: '44px'
  chip-selected:
    backgroundColor: '{colors.accent-dark}'
    textColor: '{colors.on-accent-dark}'
  field:
    backgroundColor: '{colors.background-element-dark}'
    textColor: '{colors.text-dark}'
    rounded: '{rounded.field}'
    padding: '0 16px'
    height: '56px'
  field-on-card:
    backgroundColor: '{colors.raised-dark}'
  segmented-on-card:
    backgroundColor: '{colors.raised-dark}'
    rounded: '{rounded.segmented}'
    padding: '3px'
  segmented-selected:
    backgroundColor: '{colors.accent-dark}'
    textColor: '{colors.on-accent-dark}'
    rounded: '{rounded.segment}'
    height: '44px'
  round-button:
    backgroundColor: '{colors.background-element-dark}'
    rounded: '{rounded.pill}'
    size: '44px'
  round-button-send:
    backgroundColor: '{colors.accent-dark}'
    rounded: '{rounded.pill}'
    size: '44px'
  ring-energy:
    backgroundColor: '{colors.energy-dark}'
    size: '132px'
  ring-protein:
    backgroundColor: '{colors.protein-dark}'
    size: '132px'
  medal-earned:
    backgroundColor: '{colors.medal-dark}'
    textColor: '{colors.on-medal-dark}'
    rounded: '{rounded.pill}'
    size: '52px'
  days-logged-chip:
    backgroundColor: '{colors.gold-soft-dark}'
    textColor: '{colors.gold-dark}'
    typography: '{typography.label}'
    rounded: '{rounded.pill}'
    height: '36px'
  message-mine:
    backgroundColor: '{colors.accent-dark}'
    textColor: '{colors.on-accent-dark}'
    rounded: '{rounded.bubble}'
    padding: '10px 16px'
  message-theirs:
    backgroundColor: '{colors.background-element-dark}'
    textColor: '{colors.text-dark}'
    rounded: '{rounded.bubble}'
    padding: '10px 16px'
  celebration-banner:
    backgroundColor: '{colors.medal-dark}'
    textColor: '{colors.on-medal-dark}'
    rounded: '24px'
    padding: '16px'
---

# Design System: Howzit: Health Coach

Values are iOS points, written as px for tooling. Every colour token exists
in a light and a dark form under the same name in `src/constants/theme.ts`.
Component tokens above reference the dark form. In light mode the same
component takes the light form of each token.

## Overview

**Creative North Star: "The Coach on the Dashboard"**

Howzit looks like the fitness app people already know, on purpose. The owner
chose the category-standard look over unusual directions: a black ground in
dark mode, the system's grouped greys in light mode, two bright rings and
rounded cards. The work is to execute that norm well. Apple Fitness is the
craft bar.

What sets it apart is the coach. Its latest reply sits in the first card on
Today, and the message box is pinned to the bottom of the screen. A person
says what they ate, the coach logs it, and the rings sweep to the new value.
There are no forms and no food search on the home screen.

Rewards are counts that only grow. Days logged, wins and badges fill in
with medal yellow. There are no levels and no points: a second score on
top of those told the person nothing new. Nothing marks a missed day, and there is no streak
anywhere in the app.

**Key Characteristics:**

- Black ground in dark, grouped grey in light, rounded cards on top.
- Two rings, orange for energy and green for protein.
- Orange is also the accent for buttons, links, the selected tab and the
  coach's name.
- Medal yellow fills earned things and nothing else.
- Numbers in the rounded system face with tabular figures.
- System glyphs (SF Symbols) on iOS, native tabs, system switches and
  alerts.

## Colors

Neutral system greys carry the screen. Three saturated hues each own one
meaning.

### Primary

- **Ember Orange** (`accent`, #FF7A2E dark, #C23A05 light): buttons, links,
  quiet buttons, the selected tab, selected segments and chips, the user's
  own message bubbles, the switch track and the coach's name. Text on it
  uses `onAccent` (#1A0A00 dark, #FFFFFF light). The light value is darker
  so white text clears 4.5:1.
- **Energy Orange** (`energy`, #FF6A1A dark, #FF5A0A light): the energy ring
  and energy bars. A graphic colour that clears 3:1. The only text in it is
  the 30pt bold figure under its ring, which meets the 3:1 large-text bar.

### Secondary

- **Protein Green** (`protein`, #A8F000 dark, #1E9E3A light): the protein
  ring and protein bars. A graphic colour. As with energy, the only text in
  it is the large figure under its ring.

### Sweeps

Energy and protein rings and bars run as a gradient from their start to
their tip (`energyFrom` to `energyTo`, `proteinFrom` to `proteinTo`). Dark
mode sweeps to a brighter tip (orange to amber, green to lime), kept short
of medal yellow. Light mode
runs from a deeper shade to the flat hue, so the pale end still shows on
white. Symbols, figures and tracks stay the flat colour.

### Colour range

On iOS every hex value is read as Display P3, in the app
(`plugins/with-wide-colour.js`), the widgets and the watch. Android and
`react-native-svg` gradients read the same values as sRGB, a little duller.

### Tertiary

- **Medal Yellow** (`medal`, #FFD60A dark, #FFCC00 light): fills earned
  wins, earned badges, ticked plan items and the celebration banner. Content on it uses `onMedal` (#1F1700 dark, #3D2A00 light).
- **Gold** (`gold`, #FFD60A dark, #946000 light): the text-safe form of the
  medal hue, for counts of earned things such as "3 of 4" and "12 days
  logged". It sits on `goldSoft` (#332B00 dark, #FFF1CC light) in the days
  logged chip.

### Neutral

- **Ground** (`background`, #000000 dark, #F2F2F7 light): the page, the tab
  bar and the edge fades.
- **Card Grey** (`backgroundElement`, #1C1C1E dark, #FFFFFF light): cards,
  and controls that sit on the page background.
- **Raised Grey** (`raised`, #2C2C2E dark, #E9E9EE light): controls that sit
  on a card, such as fields, time chips and segmented tracks. Also the
  disabled primary button.
- **Track** (`track`, #2C2C2E dark, #E5E5EA light): empty progress tracks,
  unearned medal outlines, empty bars and the onboarding progress track.
- **Separator** (`separator`, #38383A dark, #D1D1D6 light): hairlines
  between log rows.
- **Danger** (`danger`, #FF453A dark, #D70015 light): destructive actions
  such as deleting an account, and error text in settings.
- **Ink** (`text`, #FFFFFF dark, #000000 light) and **Muted Ink**
  (`textSecondary`, #A1A1A8 dark, #5E5E63 light): primary and secondary
  text. Training bars are drawn in `text`, since training has no hue of its
  own.

### Named Rules

**The One Meaning Rule.** Orange means energy or action, green means
protein, yellow means earned. A hue never borrows another's meaning.

**The Earned Only Rule.** `medal` and `gold` appear only on things the
person has earned or counts of them. Nothing unearned is ever yellow.

**The Step Away Rule.** A control is one step lighter than whatever it sits
on. On the page background it uses `backgroundElement`. On a card it uses
`raised`.

## Typography

**Body Font:** the system face (SF Pro on iOS, Roboto on Android).
**Number Font:** the rounded cut of the system face (`ui-rounded`) with
tabular figures, so ring values do not jitter as they change. Android has
no rounded cut and keeps the default face.

Every role scales with Dynamic Type. `maxFontSizeMultiplier` caps appear only
inside fixed-size boxes: 1.6 on the figures under the rings and 1.25 on the
message box.

### Hierarchy

- **Title** (700, 34/41, 0.3 tracking): the onboarding questions. On the
  four tabs the title is the system's own large title in the navigation
  bar, which shrinks into the bar as the page scrolls.
- **Figure** (700, 30/34, rounded, tabular): the headline number inside a
  ring, planned meal totals and onboarding targets.
- **Heading** (700, 20/25): section and card headings such as "Food" and
  "Badges".
- **Body** (400, 17/23): coach replies, log titles, explanatory text.
- **Label** (600, 15/20): button text, chips, segment labels, the "Coach"
  name, earned counts.
- **Small** (400, 13/18): details under a row, chart axes, captions.

### Named Rules

**The Rounded Number Rule.** A headline figure uses the `figure` role. A
smaller figure that stands on its own, such as "2 of 4" or "125 min", takes
the `numeric` prop for the same rounded face. Numbers inside a sentence keep
the plain system face.

**The Cap Only In A Box Rule.** Text grows with Dynamic Type. Cap it only
where it sits inside a box of fixed size.

## Layout

A single scrolling column. A tab screen pads 16pt at the sides, in line
with the system's large title, and stacks its sections 24pt apart.
Onboarding pads 24pt (`four`). Inside a card the default padding is 16pt
(`three`) and the default gap is 4pt (`one`). Cards with several parts
widen their gap to 16pt. A section heading sits 8pt (`two`) above its card.

Today runs in a fixed order: the date, coach note, the two rings side by
side in one card, food log, training and weight, events coming up, plan,
then wins. The previous and next day buttons sit in the
navigation bar. The composer is docked under the scroll view and rides up
with the keyboard. Content blurs away under the navigation bar, which is
the system's doing, and a 24pt fade in the background colour softens it
above the composer.

The four tabs (Today, Coach, Progress, Profile) are native tabs with SF
Symbols, tinted with the accent. Every tap target is at least 44pt. At
font scales over 1.3 the four win medallions wrap two by two.

## Elevation & Depth

Flat, with tonal layering. Depth comes from the three greys: `background`,
then `backgroundElement`, then `raised`. Cards have no border and no
shadow.

**Shadow Vocabulary:** one shadow in the app, on the celebration banner
(`#000` at 0.18 opacity, 12pt radius, 0 4pt offset, Android elevation 6).
It floats over every tab, so it is the only thing that needs lifting.

**The Tonal Step Rule.** Show depth by stepping up a grey. Never add a
shadow or a border to a card.

## Shapes

Soft, continuous corners (`borderCurve: 'continuous'` on cards and the
segmented control). Cards are 20pt. Fields, options and the onboarding
notes box are 16pt. Message bubbles are 18pt with the corner nearest the
sender tightened to 6pt. Every button, chip, round icon button, medal and
tick is a full pill or circle, with a radius of half its height. Progress
bars and chart bars are 4pt, the onboarding track 3pt. Photo thumbnails are
10pt and sent photos 12pt.

Rings are 132pt with a 14pt stroke and round caps. The track is the ring's
own colour (30% opacity on widgets and the watch), and the fill starts at
twelve o'clock. Meals still planned for the day extend the fill as an arc at
50% opacity.

## Components

### Cards

The grouped container for everything. `backgroundElement`, 20pt continuous
corners, 16pt padding, no border. The coach note is a card that opens the
Coach tab on tap, with "Coach" in accent label type and a chevron.

### Buttons

- **Primary:** accent fill, `onAccent` label text, 52pt tall, pill shaped,
  24pt side padding. Pressed drops to 50% opacity. Disabled turns `raised`
  with `textSecondary` text, never a faded orange.
- **Quiet:** accent label text with no fill, 44pt tall, aligned with the
  text around it.
- **Round icon buttons:** 44pt circles. `backgroundElement` with a
  `textSecondary` glyph for plus, microphone and day arrows. Send is an
  accent circle with an `onAccent` arrow. The microphone turns accent while
  dictating.

### Chips

44pt pills with label text. On the page they use `backgroundElement`, on a
card `raised`. Selected chips take the accent fill with `onAccent` text.
Starter chips above the composer scroll sideways out to the screen edges.

### Inputs

- **Field:** a small `textSecondary` label above a 56pt box with 16pt
  corners and 20pt input text, plus an optional unit. The box uses
  `backgroundElement` on the page and `raised` on a card.
- **Composer:** a 44pt pill text box that grows to 140pt, flanked by the
  plus button and a single slot for the microphone or send. While the
  phone listens, plus becomes a cancel cross that puts back the earlier
  text, the microphone becomes an accent tick that finishes, and a strip
  above shows a red dot, the elapsed time and 28 bars that rise with the
  voice level. Before any words arrive the strip says what to say. A light
  haptic marks the start and the end.
- **Segmented control:** a 14pt track with 3pt inset holding 44pt segments
  of 11pt radius. The selected segment is accent with `onAccent` text. On a
  card the track is `raised`.
- **Option:** a 60pt card-coloured row with a 2pt border that turns accent
  when selected.
- **Switch:** the system switch with an accent track.

### Lists

Settings rows, as on Profile, sit in groups on one `backgroundElement`
surface with 20pt corners. A grey `label` names the group above it and a
`small` note can follow it. A row is at least 52pt: a 30pt tile with 8pt
corners holding an 18pt icon, both in the row's hue (the tile at about
18%), the label, a value in `textSecondary` and a chevron. Hairlines start
after the tile. Actions that leave or destroy (sign out, disconnect,
delete) sit last, and destructive ones are in `danger`.

Log rows sit in one card with no vertical padding. Each row has a 32pt
`raised` circle holding a `textSecondary` glyph, then a title and a small
detail. Rows are at least 56pt tall. Hairline separators start at the text,
as in a system list. Each row's 34pt icon tile is a wash of its kind's
colour at 18% with the icon in full colour: training
`training`, weigh-ins `weighed`, events `planned`. A food gets an emoji on
a plain `raised` tile, picked from its own words (`lib/food-icon.ts`): 🍌
for a banana, ☕ for a flat white, 🌯 for a chicken salad wrap. The main
thing in an English food name comes last, so the match ending latest in
its first phrase wins. Unrecognised food gets 🍽️. SF Symbols has about a
dozen food glyphs, the emoji set has over a hundred, so new foods are a
line in that list. Planned meals take the same emoji. The kcal figure
stays `energy`, so energy always reads orange.

Plans for today sit inside the section they belong to: open planned meals
under the food as "Planned meals", open sessions under training. A done
plan is already in the log, so it drops out. The separate Plan section
is only for a later day, or for the offer to plan when today has none.

In the coach's words, energy figures ("550 kcal") and protein figures
("84 g protein", not "200 g yoghurt") take `energyInk` and `proteinInk`
at 600 weight, so a figure in a reply matches its ring. The ink colours
are the ring hues darkened in light mode to clear 4.5:1 as body text. The row's figure ("167
kcal", "30 min", "85.1 kg") sits on the right in that colour, and the
detail line under the title carries the rest. Apple Health figures are
three tiles, each a 14% wash of its own colour (sleep `planned`, steps
`weighed`, active energy `energy`) with the value in that colour.

Last week's recap lives on Progress only, never on Today. It shows only
the wins that happened, each in its own colour, says nothing when the
week was empty, and mentions the week before only when this one was
better.

as in a system list. Pressed rows drop to 50% opacity. Plan items are one
card each with a 30pt tick circle: a `textSecondary` outline when open, a
medal fill with a check when done, and the title struck through.

### Rings (signature)

The energy and protein rings share one card. The centre of each is a 72pt
`raised` medallion with a hairline `separator` edge, holding the ring's
icon (a flame, a fish) in the ring colour. Under the ring sit the label,
then "886 / 2361 kcal": what was eaten in `figure` type and the ring
colour, the target and unit in `label` and `textSecondary`. At most one
quiet `small` line follows, and only for what the figure cannot say:
"550 planned", "On target" or "120 over". There is no "left" line, since
eaten out of target already says it. Earlier versions stacked four small
lines under each ring and the eye could not find anything in them.
VoiceOver reads the whole gauge as one sentence.

Meals planned for today and not yet ticked off show as a faded arc past
the fill, so the ring says where the day is heading. Past days show no
planned arc.

Past the target, the excess goes round again as a second lap on top of
the first, up to two full laps. The lap starts 40% towards black and
brightens smoothly to the ring's own colour at its end, however long it
is, so the vivid end leads the eye to how far over the day went. A soft
dark tip marks where it ends. react-native-svg has no conic gradient, so
the shade is 48 segments masked by the animated arc. Their colours follow
the value, not each frame, and settle as the arc finishes sweeping.

Energy is a range, not one number. The ring fills towards the day's
figure. Inside the range the quiet line reads "On target". "Over" is counted from the top of the range. The kind of day
sits once under the card, centred: "Hard training day: 427 kcal added to
today's target", since that is why the figure moved. The fill and the
planned arc sweep over 700ms with an exponential ease out when the coach
logs something.

### Training: exercises and the body map

Strength work has its own small world, reached from what is already on
screen rather than a new tab.

- **Body map** (`body-map.tsx`): a stylised figure, front and back side by
  side. A soft silhouette sits behind at 12%, and each muscle is its own
  shape on top with a hair of space around it, so the outline shows
  between them like the lines in an anatomy chart. Quads, hamstrings and
  calves are split into their heads. Resting muscles are `textSecondary`
  at 24%. A worked muscle takes a heat colour, blended along `heatLow`
  (green, only helps), `heatMid`, `heatHigh` and `heatMax` (red, works
  hardest). A small gradient key, "Less work" to "Most work", sits under
  the figures once anything is lit. Colour is never the only signal:
  VoiceOver reads the worked muscles, most first. The art is drawn for
  Howzit in `lib/body-paths.ts` and mirrored left to right.
- **Exercise library** (`convex/lib/exercises.ts`): about 55 exercises,
  each with the muscles it works and helps, and three short form cues.
  Names are matched by pattern, like food emoji, so nothing is stored
  against an entry and old logs pick up new matches.
- **Session sheet**: tapping a planned workout on Today opens it. The
  map shows the whole session, then one exercise once its chip is
  tapped, with the planned sets and the first cue. Removing the plan
  lives here now, behind the same confirmation.
- **Exercise sheet**: the map for that exercise, "Works" and "Helps",
  numbered cues, a link to videos, then the person's best weight, a line
  of the heaviest set in each session and every session listed.
- **Gym mode** (`app/gym.tsx`): "Start session" on the session sheet,
  for a plan due today or earlier. A full-screen view with the elapsed
  time (none when a watch records the session), a card per exercise with
  a weight stepper and a row per set (reps stepper and a tick). Weights
  and reps start from the plan's line ("4 x 8 at 60 kg"), then the last
  session, then three sets of ten. Ticking a set starts a rest timer in a
  tray on the bottom edge, running under the home indicator, from the
  line's rest or 90 seconds, with "+15 s" and "Skip", a haptic at zero and a
  notification if the phone is in a pocket. Finish saves the ticked sets
  as lifts, ticks the plan off and logs the real minutes. Swiping down
  is off so a session cannot be lost by accident. Sets are saved as they
  are ticked, and the rest of the session is kept on the phone, so
  closing the app loses nothing.
- **Gym on the watch** (`targets/watch/GymView.swift`): a row on the
  watch's Today screen opens today's session. A list with a section per
  exercise and a row per set ("8 × 60 kg" and a ring that fills when
  ticked). A tap ticks, a swipe offers Change and Remove, and "Add a set"
  ends each exercise. Change opens two numbers with minus and plus, and
  the Digital Crown turns the one selected. The rest timer sits at the
  top of the list in the accent colour, with "+15 s" and "Skip", and
  under them "Change 8 × 60 kg" for the set just done. A held set shows a
  timer icon, and a tap counts it down in the same card with "Done" and
  "Stop". The list scrolls to the card when it appears.
- **Drawings**: 25 exercises have Everkinetic start and finish drawings
  (CC BY-SA 3.0, via wger), bundled in `assets/exercises` so they work
  without signal. They cross-fade on a white card, or sit side by side
  with Reduce Motion on, with the credit under them.
- **Strength card** on Progress, after Training: sessions this week, the
  sets and the muscles that got most, this week's map, then each
  exercise with its latest sets. Hidden until something is lifted.

### Wins and badges

Four 52pt medallions: earned ones are medal-filled with an `onMedal` glyph,
unearned ones a 2pt `track` outline with a `textSecondary` glyph. A newly
earned medallion swells to 1.12 and settles, with a success haptic. The
days logged chip is a 36pt `goldSoft` pill with `gold` text.

Badges are medals in a grid, three across and two at large text sizes, each
64pt with its name under it. A badge shows the icon of its group: food
logging, protein, energy, clean sweeps, training, weigh-ins or plans. When
a group has more than one badge, the goal sits on a pill tag at the bottom
of the medal ("7", "30"), which is what tells them apart. Earned medals are
medal-filled with a soft white sheen from the top left, an `onMedal` icon
and a hairline inner ring. Locked medals are `raised` with the same icon in
`textSecondary`, inside a ring that fills with progress in `textSecondary`.
Medal yellow is never used for progress. Tapping a badge opens a sheet with
a 112pt medal, what it is for, progress, and the day it was earned.

### Messages

Bubbles of at most 85% width with 18pt corners. The person's are `mine` on
the right: a pale peach with black text in light mode, a deep burnt orange
with white text in dark mode. The coach's are `backgroundElement` on the left. Three pulsing
dots stand in while a reply is on its way. In a coach reply, paragraphs sit
8pt apart and a short label opening a line ("Sat 19:", "Protein:") is set
in 600 weight, so a plan or a review scans as a list. Dashes become
bullets and "1. " becomes an accent step number, each on its own row so
wrapped lines hang under the words. A line opening "> " becomes one
highlighted note: a 12pt rounded accent wash with a sparkle, for the
single next thing to do. No coloured stripe down one side: a stripe on a
rounded panel reads as a template, so the wash carries it alone.

Each bubble ends with its time in 12pt tabular figures, at the bottom
right: `textSecondary` in the coach's, the bubble's own ink at 75% in the
person's, where `textSecondary` would fall under 4.5:1 in dark mode. The
time follows the phone's 12 or 24-hour setting. A reply still being
written shows none. The first message of each day sits under a centred
`small` heading in 600 weight and `textSecondary`: Today, Yesterday, the
weekday within the last week, then a date such as "Mon 14 Dec".

Cards under a reply put their items on a `backgroundElement` panel with
hairlines between them, so several foods read as several. A food card with
more than one item ends with what they come to together.

### Charts

Each chart card opens with its title in `label`, the headline figure (an
average or a total) in `figure` type and the chart's colour, and a
`small` line saying what the figure is. Energy is `energy`, protein
`protein`, training `training`, weight `weighed`, so a colour means the
same thing on Today and on Progress. Bar charts are 120pt tall with 4pt
gaps, 6pt corners at the top and 2pt at the base. An unfinished day
is drawn at 40% opacity so a morning does not look like a day of eating too
little. A dashed target line sits at 50% opacity in `text`. Weight uses a
3pt line with 4pt dots and the range labelled on the left. Each chart is
read out as one summary sentence.

### Celebration

A medal-yellow banner that drops in under the status bar when a badge or
day milestone is earned while the app is open. A sheen runs across
the yellow, lighter at the top left and deeper at the bottom right, and
stays inside the medal hue. It reads in three steps, all in `onMedal`: a
small capitals line naming the kind ("Badge earned" or "Milestone"), the
title in `heading` type, and a line on what was done and
why it counts.

On the left sits a 52pt medal in the inverted pair, `onMedal` with a medal
icon. A badge shows its own medal art and a day milestone a calendar. The banner slides down over 340ms, the medal grows
from half size 140ms later, and a small sparkle glints once at its corner.
Nothing overshoots. With reduced motion everything fades in. A success
haptic marks the banner and a light tap marks the medal landing. It stays
5.5 seconds and leaves on a tap or a flick upwards. Several achievements
queue and show one after another.

## Do's and Don'ts

### Do:

- **Do** put a control on `backgroundElement` when it sits on the page and
  on `raised` when it sits on a card.
- **Do** use `energy` (#FF6A1A dark, #FF5A0A light) and `protein` (#A8F000
  dark, #1E9E3A light) only as graphic colours, and `accent` for text and
  controls.
- **Do** use `medal` for fills of earned things and `gold` for text about
  them.
- **Do** set headline numbers in the `figure` role with tabular figures.
- **Do** let text scale with Dynamic Type, and cap it only inside a box of
  fixed size.
- **Do** keep every tap target at least 44pt and give every ring, medal and
  chart a VoiceOver label.
- **Do** use SF Symbols on iOS through the `Icon` component, so screen
  glyphs match the tab bar.

### Don't:

- **Don't** show a streak, a broken run or anything that remarks on a
  missed day.
- **Don't** colour anything unearned with `medal` or `gold`.
- **Don't** fade the accent to show a disabled button. Use `raised` with
  `textSecondary` text.
- **Don't** add borders or shadows to cards. The celebration banner is the
  only shadow.
- **Don't** add a second accent hue or give training its own colour without
  a deliberate system change.
