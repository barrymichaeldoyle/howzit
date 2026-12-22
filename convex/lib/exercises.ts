// The exercises the app knows by sight: which muscles each works and how
// to do it well. The coach writes exercise names in its own words, so a
// name is matched to an entry by pattern, the same way foods get an emoji.
// Nothing is stored against an entry, so the list can grow and old logs
// pick up the new matches.

export const MUSCLES = [
  'chest',
  'frontDelts',
  'sideDelts',
  'rearDelts',
  'biceps',
  'triceps',
  'forearms',
  'abs',
  'obliques',
  'traps',
  'upperBack',
  'lats',
  'lowerBack',
  'glutes',
  'quads',
  'hamstrings',
  'adductors',
  'calves',
] as const
export type Muscle = (typeof MUSCLES)[number]

export const MUSCLE_NAMES: Record<Muscle, string> = {
  chest: 'Chest',
  frontDelts: 'Front shoulders',
  sideDelts: 'Side shoulders',
  rearDelts: 'Rear shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  abs: 'Abs',
  obliques: 'Obliques',
  traps: 'Traps',
  upperBack: 'Upper back',
  lats: 'Lats',
  lowerBack: 'Lower back',
  glutes: 'Glutes',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  adductors: 'Inner thighs',
  calves: 'Calves',
}

export type Exercise = {
  id: string
  name: string
  // Matched against the name as written, lower case.
  pattern: RegExp
  // Does most of the work.
  primary: Muscle[]
  // Helps, or holds the body steady.
  secondary: Muscle[]
  // How to do it well, a short line each.
  cues: string[]
  // How it is measured when it is not sets of reps: minutes on a machine,
  // or seconds held. Absent for sets of reps.
  kind?: 'cardio' | 'hold'
  // What it is usually loaded with, so a planned weight can be checked
  // against a gym's equipment. Absent when it varies too much to say.
  implement?: 'dumbbell' | 'barbell' | 'machine' | 'kettlebell'
}

