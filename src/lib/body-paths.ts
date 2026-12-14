import type { Muscle } from '@/convex/lib/exercises'

// A stylised body, front and back, on a 200 by 400 grid. Each muscle is
// its own shape with a hair of space around it, so a lit muscle reads
// against its neighbours. Shapes on the left half are mirrored to the
// right. `muscle` is null for the parts that are never lit: head, hands,
// knees and feet.

export type BodyPart = {
  muscle: Muscle | null
  d: string
  // Drawn once more, flipped onto the other side.
  mirror: boolean
}

function rounded(x: number, y: number, w: number, h: number, r: number) {
  return `M${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} H${x + r} Q${x} ${y + h} ${x} ${y + h - r} V${y + r} Q${x} ${y} ${x + r} ${y} Z`
}

function oval(cx: number, cy: number, rx: number, ry: number) {
  return `M${cx - rx} ${cy} A${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`
}

const HEAD =
  'M100 10 C111 10 118 19 118 32 C118 45 110 55 100 55 C90 55 82 45 82 32 C82 19 89 10 100 10 Z'
const NECK = 'M92 52 L108 52 L110 66 L90 66 Z'
const HAND = 'M47 216 C44 226 46 237 51 241 C56 239 58 228 57 216 Z'
const KNEE = oval(80, 310, 8, 6)
const FOOT = 'M71 378 L84 378 L87 392 C80 394 72 394 67 392 Z'
const FOREARM = 'M49 156 C45 172 45 192 48 212 L57 212 C62 192 64 172 62 156 Z'
const SIDE_DELT =
  'M60 71 C52 73 47 80 46 90 C45 98 47 105 50 110 C51 99 54 88 60 79 Z'
const SHOULDER_FRONT =
  'M63 71 C70 71 75 72 78 75 C73 79 70 85 68 92 C65 100 60 106 53 111 C55 98 57 86 63 78 Z'

const neutral = (d: string, mirror = true): BodyPart => ({
  muscle: null,
  d,
  mirror,
})

export const FRONT: BodyPart[] = [
  neutral(HEAD, false),
  neutral(NECK, false),
  neutral(HAND),
  neutral(KNEE),
  neutral(FOOT),
  neutral('M80 201 L100 207 L100 228 L77 217 Z'),
  { muscle: 'traps', d: 'M91 60 C86 65 78 69 70 71 L92 69 Z', mirror: true },
  { muscle: 'sideDelts', d: SIDE_DELT, mirror: true },
  { muscle: 'frontDelts', d: SHOULDER_FRONT, mirror: true },
  {
    muscle: 'chest',
    d: 'M98 75 L77 75 C68 79 65 91 66 103 C70 115 86 119 98 116 Z',
    mirror: true,
  },
  {
    muscle: 'biceps',
    d: 'M52 115 C48 127 48 140 51 151 L61 151 C65 139 65 125 62 111 C58 112 54 113 52 115 Z',
    mirror: true,
  },
  { muscle: 'forearms', d: FOREARM, mirror: true },
  { muscle: 'abs', d: rounded(88, 121, 10.5, 20, 4), mirror: true },
  { muscle: 'abs', d: rounded(88, 144, 10.5, 20, 4), mirror: true },
  { muscle: 'abs', d: rounded(88, 167, 10.5, 28, 4), mirror: true },
  {
    muscle: 'obliques',
    d: 'M85 120 C76 122 70 132 70 148 C70 167 74 183 82 197 L85 196 Z',
    mirror: true,
  },
  {
    muscle: 'quads',
    d: 'M75 222 C67 244 67 272 72 300 L86 303 C89 283 91 257 91 234 C86 227 81 223 75 222 Z',
    mirror: true,
  },
  {
    muscle: 'adductors',
    d: 'M94 231 L99 233 C99 254 96 272 90 289 C91 268 93 248 94 231 Z',
    mirror: true,
  },
  {
    muscle: 'calves',
    d: 'M72 319 C68 335 68 353 73 373 L81 373 C85 353 86 335 84 319 Z',
    mirror: true,
  },
]

export const BACK: BodyPart[] = [
  neutral(HEAD, false),
  neutral(NECK, false),
  neutral(HAND),
  neutral(KNEE),
  neutral(FOOT),
  {
    muscle: 'lats',
    d: 'M75 96 C70 111 69 128 73 146 C79 162 88 172 97 178 L98 134 C88 124 80 110 75 96 Z',
    mirror: true,
  },
  {
    muscle: 'traps',
    d: 'M99 53 C94 60 84 66 71 73 C81 79 92 83 99 87 Z',
    mirror: true,
  },
  {
    muscle: 'upperBack',
    d: 'M99 90 C91 86 82 83 76 83 C77 96 86 110 99 121 Z',
    mirror: true,
  },
  { muscle: 'sideDelts', d: SIDE_DELT, mirror: true },
  { muscle: 'rearDelts', d: SHOULDER_FRONT, mirror: true },
  {
    muscle: 'triceps',
    d: 'M51 113 C47 126 47 140 50 151 L61 151 C65 139 65 123 62 109 C57 109 53 110 51 113 Z',
    mirror: true,
  },
  { muscle: 'forearms', d: FOREARM, mirror: true },
  {
    muscle: 'lowerBack',
    d: 'M92 148 C88 162 86 180 87 197 C91 201 95 203 99 204 L99 148 Z',
    mirror: true,
  },
  {
    muscle: 'glutes',
    d: 'M99 207 C86 205 73 211 70 225 C68 242 78 255 93 255 C98 253 99 247 99 240 Z',
    mirror: true,
  },
  {
    muscle: 'hamstrings',
    d: 'M72 260 C68 276 69 292 73 304 L86 306 C92 292 95 276 95 260 C88 264 79 264 72 260 Z',
    mirror: true,
  },
  {
    muscle: 'calves',
    d: 'M71 317 C64 331 66 350 74 364 L86 364 C91 350 91 331 85 317 Z',
    mirror: true,
  },
]

// Drawn after a part, to flip it onto the other side of the body.
export const MIRROR = 'translate(200 0) scale(-1 1)'
