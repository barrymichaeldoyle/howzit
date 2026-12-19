// An emoji for a logged food, from the words it was logged as. The system
// food emoji cover far more than SF Symbols do: a banana, an avocado and
// a bowl of pasta each get their own.

const FOODS: [RegExp, string][] = [
  // Drinks
  [/\b(beer|lager|ale|cider|pint)s?\b/, '🍺'],
  [/\bwine\b/, '🍷'],
  [/\b(champagne|prosecco|bubbly|sparkling wine)\b/, '🥂'],
  [/\b(whisk(e)?y|brandy|bourbon|scotch)\b/, '🥃'],
  [/\b(cocktail|gin|vodka|rum|tequila|shot|martini|mojito)s?\b/, '🍸'],
  [
    /\b(coffee|espresso|latte|cappuccino|flat white|americano|mocha|macchiato|cortado|hot chocolate|cocoa|milo)\b/,
    '☕',
  ],
  [/\b(tea|rooibos|chai|matcha)\b/, '🍵'],
  [/\bbubble tea\b/, '🧋'],
  [/\b(iced tea|ice tea)\b/, '🥤'],
  [/\b(juice|juice box)\b/, '🧃'],
  [
    /\b(smoothie|shake|cola|coke|soda|cooldrink|energade|powerade|gatorade|energy drink|lemonade|fizzy drink)s?\b/,
    '🥤',
  ],
  [/\b(water|sparkling water)\b/, '💧'],
  [
    /\b(milk|maas|amasi|kefir|ster?ri ?stumpi(e|es|s)?|stumpi(e|es|s)?|nesquic?k)\b/,
    '🥛',
  ],
  // A flavour after a milk drink's name is the drink, not a bar of
  // chocolate. Matching the pair lets it outrank the flavour on its own.
  [
    /\b(ster?ri ?stumpi(e|es|s)?|stumpi(e|es|s)?|nesquic?k) (chocolate|strawberry|banana|vanilla|caramel|coffee|bubblegum|cream soda|coconut|bar-?one)\b/,
    '🥛',
  ],
  [/\b(protein powder|whey|scoops? of protein)\b/, '🥤'],
  // Fruit
  [/\bbananas?\b/, '🍌'],
  [/\bgreen apples?\b/, '🍏'],
  [/\bapples?\b/, '🍎'],
  [/\bpears?\b/, '🍐'],
  [/\b(oranges?|naartjies?|clementines?|mandarins?|satsumas?)\b/, '🍊'],
  [/\b(lemons?|limes?)\b/, '🍋'],
  [/\b(grapes?|raisins?)\b/, '🍇'],
  [/\bstrawberr(y|ies)\b/, '🍓'],
  [/\b(blueberr(y|ies)|berries)\b/, '🫐'],
  [/\bcherr(y|ies)\b/, '🍒'],
  [/\b(peach|peaches|nectarines?|apricots?)\b/, '🍑'],
  [/\bmangoe?s?\b/, '🥭'],
  [/\bpineapples?\b/, '🍍'],
  [/\bwatermelons?\b/, '🍉'],
  [/\bmelons?\b/, '🍈'],
  [/\bkiwis?\b/, '🥝'],
  [/\bcoconuts?\b/, '🥥'],
  [/\b(avocados?|avo|guacamole)\b/, '🥑'],
  [/\bfruit( salad)?\b/, '🍎'],
  // Vegetables
  [/\btomato(es)?\b/, '🍅'],
  [/\bcarrots?\b/, '🥕'],
  [/\bbroccoli\b/, '🥦'],
  [/\b(corn|mielies?|sweetcorn)\b/, '🌽'],
  [/\b(sweet potato(es)?|butternut|pumpkin)\b/, '🍠'],
  [/\b(potato(es)?|mash|crisps)\b/, '🥔'],
  [/\bcucumbers?\b/, '🥒'],
  [/\b(lettuce|spinach|kale|greens|cabbage)\b/, '🥬'],
  [/\b(peppers?|capsicum)\b/, '🫑'],
  [/\bmushrooms?\b/, '🍄'],
  [/\bonions?\b/, '🧅'],
  [/\bgarlic\b/, '🧄'],
  [/\b(beans|lentils|chickpeas|hummus|houmous)\b/, '🫘'],
  [/\b(peas|edamame)\b/, '🫛'],
  [/\b(salad|veg|vegetables|veggies)\b/, '🥗'],
  // Meat, fish, eggs and dairy
  [/\b(fried eggs?|scrambled eggs?|omelett?e|fry[- ]up|shakshuka)\b/, '🍳'],
  [/\beggs?\b/, '🥚'],
  [/\bbacon\b/, '🥓'],
  [/\b(chicken|drumsticks?|wings?|turkey)\b/, '🍗'],
  [
    /\b(steak|beef|rump|sirloin|fillet|mince|lamb|pork|chops?|biltong|droewors|ribs)\b/,
    '🥩',
  ],
  [/\b(sushi|sashimi)\b/, '🍣'],
  [/\b(prawns?|shrimps?|calamari)\b/, '🍤'],
  [/\b(oysters?|mussels)\b/, '🦪'],
  [
    /\b(fish|salmon|tuna|hake|cod|sardines?|trout|snoek|kingklip|haddock)\b/,
    '🐟',
  ],
  [/\b(cheese|cheddar|feta|mozzarella|halloumi|brie)\b/, '🧀'],
  [/\bbutter\b/, '🧈'],
  [/\b(yogh?urt|skyr|cottage cheese)\b/, '🥣'],
  // Breads, grains and dishes
  [/\b(toast|bread|slices?|loaf|rolls?)\b/, '🍞'],
  [/\bbagels?\b/, '🥯'],
  [/\bcroissants?\b/, '🥐'],
  [/\b(baguettes?|ciabatta)\b/, '🥖'],
  [/\b(pancakes?|flapjacks?|crumpets?)\b/, '🥞'],
  [/\bwaffles?\b/, '🧇'],
  [/\b(pita|pitta|roti|naan|flatbread|tortilla)s?\b/, '🫓'],
  [/\b(sandwich(es)?|toastie|sarmie|panini|sub)\b/, '🥪'],
  [/\b(wraps?|burritos?)\b/, '🌯'],
  [/\b(tacos?|nachos)\b/, '🌮'],
  [/\bpizzas?\b/, '🍕'],
  [/\b(burgers?|cheeseburgers?)\b/, '🍔'],
  [/\b(fries|chips|slap chips)\b/, '🍟'],
  [/\b(hot ?dogs?|boerewors|sausages?|wors)\b/, '🌭'],
  [/\b(rice|risotto|pap|couscous|quinoa)\b/, '🍚'],
  [/\b(pasta|spaghetti|bolognese|lasagne|macaroni|penne|carbonara)\b/, '🍝'],
  [/\b(noodles|ramen|pho|stir[- ]fry)\b/, '🍜'],
  [/\b(curry|bunny chow|biryani|dhal|dal)\b/, '🍛'],
  [/\b(soup|stew|potjie|chilli|chili)\b/, '🍲'],
  [/\b(dumplings?|gyoza)\b/, '🥟'],
  [/\bfalafel\b/, '🧆'],
  [/\b(pie|pies|quiche)\b/, '🥧'],
  [/\b(oats|porridge|cereal|muesli|granola|weet-?bix|bowl)\b/, '🥣'],
  // Sweet things and snacks
  [/\b(chocolate|protein bar|bar)s?\b/, '🍫'],
  [/\b(ice cream|gelato|frozen yogh?urt)\b/, '🍨'],
  [/\b(cake|cheesecake|brownies?|tart)\b/, '🍰'],
  [/\b(muffins?|cupcakes?)\b/, '🧁'],
  [/\b(cookies?|biscuits?|rusks?)\b/, '🍪'],
  [/\b(doughnuts?|donuts?|koeksisters?)\b/, '🍩'],
  [
    /\b(sweets|candy|jelly babies|jelly beans|gummies|gummy bears|wine gums|fizzers|marshmallows?|toffees?|fudge)\b/,
    '🍬',
  ],
  [/\b(lollipops?|lollies|lolly)\b/, '🍭'],
  [/\b(jelly|custard|pudding|malva|trifle|crème brûlée|creme brulee)\b/, '🍮'],
  [/\beaster eggs?\b/, '🍫'],
  [/\b(rice cakes?|rice crackers?|crackers?|crispbreads?|provitas?)\b/, '🍘'],
  [/\b(honey|syrup)\b/, '🍯'],
  [/\bpopcorn\b/, '🍿'],
  [/\b(nuts|almonds|cashews|peanuts|peanut butter|trail mix)\b/, '🥜'],
  [/\bpretzels?\b/, '🥨'],
]

