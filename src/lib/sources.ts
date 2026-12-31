// Where the figures and advice in the app come from. App Review guideline
// 1.4.1 wants health information cited, with links that are easy to find.
// Each page was opened and checked against its line on 30 December 2026.

type Source = { title: string; publisher: string; url: string }

export const SOURCE_GROUPS: {
  title: string
  // How the app uses it, limits included.
  use: string
  sources: Source[]
}[] = [
  {
    title: 'Energy target',
    use: 'Resting energy comes from the Mifflin-St Jeor equation, using your weight, height, age and sex. That is multiplied for how active you are, by 1.2 to 1.725. The multipliers are common rules of thumb. The method is set out in the FAO report.',
    sources: [
      {
        title:
          'A new predictive equation for resting energy expenditure in healthy individuals (1990)',
        publisher: 'American Journal of Clinical Nutrition',
        url: 'https://pubmed.ncbi.nlm.nih.gov/2305711/',
      },
      {
        title: 'Human energy requirements',
        publisher: 'FAO, WHO and United Nations University',
        url: 'https://www.fao.org/4/y5686e/y5686e00.htm',
      },
    ],
  },
  {
    title: 'Losing or gaining weight',
    use: 'A goal to lose takes 10% to 15% off the energy target. A goal to gain adds 10%. The app keeps the change small on purpose and never goes under a floor it sets itself.',
    sources: [
      {
        title: 'Steps for losing weight',
        publisher: 'US Centers for Disease Control and Prevention',
        url: 'https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html',
      },
    ],
  },
  {
    title: 'Healthy weight range',
    use: 'The usual range for a height is a BMI of 18.5 to 25. From the age of 65 the app allows up to 27, which is its own choice. BMI is a rough guide. It does not know muscle from fat.',
    sources: [
      {
        title: 'Adult BMI categories',
        publisher: 'US Centers for Disease Control and Prevention',
        url: 'https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html',
      },
    ],
  },
  {
    title: 'Protein',
    use: 'Between 1.2 and 2 g for each kilogram of body weight, depending on your goal and training. That is above the 0.83 g reference intake for adults, because the app is built around training.',
    sources: [
      {
        title: 'Position stand: protein and exercise (2017)',
        publisher: 'International Society of Sports Nutrition',
        url: 'https://pubmed.ncbi.nlm.nih.gov/28642676/',
      },
      {
        title:
          'Protein supplementation and gains in muscle mass and strength: a systematic review (2018)',
        publisher: 'British Journal of Sports Medicine',
        url: 'https://pubmed.ncbi.nlm.nih.gov/28698222/',
      },
      {
        title: 'Population reference intakes for protein (2012)',
        publisher: 'European Food Safety Authority',
        url: 'https://www.efsa.europa.eu/en/press/news/120209',
      },
    ],
  },
  {
    title: 'Pregnancy and breastfeeding',
    use: 'Both add energy to the target, and pregnancy never gets a deficit. The amounts are middle figures. Your doctor or midwife knows what fits you.',
    sources: [
      {
        title: 'Human energy requirements: pregnancy',
        publisher: 'FAO, WHO and United Nations University',
        url: 'https://www.fao.org/4/y5686e/y5686e0a.htm',
      },
      {
        title: 'Maternal diet and breastfeeding',
        publisher: 'US Centers for Disease Control and Prevention',
        url: 'https://www.cdc.gov/breastfeeding-special-circumstances/hcp/diet-micronutrients/maternal-diet.html',
      },
    ],
  },
  {
    title: 'Fibre, saturated fat and water',
    use: 'Fibre aims for 25 g a day. Saturated fat is marked at 20 g, close to 10% of the energy in an average day. Water aims for 2 litres, about eight glasses.',
    sources: [
      {
        title: 'Healthy diet',
        publisher: 'World Health Organization',
        url: 'https://www.who.int/news-room/fact-sheets/detail/healthy-diet',
      },
      {
        title: 'Water, drinks and hydration',
        publisher: 'NHS',
        url: 'https://www.nhs.uk/live-well/eat-well/food-guidelines-and-food-labels/water-drinks-nutrition/',
      },
    ],
  },
  {
    title: 'Training and sleep',
    use: 'The energy a session burns is worked out from its length, your weight and a figure for how hard the activity is, unless a watch measured it.',
    sources: [
      {
        title: 'Compendium of Physical Activities',
        publisher: 'Compendium of Physical Activities',
        url: 'https://pacompendium.com/',
      },
      {
        title: 'Physical activity',
        publisher: 'World Health Organization',
        url: 'https://www.who.int/news-room/fact-sheets/detail/physical-activity',
      },
      {
        title: 'About sleep',
        publisher: 'US Centers for Disease Control and Prevention',
        url: 'https://www.cdc.gov/sleep/about/index.html',
      },
    ],
  },
]
