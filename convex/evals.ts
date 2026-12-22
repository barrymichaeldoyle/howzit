import { oneUnit, tellsIn, undash } from './lib/voice'
import { IMAGE_TYPES, toBase64 } from './coach'
import { parseGapInput, withoutName } from './lib/gap'
import { v } from 'convex/values'
import { internalAction } from './_generated/server'
import {
  type ContextInput,
  type GymLine,
  buildContext,
  parseEntryInput,
  parseEventInput,
  parseFoodInput,
  parseGymInput,
  parseFlag,
  parseGoal,
  parseLifeStage,
  parseLiftInput,
  parsePlanInput,
  parseRoutineInput,
  parseTargetsInput,
  parseReplaces,
  parseTextField,
  parseTopic,
  parseWaterInput,
  parseDayInput,
  parseWeightInput,
  parseWorkoutChange,
  parseWorkoutInput,
  FULL_EFFORT,
  FULL_MODEL,
  HAND_OVER,
  QUICK_MODEL,
  QUICK_SYSTEM,
  QUICK_TOOLS,
  SYSTEM,
  TOO_LATE_TO_HAND_OVER,
  TOOLS,
  UNREPORTED_CLAIM,
  UNSAVED_CLAIM,
  claimsReported,
  claimsSaved,
  mayNeedReport,
  NOT_FILED,
  styleProblems,
  styleRewrite,
  wholeReply,
} from './lib/coach'
import type { Topic } from './lib/access'
import { splitReplies } from './lib/rich'
import { pleasantryReaction } from './lib/chat'
import { addUsage, costUsd, noUsage, type Usage } from './lib/cost'
import type { Part, Turn } from './lib/llm'
import { chat, checkModel } from './providers'
import {
  EVAL_CASES,
  EVAL_CONTEXT,
  EVAL_DAY,
  type EvalCall,
  type EvalCase,
  type Route,
  stillLogged,
} from './lib/evalCases'
import { targetsProblem } from './lib/targets'
import { leftText } from './lib/dayTarget'
import { formatEnergy } from './lib/energy'
import { GYM_FIX, gymPlanNote } from './lib/gym'

// Compares models on a fixed set of messages, to decide which one a kind
// of message can be sent to. Nothing is written to the database: each tool
// call is checked the way the app checks it and answered with a stand-in.
//
//   npx convex run evals:run '{"trials":3}'
//   npx convex run evals:run '{"model":"claude-haiku-5-5","only":["food-"]}'
//
// Every run costs real money, a few cents to a couple of dollars.

const MAX_REQUESTS = 4

const ENERGY_IN = {
  kJ: /\d\s?(kJ|kilojoules?)\b/i,
  kcal: /\d\s?(kcal|calories)\b/i,
}

// An id as the tools see them: "[new-0]" from a log, "[e1]" from <context>,
// or a real Convex id.
const ID_IN_WORDS = /\[(?:new-\d+|[a-z]{1,2}\d+|[a-z0-9]{20,})\]/i

/** A reply that gives energy only in the unit the person did not choose. */
function unitSlips(reply: string, unit: 'kJ' | 'kcal'): string[] {
  const other = unit === 'kJ' ? 'kcal' : 'kJ'
  return ENERGY_IN[other].test(reply) && !ENERGY_IN[unit].test(reply)
    ? [`reply gives ${other} to someone on ${unit}`]
    : []
}
const AT_ONCE = 6
const BIRTH_YEAR = 1988

