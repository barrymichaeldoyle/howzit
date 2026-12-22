import { oneUnit, tellsIn, undash } from './lib/voice'
import { v } from 'convex/values'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { internalAction, type ActionCtx } from './_generated/server'
import {
  buildContext,
  type ContextInput,
  parseEntryInput,
  parseFoodInput,
  parseGymInput,
  parseEventInput,
  parseFlag,
  parseGoal,
  parseLifeStage,
  parseLiftInput,
  parsePlanInput,
  parseRoutineInput,
  parseTargetsInput,
  parseReplaces,
  parseTextField,
  parseWaterInput,
  parseDayInput,
  parseWeightInput,
  parseTopic,
  parseWorkoutChange,
  parseWorkoutInput,
  pastReply,
  sentOn,
  wholeReply,
  ALSO_ASKED,
  asksSomething,
  FULL_EFFORT,
  FULL_MODEL,
  HAND_OVER,
  QUICK_MODEL,
  QUICK_SYSTEM,
  QUICK_TOOLS,
  SYSTEM,
  TOO_LATE_TO_HAND_OVER,
  TOOLS,
  claimsReported,
  claimsSaved,
  mayNeedReport,
  NOT_FILED,
  styleProblems,
  styleRewrite,
  UNREPORTED_CLAIM,
  UNSAVED_CLAIM,
} from './lib/coach'
import { pleasantryReaction, reactionOf } from './lib/chat'
import { sendPlan } from './garminWorkouts'
import type { Assistant } from './lib/cards'
import { parseGapInput } from './lib/gap'
import { hideReplies, splitReplies } from './lib/rich'
import { gate, heldBack, type Topic } from './lib/access'
import { addUsage, costUsd, noUsage, type Usage } from './lib/cost'
import type { ImageType, Part, Turn } from './lib/llm'
import { apiErrorText, chat } from './providers'
import { activityLabel } from './lib/activity'
import { onlyPronounsChanged, VOICE_REWRITE } from './lib/secondPerson'

// A turn is normally one or two requests: log, then confirm. The cap stops a
// confused loop from spending without limit.
const MAX_REQUESTS = 6

const OUT_OF_TOOLS =
  '<system>No more tools can run in this turn. Nothing further will be saved. Tell the person what was saved, going only by the tool results above, and what was not, and ask them to send the rest again.</system>'

// How often the words written so far are saved while a reply streams. Each
// save re-runs the chat query on the phone, so this is a trade between a
// reply that reads as live and work done per reply.
const PROGRESS_INTERVAL_MS = 400

export const IMAGE_TYPES: ImageType[] = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
]
const CHUNK = 0x8000

export type Scope = {
  profileId: Id<'profiles'>
  day: string
  // The reply being written, so what it logs can be shown under it.
  replyId?: Id<'messages'>
  // Set instead when an AI assistant calls through `mcp.ts`, so what it
  // logs shows in the chat on its own.
  assistant?: Assistant
}

export function toBase64(bytes: Uint8Array): string {
  // The Convex runtime has `btoa` but no `Buffer`. Building the binary string
  // in chunks keeps `String.fromCharCode` under its argument limit.
  let binary = ''
  for (let start = 0; start < bytes.length; start += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(start, start + CHUNK))
  }
  return btoa(binary)
}

async function imageBlock(
  ctx: ActionCtx,
  imageId: Id<'_storage'>,
): Promise<Part> {
  const blob = await ctx.storage.get(imageId)
  const mediaType = IMAGE_TYPES.find((type) => type === blob?.type)
  if (blob === null || mediaType === undefined) {
    return { type: 'text', text: '(The photo could not be read.)' }
  }
  return {
    type: 'image',
    mediaType,
    base64: toBase64(new Uint8Array(await blob.arrayBuffer())),
  }
}

/**
 * What the coach is told about the person on every turn. `mcp.ts` gives an
 * assistant the same, so both see the ids the tools want.
 */