const PLATE = '🍽️'

type Found = { emoji: string; end: number; length: number }

function matches(text: string): Found[] {
  const found: Found[] = []
  for (const [pattern, emoji] of FOODS) {
    const match = new RegExp(pattern.source, 'g')
    for (const one of text.matchAll(match)) {
      found.push({
        emoji,
        end: one.index + one[0].length,
        length: one[0].length,
      })
    }
  }
  return found
}

/**
 * The emoji for a food. English puts the main thing last in a name
 * ("chicken salad wrap", "apple juice"), so the match that ends latest in
 * the name's first phrase wins, and of two ending together the longer
 * ("fried egg" over "egg"). Without a match there, the first match
 * anywhere in the description. A plate when nothing is recognised.
 */
export function foodEmoji(description: string): string {
  // A label such as "Dinner:" names the meal, not the food.
  const text = description.toLowerCase().replace(/^[a-z ]{1,20}:\s*/, '')
  const head = text.split(/,|\(|\bwith\b|\band\b|\bon\b|\bplus\b/)[0] ?? text
  const inHead = matches(head)
  if (inHead.length > 0) {
    const best = inHead.reduce((one, two) =>
      two.end > one.end || (two.end === one.end && two.length > one.length)
        ? two
        : one,
    )
    return best.emoji
  }
  const anywhere = matches(text)
  if (anywhere.length === 0) {
    return PLATE
  }
  return anywhere.reduce((one, two) =>
    two.end - two.length < one.end - one.length ? two : one,
  ).emoji
}