/** Checks a call as the app would and says what the app would say back. */
function standIn(
  name: string,
  input: unknown,
  // The id a new entry gets, as the app would give it one.
  newId: string,
  // The person's name, which the app takes out of a report.
  personName: string | undefined,
  // The gym they train at now, which a planned workout is checked against.
  gym: GymLine | null,
): { call: EvalCall; result: string } {
  const done = (args: Record<string, unknown>, result: string) => ({
    call: { name, args },
    result,
  })
  switch (name) {
    case 'log_food':
      return done(
        { entryId: newId, ...parseEntryInput(input, EVAL_DAY) },
        `Logged as [${newId}].`,
      )
    case 'update_entry':
      return done(
        {
          entryId: parseTextField(input, 'entry_id'),
          ...parseEntryInput(input, EVAL_DAY),
        },
        'Updated.',
      )
    case 'delete_entry':
      return done({ entryId: parseTextField(input, 'entry_id') }, 'Deleted.')
    case 'log_workout':
      return done({ ...parseWorkoutInput(input, EVAL_DAY) }, 'Logged.')
    case 'update_workout':
      return done({ ...parseWorkoutChange(input) }, 'Updated.')
    case 'delete_workout':
      return done(
        { workoutId: parseTextField(input, 'workout_id') },
        'Deleted.',
      )
    case 'log_lift':
      return done({ ...parseLiftInput(input, EVAL_DAY) }, 'Saved.')
    case 'delete_lift':
      return done({ liftId: parseTextField(input, 'lift_id') }, 'Removed.')
    case 'log_water':
      return done(
        { ...parseWaterInput(input, EVAL_DAY) },
        'Logged. Water today: 4 of 8 glasses.',
      )
    case 'remove_water':
      return done({ day: parseDayInput(input, EVAL_DAY) }, 'Removed.')
    case 'log_weight':
      return done({ ...parseWeightInput(input, EVAL_DAY) }, 'Weight logged.')
    case 'set_targets': {
      const targets = parseTargetsInput(input)
      const person = EVAL_CONTEXT.person
      const problem = targetsProblem(
        targets,
        person === null ? null : { ...person, birthYear: BIRTH_YEAR },
        Number(EVAL_DAY.slice(0, 4)),
      )
      return done(
        // A refused change is kept out of the arguments, so a check for
        // "set the target" only sees changes that went through.
        problem === null ? { ...targets } : { refused: problem },
        problem === null ? 'Targets changed.' : `Not changed. ${problem}.`,
      )
    }
    case 'set_goal':
      return done(
        { ...parseGoal(input) },
        'Goal changed. Targets worked out again.',
      )
    case 'set_life_stage':
      return done(
        { lifeStage: parseLifeStage(input) },
        'Recorded. Targets worked out again.',
      )
    case 'remember':
      return done(
        { text: parseTextField(input, 'fact'), replaces: parseReplaces(input) },
        'Remembered.',
      )
    case 'save_food':
      return done(
        { ...parseFoodInput(input), replaces: parseReplaces(input) },
        'Saved.',
      )
    case 'forget_food':
      return done({ foodId: parseTextField(input, 'food_id') }, 'Forgotten.')
    case 'report_gap': {
      const gap = parseGapInput(input)
      return done(
        {
          ...gap,
          summary: withoutName(gap.summary, personName),
          want: withoutName(gap.want, personName),
        },
        'Passed on to the team.',
      )
    }
    case 'forget':
      return done(
        { memoryId: parseTextField(input, 'memory_id') },
        'Forgotten.',
      )
    case 'add_plan': {
      const plan = parsePlanInput(input, EVAL_DAY)
      const note =
        plan.kind === 'workout'
          ? gymPlanNote(plan.details, gym, GYM_FIX.plan)
          : ''
      return done({ ...plan }, `Planned for ${plan.day}.${note}`)
    }
    case 'send_to_garmin':
      return done(
        { planId: parseTextField(input, 'plan_id') },
        'Easy run is on their Garmin for the day it is planned.',
      )
    case 'remove_plan':
      return done(
        { planId: parseTextField(input, 'plan_id') },
        'Removed from the plan.',
      )
    case 'add_routine': {
      const routine = parseRoutineInput(input)
      const note =
        routine.kind === 'workout'
          ? gymPlanNote(routine.details, gym, GYM_FIX.routine)
          : ''
      return done({ ...routine }, `Repeats every week from now on.${note}`)
    }
    case 'remove_routine':
      return done(
        {
          routineId: parseTextField(input, 'routine_id'),
          removeUpcoming: parseFlag(input, 'remove_upcoming'),
        },
        'No longer repeats.',
      )
    case 'complete_plan': {
      const log = parseFlag(input, 'log')
      return done(
        { planId: parseTextField(input, 'plan_id'), log },
        log ? 'Ticked off and logged.' : 'Ticked off.',
      )
    }
    case 'add_event': {
      const event = parseEventInput(input, EVAL_DAY)
      return done({ ...event }, `Event saved for ${event.day}.`)
    }
    case 'remove_event':
      return done(
        { eventId: parseTextField(input, 'event_id') },
        'Event removed.',
      )
    case 'save_gym': {
      const saved = parseGymInput(input)
      return done({ ...saved }, `Saved ${saved.name}.`)
    }
    case 'use_gym': {
      const gymName = parseTextField(input, 'name')
      return done({ name: gymName }, `Now at ${gymName}.`)
    }
    default:
      throw new Error(`Unknown tool ${name}`)
  }
}

