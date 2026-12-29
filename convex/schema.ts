// convex/schema.ts
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // ---------- identity and pairing ----------
  users: defineTable({
    clerkId: v.string(), name: v.string(), email: v.string(),
    avatarKey: v.optional(v.string()), timezone: v.string(), createdAt: v.number(),
    mood: v.optional(v.string()),                  // on the user, not the location row, which every upload replaces
  }).index("by_clerk", ["clerkId"]),

  couples: defineTable({
    status: v.union(v.literal("active"), v.literal("archived")),
    pairedAt: v.number(),
    calendarId: v.optional(v.string()),            // chosen Google calendar
    calendarName: v.optional(v.string()),
    calendarColor: v.optional(v.string()),         // its own colour (calendarList), for events without one
    calendarOwner: v.optional(v.id("users")),      // whose Google token the webhook/cron sync uses
    calendarSyncToken: v.optional(v.string()),
    calendarFullAt: v.optional(v.number()),        // last full (non-incremental) sync
    calendarWatch: v.optional(v.object({
      channelId: v.string(), resourceId: v.string(), token: v.string(),
      expiresAt: v.number(), syncToken: v.optional(v.string()),
    })),
  }).index("by_channel", ["calendarWatch.channelId"]),

  coupleMembers: defineTable({
    coupleId: v.id("couples"), userId: v.id("users"),
    partnerNickname: v.optional(v.string()),       // what THIS user calls the partner
    defaultColorId: v.optional(v.string()),        // Google event colour "1"-"11"
    realNameInNotifications: v.boolean(),
    lockGraceSeconds: v.number(),                  // 0, 30, 60
    notificationPrefs: v.record(v.string(), v.boolean()),
    shareNicknameWithPartner: v.boolean(),
    lastRefreshAt: v.optional(v.number()),        // unused since refreshRequests; kept so existing rows still validate
  }).index("by_user", ["userId"]).index("by_couple", ["coupleId"]),

  invites: defineTable({
    code: v.string(), creatorId: v.id("users"),
    expiresAt: v.number(), usedAt: v.optional(v.number()),
  }).index("by_code", ["code"]).index("by_creator", ["creatorId"]),

  inviteAttempts: defineTable({ userId: v.id("users"), at: v.number() })
    .index("by_user_time", ["userId", "at"]),

  devices: defineTable({
    userId: v.id("users"), platform: v.union(v.literal("ios"), v.literal("android")),
    expoPushToken: v.optional(v.string()),
    liveActivityPushToken: v.optional(v.string()), // iOS only: the running activity's update token
    liveStartToken: v.optional(v.string()),        // iOS only: lets the server start the Live Activity while the app is closed
    uploadKeyHash: v.string(), lastSeenAt: v.number(),
    lastPing: v.optional(v.object({ distanceM: v.number(), at: v.number(), place: v.union(v.string(), v.null()) })), // last distance push sent to this phone
  }).index("by_user", ["userId"]).index("by_upload_key", ["uploadKeyHash"]),

  // ---------- location and presence ----------
  places: defineTable({
    userId: v.id("users"), coupleId: v.id("couples"), name: v.string(),
    lat: v.number(), lng: v.number(), radiusM: v.number(), isHome: v.boolean(),
  }).index("by_user", ["userId"]),

  latestLocations: defineTable({
    userId: v.id("users"), coupleId: v.id("couples"),
    lat: v.number(), lng: v.number(), accuracyM: v.number(),
    battery: v.optional(v.number()), charging: v.optional(v.boolean()),
    placeId: v.optional(v.id("places")), areaName: v.optional(v.string()),
    mood: v.optional(v.string()), recordedAt: v.number(), receivedAt: v.number(),
    stillSince: v.optional(v.number()), stillLat: v.optional(v.number()), stillLng: v.optional(v.number()), // where they have been staying, and since when
  }).index("by_user", ["userId"]).index("by_couple", ["coupleId"]),

  locationPoints: defineTable({                    // deleted after 48 h by a cron
    userId: v.id("users"), lat: v.number(), lng: v.number(),
    accuracyM: v.number(), recordedAt: v.number(),
  }).index("by_user_time", ["userId", "recordedAt"]).index("by_time", ["recordedAt"]),

  // "Update" taps: rate limit (rows over an hour old are deleted on the next tap) and whether the other phone answered.
  refreshRequests: defineTable({
    coupleId: v.id("couples"), fromId: v.id("users"), toId: v.id("users"),
    requestedAt: v.number(), answeredAt: v.optional(v.number()),
  }).index("by_from_time", ["fromId", "requestedAt"]).index("by_to_answered", ["toId", "answeredAt"]),

  // Longest silence between two reports, per phone per Dublin day. Locations are pruned after 48 h, so this keeps the 7-day health chart.
  reportGaps: defineTable({ userId: v.id("users"), date: v.string(), maxGapMs: v.number() }).index("by_user_date", ["userId", "date"]),

  placeEvents: defineTable({
    userId: v.id("users"), placeId: v.id("places"),
    kind: v.union(v.literal("enter"), v.literal("exit")), at: v.number(),
  }).index("by_user_time", ["userId", "at"]),

  liveSessions: defineTable({
    userId: v.id("users"), coupleId: v.id("couples"),
    mode: v.union(v.literal("timed"), v.literal("onMyWay")),
    destinationPlaceId: v.optional(v.id("places")),
    startedAt: v.number(), endsAt: v.optional(v.number()), endedAt: v.optional(v.number()),
    startM: v.optional(v.number()), distanceM: v.optional(v.number()), etaMin: v.optional(v.number()), speedMs: v.optional(v.number()), // "on my way" progress, updated on every upload
  }).index("by_couple_ended", ["coupleId", "endedAt"]),

  togetherSessions: defineTable({
    coupleId: v.id("couples"), startAt: v.number(), endAt: v.optional(v.number()),
    lastTogetherAt: v.number(),
    lat: v.optional(v.number()), lng: v.optional(v.number()),   // where the visit started (midpoint of the two fixes)
    prompt: v.optional(v.union(v.literal("pending"), v.literal("done"))), // "save this to Memories?" for a new place
  }).index("by_couple_start", ["coupleId", "startAt"]),

  metDays: defineTable({
    coupleId: v.id("couples"), date: v.string(), count: v.number(),
    source: v.union(v.literal("auto"), v.literal("manual")),
    editedBy: v.optional(v.id("users")),
  }).index("by_couple_date", ["coupleId", "date"]),

  nudges: defineTable({
    coupleId: v.id("couples"), fromId: v.id("users"), sentAt: v.number(),
  }).index("by_couple_time", ["coupleId", "sentAt"]),

  // ---------- notes, lists, wishlist, goals ----------
  notes: defineTable({
    coupleId: v.id("couples"), ownerId: v.id("users"),
    visibility: v.union(v.literal("shared"), v.literal("private"), v.literal("naughty")),
    kind: v.union(v.literal("note"), v.literal("list"), v.literal("wishlist"), v.literal("goal")),
    title: v.string(), color: v.optional(v.string()), archived: v.boolean(),
    createdAt: v.number(), updatedAt: v.number(),
  }).index("by_couple_updated", ["coupleId", "updatedAt"]).index("by_owner", ["ownerId"]),

  notePins: defineTable({ noteId: v.id("notes"), userId: v.id("users"), pinnedAt: v.number() })
    .index("by_user", ["userId"]).index("by_note_user", ["noteId", "userId"]),

  blocks: defineTable({
    noteId: v.id("notes"), coupleId: v.id("couples"),
    order: v.string(),                             // fractional index
    type: v.union(v.literal("text"), v.literal("check")),
    text: v.string(), checked: v.boolean(),
    url: v.optional(v.string()),                   // wishlist items
    boughtBy: v.optional(v.id("users")),           // hidden from the wisher
    deleted: v.boolean(), updatedAt: v.number(), updatedBy: v.id("users"),
  }).index("by_note_order", ["noteId", "order"]),

  goals: defineTable({
    noteId: v.id("notes"),
    goalType: v.union(v.literal("amount"), v.literal("checklist"), v.literal("deadline")),
    target: v.optional(v.number()), unit: v.optional(v.string()),
    dueDate: v.optional(v.string()), googleEventId: v.optional(v.string()),
    eventDirty: v.optional(v.boolean()),           // date changed; its Google event still has the old one
  }).index("by_note", ["noteId"]),

  goalContributions: defineTable({
    goalId: v.id("goals"), userId: v.id("users"), amount: v.number(),
    comment: v.optional(v.string()), at: v.number(),
  }).index("by_goal_time", ["goalId", "at"]),

  appliedMutations: defineTable({                  // makes offline replays safe to repeat
    clientMutationId: v.string(), userId: v.id("users"), at: v.number(),
  }).index("by_client_id", ["clientMutationId"]).index("by_at", ["at"]),

  // ---------- calendar ----------
  calendarEvents: defineTable({                    // cache of the shared Google calendar
    coupleId: v.id("couples"), googleEventId: v.string(), etag: v.string(),
    title: v.string(), start: v.string(), end: v.string(), allDay: v.boolean(),
    colorId: v.optional(v.string()), location: v.optional(v.string()), createdByUserId: v.optional(v.id("users")),
    kind: v.optional(v.string()),                  // "date", "milestone"...
    status: v.string(), updatedAt: v.number(),
  }).index("by_couple_start", ["coupleId", "start"]).index("by_google_id", ["googleEventId"]),

  milestones: defineTable({
    coupleId: v.id("couples"),
    kind: v.union(v.literal("met"), v.literal("first_date"), v.literal("together_since"), v.literal("custom")),
    title: v.string(), date: v.string(), yearly: v.boolean(),
    googleEventId: v.optional(v.string()),
  }).index("by_couple", ["coupleId"]),

  // ---------- moments, widget posts, memories ----------
  moments: defineTable({
    coupleId: v.id("couples"), authorId: v.id("users"),
    type: v.union(v.literal("outfit"), v.literal("food"), v.literal("general")),
    caption: v.optional(v.string()),
    mediaKeys: v.array(v.string()), thumbKeys: v.array(v.string()), // 2 keys = "this or that"
    placeName: v.optional(v.string()), lat: v.optional(v.number()), lng: v.optional(v.number()),
    verdict: v.optional(v.string()), pickedIndex: v.optional(v.number()),
    memoryId: v.optional(v.id("memories")), createdAt: v.number(),
  }).index("by_couple_time", ["coupleId", "createdAt"])
    .index("by_couple_type_time", ["coupleId", "type", "createdAt"]),

  comments: defineTable({
    momentId: v.id("moments"), authorId: v.id("users"), text: v.string(), createdAt: v.number(),
  }).index("by_moment", ["momentId", "createdAt"]),

  reactions: defineTable({
    targetType: v.union(v.literal("moment"), v.literal("widgetPost")), targetId: v.string(),
    userId: v.id("users"), emoji: v.string(), at: v.number(),
  }).index("by_target", ["targetType", "targetId"]),

  widgetPosts: defineTable({
    coupleId: v.id("couples"), fromId: v.id("users"),
    kind: v.union(v.literal("photo"), v.literal("note"), v.literal("doodle")),
    mediaKey: v.optional(v.string()), text: v.optional(v.string()), createdAt: v.number(),
  }).index("by_couple_time", ["coupleId", "createdAt"]),

  memories: defineTable({
    coupleId: v.id("couples"), createdBy: v.id("users"), title: v.string(),
    caption: v.optional(v.string()), mediaKeys: v.array(v.string()), date: v.string(),
    lat: v.optional(v.number()), lng: v.optional(v.number()), placeName: v.optional(v.string()),
  }).index("by_couple_date", ["coupleId", "date"]),

  // ---------- fun ----------
  tips: defineTable({
    pool: v.union(v.literal("pg"), v.literal("spicy")), text: v.string(),
    coupleId: v.optional(v.id("couples")),         // null = built-in
    createdBy: v.optional(v.id("users")), active: v.boolean(),
    source: v.optional(v.literal("ai")),
  }).index("by_pool", ["pool"]).index("by_pool_couple", ["pool", "coupleId"]),
  tipVotes: defineTable({ tipId: v.id("tips"), userId: v.id("users"), vote: v.number() })
    .index("by_tip_user", ["tipId", "userId"]),

  challenges: defineTable({                        // built-in decks
    deck: v.union(v.literal("pg"), v.literal("naughty")), title: v.string(), description: v.string(),
    category: v.string(), context: v.union(v.literal("together"), v.literal("apart"), v.literal("either")),
    coupleId: v.optional(v.id("couples")),         // set on AI cards: theirs only
    source: v.optional(v.literal("ai")), skippedBy: v.optional(v.array(v.id("users"))),
  }).index("by_deck", ["deck"]).index("by_deck_couple", ["deck", "coupleId"]),
  challengeCompletions: defineTable({
    coupleId: v.id("couples"), challengeId: v.id("challenges"), completedBy: v.id("users"), at: v.number(),
  }).index("by_couple", ["coupleId"]),

  quizQuestions: defineTable({
    text: v.string(), options: v.array(v.string()),
    coupleId: v.optional(v.id("couples")), createdBy: v.optional(v.id("users")),
  }),
  quizAnswers: defineTable({
    coupleId: v.id("couples"), questionId: v.id("quizQuestions"),
    userId: v.id("users"), answerIndex: v.number(), at: v.number(),
  }).index("by_couple_question", ["coupleId", "questionId"]),

  stories: defineTable({
    coupleId: v.id("couples"), title: v.string(),
    kind: v.union(v.literal("recorded"), v.literal("generated")),
    audioKey: v.optional(v.string()), text: v.optional(v.string()), seconds: v.optional(v.number()),
    createdBy: v.id("users"), createdAt: v.number(),
  }).index("by_couple_time", ["coupleId", "createdAt"]),
  // Ready-made stories shared by every couple (seeded by stories.seedLibrary), and how often each couple has finished one.
  libraryStories: defineTable({ title: v.string(), text: v.string(), seconds: v.number(), order: v.number() }).index("by_order", ["order"]),
  storyReads: defineTable({ coupleId: v.id("couples"), ref: v.string(), count: v.number(), lastAt: v.number() }).index("by_couple_ref", ["coupleId", "ref"]),

  storyRecordings: defineTable({                   // one per person per story; deleted on unpair
    coupleId: v.id("couples"), storyRef: v.union(v.id("libraryStories"), v.id("stories")),
    recordedBy: v.id("users"), audioKey: v.string(), durationMs: v.number(), createdAt: v.number(),
  }).index("by_couple_story", ["coupleId", "storyRef"]),

  // ---------- wellbeing ----------
  cycleShares: defineTable({
    ownerId: v.id("users"), coupleId: v.id("couples"),
    level: v.union(v.literal("dates"), v.literal("dates_flow")), active: v.boolean(),
    sourceApp: v.optional(v.string()), updatedAt: v.number(),
  }).index("by_owner", ["ownerId"]),
  cycleRecords: defineTable({                      // deleted when sharing is revoked
    ownerId: v.id("users"), startDate: v.string(), endDate: v.string(),
    flow: v.optional(v.string()),
  }).index("by_owner_start", ["ownerId", "startDate"]),

  // ---------- naughty mode (deleted on unpair) ----------
  naughtyEntries: defineTable({
    coupleId: v.id("couples"), loggedBy: v.id("users"), date: v.string(), at: v.number(),
  }).index("by_couple_date", ["coupleId", "date"]),
  positions: defineTable({                         // text cards: built-in, or written by the AI box for one couple
    title: v.string(), description: v.string(), difficulty: v.number(), tags: v.array(v.string()),
    coupleId: v.optional(v.id("couples")),         // set on AI cards: theirs only
    source: v.optional(v.literal("ai")), skippedBy: v.optional(v.array(v.id("users"))),
  }).index("by_couple", ["coupleId"]),
  positionMarks: defineTable({
    coupleId: v.id("couples"), userId: v.id("users"), positionId: v.id("positions"),
    wantToTry: v.boolean(), tried: v.boolean(),
  }).index("by_couple_position", ["coupleId", "positionId"]),
  naughtyMapEntries: defineTable({                 // typed by hand; never coordinates
    coupleId: v.id("couples"), countryCode: v.string(), city: v.optional(v.string()), date: v.string(),
  }).index("by_couple", ["coupleId"]),

  // ---------- home AI box ----------
  aiJobs: defineTable({                            // queued for the worker on the box; deleted on unpair
    kind: v.union(v.literal("story"), v.literal("spicyTips"), v.literal("dares"), v.literal("positions")),
    coupleId: v.id("couples"), userId: v.optional(v.id("users")), // who asked for a story
    input: v.object({
      names: v.optional(v.array(v.string())), memories: v.optional(v.array(v.string())), // stories
      liked: v.optional(v.array(v.string())), avoid: v.optional(v.array(v.string())),    // naughty: card text only
    }),
    status: v.union(v.literal("queued"), v.literal("running"), v.literal("done"), v.literal("failed")),
    attempts: v.number(), createdAt: v.number(),
    startedAt: v.optional(v.number()), finishedAt: v.optional(v.number()), error: v.optional(v.string()),
    manual: v.optional(v.boolean()),               // "Ask for new ones"
    storyId: v.optional(v.id("stories")),
  }).index("by_status_created", ["status", "createdAt"]).index("by_couple_kind_created", ["coupleId", "kind", "createdAt"]),
  aiWorker: defineTable({ lastSeenAt: v.number() }), // one row; its own table so the 15 s heartbeat touches nothing else
});
