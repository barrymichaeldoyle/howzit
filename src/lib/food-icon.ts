import type { IconName } from '@/components/icon'
import type { ThemeColor } from '@/constants/theme'

type Kind = { icon: IconName; hue: ThemeColor; words: RegExp }

// Checked in order, so "flat white with full cream milk" is coffee and not
// milk, and "chicken salad" is salad. Words are matched whole, at the
// start, so "tea" does not catch "steak".
const KINDS: Kind[] = [
  {
    icon: 'wine',
    hue: 'planned',
    words:
      /\b(wine|beer|lager|ale|cider|gin|vodka|whisk(e)?y|rum|brandy|tequila|cocktail|champagne|prosecco|sherry|shot|spritzer)\b/,
  },
  {
    icon: 'coffee',
    hue: 'gold',
    words:
      /\b(coffee|espresso|latte|cappuccino|flat white|americano|mocha|macchiato|cortado)\b/,
  },
  {
    icon: 'tea',
    hue: 'gold',
    words: /\b(tea|rooibos|chai|hot chocolate|cocoa|milo)\b/,
  },
  {
    icon: 'cake',
    hue: 'planned',
    words:
      /\b(cake|chocolate|biscuits?|cookies?|ice cream|muffin|doughnut|donut|brownie|dessert|sweets|candy|rusks?|tart|pudding|koeksister|croissant|pastry)\b/,
  },
  {
    icon: 'takeaway',
    hue: 'energy',
    words:
      /\b(burger|pizza|fries|chips|nuggets|hot ?dog|takeaway|kfc|mcdonald'?s|nando'?s|gatsby|kebab|shawarma)\b/,
  },
  {
    icon: 'protein',
    hue: 'training',
    words:
      /\b(fish|salmon|tuna|hake|cod|sardines?|sushi|prawns?|shrimp|calamari|mussels|trout|snoek)\b/,
  },
  {
    icon: 'pan',
    hue: 'gold',
    words: /\b(eggs?|omelett?e|bacon|fry[- ]up|scrambled|fried egg)\b/,
  },
  {
    icon: 'snack',
    hue: 'energy',
    words:
      /\b(popcorn|crisps|nuts|almonds|cashews|peanuts|biltong|droewors|pretzels|crackers|protein bar|granola bar|bar)\b/,
  },
  {
    icon: 'leaf',
    hue: 'protein',
    words:
      /\b(fruit|apples?|bananas?|oranges?|berries|strawberr(y|ies)|blueberr(y|ies)|grapes|mango|pears?|peach|kiwi|naartjies?|melon|watermelon|pineapple|plums?|dates)\b/,
  },
  {
    icon: 'carrot',
    hue: 'protein',
    words:
      /\b(salad|carrots?|broccoli|veg|vegetables?|veggies|spinach|lettuce|cucumber|tomato(es)?|butternut|pumpkin|peas|sweet potato|cauliflower|stir[- ]fry)\b/,
  },
  {
    icon: 'drop',
    hue: 'weighed',
    words: /\b(milk|yogh?urt|kefir|maas|amasi|cottage cheese|skyr)\b/,
  },
  {
    icon: 'bottle',
    hue: 'weighed',
    words:
      /\b(water|juice|cola|coke|soda|energade|powerade|gatorade|smoothie|shake|sparkling|lemonade|cooldrink|energy drink)\b/,
  },
]

/** An icon and a colour for a logged food, from the words it was logged as. */
export function foodIcon(description: string): {
  icon: IconName
  hue: ThemeColor
} {
  const words = description.toLowerCase()
  const kind = KINDS.find((one) => one.words.test(words))
  return kind === undefined
    ? { icon: 'meal', hue: 'energy' }
    : { icon: kind.icon, hue: kind.hue }
}