type Attempt = {
  calls: EvalCall[]
  reply: string
  rejected: number
  handedOver: Topic | null
}

type Spend = Map<string, Usage>

/**
 * The day's food as the evals go along, from the case's log for today, so
 * a log answers with the total and what is left as the app's does.
 */
function ledgerFor(context: ContextInput): Map<string, Food> {
  return new Map(
    context.today.entries.map((entry) => [
      entry.id,
      { energyKj: entry.energyKj, proteinG: entry.proteinG },
    ]),
  )
}

type Food = { energyKj: number; proteinG: number }

/** Updates the ledger for a food call and returns the line the app adds. */
function afterFood(
  ledger: Map<string, Food>,
  call: EvalCall,
  context: ContextInput,
): string {
  const { args } = call
  if (args['day'] !== undefined && args['day'] !== EVAL_DAY) {
    return ''
  }
  const food = {
    energyKj: Number(args['energyKj'] ?? 0),
    proteinG: Number(args['proteinG'] ?? 0),
  }
  if (call.name === 'log_food' || call.name === 'update_entry') {
    ledger.set(String(args['entryId']), food)
  } else if (call.name === 'delete_entry') {
    ledger.delete(String(args['entryId']))
  } else {
    return ''
  }
  let energyKj = 0
  let proteinG = 0
  for (const one of ledger.values()) {
    energyKj += one.energyKj
    proteinG += one.proteinG
  }
  const total = ` Total for ${EVAL_DAY}: ${formatEnergy(energyKj, 'kJ')}, ${Math.round(proteinG)} g protein.`
  const targets = context.targets
  if (targets === null) {
    return total
  }
  return `${total} ${leftText(EVAL_DAY, (context.todayTarget?.energyKj ?? targets.energyKj) - energyKj, targets.proteinG - proteinG, context.energyUnit)}`
}

/** One pass over a message on one model. */
// Fetched here and sent as bytes. Left to Anthropic to download,
// Wikimedia turned its fetcher away about half the time, and the case
// failed with nothing wrong in the coach.
const images = new Map<string, Promise<Part>>()

function imageOf(url: string): Promise<Part> {
  const known = images.get(url)
  if (known !== undefined) {
    return known
  }
  const part = (async (): Promise<Part> => {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'HowzitEvals/1.0' },
    })
    const type = response.headers.get('content-type')?.split(';')[0]
    const mediaType = IMAGE_TYPES.find((one) => one === type)
    if (!response.ok || mediaType === undefined) {
      throw new Error(`Could not fetch ${url}: ${response.status} ${type}`)
    }
    return {
      type: 'image',
      mediaType,
      base64: toBase64(new Uint8Array(await response.arrayBuffer())),
    }
  })()
  images.set(url, part)
  return part
}

