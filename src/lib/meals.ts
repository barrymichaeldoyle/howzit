type Plan = {
  kind: string
  title: string
  done: boolean
  energyKj: number
  proteinG: number
}

/** What the meals still to come in a list of plans add up to, and their titles. */
export function openMeals(plans: Plan[]): {
  energyKj: number
  proteinG: number
  titles: string[]
} {
  let energyKj = 0
  let proteinG = 0
  const titles: string[] = []
  for (const plan of plans) {
    if (plan.kind === 'meal' && !plan.done) {
      energyKj += plan.energyKj
      proteinG += plan.proteinG
      titles.push(plan.title)
    }
  }
  return { energyKj, proteinG, titles }
}