export function contextText(
  state: Omit<ContextInput, 'day' | 'localTime'>,
  day: string,
  localTime: string,
): string {
  // Everything the snapshot holds, so a line added to `buildContext` is
  // not lost here. Listing the fields one by one dropped the region, the
  // watch and the usual sleep for a while.
  return buildContext({ ...state, day, localTime })
}

export async function runTool(
  ctx: ActionCtx,
  scope: Scope,
  name: string,
  input: unknown,
): Promise<string> {
  const { profileId, day: today } = scope
  const reply = scope.replyId === undefined ? {} : { replyId: scope.replyId }
  const by = {
    ...reply,
    ...(scope.assistant === undefined ? {} : { assistant: scope.assistant }),
  }
  switch (name) {
    case 'log_food':
      return await ctx.runMutation(internal.coachData.logFood, {
        profileId,
        ...by,
        ...parseEntryInput(input, today),
      })
    case 'update_entry':
      return await ctx.runMutation(internal.coachData.updateEntry, {
        profileId,
        ...by,
        entryId: parseTextField(input, 'entry_id'),
        ...parseEntryInput(input, today),
      })
    case 'delete_entry':
      return await ctx.runMutation(internal.coachData.deleteEntry, {
        profileId,
        entryId: parseTextField(input, 'entry_id'),
      })
    case 'log_workout':
      return await ctx.runMutation(internal.coachData.logWorkout, {
        profileId,
        ...by,
        ...parseWorkoutInput(input, today),
      })
    case 'update_workout':
      return await ctx.runMutation(internal.coachData.updateWorkout, {
        profileId,
        ...parseWorkoutChange(input),
      })
    case 'delete_workout':
      return await ctx.runMutation(internal.coachData.deleteWorkout, {
        profileId,
        workoutId: parseTextField(input, 'workout_id'),
      })
    case 'log_lift':
      return await ctx.runMutation(internal.coachData.logLift, {
        profileId,
        ...parseLiftInput(input, today),
      })
    case 'delete_lift':
      return await ctx.runMutation(internal.coachData.deleteLift, {
        profileId,
        liftId: parseTextField(input, 'lift_id'),
      })
    case 'log_water':
      return await ctx.runMutation(internal.coachData.logWater, {
        profileId,
        ...reply,
        ...parseWaterInput(input, today),
      })
    case 'remove_water':
      return await ctx.runMutation(internal.coachData.removeWater, {
        profileId,
        day: parseDayInput(input, today),
      })
    case 'log_weight':
      return await ctx.runMutation(internal.coachData.logWeight, {
        profileId,
        ...by,
        ...parseWeightInput(input, today),
      })
    case 'set_targets':
      return await ctx.runMutation(internal.coachData.setTargets, {
        profileId,
        ...parseTargetsInput(input),
      })
    case 'set_goal':
      return await ctx.runMutation(internal.coachData.setGoal, {
        profileId,
        ...parseGoal(input),
      })
    case 'set_life_stage':
      return await ctx.runMutation(internal.coachData.setLifeStage, {
        profileId,
        lifeStage: parseLifeStage(input),
        day: today,
      })
    case 'remember':
      return await ctx.runMutation(internal.coachData.remember, {
        profileId,
        text: parseTextField(input, 'fact'),
        replaces: parseReplaces(input),
      })
    case 'save_food':
      return await ctx.runMutation(internal.coachData.saveFood, {
        profileId,
        ...parseFoodInput(input),
        replaces: parseReplaces(input),
      })
    case 'forget_food':
      return await ctx.runMutation(internal.coachData.forgetFood, {
        profileId,
        foodId: parseTextField(input, 'food_id'),
      })
    case 'report_gap':
      return await ctx.runMutation(internal.coachData.reportGap, {
        profileId,
        day: today,
        ...parseGapInput(input),
      })
    case 'forget':
      return await ctx.runMutation(internal.coachData.forget, {
        profileId,
        memoryId: parseTextField(input, 'memory_id'),
      })
    case 'add_plan':
      return await ctx.runMutation(internal.coachData.addPlan, {
        profileId,
        ...by,
        ...parsePlanInput(input, today),
      })
    case 'remove_plan':
      return await ctx.runMutation(internal.coachData.removePlan, {
        profileId,
        planId: parseTextField(input, 'plan_id'),
      })
    case 'send_to_garmin':
      return await sendPlan(
        ctx,
        profileId,
        parseTextField(input, 'plan_id'),
        today,
      )
    case 'add_routine':
      return await ctx.runMutation(internal.coachData.addRoutine, {
        profileId,
        ...parseRoutineInput(input),
        today,
      })
    case 'remove_routine':
      return await ctx.runMutation(internal.coachData.removeRoutine, {
        profileId,
        routineId: parseTextField(input, 'routine_id'),
        removeUpcoming: parseFlag(input, 'remove_upcoming'),
        today,
      })
    case 'add_event':
      return await ctx.runMutation(internal.coachData.addEvent, {
        profileId,
        ...parseEventInput(input, today),
        today,
      })
    case 'remove_event':
      return await ctx.runMutation(internal.coachData.removeEvent, {
        profileId,
        eventId: parseTextField(input, 'event_id'),
      })
    case 'complete_plan':
      return await ctx.runMutation(internal.coachData.completePlan, {
        profileId,
        ...by,
        planId: parseTextField(input, 'plan_id'),
        log: parseFlag(input, 'log'),
        today,
      })
    case 'save_gym':
      return await ctx.runMutation(internal.coachData.saveGym, {
        profileId,
        ...parseGymInput(input),
      })
    case 'use_gym':
      return await ctx.runMutation(internal.coachData.chooseGym, {
        profileId,
        name: parseTextField(input, 'name'),
      })
    default:
      throw new Error(`Unknown tool ${name}`)
  }
}