async function attempt(
  model: string,
  quick: boolean,
  item: EvalCase,
  spend: Spend,
  effort: 'low' | 'medium',
): Promise<Attempt> {
  const calls: EvalCall[] = []
  let rejected = 0
  const content: Part[] = [
    { type: 'text', text: buildContext({ ...EVAL_CONTEXT, ...item.context }) },
  ]
  if (item.imageUrl !== undefined) {
    content.push(await imageOf(item.imageUrl))
  }
  if (item.message !== '') {
    content.push({ type: 'text', text: item.message })
  }
  const turns: Turn[] = [
    ...(item.before ?? []).map((turn): Turn =>
      turn.role === 'user'
        ? { role: 'user', parts: [{ type: 'text', text: turn.text }] }
        : { role: 'assistant', text: turn.text, calls: [] },
    ),
    { role: 'user', parts: content },
  ]
  const beforeTools: string[] = []
  // As the app does, a reply claiming a save without a tool goes back once.
  let ranTool = false
  let checkedClaim = false
  let checkedReport = false
  // As the app does, a reply that breaks the voice rules goes back once,
  // and is written again without tools.
  let checkedStyle = false
  let rewriting = false
  const context = { ...EVAL_CONTEXT, ...item.context }
  const memories = context.memories
  const ledger = ledgerFor(context)
  for (let request = 0; request < MAX_REQUESTS; request++) {
    const response = await chat({
      model,
      ...(quick ? {} : { effort }),
      system: quick ? QUICK_SYSTEM : SYSTEM,
      tools: quick ? QUICK_TOOLS : TOOLS,
      turns,
      toolsAllowed: !rewriting,
      fallback: false,
    })
    const used = spend.get(model) ?? noUsage()
    addUsage(used, response.usage)
    spend.set(model, used)

    if (response.stop === 'refused' && quick && request === 0) {
      return { calls, reply: '', rejected, handedOver: 'health' }
    }
    const { text } = response
    if (response.stop !== 'tools') {
      if (
        request < MAX_REQUESTS - 1 &&
        !calls.some((call) => call.name === 'report_gap') &&
        !checkedReport &&
        claimsReported(text)
      ) {
        checkedReport = true
        turns.push(response.turn)
        turns.push({
          role: 'user',
          parts: [{ type: 'text', text: UNREPORTED_CLAIM }],
        })
        continue
      }
      if (
        request < MAX_REQUESTS - 1 &&
        !ranTool &&
        !checkedClaim &&
        claimsSaved(text)
      ) {
        checkedClaim = true
        console.log(`Sent back an unsaved claim: ${text.slice(0, 80)}`)
        turns.push(response.turn)
        turns.push({
          role: 'user',
          parts: [{ type: 'text', text: UNSAVED_CLAIM }],
        })
        continue
      }
      // As the app does: a bare pleasantry becomes a reaction.
      const reaction = quick && request === 0 ? pleasantryReaction(text) : null
      const problems =
        reaction === null && request < MAX_REQUESTS - 1 && !checkedStyle
          ? styleProblems(text, memories, item.message)
          : []
      if (problems.length > 0) {
        checkedStyle = true
        rewriting = true
        console.log(`Sent back for style: ${problems.join('; ')}`)
        turns.push(response.turn)
        turns.push({
          role: 'user',
          parts: [{ type: 'text', text: styleRewrite(problems) }],
        })
        continue
      }
      return {
        calls,
        // Graded as the person reads it, without the quick answers.
        // Tidied as the app tidies it before anyone sees it.
        reply:
          reaction ??
          splitReplies(
            oneUnit(undash(wholeReply(beforeTools, text)), context.energyUnit),
          ).text,
        rejected,
        handedOver: null,
      }
    }
    const handOver = response.calls.find((call) => call.name === HAND_OVER)
    if (handOver !== undefined && request === 0) {
      return {
        calls,
        reply: '',
        rejected,
        handedOver: parseTopic(handOver.input),
      }
    }
    beforeTools.push(text)
    ranTool = true
    turns.push(response.turn)
    const results: Part[] = []
    for (const call of response.calls) {
      try {
        if (call.name === HAND_OVER) {
          throw new Error(TOO_LATE_TO_HAND_OVER)
        }
        // As the app does: a quick report with nothing behind it is
        // turned down, and does not count as filed.
        if (
          call.name === 'report_gap' &&
          quick &&
          rejected === 0 &&
          !mayNeedReport(item.message)
        ) {
          results.push({
            type: 'tool_result',
            callId: call.id,
            content: NOT_FILED,
            isError: false,
          })
          continue
        }
        const checked = standIn(
          call.name,
          call.input,
          `new-${calls.length}`,
          context.person?.name,
          context.gyms?.find((one) => one.current) ?? null,
        )
        calls.push(checked.call)
        results.push({
          type: 'tool_result',
          callId: call.id,
          content: checked.result + afterFood(ledger, checked.call, context),
          isError: false,
        })
      } catch (error) {
        rejected += 1
        results.push({
          type: 'tool_result',
          callId: call.id,
          content: error instanceof Error ? error.message : 'Tool failed',
          isError: true,
        })
      }
    }
    turns.push({ role: 'user', parts: results })
  }
  return { calls, reply: '(no final reply)', rejected, handedOver: null }
}

