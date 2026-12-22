// The familiar fitness look, chosen on purpose: black ground and bright
// rings in dark mode, the system's grouped greys in light. Text colours
// clear 4.5:1 on the surfaces they sit on. Ring colours are graphics and
// clear 3:1.
export const Colors = {
  light: {
    text: '#000000',
    textSecondary: '#5E5E63',
    background: '#F2F2F7',
    backgroundElement: '#FFFFFF',
    // Inputs and chips, a step away from whatever they sit on.
    raised: '#E9E9EE',
    separator: '#D1D1D6',
    // Tint for buttons, links and the coach's name.
    accent: '#C73E06',
    onAccent: '#FFFFFF',
    energy: '#FF5A0A',
    protein: '#1E9E3A',
    // The two ends of the sweep along an energy or protein bar. Light mode
    // runs from deeper to the flat hue, so the pale end still clears 3:1.
    energyFrom: '#E03C00',
    energyTo: '#FF5A0A',
    proteinFrom: '#13802F',
    proteinTo: '#1FA63C',
    // The same hues dark enough for body text, for figures in the coach's
    // words: energy, protein, and fibre and saturated fat in the hues of
    // their bars on Today (`weighed` and `gold`). They clear 4.5:1 on every
    // surface, the accent-tinted tip note included.
    energyInk: '#B13705',
    proteinInk: '#136B27',
    fibreInk: '#096C62',
    satFatInk: '#875800',
    track: '#E5E5EA',
    gold: '#946000',
    goldSoft: '#FFF1CC',
    // Filled medals. `gold` is the text-safe version of the same hue.
    medal: '#FFCC00',
    onMedal: '#3D2A00',
    // The sheen across a medal-yellow surface: light at one corner, a
    // deeper amber at the other. Laid over `medal` at low opacity.
    medalSheen: '#FFFFFF',
    medalShade: '#B36B00',
    // The shadow at the lower edge of a medal, for depth.
    medalDepth: '#000000',
    // The exercise drawings are black lines on white, so they keep a white
    // page in dark mode too, like a printed card.
    paper: '#FFFFFF',
    // One hue per kind of card in the chat, so a glance tells them apart.
    // Food uses `accent`. Each clears 4.5:1 on the card it tints.
    training: '#0B62D1',
    planned: '#6A3FD0',
    weighed: '#0A7D71',
    // Destructive actions, such as deleting an account. Clears 4.5:1 on
    // the card.
    danger: '#D70015',
    // The body map's heat, from a muscle that only helps to the one doing
    // most. Graphics, set against the grey of a resting muscle.
    heatLow: '#2DB84E',
    heatMid: '#F2B705',
    heatHigh: '#FF8A00',
    heatMax: '#E8322B',
    // The person's own messages: a pale wash of the accent with ordinary
    // text, so the bubble reads as theirs without shouting.
    mine: '#FFE1CF',
    onMine: '#000000',
  },
  dark: {
    text: '#FFFFFF',
    textSecondary: '#A1A1A8',
    background: '#000000',
    backgroundElement: '#1C1C1E',
    raised: '#2C2C2E',
    separator: '#38383A',
    accent: '#FF7A2E',
    onAccent: '#1A0A00',
    energy: '#FF6A1A',
    protein: '#A8F000',
    energyFrom: '#FF4000',
    energyTo: '#FF9500',
    proteinFrom: '#59E600',
    proteinTo: '#C6FF00',
    energyInk: '#FF6A1A',
    proteinInk: '#A8F000',
    fibreInk: '#3DD6C4',
    satFatInk: '#FFD60A',
    track: '#2C2C2E',
    gold: '#FFD60A',
    goldSoft: '#332B00',
    medal: '#FFD60A',
    onMedal: '#1F1700',
    medalSheen: '#FFFFFF',
    medalShade: '#B36B00',
    // The shadow at the lower edge of a medal, for depth.
    medalDepth: '#000000',
    // The exercise drawings are black lines on white, so they keep a white
    // page in dark mode too, like a printed card.
    paper: '#FFFFFF',
    training: '#4DA3FF',
    planned: '#B48CFF',
    weighed: '#3DD6C4',
    danger: '#FF453A',
    heatLow: '#30D158',
    heatMid: '#FFD60A',
    heatHigh: '#FF9F0A',
    heatMax: '#FF453A',
    mine: '#8A3A0E',
    onMine: '#FFFFFF',
  },
} as const

export type ThemeColor = keyof typeof Colors.light

export const Spacing = {
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
} as const
