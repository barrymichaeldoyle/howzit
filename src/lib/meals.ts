type Plan = { kind: string; done: boolean; energyKj: number; proteinG: number }

/** What the meals still to come in a list of plans add up to. */
export function openMeals(plans: Plan[]): {
  energyKj: number
  proteinG: number
} {
  let energyKj = 0
  let proteinG = 0
  for (const plan of plans) {
    if (plan.kind === 'meal' && !plan.done) {
      energyKj += plan.energyKj
      proteinG += plan.proteinG
    }
  }
  return { energyKj, proteinG }
}