// Listed loosely by body part. Order only breaks ties, so a pattern can be
// broad: the match that starts first in the name wins, then the longer.
export const EXERCISES: Exercise[] = [
  {
    id: 'bench-press',
    implement: 'barbell',
    name: 'Bench press',
    pattern: /\b(barbell |flat )?bench( press)?\b/,
    primary: ['chest'],
    secondary: ['frontDelts', 'triceps'],
    cues: [
      'Feet flat, shoulder blades pulled back and down into the bench.',
      'Lower the bar to the middle of your chest, elbows a little tucked.',
      'Press up and slightly back over your shoulders.',
    ],
  },
  {
    id: 'dumbbell-bench-press',
    implement: 'dumbbell',
    name: 'Dumbbell bench press',
    pattern: /\b(dumbbell|db) (bench|chest press|press)\b/,
    primary: ['chest'],
    secondary: ['frontDelts', 'triceps'],
    cues: [
      'Start with the dumbbells over your chest, palms facing your feet.',
      'Lower until your elbows are just below the bench, under control.',
      'Press up and in, without clanking the weights together.',
    ],
  },
  {
    id: 'incline-press',
    name: 'Incline press',
    pattern:
      /\bincline (barbell |dumbbell |db |smith )?(bench|press|chest press)\b/,
    primary: ['chest', 'frontDelts'],
    secondary: ['triceps'],
    cues: [
      'Set the bench to about 30 degrees, not steeper.',
      'Lower to your upper chest with your elbows under the weight.',
      'Keep your shoulder blades pinned back the whole time.',
    ],
  },
  {
    id: 'decline-press',
    name: 'Decline press',
    pattern: /\bdecline (barbell |dumbbell )?(bench|press)\b/,
    primary: ['chest'],
    secondary: ['triceps', 'frontDelts'],
    cues: [
      'Hook your feet in before you take the weight.',
      'Lower to your lower chest, then press straight up.',
    ],
  },
  {
    id: 'chest-press-machine',
    implement: 'machine',
    name: 'Chest press machine',
    pattern: /\b(machine |seated )?chest press\b/,
    primary: ['chest'],
    secondary: ['frontDelts', 'triceps'],
    cues: [
      'Set the seat so the handles line up with the middle of your chest.',
      'Press out without locking your elbows hard, then return slowly.',
    ],
  },
  {
    id: 'push-up',
    name: 'Push-up',
    pattern: /\b(push|press)[- ]?ups?\b/,
    primary: ['chest'],
    secondary: ['triceps', 'frontDelts', 'abs'],
    cues: [
      'Hands just wider than your shoulders, body in one straight line.',
      'Lower your chest to a fist above the floor, elbows at about 45 degrees.',
      'Too hard for now: put your hands on a bench or drop to your knees.',
    ],
  },
  {
    id: 'chest-fly',
    name: 'Chest fly',
    pattern:
      /\b((cable|dumbbell|db|machine|pec) )?(fly|flys|flyes|flies)\b|\bpec deck\b|\bcrossovers?\b/,
    primary: ['chest'],
    secondary: ['frontDelts'],
    cues: [
      'Keep a soft bend in your elbows and do not change it.',
      'Open until you feel a stretch across your chest, not your shoulders.',
      'Bring the handles together as if hugging a tree.',
    ],
  },
  {
    id: 'dips',
    name: 'Dips',
    pattern: /\b(chest |tricep |triceps |bench |parallel bar )?dips?\b/,
    primary: ['triceps', 'chest'],
    secondary: ['frontDelts'],
    cues: [
      'Lower until your upper arms are about level with the floor.',
      'Lean forward a little for more chest, stay upright for more triceps.',
      'Use the assisted machine or a band until you can do them cleanly.',
    ],
  },
  {
    id: 'deadlift',
    implement: 'barbell',
    name: 'Deadlift',
    pattern: /\b(conventional |sumo |trap bar |hex bar |barbell )?deadlifts?\b/,
    primary: ['glutes', 'hamstrings', 'lowerBack'],
    secondary: ['quads', 'traps', 'forearms', 'lats'],
    cues: [
      'Bar over the middle of your feet, shins close to it.',
      'Brace your stomach and keep your back flat as you stand up.',
      'Push the floor away, then lower the bar the same way it came up.',
    ],
  },
  {
    id: 'romanian-deadlift',
    name: 'Romanian deadlift',
    pattern: /\b(romanian|rdls?|stiff[- ]legg?(ed)?)\b/,
    primary: ['hamstrings', 'glutes'],
    secondary: ['lowerBack', 'forearms'],
    cues: [
      'Soft knees, then push your hips back as the weight slides down your thighs.',
      'Stop when you feel a strong stretch behind your legs, back still flat.',
      'Drive your hips forward to stand, squeezing your glutes.',
    ],
  },
  {
    id: 'good-morning',
    implement: 'barbell',
    name: 'Good morning',
    pattern: /\bgood mornings?\b/,
    primary: ['hamstrings', 'lowerBack'],
    secondary: ['glutes'],
    cues: [
      'Bar on your upper back, soft knees.',
      'Hinge at the hips with a flat back until your chest is near level.',
      'Start light. This one is easy to overdo.',
    ],
  },
  {
    id: 'pull-up',
    name: 'Pull-up',
    pattern: /\b(pull|chin)[- ]?ups?\b/,
    primary: ['lats'],
    secondary: ['biceps', 'upperBack', 'forearms'],
    cues: [
      'Start from a dead hang, shoulders pulled down away from your ears.',
      'Pull your elbows down to your sides until your chin clears the bar.',
      'Use the assisted machine or a band until you can do a few cleanly.',
    ],
  },
  {
    id: 'lat-pulldown',
    implement: 'machine',
    name: 'Lat pulldown',
    // "Vertical traction" is what some gyms in Europe label the machine.
    pattern:
      /\b(lat |wide[- ]grip |close[- ]grip )?pull[- ]?downs?\b|\bvertical traction\b/,
    primary: ['lats'],
    secondary: ['biceps', 'upperBack'],
    cues: [
      'Thighs locked under the pad, a slight lean back.',
      'Pull the bar to your upper chest, leading with your elbows.',
      'Let it rise slowly until your arms are straight.',
    ],
  },
  {
    id: 'barbell-row',
    implement: 'barbell',
    name: 'Barbell row',
    pattern: /\b(barbell |bent[- ]over |pendlay |t[- ]?bar )rows?\b/,
    primary: ['upperBack', 'lats'],
    secondary: ['rearDelts', 'biceps', 'lowerBack'],
    cues: [
      'Hinge forward with a flat back, about 45 degrees.',
      'Pull the bar to your lower ribs and squeeze your shoulder blades.',
      'Lower under control without letting your back round.',
    ],
  },
  {
    id: 'dumbbell-row',
    implement: 'dumbbell',
    name: 'Dumbbell row',
    pattern: /\b(dumbbell|db|one[- ]arm|single[- ]arm|kroc) rows?\b/,
    primary: ['lats', 'upperBack'],
    secondary: ['biceps', 'rearDelts'],
    cues: [
      'One hand and knee on the bench, back flat.',
      'Pull the dumbbell to your hip, elbow close to your side.',
      'Lower until your arm is straight, without twisting.',
    ],
  },
  {
    id: 'seated-row',
    implement: 'machine',
    name: 'Seated row',
    pattern: /\b(seated|cable|machine|low) (cable )?rows?\b/,
    primary: ['upperBack', 'lats'],
    secondary: ['biceps', 'rearDelts'],
    cues: [
      'Sit tall with a slight bend in your knees.',
      'Pull the handle to your stomach and squeeze your shoulder blades together.',
      'Let your arms straighten without slumping forward.',
    ],
  },
  {
    id: 'upright-row',
    name: 'Upright row',
    pattern: /\bupright rows?\b/,
    primary: ['sideDelts', 'traps'],
    secondary: ['biceps'],
    cues: [
      'Hands about shoulder width apart.',
      'Lift to chest height, elbows leading, no higher if it pinches.',
    ],
  },
  {
    id: 'row',
    name: 'Row',
    // Not "rowing", which is the machine, see `rowing-machine`.
    pattern: /\brows?\b/,
    primary: ['upperBack', 'lats'],
    secondary: ['biceps', 'rearDelts'],
    cues: [
      'Keep your chest up and back flat.',
      'Pull with your elbows and squeeze your shoulder blades.',
    ],
  },
  {
    id: 'face-pull',
    implement: 'machine',
    name: 'Face pull',
    pattern: /\bface ?pulls?\b/,
    primary: ['rearDelts', 'upperBack'],
    secondary: ['traps'],
    cues: [
      'Rope at face height, thumbs pointing back.',
      'Pull towards your eyes and spread the rope apart at the end.',
    ],
  },
  {
    id: 'shrug',
    name: 'Shrug',
    pattern: /\bshrugs?\b/,
    primary: ['traps'],
    secondary: ['forearms'],
    cues: [
      'Lift your shoulders straight up towards your ears.',
      'Hold for a second at the top. Do not roll them.',
    ],
  },
  {
    id: 'back-extension',
    name: 'Back extension',
    pattern: /\b(back|hyper) ?extensions?\b|\bsupermans?\b/,
    primary: ['lowerBack'],
    secondary: ['glutes', 'hamstrings'],
    cues: [
      'Hips on the pad, hinge down with a flat back.',
      'Rise until your body is in a straight line, not further.',
    ],
  },
  {
    id: 'overhead-press',
    name: 'Overhead press',
    pattern:
      /\b(overhead|military|shoulder|strict|push|seated|standing) press\b|\bohp\b/,
    primary: ['frontDelts'],
    secondary: ['sideDelts', 'triceps', 'traps'],
    cues: [
      'Squeeze your glutes and brace so your lower back does not arch.',
      'Press straight up, moving your head back out of the way.',
      'Finish with the weight over the middle of your feet.',
    ],
  },
  {
    id: 'arnold-press',
    implement: 'dumbbell',
    name: 'Arnold press',
    pattern: /\barnold press\b/,
    primary: ['frontDelts', 'sideDelts'],
    secondary: ['triceps'],
    cues: [
      'Start with palms facing you at chin height.',
      'Turn your palms forward as you press up.',
    ],
  },
  {
    id: 'lateral-raise',
    implement: 'dumbbell',
    name: 'Lateral raise',
    pattern: /\b(lateral|side|cable lateral|lat) raises?\b|\blaterals\b/,
    primary: ['sideDelts'],
    secondary: ['traps'],
    cues: [
      'Light weights. Lead with your elbows, slight bend in them.',
      'Raise to shoulder height, not above, without swinging.',
    ],
  },
  {
    id: 'front-raise',
    implement: 'dumbbell',
    name: 'Front raise',
    pattern: /\bfront raises?\b/,
    primary: ['frontDelts'],
    secondary: [],
    cues: [
      'Raise in front of you to shoulder height, arms nearly straight.',
      'Lower slowly. No swinging from the back.',
    ],
  },
  {
    id: 'rear-delt-fly',
    implement: 'dumbbell',
    name: 'Rear delt fly',
    pattern:
      /\brear[- ]delts?( fly| flys| flies| raises?)?\b|\breverse (pec )?(fly|flys|flies|pec deck)\b|\bbent[- ]over raises?\b/,
    primary: ['rearDelts'],
    secondary: ['upperBack'],
    cues: [
      'Hinge forward or face the machine, slight bend in your elbows.',
      'Open your arms out wide, thinking of your elbows going back.',
    ],
  },
  {
    id: 'bicep-curl',
    implement: 'dumbbell',
    name: 'Bicep curl',
    pattern:
      /\b(bicep|biceps|barbell|dumbbell|db|ez[- ]?bar|cable|spider) curls?\b|\bcurls?\b/,
    primary: ['biceps'],
    secondary: ['forearms'],
    cues: [
      'Elbows stay pinned at your sides.',
      'Curl up, squeeze, then lower slowly all the way down.',
      'If you have to swing, the weight is too heavy.',
    ],
  },
  {
    id: 'concentration-curl',
    implement: 'dumbbell',
    name: 'Concentration curl',
    pattern: /\bconcentration curls?\b/,
    primary: ['biceps'],
    secondary: ['forearms'],
    cues: [
      'Sit on a bench, knees wide, and lean forward a little.',
      'Brace the back of your working arm against the inside of your thigh.',
      'Curl the dumbbell up towards your shoulder, squeeze, then lower slowly until your arm is straight.',
      'Only your forearm moves. Your upper arm stays on your thigh.',
    ],
  },
  {
    id: 'preacher-curl',
    name: 'Preacher curl',
    pattern: /\b(preacher|scott) curls?\b/,
    primary: ['biceps'],
    secondary: ['forearms'],
    cues: [
      'Armpits snug against the top of the pad, backs of your arms flat on it.',
      'Curl up without lifting your elbows off the pad.',
      'Lower slowly, stopping just short of locking your elbows.',
    ],
  },
  {
    id: 'incline-curl',
    implement: 'dumbbell',
    name: 'Incline dumbbell curl',
    pattern: /\bincline (dumbbell |db )?curls?\b/,
    primary: ['biceps'],
    secondary: ['forearms'],
    cues: [
      'Lie back on a bench set at about 45 degrees, arms hanging straight down.',
      'Curl up while keeping your elbows pointing at the floor.',
      'Lower all the way, feeling the stretch at the bottom.',
    ],
  },
  {
    id: 'hammer-curl',
    implement: 'dumbbell',
    name: 'Hammer curl',
    pattern: /\bhammer curls?\b/,
    primary: ['biceps', 'forearms'],
    secondary: [],
    cues: [
      'Palms facing each other the whole way.',
      'Elbows still, lower slowly.',
    ],
  },
  {
    id: 'wrist-curl',
    name: 'Wrist curl',
    pattern: /\b(reverse )?wrist curls?\b/,
    primary: ['forearms'],
    secondary: [],
    cues: ['Forearms resting on your thighs, move only at the wrist.'],
  },
  {
    id: 'triceps-pushdown',
    implement: 'machine',
    name: 'Triceps pushdown',
    pattern:
      /\b((tricep|triceps|rope|cable|straight[- ]bar) )?(push|press) ?downs?\b/,
    primary: ['triceps'],
    secondary: [],
    cues: [
      'Elbows tucked at your sides and kept still.',
      'Push down until your arms are straight, then let it rise to 90 degrees.',
    ],
  },
  {
    id: 'triceps-extension',
    name: 'Triceps extension',
    pattern:
      /\bskull ?crushers?\b|\b(overhead |french |lying |cable |dumbbell )?(tricep|triceps) extensions?\b|\bfrench press\b/,
    primary: ['triceps'],
    secondary: [],
    cues: [
      'Keep your upper arms still and move only at the elbow.',
      'Lower behind your head or to your forehead under control.',
    ],
  },
  {
    id: 'close-grip-bench',
    implement: 'barbell',
    name: 'Close-grip bench press',
    pattern: /\bclose[- ]grip (bench|press|bench press)\b/,
    primary: ['triceps'],
    secondary: ['chest', 'frontDelts'],
    cues: [
      'Hands about shoulder width apart, elbows close to your body.',
      'Lower to your lower chest and press back up.',
    ],
  },
  {
    id: 'squat',
    implement: 'barbell',
    name: 'Squat',
    pattern:
      /\b(back |barbell |box |high[- ]bar |low[- ]bar |bodyweight |air |smith )?squats?\b/,
    primary: ['quads', 'glutes'],
    secondary: ['adductors', 'hamstrings', 'lowerBack'],
    cues: [
      'Feet about shoulder width apart, toes turned out a little.',
      'Brace, then sit down between your heels with your chest up.',
      'Go as low as you can keep your back flat, then drive up through your whole foot.',
    ],
  },
  {
    id: 'front-squat',
    implement: 'barbell',
    name: 'Front squat',
    pattern: /\bfront squats?\b/,
    primary: ['quads'],
    secondary: ['glutes', 'abs', 'upperBack'],
    cues: [
      'Bar resting on the front of your shoulders, elbows high.',
      'Stay upright and sit straight down.',
    ],
  },
  {
    id: 'goblet-squat',
    name: 'Goblet squat',
    pattern: /\bgoblet squats?\b/,
    primary: ['quads', 'glutes'],
    secondary: ['adductors', 'abs'],
    cues: [
      'Hold a dumbbell or kettlebell against your chest.',
      'Sit down between your knees, elbows brushing the inside of them.',
      'A good first squat to learn on.',
    ],
  },
  {
    id: 'hack-squat',
    implement: 'machine',
    name: 'Hack squat',
    pattern: /\bhack squats?\b/,
    primary: ['quads'],
    secondary: ['glutes'],
    cues: [
      'Back flat against the pad, feet in the middle of the plate.',
      'Lower until your thighs are about level, then press up.',
    ],
  },
  {
    id: 'split-squat',
    name: 'Split squat',
    pattern: /\b(bulgarian|rear[- ]foot elevated|split) (split )?squats?\b/,
    primary: ['quads', 'glutes'],
    secondary: ['adductors', 'hamstrings'],
    cues: [
      'Back foot on a bench, front foot far enough forward to sink straight down.',
      'Lower until your back knee nearly touches the floor.',
      'Hold on to something for balance at first.',
    ],
  },
  {
    id: 'leg-press',
    implement: 'machine',
    name: 'Leg press',
    pattern: /\bleg press\b/,
    primary: ['quads', 'glutes'],
    secondary: ['adductors', 'hamstrings'],
    cues: [
      'Feet shoulder width apart in the middle of the plate.',
      'Lower until your knees are near your chest, lower back still on the pad.',
      'Press through your heels without locking your knees.',
    ],
  },
  {
    id: 'lunge',
    name: 'Lunge',
    pattern: /\b(walking |reverse |forward |dumbbell |barbell )?lunges?\b/,
    primary: ['quads', 'glutes'],
    secondary: ['hamstrings', 'adductors'],
    cues: [
      'Take a long step and lower your back knee towards the floor.',
      'Keep your front knee over your foot, not caving in.',
      'Push through your front heel to stand.',
    ],
  },
  {
    id: 'step-up',
    name: 'Step-up',
    pattern: /\bstep[- ]?ups?\b/,
    primary: ['quads', 'glutes'],
    secondary: ['hamstrings', 'calves'],
    cues: [
      'Whole foot on the box, push through that heel.',
      'Do not push off the back foot.',
    ],
  },
  {
    id: 'leg-extension',
    implement: 'machine',
    name: 'Leg extension',
    pattern: /\b(leg|quad) extensions?\b/,
    primary: ['quads'],
    secondary: [],
    cues: [
      'Knees lined up with the machine pivot.',
      'Straighten fully, squeeze, then lower slowly.',
    ],
  },
  {
    id: 'leg-curl',
    implement: 'machine',
    name: 'Leg curl',
    pattern:
      /\b(seated |lying |standing )?(leg|hamstring) curls?\b|\bnordic (curls?|hamstring)/,
    primary: ['hamstrings'],
    secondary: ['calves'],
    cues: [
      'Knees lined up with the machine pivot, hips down on the pad.',
      'Curl all the way, then lower slowly.',
    ],
  },
  {
    id: 'hip-thrust',
    name: 'Hip thrust',
    pattern: /\bhip thrusts?\b|\b(glute |hip )bridges?\b/,
    primary: ['glutes'],
    secondary: ['hamstrings', 'quads'],
    cues: [
      'Upper back on a bench, feet flat, shins vertical at the top.',
      'Drive your hips up and squeeze your glutes hard.',
      'Keep your chin tucked so your back does not arch.',
    ],
  },
  {
    id: 'calf-raise',
    name: 'Calf raise',
    pattern: /\b(standing |seated |donkey )?calf raises?\b|\bcalves\b/,
    primary: ['calves'],
    secondary: [],
    cues: [
      'Let your heels drop for a full stretch.',
      'Rise as high as you can and pause at the top.',
    ],
  },
  {
    id: 'hip-adduction',
    implement: 'machine',
    name: 'Hip adduction',
    pattern: /\b(hip )?adduct(or|ors|ion)\b|\bcopenhagen/,
    primary: ['adductors'],
    secondary: [],
    cues: [
      'Squeeze your legs together slowly, then let them open under control.',
    ],
  },
  {
    id: 'hip-abduction',
    implement: 'machine',
    name: 'Hip abduction',
    pattern:
      /\b(hip )?abduct(or|ors|ion)\b|\bclam ?shells?\b|\bmonster walks?\b/,
    primary: ['glutes'],
    secondary: [],
    cues: ['Push your knees out slowly and hold for a moment.'],
  },
  {
    id: 'kettlebell-swing',
    implement: 'kettlebell',
    name: 'Kettlebell swing',
    pattern: /\b(kettlebell |kb |russian )?swings?\b/,
    primary: ['glutes', 'hamstrings'],
    secondary: ['lowerBack', 'abs', 'forearms'],
    cues: [
      'It is a hinge, not a squat: push your hips back as the bell goes between your legs.',
      'Snap your hips forward to float the bell to chest height.',
      'Your arms only guide it.',
    ],
  },
  {
    id: 'farmers-carry',
    name: "Farmer's carry",
    pattern: /\bfarmers?'?s? (carry|carries|walks?)\b|\bsuitcase carr(y|ies)\b/,
    primary: ['forearms', 'traps'],
    secondary: ['abs', 'obliques', 'glutes'],
    cues: [
      'Stand tall with heavy weights at your sides.',
      'Walk with short, steady steps, shoulders back.',
    ],
  },
  {
    id: 'clean',
    implement: 'barbell',
    name: 'Power clean',
    pattern: /\b(power |hang |squat )cleans?\b|\bclean and (press|jerk)\b/,
    primary: ['glutes', 'hamstrings', 'quads', 'traps'],
    secondary: ['upperBack', 'frontDelts', 'calves'],
    cues: ['A technical lift. Learn it from a coach with an empty bar first.'],
  },
  {
    id: 'thruster',
    name: 'Thruster',
    pattern: /\bthrusters?\b/,
    primary: ['quads', 'glutes', 'frontDelts'],
    secondary: ['triceps', 'abs'],
    cues: ['Squat down, then use the drive up to press the weight overhead.'],
  },
  {
    id: 'burpee',
    name: 'Burpee',
    pattern: /\bburpees?\b/,
    primary: ['quads', 'chest'],
    secondary: ['frontDelts', 'triceps', 'abs', 'glutes'],
    cues: [
      'Hands down, jump your feet back, chest to the floor.',
      'Jump your feet in and stand or jump up. Step instead of jumping to make it easier.',
    ],
  },
  {
    id: 'plank',
    name: 'Plank',
    pattern: /\bplanks?\b/,
    primary: ['abs'],
    secondary: ['obliques', 'frontDelts', 'glutes'],
    cues: [
      'Elbows under your shoulders, body in one straight line.',
      'Squeeze your glutes and do not let your hips sag.',
    ],
    kind: 'hold',
  },
  {
    id: 'side-plank',
    name: 'Side plank',
    pattern: /\bside planks?\b/,
    primary: ['obliques'],
    secondary: ['abs', 'glutes'],
    cues: ['Elbow under your shoulder, hips lifted so your body is straight.'],
    kind: 'hold',
  },
  {
    id: 'crunch',
    name: 'Crunch',
    pattern: /\b(cable |reverse |bicycle )?crunch(es)?\b|\bsit[- ]?ups?\b/,
    primary: ['abs'],
    secondary: ['obliques'],
    cues: [
      'Curl your ribs towards your hips. Do not pull on your neck.',
      'Lower slowly.',
    ],
  },
  {
    id: 'leg-raise',
    name: 'Leg raise',
    pattern:
      /\b(hanging |lying |captain'?s chair )?(leg|knee) raises?\b|\bknee tucks?\b|\btoes to bar\b/,
    primary: ['abs'],
    secondary: ['obliques'],
    cues: [
      'Lift with your stomach, curling your pelvis up at the top.',
      'Lower slowly without swinging.',
    ],
  },
  {
    id: 'russian-twist',
    name: 'Russian twist',
    pattern: /\brussian twists?\b|\bwood ?chop(per)?s?\b|\bpallof press\b/,
    primary: ['obliques'],
    secondary: ['abs'],
    cues: ['Turn from your ribs, not just your arms, and keep it controlled.'],
  },
  {
    id: 'dead-bug',
    name: 'Dead bug',
    pattern: /\bdead ?bugs?\b|\bbird ?dogs?\b|\bhollow (hold|body)\b/,
    primary: ['abs'],
    secondary: ['lowerBack'],
    cues: [
      'Press your lower back into the floor and keep it there.',
      'Move slowly, opposite arm and leg.',
    ],
  },
  {
    id: 'ab-rollout',
    name: 'Ab rollout',
    pattern: /\bab (wheel|roll ?outs?)\b|\broll ?outs?\b/,
    primary: ['abs'],
    secondary: ['lats', 'obliques'],
    cues: [
      'Start on your knees, roll out only as far as your back stays flat.',
    ],
  },
  {
    id: 'mountain-climber',
    name: 'Mountain climber',
    pattern: /\bmountain climbers?\b/,
    primary: ['abs'],
    secondary: ['quads', 'frontDelts'],
    cues: ['Hands under your shoulders, drive your knees in one at a time.'],
  },
  {
    id: 'wall-sit',
    name: 'Wall sit',
    pattern: /\bwall sits?\b/,
    primary: ['quads'],
    secondary: ['glutes'],
    cues: [
      'Back flat on the wall, knees over your ankles at about 90 degrees.',
    ],
    kind: 'hold',
  },
  {
    id: 'dead-hang',
    name: 'Dead hang',
    pattern: /\bdead hangs?\b|\bbar hangs?\b/,
    primary: ['forearms', 'lats'],
    secondary: ['upperBack'],
    cues: ['Hang from the bar with straight arms and relaxed shoulders.'],
    kind: 'hold',
  },
  // Cardio machines and the like, logged in minutes rather than sets.
  {
    id: 'rowing-machine',
    name: 'Rowing machine',
    pattern:
      /\browing( machine)?\b|\brower\b|\b(row|rowing|concept ?2) ?ergs?\b/,
    primary: ['quads', 'upperBack', 'lats'],
    secondary: ['glutes', 'hamstrings', 'biceps'],
    cues: [
      'Push with your legs first, then lean back a little, then pull the handle to your lower ribs.',
      'On the way back reverse it: arms, then lean, then bend your knees.',
      'Most of the power comes from your legs, not your arms.',
    ],
    kind: 'cardio',
  },
  {
    id: 'treadmill',
    name: 'Treadmill',
    // Only the machine: a run or walk outside is a session of its own,
    // not a line in a gym workout.
    pattern: /\btreadmill\b/,
    primary: ['quads', 'calves'],
    secondary: ['hamstrings', 'glutes'],
    cues: ['Stand tall and land under your hips, not out in front.'],
    kind: 'cardio',
  },
  {
    id: 'bike',
    name: 'Bike',
    pattern:
      /\b(exercise|stationary|spin|assault|air|echo) bikes?\b|\bspinning\b/,
    primary: ['quads'],
    secondary: ['glutes', 'hamstrings', 'calves'],
    cues: ['Set the seat so your knee is only slightly bent at the bottom.'],
    kind: 'cardio',
  },
  {
    id: 'cross-trainer',
    name: 'Cross trainer',
    pattern: /\bcross[- ]?trainer\b|\belliptical\b/,
    primary: ['quads', 'glutes'],
    secondary: ['hamstrings', 'chest', 'upperBack'],
    cues: ['Push and pull the handles as your legs move, chest up.'],
    kind: 'cardio',
  },
  {
    id: 'stair-climber',
    name: 'Stair climber',
    pattern: /\bstair ?(climber|master|mill)s?\b|\bstepper\b/,
    primary: ['quads', 'glutes'],
    secondary: ['calves', 'hamstrings'],
    cues: ['Stand tall and only rest your hands on the rails.'],
    kind: 'cardio',
  },
  {
    id: 'ski-erg',
    name: 'Ski erg',
    pattern: /\bski ?ergs?\b/,
    primary: ['lats', 'triceps'],
    secondary: ['abs', 'upperBack'],
    cues: ['Pull down with straight-ish arms and hinge at your hips.'],
    kind: 'cardio',
  },
  {
    id: 'skipping',
    name: 'Skipping',
    pattern: /\bskipping\b|\bjump(ing)? rope\b/,
    primary: ['calves'],
    secondary: ['quads', 'forearms'],
    cues: [
      'Small hops on the balls of your feet, turning the rope with your wrists.',
    ],
    kind: 'cardio',
  },
]

/** The exercise a name written by the coach or the person most likely is. */
export function exerciseFor(name: string): Exercise | null {
  const text = name.toLowerCase()
  let best: { exercise: Exercise; at: number; length: number } | null = null
  for (const exercise of EXERCISES) {
    const found = exercise.pattern.exec(text)
    if (found === null) {
      continue
    }
    const at = found.index
    const length = found[0].length
    if (
      best === null ||
      at < best.at ||
      (at === best.at && length > best.length)
    ) {
      best = { exercise, at, length }
    }
  }
  return best?.exercise ?? null
}

export type SessionLine = {
  // The name as written, such as "Seated row or lat pulldown".
  name: string
  // What follows it: "3 x 10 at 35 kg".
  rest: string
  exercise: Exercise | null
}

// Longer than this, a line with no label is a note, not an exercise.
const SHORT_LINE_WORDS = 8

// "1. ", "- " or "• " at the start of a line.
const MARKER = /^\s*(\d+[.)]\s+|[-•*]\s+)/

