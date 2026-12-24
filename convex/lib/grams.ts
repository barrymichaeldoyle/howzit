/** One decimal at most, with no trailing ".0". */
export function oneDecimal(value: number): string {
  return String(Math.round(value * 10) / 10)
}

/**
 * Protein, saturated fat or fibre in one food. A label's figure keeps its
 * tenth. An estimate is not accurate enough for one, so it is whole, and a
 * trace reads "under 1 g" where rounding would claim there was none. Totals,
 * averages and targets stay whole and do not come through here.
 */
export function foodGrams(grams: number, source: 'estimate' | 'label'): string {
  if (source === 'label') {
    return `${oneDecimal(grams)} g`
  }
  const whole = Math.round(grams)
  return whole === 0 && grams > 0 ? 'under 1 g' : `${whole} g`
}