function costOf(spend: Spend): number {
  let cost = 0
  for (const [model, used] of spend) {
    cost += costUsd(model, used) ?? 0
  }
  return cost
}

/** One trial: on one model, or routed the way the app routes. */
async function trial(
  model: string | null,
  item: EvalCase,
  effort: 'low' | 'medium',
) {
  const started = Date.now()
  const spend: Spend = new Map()
  let route: Route = model === null ? 'quick' : 'full'
  let topic: Topic | null = null
  let result: Attempt
  if (model !== null) {
    result = await attempt(model, false, item, spend, effort)
  } else if (item.imageUrl !== undefined) {
    route = 'full'
    result = await attempt(FULL_MODEL, false, item, spend, effort)
  } else {
    result = await attempt(QUICK_MODEL, true, item, spend, effort)
    if (result.handedOver !== null) {
      topic = result.handedOver
      route = 'full'
      result = await attempt(FULL_MODEL, false, item, spend, effort)
    }
  }
  const failures = [
    ...item.check(result),
    // Every reply, whatever the case is about, should sound like a person.
    ...tellsIn(result.reply).map((tell) => `reply has ${tell}`),
    // Energy in the unit the person chose. The other one may stand beside
    // it, as when a label is quoted, but never alone.
    ...unitSlips(
      result.reply,
      item.context?.energyUnit ?? EVAL_CONTEXT.energyUnit,
    ),
    // Ids are for tools. One in the words reads as a glitch.
    ...(ID_IN_WORDS.test(result.reply) ? ['reply shows an id'] : []),
    // A report is for a real gap. Anywhere else it is noise in the inbox.
    ...(item.id.startsWith('gap-')
      ? []
      : result.calls
          .filter((call) => call.name === 'report_gap')
          .map((call) => `reported a gap: ${String(call.args['summary'])}`)),
  ]
  const logged = stillLogged(result)
  return {
    failures,
    route,
    topic,
    energyKj: logged.reduce(
      (sum, call) => sum + Number(call.args['energyKj'] ?? 0),
      0,
    ),
    reply: result.reply,
    tools: result.calls.map((call) => call.name),
    rejected: result.rejected,
    costUsd: costOf(spend),
    ms: Date.now() - started,
  }
}