/**
 * The exercises in a workout's written details, one a line, as the coach
 * writes them: "1. Leg press: 4 x 8 at 60 kg". Lines that name no known
 * exercise and have no label of their own, such as a closing note, are
 * left out.
 */
const TRAILING_WORK =
  /^(.*?[a-z)])\s*(?:[,–—-]\s*|\s)(\d+\s*(?:x|×|reps?\b|sets?\b|rounds?\b|min\b|mins\b|minutes?\b|seconds?\b|secs?\b|s\b|km\b|m\b|kg\b|lbs?\b).*)$/i

export function sessionLines(details: string): SessionLine[] {
  return details.split('\n').flatMap((raw) => {
    const line = raw.replace(MARKER, '').trim()
    if (line === '') {
      return []
    }
    const colon = line.indexOf(':')
    const labelled = colon > 0 && colon <= 40
    // Without a colon the numbers can still follow the name directly:
    // "Plank 3 x 45 seconds", "Rower, 10 min".
    const trailing = labelled ? null : TRAILING_WORK.exec(line)
    const name = labelled
      ? line.slice(0, colon).trim()
      : (trailing?.[1] ?? line)
    const exercise = exerciseFor(name)
    // A line with no label of its own has to read as an exercise, not as
    // advice that mentions one ("Start lighter on the leg press if...").
    const sentence =
      /[.!]$/.test(line) || line.split(/\s+/).length > SHORT_LINE_WORDS
    if (!labelled && (exercise === null || sentence)) {
      return []
    }
    return [
      {
        name,
        rest: labelled ? line.slice(colon + 1).trim() : (trailing?.[2] ?? ''),
        exercise,
      },
    ]
  })
}

export type MuscleLoad = Partial<Record<Muscle, number>>

/**
 * How hard each muscle works across some exercises, 0 to 1. A primary
 * muscle counts in full and a secondary one at half, weighted by `sets`
 * when given, then scaled so the busiest muscle is 1.
 */
export function muscleLoad(
  items: { exercise: Exercise; sets?: number }[],
): MuscleLoad {
  const raw: MuscleLoad = {}
  for (const { exercise, sets = 1 } of items) {
    for (const muscle of exercise.primary) {
      raw[muscle] = (raw[muscle] ?? 0) + sets
    }
    for (const muscle of exercise.secondary) {
      raw[muscle] = (raw[muscle] ?? 0) + sets / 2
    }
  }
  const top = Math.max(0, ...Object.values(raw))
  if (top === 0) {
    return {}
  }
  return Object.fromEntries(
    Object.entries(raw).map(([muscle, value]) => [muscle, value / top]),
  ) as MuscleLoad
}
