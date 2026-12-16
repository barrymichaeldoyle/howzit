import { describe, expect, it } from 'vitest'
import { loggedName } from './plan'

describe('loggedName', () => {
  it('drops the meal label and the notes', () => {
    expect(
      loggedName(
        'Lunch: chicken and veg',
        'About 200 g cooked chicken with a good side of vegetables.',
      ),
    ).toBe('Chicken and veg')
    expect(loggedName('Snack: biltong, 2 sticks', '')).toBe('Biltong, 2 sticks')
    expect(loggedName('dinner:gluten free schnitzel', '')).toBe(
      'Gluten free schnitzel',
    )
  })

  it('leaves a name without a meal label alone', () => {
    expect(
      loggedName(
        'Protein shake, 1 scoop with full cream milk',
        '1 full scoop protein powder mixed with full cream milk, after the run.',
      ),
    ).toBe('Protein shake, 1 scoop with full cream milk')
    expect(loggedName('Steak: 300 g sirloin', '')).toBe('Steak: 300 g sirloin')
  })

  it('keeps the food from the notes when the title only names the meal', () => {
    expect(loggedName('Dinner', 'Chicken stir-fry')).toBe(
      'Dinner: Chicken stir-fry',
    )
    expect(loggedName('Lunch:', '')).toBe('Lunch:')
  })
})