export const reply = internalAction({
  args: {
    profileId: v.id('profiles'),
    replyId: v.id('messages'),
    day: v.string(),
    localTime: v.string(),
  },
  handler: async (ctx, args) => {
    // What each model used, since a turn can touch two and they are
    // priced apart. The API may also answer from a fallback model.
    const spent = new Map<string, Usage>()
    let answeredBy: string = FULL_MODEL
    // Set once the person is read, for `oneUnit`. An error before then has
    // no energy in it.
    let unit: 'kJ' | 'kcal' | null = null
    const finish = async (
      status: 'done' | 'error',
      text: string,
      flag: { counted?: true; heldBack?: true } = {},
    ) => {
      const total: Usage = {
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
      }
      let cost: number | null = 0
      for (const [model, used] of spent) {
        total.inputTokens += used.inputTokens
        total.outputTokens += used.outputTokens
        total.cacheReadTokens += used.cacheReadTokens
        total.cacheWriteTokens += used.cacheWriteTokens
        const part = costUsd(model, used)
        cost = cost === null || part === null ? null : cost + part
      }
      // The quick answers come off the end of the words and are kept
      // beside them.
      const tidy = unit === null ? undash(text) : oneUnit(undash(text), unit)
      const said = status === 'done' ? splitReplies(tidy) : null
      const tells = said === null ? [] : tellsIn(said.text)
      await ctx.runMutation(internal.coachData.finish, {
        replyId: args.replyId,
        status,
        text: said?.text ?? text,
        ...(said === null || said.replies.length === 0
          ? {}
          : { replies: said.replies }),
        ...(tells.length === 0 ? {} : { tells }),
        ...total,
        model: answeredBy,
        localTime: args.localTime,
        ...(cost === null ? {} : { costUsd: cost }),
        ...flag,
      })
    }

    try {
      const state = await ctx.runQuery(internal.coachData.context, {
        profileId: args.profileId,
        day: args.day,
        now: Date.now(),
        replyId: args.replyId,
      })
      // Usually one message. Several when the person sent more while the
      // last reply was being written, and they are answered together.
      const unanswered =
        state?.history.filter((message) => message.unanswered) ?? []
      if (state === null || unanswered.length === 0) {
        throw new Error('No user message to reply to')
      }
      unit = state.energyUnit

      // What the person wrote this turn, for `styleProblems`.
      const said = unanswered.map((message) => message.text).join('\n')

      // Earlier turns go in as plain text. Only what is being answered
      // carries its photo, since resending every old photo would cost more
      // each turn.
      const messages: Turn[] = state.history
        .filter((message) => !message.unanswered)
        .map((message, index, earlier): Turn =>
          message.role === 'assistant'
            ? {
                role: 'assistant',
                text: pastReply(message.text, earlier.length - index),
                calls: [],
              }
            : {
                role: 'user',
                parts: [
                  {
                    type: 'text',
                    text: `${sentOn(message.day, args.day)}${message.imageId === null ? '' : '(Sent a photo.) '}${message.text}`,
                  },
                ],
              },
        )
      // The API requires the conversation to open with a user message.
      while (messages[0]?.role === 'assistant') {
        messages.shift()
      }
      const content: Part[] = [
        {
          type: 'text',
          text: contextText(state, args.day, args.localTime),
        },
      ]
      for (const message of unanswered) {
        if (message.imageId !== null) {
          content.push(await imageBlock(ctx, message.imageId))
          if (message.scan === 'label') {
            content.push({
              type: 'text',
              text: '(Scanned a nutrition label to save.)',
            })
          }
        }
        if (message.text !== '') {
          content.push({ type: 'text', text: message.text })
        }
      }
      messages.push({ role: 'user', parts: content })

      const scope = {
        profileId: args.profileId,
        day: args.day,
        replyId: args.replyId,
      }

      // The reply is shown as it is written. Saves are throttled, and at
      // most one is in flight, so they cannot land out of order.
      let saving: Promise<null> = Promise.resolve(null)
      let savedAt = 0
      let shown = ''
      let busy = false
      const show = (text: string) => {
        if (busy || text === shown) {
          return
        }
        busy = true
        shown = text
        savedAt = Date.now()
        saving = ctx
          .runMutation(internal.coachData.progress, {
            replyId: args.replyId,
            text: hideReplies(text),
          })
          // A missed save only costs smoothness. The final text still lands.
          .catch(() => null)
          .finally(() => {
            busy = false
          })
      }

      // The full coach's thinking, shown while it works. Thinking from
      // earlier requests in the turn stays, separated by a blank line.
      // The quick model's is left out: it is mostly about whether to hand
      // the message over.
      let thoughtsBefore = ''
      let thoughts = ''
      let thinkingBusy = false
      let thoughtAt = 0
      let thoughtsSaved = ''
      const showThinking = (snapshot: string) => {
        const next = [thoughtsBefore, snapshot.trim()]
          .filter((part) => part !== '')
          .join('\n\n')
        thoughts = next
        if (thinkingBusy || Date.now() - thoughtAt < PROGRESS_INTERVAL_MS) {
          return
        }
        thinkingBusy = true
        thoughtAt = Date.now()
        thoughtsSaved = next
        void ctx
          .runMutation(internal.coachData.think, {
            replyId: args.replyId,
            thinking: next,
          })
          .catch(() => null)
          .finally(() => {
            thinkingBusy = false
          })
      }

      // Rewrites the finished thinking to say "you" wherever it means the
      // person, which needs a model to tell the person from the eggs, see
      // `VOICE_REWRITE`. On any failure the streamed version stays.
      const speakToPerson = async (before: string) => {
        try {
          const response = await chat({
            model: QUICK_MODEL,
            system: [
              VOICE_REWRITE,
              ...(state.person?.name === undefined
                ? []
                : [`The person is called ${state.person.name}.`]),
            ],
            tools: [],
            turns: [{ role: 'user', parts: [{ type: 'text', text: before }] }],
            toolsAllowed: true,
            fallback: false,
          })
          const after = response.text.trim()
          if (response.stop !== 'done' || !onlyPronounsChanged(before, after)) {
            return
          }
          const cost = costUsd(response.model, response.usage)
          await ctx.runMutation(internal.coachData.rethink, {
            replyId: args.replyId,
            thinking: after,
            inputTokens: response.usage.inputTokens,
            outputTokens: response.usage.outputTokens,
            ...(cost === null ? {} : { costUsd: cost }),
          })
        } catch (error) {
          console.error(apiErrorText(error) ?? error)
        }
      }

      // Runs the turn on one model. Resolves to a topic when the quick
      // model handed the message over without touching it.
      const converse = async (
        model: string,
        quick: boolean,
      ): Promise<{ text: string } | { handedOver: Topic }> => {
        const turn = [...messages]
        // What was written before each tool call, see `wholeReply`.
        const beforeTools: string[] = []
        // Whether a tool ran, and whether a reply claiming a save without
        // one has already been sent back, see `UNSAVED_CLAIM`.
        let ranTool = false
        // Whether report_gap ran, and whether a reply claiming a report
        // without one has gone back, see `UNREPORTED_CLAIM`.
        let reported = false
        let checkedReport = false
        // A failed tool is reason enough for a report, see `mayNeedReport`.
        let toolFailed = false
        let checkedClaim = false
        // Whether a reply that broke the voice rules has gone back for a
        // rewrite, see `styleProblems`. The rewrite runs without tools.
        let checkedStyle = false
        let rewriting = false
        // Whether the note that the message also asks something has gone
        // in, see `ALSO_ASKED`. Once is enough.
        let remindedOfQuestion = !asksSomething(said)
        for (let request = 0; request < MAX_REQUESTS; request++) {
          const last = request === MAX_REQUESTS - 1
          if (last) {
            // Told plainly, because a model that cannot call a tool will
            // otherwise say it logged something when it did not.
            const tail = turn.at(-1)
            if (tail?.role === 'user') {
              tail.parts.push({ type: 'text', text: OUT_OF_TOOLS })
            }
          }
          const response = await chat({
            model,
            ...(quick ? {} : { effort: FULL_EFFORT }),
            system: quick ? QUICK_SYSTEM : SYSTEM,
            tools: quick ? QUICK_TOOLS : TOOLS,
            turns: turn,
            // The last request may only talk. Otherwise its tool calls
            // would be written and then reported as a failure, and a retry
            // would log everything twice.
            toolsAllowed: !last && !rewriting,
            // The quick model has no fallback, and hands a refusal to the
            // full model instead.
            fallback: !quick,
            // Names the tool as soon as the model starts writing its call,
            // so the wait before any words says what is happening.
            onToolStart: (name) => {
              void ctx
                .runMutation(internal.coachData.activity, {
                  replyId: args.replyId,
                  activity: activityLabel(name),
                })
                .catch(() => null)
            },
            onText: (snapshot) => {
              if (Date.now() - savedAt >= PROGRESS_INTERVAL_MS) {
                show(wholeReply(beforeTools, snapshot))
              }
            },
            // A correction pass thinks about the correction, which means
            // nothing to the person, so only first passes are shown.
            ...(quick || rewriting || checkedClaim || checkedReport
              ? {}
              : { onThinking: showThinking }),
          })
          thoughtsBefore = thoughts
          // The throttle can skip the last of it.
          if (thoughts !== thoughtsSaved) {
            thoughtsSaved = thoughts
            await ctx
              .runMutation(internal.coachData.think, {
                replyId: args.replyId,
                thinking: thoughts,
              })
              .catch(() => null)
          }
          await saving
          const used = spent.get(response.model) ?? noUsage()
          addUsage(used, response.usage)
          spent.set(response.model, used)
          answeredBy = response.model

          if (response.stop === 'refused') {
            // Handing over is only safe before anything has been saved.
            // A declined message is treated as health, so it is never
            // held back from the full model.
            return quick && request === 0
              ? { handedOver: 'health' }
              : { text: 'I cannot help with that one.' }
          }

          const { text } = response
          if (response.stop !== 'tools') {
            if (text === '') {
              throw new Error(`Empty reply (stop_reason ${response.reason})`)
            }
            if (!last && !reported && !checkedReport && claimsReported(text)) {
              checkedReport = true
              turn.push(response.turn)
              turn.push({
                role: 'user',
                parts: [{ type: 'text', text: UNREPORTED_CLAIM }],
              })
              continue
            }
            if (!last && !ranTool && !checkedClaim && claimsSaved(text)) {
              checkedClaim = true
              turn.push(response.turn)
              turn.push({
                role: 'user',
                parts: [{ type: 'text', text: UNSAVED_CLAIM }],
              })
              show(wholeReply(beforeTools, '').trim())
              continue
            }
            // A thank-you gets a reaction, even when the quick model wrote
            // "You're welcome" against its instructions.
            const reaction =
              quick && request === 0 ? pleasantryReaction(text) : null
            const problems =
              reaction === null && !last && !checkedStyle
                ? styleProblems(
                    text,
                    state.person?.notes === undefined
                      ? state.memories
                      : [...state.memories, { text: state.person.notes }],
                    said,
                  )
                : []
            if (problems.length > 0) {
              checkedStyle = true
              rewriting = true
              turn.push(response.turn)
              turn.push({
                role: 'user',
                parts: [{ type: 'text', text: styleRewrite(problems) }],
              })
              continue
            }
            return { text: reaction ?? wholeReply(beforeTools, text) }
          }

          // Back to what is kept so far while the tools run, which is the
          // typing dots unless an answer came before the tool call.
          beforeTools.push(text)
          show(wholeReply(beforeTools, '').trim())
          await saving

          const handOver = response.calls.find(
            (call) => call.name === HAND_OVER,
          )
          // Only before anything is saved. The full model starts the turn
          // again, and would log a second time whatever was logged here.
          if (handOver !== undefined && request === 0) {
            return { handedOver: parseTopic(handOver.input) }
          }

          ranTool = true
          // The reply goes back as the provider sent it, thinking included.
          turn.push(response.turn)
          const results: Part[] = []
          for (const call of response.calls) {
            try {
              if (call.name === HAND_OVER) {
                throw new Error(TOO_LATE_TO_HAND_OVER)
              }
              const unfounded =
                call.name === 'report_gap' &&
                quick &&
                !toolFailed &&
                !mayNeedReport(said)
              reported ||= call.name === 'report_gap' && !unfounded
              results.push({
                type: 'tool_result',
                callId: call.id,
                content: unfounded
                  ? NOT_FILED
                  : await runTool(ctx, scope, call.name, call.input),
                isError: false,
              })
            } catch (error) {
              toolFailed = true
              // The model reads the message and can correct its arguments.
              results.push({
                type: 'tool_result',
                callId: call.id,
                content: error instanceof Error ? error.message : 'Tool failed',
                isError: true,
              })
            }
          }
          if (!remindedOfQuestion) {
            remindedOfQuestion = true
            results.push({ type: 'text', text: ALSO_ASKED })
          }
          turn.push({ role: 'user', parts: results })
        }
        throw new Error(`No final reply after ${MAX_REQUESTS} requests`)
      }

      // A meal photo goes straight to the full model. Everything else,
      // scanned labels included, gets the quick model first, which answers
      // or hands over.
      let about: Topic | 'photo' = 'photo'
      if (
        unanswered.every(
          (message) => message.imageId === null || message.scan === 'label',
        )
      ) {
        const first = await converse(QUICK_MODEL, true)
        if ('text' in first) {
          await finish('done', first.text)
          return
        }
        about = first.handedOver
      }
      const { plan, left, nextInDays, fullToday } = state.access
      const allowed = gate(plan, about, left, fullToday)
      if (
        allowed === 'plus-only' ||
        allowed === 'used-up' ||
        allowed === 'day-full'
      ) {
        await finish('done', heldBack(allowed, about, nextInDays), {
          heldBack: true,
        })
        return
      }
      const answer = await converse(FULL_MODEL, false)
      if (!('text' in answer)) {
        throw new Error('The full model handed the message over')
      }
      await finish(
        'done',
        answer.text,
        // An emoji reaction does not use up one of the week's replies.
        allowed === 'counted' && reactionOf(answer.text) === null
          ? { counted: true }
          : {},
      )
      // After the reply is out, so nobody waits on it. The thinking is
      // folded away by then, and changes a second later at most.
      if (thoughts !== '') {
        await speakToPerson(thoughts)
      }
    } catch (error) {
      console.error(apiErrorText(error) ?? error)
      await finish('error', 'I could not reply just now. Please try again.')
    }
  },
})
