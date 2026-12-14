import { describe, expect, it } from 'vitest'
import { foodEmoji } from './food-icon'

describe('foodEmoji', () => {
  it.each([
    ['Flat white, full cream milk', '☕'],
    ['Black coffee, cafe', '☕'],
    ['Hot chocolate', '☕'],
    ['Rooibos tea', '🍵'],
    ['Boiled egg, 2 eggs', '🥚'],
    ['Fried eggs on toast', '🍳'],
    ['Apple, medium', '🍎'],
    ['Banana', '🍌'],
    ['Apple juice', '🧃'],
    ['Banana bread, 1 slice', '🍞'],
    ['Chicken salad wrap, lunch', '🌯'],
    ['Dinner: chicken salad', '🥗'],
    ['Glass of red wine', '🍷'],
    ['Castle Lite beer', '🍺'],
    ['Greek yoghurt with banana', '🥣'],
    ['Grilled salmon', '🐟'],
    ['Large pizza, 2 slices', '🍕'],
    ['Biltong, 50 g', '🥩'],
    ['Chocolate brownie', '🍰'],
    ['Protein shake', '🥤'],
    ['Protein bar', '🍫'],
    ['Toast, 1 slice', '🍞'],
    ['Rump steak', '🥩'],
    ['Spaghetti bolognese', '🍝'],
    ['Sweet potato', '🍠'],
    ['Avo on toast', '🥑'],
    ['Something unusual', '🍽️'],
  ])('%s gets %s', (description, emoji) => {
    expect(foodEmoji(description)).toBe(emoji)
  })
})