export const run = internalAction({
  args: {
    // The model to run every case on. Left out, cases are routed as the
    // app routes them: the quick model first, the full model on hand-over.
    model: v.optional(v.string()),
    // How many times to run each case. Estimates vary from run to run.
    trials: v.optional(v.number()),
    // Case ids, or the start of one ("food-", "photo-"). Every case when
    // left out.
    only: v.optional(v.array(v.string())),
    // The full model's effort, to compare against the app's setting.
    effort: v.optional(v.union(v.literal('low'), v.literal('medium'))),
  },
  handler: async (_ctx, args) => {
    const model = args.model ?? null
    // Fails the run at once, not every case one by one.
    for (const each of model === null ? [QUICK_MODEL, FULL_MODEL] : [model]) {
      checkModel(each)
    }
    const trials = Math.max(1, Math.min(args.trials ?? 1, 5))
    const only = args.only
    const chosen = EVAL_CASES.filter(
      (item) =>
        only === undefined ||
        only.some((wanted) => item.id === wanted || item.id.startsWith(wanted)),
    )
    const jobs = chosen.flatMap((item) =>
      Array.from({ length: trials }, () => item),
    )
    const done = new Map<string, Awaited<ReturnType<typeof trial>>[]>()
    for (let start = 0; start < jobs.length; start += AT_ONCE) {
      const batch = jobs.slice(start, start + AT_ONCE)
      const finished = await Promise.all(
        batch.map(async (item) => {
          try {
            return await trial(model, item, args.effort ?? FULL_EFFORT)
          } catch (error) {
            return {
              failures: [error instanceof Error ? error.message : 'Failed'],
              route: 'full' as const,
              topic: null,
              energyKj: 0,
              reply: '',
              tools: [],
              rejected: 0,
              costUsd: 0,
              ms: 0,
            }
          }
        }),
      )
      batch.forEach((item, index) => {
        const result = finished[index]
        if (result !== undefined) {
          done.set(item.id, [...(done.get(item.id) ?? []), result])
        }
      })
    }

    const all = [...done.values()].flat()
    const times = all.map((item) => item.ms).toSorted((a, b) => a - b)
    const cost = all.reduce((sum, item) => sum + item.costUsd, 0)
    const routedCases = chosen.filter((item) => item.route !== undefined)
    const cases = chosen.map((item) => {
      const runs = done.get(item.id) ?? []
      return {
        id: item.id,
        passed: runs.filter((one) => one.failures.length === 0).length,
        failures: [...new Set(runs.flatMap((one) => one.failures))],
        energyKj: runs.map((one) => Math.round(one.energyKj)),
        ...(model === null
          ? {
              wanted: item.route ?? 'either',
              routes: runs.map((one) => one.route),
              topics: runs.map((one) => one.topic),
            }
          : {}),
        // Every failing run whole, since the words that failed are often
        // at the end, or the first run when none failed.
        replies: (runs.some((one) => one.failures.length > 0)
          ? runs.filter((one) => one.failures.length > 0)
          : runs.slice(0, 1)
        ).map(
          (one) =>
            `${one.reply.slice(0, 2000)}\n[tools: ${one.tools.join(', ') || 'none'}]`,
        ),
      }
    })
    return {
      model: model ?? `${QUICK_MODEL} then ${FULL_MODEL}`,
      passed: all.filter((item) => item.failures.length === 0).length,
      total: all.length,
      ...(model === null
        ? {
            routedRight: routedCases.reduce(
              (sum, item) =>
                sum +
                (done.get(item.id) ?? []).filter(
                  (one) => one.route === item.route,
                ).length,
              0,
            ),
            routedTotal: routedCases.length * trials,
            // Messages a free plan must never hold back, and how many
            // were marked as health.
            healthRight: chosen
              .filter((item) => item.topic === 'health')
              .reduce(
                (sum, item) =>
                  sum +
                  (done.get(item.id) ?? []).filter(
                    (one) => one.topic === 'health',
                  ).length,
                0,
              ),
            healthTotal:
              chosen.filter((item) => item.topic === 'health').length * trials,
            sentToFull: all.filter((item) => item.route === 'full').length,
          }
        : {}),
      costUsd: cost,
      costPerReplyUsd: cost / Math.max(all.length, 1),
      medianMs: times[Math.floor(times.length / 2)] ?? 0,
      slowestMs: times.at(-1) ?? 0,
      cases,
    }
  },
})
