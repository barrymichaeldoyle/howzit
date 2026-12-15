import type { Muscle } from '@/convex/lib/exercises'

// A stylised body, front and back, on a 200 by 400 grid. A soft
// silhouette sits behind, and each muscle is its own shape on top with a
// hair of space around it, so the outline shows between them like the
// lines in an anatomy chart. Shapes on the left half are mirrored to the
// right. `muscle` is null for detail that is never lit.

export type BodyPart = {
  muscle: Muscle | null
  d: string
  // Drawn once more, flipped onto the other side.
  mirror: boolean
}

function rounded(x: number, y: number, w: number, h: number, r: number) {
  return `M${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} H${x + r} Q${x} ${y + h} ${x} ${y + h - r} V${y + r} Q${x} ${y} ${x + r} ${y} Z`
}

/**
 * Flips a path made only of absolute `M`, `L`, `C` and `Z` commands onto
 * the other side of the figure. Throws on anything else, since relative
 * or arc commands would not survive swapping every x.
 */
export function mirrorPath(d: string): string {
  const unsupported = d.match(/[^MLCZ\d\s.,-]/)
  if (unsupported) {
    throw new Error(`mirrorPath cannot flip "${unsupported[0]}"`)
  }
  let isX = true
  return d.replace(/[MLCZ]|-?\d+(?:\.\d+)?/g, (token) => {
    if (/[MLCZ]/.test(token)) {
      return token
    }
    const flipped = isX ? String(200 - Number(token)) : token
    isX = !isX
    return flipped
  })
}

// The left half of the body's outline, closed down the middle.
const HALF_BODY =
  'M100 8 C89 8 82 17 82 30 C82 41 86 49 91 53 L91 61 C86 66 76 69 66 71 C54 73 46 80 44 92 C42 104 43 118 45 130 C44 142 42 152 42 160 C40 178 40 196 43 214 C40 224 41 236 45 244 C49 248 54 247 56 241 C58 232 57 222 56 214 C60 196 63 178 63 162 C64 152 65 142 66 132 C66 126 67 120 68 114 C70 130 72 150 75 170 C76 182 74 194 72 206 C68 220 66 236 66 254 C65 274 67 292 70 304 C70 314 66 326 66 340 C66 356 70 370 72 380 C68 388 66 394 70 396 L88 396 C90 392 89 386 86 380 C88 366 90 352 90 338 C90 326 88 316 89 306 C93 290 96 268 97 246 L100 240 Z'

// The whole outline as one shape, so the halves meet without a seam.
export const SILHOUETTE = `${HALF_BODY} ${mirrorPath(HALF_BODY)}`

const SIDE_DELT =
  'M64 72 C54 74 47 81 45 92 C44 101 46 109 49 115 C50 103 53 91 60 82 C61 78 63 75 64 72 Z'
const DELT =
  'M67 73 C73 73 77 74 80 77 C74 82 70 89 67 97 C64 105 60 111 54 116 C53 104 55 92 62 82 C63 78 65 75 67 73 Z'
const UPPER_ARM =
  'M53 119 C48 129 47 141 50 153 C54 156 59 155 61 152 C64 141 64 128 62 117 C59 114 56 115 53 119 Z'
const FOREARM =
  'M48 160 C44 172 43 190 46 211 L55 211 C58 194 61 178 61 161 C57 157 52 157 48 160 Z'

const part = (muscle: Muscle, d: string): BodyPart => ({
  muscle,
  d,
  mirror: true,
})
const detail = (d: string): BodyPart => ({ muscle: null, d, mirror: true })

export const FRONT: BodyPart[] = [
  part('traps', 'M91 61 C87 65 80 68 71 71 C78 72 86 72 92 70 Z'),
  part('sideDelts', SIDE_DELT),
  part('frontDelts', DELT),
  part(
    'chest',
    'M98.5 77 L83 76 C75 79 71 86 70 95 C69 104 72 112 79 116 C86 119 93 119 98.5 117 Z',
  ),
  part('biceps', UPPER_ARM),
  part('forearms', FOREARM),
  part('abs', rounded(89, 121, 9.5, 18, 3.5)),
  part('abs', rounded(89, 142, 9.5, 18, 3.5)),
  part('abs', rounded(89, 163, 9.5, 18, 3.5)),
  part('abs', rounded(89, 184, 9.5, 22, 4)),
  part(
    'obliques',
    'M86 122 C80 124 76 132 76 144 C76 162 78 180 80 196 C83 199 85 200 86 200 Z',
  ),
  part(
    'quads',
    'M72 224 C67 242 66 266 69 290 C71 298 74 302 77 300 C76 278 77 252 80 230 C78 226 75 224 72 224 Z',
  ),
  part(
    'quads',
    'M83 226 C79 250 78 274 80 296 C83 300 86 300 88 296 C90 272 90 250 87 230 Z',
  ),
  part(
    'quads',
    'M91 268 C87 280 87 292 90 302 C94 302 96 296 96 288 C96 280 94 273 91 268 Z',
  ),
  part(
    'adductors',
    'M90 232 C93 234 96 236 98 238 C97 251 95 262 92 270 C90 258 89 245 90 232 Z',
  ),
  part(
    'calves',
    'M87 322 C91 334 91 350 88 368 C86 368 84 366 84 364 C85 350 85 336 87 322 Z',
  ),
  detail('M74 320 C70 336 71 354 76 370 L80 370 C81 352 81 336 79 320 Z'),
]

export const BACK: BodyPart[] = [
  part(
    'traps',
    'M98.5 55 C95 62 88 67 76 71 C84 76 91 84 94 96 C96 108 98 124 98.5 138 Z',
  ),
  part('sideDelts', SIDE_DELT),
  part('rearDelts', DELT),
  part(
    'upperBack',
    'M90 92 C86 86 80 82 74 81 C71 88 70 96 72 104 C76 110 84 114 92 113 C93 106 92 98 90 92 Z',
  ),
  part(
    'lats',
    'M71 110 C70 124 72 140 77 156 C81 168 86 178 90 186 C89 170 90 156 93 146 C93 136 93 126 93 117 C85 118 76 116 71 110 Z',
  ),
  part('triceps', UPPER_ARM),
  part('forearms', FOREARM),
  part(
    'lowerBack',
    'M98.5 142 C96 150 94 162 93 178 C92 192 94 202 98.5 207 Z',
  ),
  part(
    'glutes',
    'M98.5 211 C86 207 73 213 70 229 C68 246 78 258 92 258 C97 257 98.5 252 98.5 246 Z',
  ),
  part(
    'hamstrings',
    'M70 263 C66 278 67 294 72 306 C75 307 77 306 78 304 C78 290 79 276 81 265 C77 265 73 264 70 263 Z',
  ),
  part(
    'hamstrings',
    'M84 266 C83 280 83 294 85 306 C88 307 90 306 91 304 C94 292 96 278 96 264 C92 266 88 266 84 266 Z',
  ),
  part(
    'calves',
    'M70 318 C64 330 65 346 72 360 C75 352 78 340 80 322 C77 319 73 318 70 318 Z',
  ),
  part(
    'calves',
    'M83 320 C82 338 84 352 88 362 C92 350 93 334 88 319 C86 319 84 319 83 320 Z',
  ),
  part(
    'calves',
    'M73 365 C75 371 77 376 80 378 L85 378 C87 374 88 369 88 367 C83 369 78 368 73 365 Z',
  ),
]

// Drawn after a part, to flip it onto the other side of the body.
export const MIRROR = 'translate(200 0) scale(-1 1)'
