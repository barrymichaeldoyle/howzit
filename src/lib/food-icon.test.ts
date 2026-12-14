import { describe, expect, it } from 'vitest'
import { foodIcon } from './food-icon'

describe('foodIcon', () => {
  it.each([
    ['Flat white, full cream milk', 'coffee'],
    ['Black coffee, cafe', 'coffee'],
    ['Rooibos tea', 'tea'],
    ['Boiled egg, 2 eggs', 'pan'],
    ['Apple, medium', 'leaf'],
    ['Chicken salad wrap, lunch', 'carrot'],
    ['Glass of red wine', 'wine'],
    ['Castle Lite beer', 'wine'],
    ['Greek yoghurt', 'drop'],
    ['Grilled salmon', 'protein'],
    ['Large pizza, 2 slices', 'takeaway'],
    ['Biltong, 50 g', 'snack'],
    ['Chocolate brownie', 'cake'],
    ['Protein shake', 'bottle'],
    ['Toast, 1 slice', 'meal'],
    ['Rump steak', 'meal'],
  ])('%s gets %s', (description, icon) => {
    expect(foodIcon(description).icon).toBe(icon)
  })
})
