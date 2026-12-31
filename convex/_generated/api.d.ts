/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as access from "../access.js";
import type * as accessTokens from "../accessTokens.js";
import type * as account from "../account.js";
import type * as admin from "../admin.js";
import type * as adminMcp from "../adminMcp.js";
import type * as assistant from "../assistant.js";
import type * as coach from "../coach.js";
import type * as coachData from "../coachData.js";
import type * as crons from "../crons.js";
import type * as days from "../days.js";
import type * as evals from "../evals.js";
import type * as events from "../events.js";
import type * as exerciseNotes from "../exerciseNotes.js";
import type * as feedback from "../feedback.js";
import type * as foods from "../foods.js";
import type * as game from "../game.js";
import type * as gaps from "../gaps.js";
import type * as garmin from "../garmin.js";
import type * as garminWorkouts from "../garminWorkouts.js";
import type * as glance from "../glance.js";
import type * as gyms from "../gyms.js";
import type * as health from "../health.js";
import type * as http from "../http.js";
import type * as lib_access from "../lib/access.js";
import type * as lib_activity from "../lib/activity.js";
import type * as lib_admin from "../lib/admin.js";
import type * as lib_appIcon from "../lib/appIcon.js";
import type * as lib_assistant from "../lib/assistant.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_cards from "../lib/cards.js";
import type * as lib_chat from "../lib/chat.js";
import type * as lib_coach from "../lib/coach.js";
import type * as lib_consent from "../lib/consent.js";
import type * as lib_cost from "../lib/cost.js";
import type * as lib_day from "../lib/day.js";
import type * as lib_dayEnergy from "../lib/dayEnergy.js";
import type * as lib_dayTarget from "../lib/dayTarget.js";
import type * as lib_energy from "../lib/energy.js";
import type * as lib_equipment from "../lib/equipment.js";
import type * as lib_evalCases from "../lib/evalCases.js";
import type * as lib_event from "../lib/event.js";
import type * as lib_exercises from "../lib/exercises.js";
import type * as lib_feedback from "../lib/feedback.js";
import type * as lib_game from "../lib/game.js";
import type * as lib_gap from "../lib/gap.js";
import type * as lib_garmin from "../lib/garmin.js";
import type * as lib_garminWorkout from "../lib/garminWorkout.js";
import type * as lib_glance from "../lib/glance.js";
import type * as lib_glanceKey from "../lib/glanceKey.js";
import type * as lib_grams from "../lib/grams.js";
import type * as lib_greeting from "../lib/greeting.js";
import type * as lib_gym from "../lib/gym.js";
import type * as lib_gymEnergy from "../lib/gymEnergy.js";
import type * as lib_health from "../lib/health.js";
import type * as lib_healthDay from "../lib/healthDay.js";
import type * as lib_healthImport from "../lib/healthImport.js";
import type * as lib_healthStore from "../lib/healthStore.js";
import type * as lib_lift from "../lib/lift.js";
import type * as lib_llm from "../lib/llm.js";
import type * as lib_mcp from "../lib/mcp.js";
import type * as lib_oauth from "../lib/oauth.js";
import type * as lib_person from "../lib/person.js";
import type * as lib_plan from "../lib/plan.js";
import type * as lib_purchase from "../lib/purchase.js";
import type * as lib_push from "../lib/push.js";
import type * as lib_records from "../lib/records.js";
import type * as lib_region from "../lib/region.js";
import type * as lib_release from "../lib/release.js";
import type * as lib_rich from "../lib/rich.js";
import type * as lib_secondPerson from "../lib/secondPerson.js";
import type * as lib_sendMessage from "../lib/sendMessage.js";
import type * as lib_sleep from "../lib/sleep.js";
import type * as lib_spend from "../lib/spend.js";
import type * as lib_stats from "../lib/stats.js";
import type * as lib_strength from "../lib/strength.js";
import type * as lib_svix from "../lib/svix.js";
import type * as lib_targets from "../lib/targets.js";
import type * as lib_tokens from "../lib/tokens.js";
import type * as lib_tracking from "../lib/tracking.js";
import type * as lib_voice from "../lib/voice.js";
import type * as lib_watchGym from "../lib/watchGym.js";
import type * as lib_watchSession from "../lib/watchSession.js";
import type * as lib_water from "../lib/water.js";
import type * as lib_weight from "../lib/weight.js";
import type * as lib_widgetPush from "../lib/widgetPush.js";
import type * as lifts from "../lifts.js";
import type * as log from "../log.js";
import type * as mcp from "../mcp.js";
import type * as memories from "../memories.js";
import type * as messages from "../messages.js";
import type * as plans from "../plans.js";
import type * as profiles from "../profiles.js";
import type * as providers_anthropic from "../providers/anthropic.js";
import type * as providers_index from "../providers/index.js";
import type * as push from "../push.js";
import type * as release from "../release.js";
import type * as routines from "../routines.js";
import type * as spend from "../spend.js";
import type * as watchGym from "../watchGym.js";
import type * as water from "../water.js";
import type * as widgetPush from "../widgetPush.js";
import type * as widgetPushNode from "../widgetPushNode.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  access: typeof access;
  accessTokens: typeof accessTokens;
  account: typeof account;
  admin: typeof admin;
  adminMcp: typeof adminMcp;
  assistant: typeof assistant;
  coach: typeof coach;
  coachData: typeof coachData;
  crons: typeof crons;
  days: typeof days;
  evals: typeof evals;
  events: typeof events;
  exerciseNotes: typeof exerciseNotes;
  feedback: typeof feedback;
  foods: typeof foods;
  game: typeof game;
  gaps: typeof gaps;
  garmin: typeof garmin;
  garminWorkouts: typeof garminWorkouts;
  glance: typeof glance;
  gyms: typeof gyms;
  health: typeof health;
  http: typeof http;
  "lib/access": typeof lib_access;
  "lib/activity": typeof lib_activity;
  "lib/admin": typeof lib_admin;
  "lib/appIcon": typeof lib_appIcon;
  "lib/assistant": typeof lib_assistant;
  "lib/auth": typeof lib_auth;
  "lib/cards": typeof lib_cards;
  "lib/chat": typeof lib_chat;
  "lib/coach": typeof lib_coach;
  "lib/consent": typeof lib_consent;
  "lib/cost": typeof lib_cost;
  "lib/day": typeof lib_day;
  "lib/dayEnergy": typeof lib_dayEnergy;
  "lib/dayTarget": typeof lib_dayTarget;
  "lib/energy": typeof lib_energy;
  "lib/equipment": typeof lib_equipment;
  "lib/evalCases": typeof lib_evalCases;
  "lib/event": typeof lib_event;
  "lib/exercises": typeof lib_exercises;
  "lib/feedback": typeof lib_feedback;
  "lib/game": typeof lib_game;
  "lib/gap": typeof lib_gap;
  "lib/garmin": typeof lib_garmin;
  "lib/garminWorkout": typeof lib_garminWorkout;
  "lib/glance": typeof lib_glance;
  "lib/glanceKey": typeof lib_glanceKey;
  "lib/grams": typeof lib_grams;
  "lib/greeting": typeof lib_greeting;
  "lib/gym": typeof lib_gym;
  "lib/gymEnergy": typeof lib_gymEnergy;
  "lib/health": typeof lib_health;
  "lib/healthDay": typeof lib_healthDay;
  "lib/healthImport": typeof lib_healthImport;
  "lib/healthStore": typeof lib_healthStore;
  "lib/lift": typeof lib_lift;
  "lib/llm": typeof lib_llm;
  "lib/mcp": typeof lib_mcp;
  "lib/oauth": typeof lib_oauth;
  "lib/person": typeof lib_person;
  "lib/plan": typeof lib_plan;
  "lib/purchase": typeof lib_purchase;
  "lib/push": typeof lib_push;
  "lib/records": typeof lib_records;
  "lib/region": typeof lib_region;
  "lib/release": typeof lib_release;
  "lib/rich": typeof lib_rich;
  "lib/secondPerson": typeof lib_secondPerson;
  "lib/sendMessage": typeof lib_sendMessage;
  "lib/sleep": typeof lib_sleep;
  "lib/spend": typeof lib_spend;
  "lib/stats": typeof lib_stats;
  "lib/strength": typeof lib_strength;
  "lib/svix": typeof lib_svix;
  "lib/targets": typeof lib_targets;
  "lib/tokens": typeof lib_tokens;
  "lib/tracking": typeof lib_tracking;
  "lib/voice": typeof lib_voice;
  "lib/watchGym": typeof lib_watchGym;
  "lib/watchSession": typeof lib_watchSession;
  "lib/water": typeof lib_water;
  "lib/weight": typeof lib_weight;
  "lib/widgetPush": typeof lib_widgetPush;
  lifts: typeof lifts;
  log: typeof log;
  mcp: typeof mcp;
  memories: typeof memories;
  messages: typeof messages;
  plans: typeof plans;
  profiles: typeof profiles;
  "providers/anthropic": typeof providers_anthropic;
  "providers/index": typeof providers_index;
  push: typeof push;
  release: typeof release;
  routines: typeof routines;
  spend: typeof spend;
  watchGym: typeof watchGym;
  water: typeof water;
  widgetPush: typeof widgetPush;
  widgetPushNode: typeof widgetPushNode;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
