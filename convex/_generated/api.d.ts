/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as activity from "../activity.js";
import type * as ai from "../ai.js";
import type * as aiRules from "../aiRules.js";
import type * as apns from "../apns.js";
import type * as calendar from "../calendar.js";
import type * as countries from "../countries.js";
import type * as crons from "../crons.js";
import type * as cycle from "../cycle.js";
import type * as dev from "../dev.js";
import type * as devices from "../devices.js";
import type * as fun from "../fun.js";
import type * as funSeed from "../funSeed.js";
import type * as goals from "../goals.js";
import type * as http from "../http.js";
import type * as live from "../live.js";
import type * as locations from "../locations.js";
import type * as media from "../media.js";
import type * as memories from "../memories.js";
import type * as met from "../met.js";
import type * as milestones from "../milestones.js";
import type * as moments from "../moments.js";
import type * as naughty from "../naughty.js";
import type * as naughtySeed from "../naughtySeed.js";
import type * as notes from "../notes.js";
import type * as nudges from "../nudges.js";
import type * as once from "../once.js";
import type * as pairing from "../pairing.js";
import type * as places from "../places.js";
import type * as posts from "../posts.js";
import type * as presign from "../presign.js";
import type * as push from "../push.js";
import type * as refresh from "../refresh.js";
import type * as rules from "../rules.js";
import type * as stories from "../stories.js";
import type * as storyLibrary from "../storyLibrary.js";
import type * as tips from "../tips.js";
import type * as tipsSeed from "../tipsSeed.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  activity: typeof activity;
  ai: typeof ai;
  aiRules: typeof aiRules;
  apns: typeof apns;
  calendar: typeof calendar;
  countries: typeof countries;
  crons: typeof crons;
  cycle: typeof cycle;
  dev: typeof dev;
  devices: typeof devices;
  fun: typeof fun;
  funSeed: typeof funSeed;
  goals: typeof goals;
  http: typeof http;
  live: typeof live;
  locations: typeof locations;
  media: typeof media;
  memories: typeof memories;
  met: typeof met;
  milestones: typeof milestones;
  moments: typeof moments;
  naughty: typeof naughty;
  naughtySeed: typeof naughtySeed;
  notes: typeof notes;
  nudges: typeof nudges;
  once: typeof once;
  pairing: typeof pairing;
  places: typeof places;
  posts: typeof posts;
  presign: typeof presign;
  push: typeof push;
  refresh: typeof refresh;
  rules: typeof rules;
  stories: typeof stories;
  storyLibrary: typeof storyLibrary;
  tips: typeof tips;
  tipsSeed: typeof tipsSeed;
  users: typeof users;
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
