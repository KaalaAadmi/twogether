# TwoGether — Product & Technical Spec

Nov 10, 2026 · @Arnav

*Two lives. One together.*

## Overview

TwoGether is a private iOS + Android app for exactly two people, Arnav (iPhone) and his girlfriend (Samsung), to know where each other is, plan together and share everyday moments. It is installed directly on both phones, never published to an app store.

**Principles**

- Location is the core. Everything else is built around it, and v1 must work on her Samsung before anything fun is built.
- Honest freshness. Every location, distance and status shows how old it is.
- Private by default. The whole app sits behind biometrics, and naughty-mode data never leaves its gated screens.
- Use what already exists. Google Calendar holds events, Health Connect holds period data, and the phones' own location and widget systems do the heavy lifting.
- Ship in versions. v1 core, v2 daily use, v3 fun and naughty mode.

**Decisions locked so far**

| Area | Decision |
| --- | --- |
| Users | Two people, one couple. iOS build via EAS internal distribution on a registered iPhone; Android as a directly installed APK |
| App | Expo (development build, not Expo Go), Expo Router, TypeScript |
| Backend | Convex (TypeScript).&#32; |
| Auth | Clerk, with Google sign-in (also used for calendar access) |
| Calendar | Google Calendar API on one shared calendar (default "Us"), webhook sync, Google's 11 event colours |
| Photos | Cloudflare R2, compressed on the phone |
| Lock | Whole app behind Face ID / fingerprint; covered and locked whenever it leaves the foreground |
| Living situation | Not living together, but close by. Met detection does not count time when both are at their own homes |
| Name and ID | TwoGether, tagline "Two lives. One together.", bundle ID com.arnav.twogether |

## PRD

v1 ships the lock, pairing and location; v2 adds the tools you'll use every day; v3 adds memories, fun and naughty mode.

**Goals**

1. Know where your partner is, and how fresh that is, without having to ask.
2. One place for shared plans, lists and notes.
3. Small daily moments (nudges, outfit checks, food) with almost no effort.
4. A private intimate space that never leaks outside its gate.

**Non-goals:** chat, a web app, public release, a full calendar app, comment threads with replies, streaks or rewards.

**Users:** Arnav on iPhone (Face ID). Partner on Samsung (fingerprint or face; model and One UI version to be confirmed).

**Modes:** Normal (everything below except the naughty table) and Naughty (a separate gate inside the locked app).

### App-wide

| Feature | Ver | Requirements |
| --- | --- | --- |
| Biometric lock | v1 | Face ID / fingerprint on open and on every return; device passcode fallback; grace setting: immediately (default), 30 s, 1 min |
| Privacy cover | v1 | Full-screen cover the moment the app goes inactive; Android secure-window flag hides the recents preview and blocks screenshots |
| Sign-in | v1 | Clerk; Google sign-in, with calendar permissions requested at calendar setup |
| Pairing | v1 | 6-character code, single use, expires in 24 h, at most 5 wrong attempts per hour; anyone already paired cannot generate a code |
| Unpair | v1 | Typed confirmation; shared data archived; naughty data deleted immediately |
| Nicknames | v1 | Each sets a nickname for the partner, up to 20 characters, emoji allowed; used in screens, widgets and notifications; "real name in notifications" toggle |
| Notifications | v1 | On/off per type; sensitive types use generic text |
| Offline notes/lists | v2 | Edits saved on the phone first, kept even if the app is killed, synced on reconnect |

### Location and presence

| Feature | Ver | Requirements |
| --- | --- | --- |
| Background location | v1 | Both phones report with the app closed; each point = position, accuracy, battery, time |
| Samsung battery check | v1 | Guided steps for Unrestricted battery and Never sleeping apps; warns the partner when updates look stale while away from saved places |
| Map | v1 | Partner pin with last-seen age; green under 15 min, amber under 1 h, grey older |
| Status line | v1 | Place (saved place or area name), battery, optional mood emoji |
| Arrive/leave alerts | v1 | Each person saves their own places (Home, Work, Gym…); radius at least 150 m; partner notified on arrive and leave |
| On-demand refresh | v2 | Partner's phone returns a fresh fix; Android via high-priority push, iOS via a tappable prompt |
| Live sharing / On my way | v2 | 15 min, 1 h or until arrival; updates every 5 to 10 s; stops automatically |
| Met graph | v1 | Green heatmap filled automatically. A meeting = within 150 m for 20+ min; a new meeting needs 60+ min apart; not counted while both are at their own separate homes; manual add/remove; shades 0 / 1 / 2 / 3 / 4+ |

### Widgets and lock screen

| Feature | Ver | Requirements |
| --- | --- | --- |
| iOS lock-screen distance | v1 | "3.2 km · 6 min ago"; refreshes within iOS's widget refresh limits |
| Android ongoing notification | v1 | Distance and age on her lock screen; doubles as the location service's required notification |
| Live Activity / Now Bar | v2 | Shown during live sharing; the Now Bar needs One UI 8 and the developer option "Live notifications for all apps" |
| Photo/doodle widget | v2 | Home-screen widget on both phones showing the partner's latest photo, note or doodle |

### Staying connected

| Feature | Ver | Requirements |
| --- | --- | --- |
| Nudge | v1 | One tap; custom vibration on Android, standard alert vibration on iOS |
| Moments feed | v2 | Permanent tab; posts typed Outfit, Food or General; flat comments and reactions |
| Outfit check | v2 | Urgent push with the photo; verdicts Wear it / Change one thing / Change; two-photo "this or that" vote |
| Food log | v2 | Place name filled in from location; month grid; search by place or caption |
| Reactions | v2 | On moments and widget posts; the poster is notified |

### Notes and organisation

| Feature | Ver | Requirements |
| --- | --- | --- |
| Notes (Keep-style) | v2 | Grid of notes; each note is an ordered set of text and checkbox blocks; convert note ↔ list without losing ticks |
| Pinned notes | v2 | Pins per person; pinned notes in a section at the top |
| Shared lists | v2 | Enter adds an item; ticked items drop to the bottom; "clear ticked" |
| Private notes | v2 | Visible to the owner only |
| Wishlist | v2 | A list type; items carry a link; "bought" hidden from the person who wished for it |
| Goals | v2 | Types: amount, checklist, deadline; log of who contributed what; progress ring |
| Tips of the day (PG) | v2 | Same tip for both of you, picked by date; add your own; 👍/👎 |

### Calendar

| Feature | Ver | Requirements |
| --- | --- | --- |
| Shared calendar | v2 | Reads and writes the chosen Google calendar (default "Us"); live sync via webhooks; calendar picker |
| Event colours | v2 | Google's 11 event colours; a default per person; the colour is written to Google |
| Milestones | v2 | Optional onboarding; countdowns; yearly repeating events written to Google |

### Memories, fun and wellbeing

| Feature | Ver | Requirements |
| --- | --- | --- |
| Memories | v3 | Timeline and map; "Save to Memories" from a moment; prompt when you're together somewhere new |
| PG challenges | v3 | Built-in deck; done checkbox; no streaks |
| Quizzes | v3 | Both answer the same question, then compare; built-in questions plus your own |
| Bedtime stories | v3 | Audio recorded by one of you; AI-written stories about the two of you |
| Period sharing | v3 | Her phone reads period records from Health Connect; she picks dates only or dates + flow; next period estimated from her average cycle; revoking deletes the server copy |

### Naughty mode

| Feature | Ver | Requirements |
| --- | --- | --- |
| Gate | v3 | Hidden entry; biometrics on every entry; exits when the app goes to the background; the app never reopens into it |
| Pink graph | v3 | Manual +1, log on an earlier day, edit; one shared live counter; shades 0 / 1 / 2 / 3 / 4+ |
| Spicy notes | v3 | Notes visible only inside naughty mode |
| Naughty challenges | v3 | Deck with a Together / Apart filter |
| Position library | v3 | Text cards; private "want to try"; only mutual picks are revealed; "tried" flag |
| Spicy tips | v3 | Separate tip pool, shown only inside naughty mode |
| Naughty map | Later | Country and city only, entered by hand |

Naughty data never syncs to Google Calendar, never appears in widgets, notification text or logs, is never stored in the offline copy on the phone, and is deleted on unpair.

**Dropped:** web app, chat, comment threads with replies, streaks and rewards, proximity-based suggestions, virtual dates, a separate travel log, custom auth, a Go backend.

## TRD

TwoGether is an Expo development build talking to Convex, with small native pieces for widgets and live notifications. Google Calendar, Cloudflare R2, Expo Push and Health Connect are the outside services.

### Stack

| Layer | Choice | Notes |
| --- | --- | --- |
| App | Expo SDK (latest), EAS development builds, Expo Router, TypeScript | Expo Go can't run background location or widgets |
| UI | NativeWind, Reanimated, react-native-svg | SVG for the heatmaps, doodles and the naughty map |
| Client state | Convex React hooks for server data; Zustand for local UI state |  |
| Backend | Convex: queries, mutations, actions, HTTP actions, scheduled functions, crons | Live updates out of the box |
| Auth | Clerk Expo SDK + Convex's Clerk integration | Google sign-in also supplies the calendar token |
| Media | Cloudflare R2 with upload/download links generated by Convex | Compressed on the phone with expo-image-manipulator |
| Push | expo-notifications + Expo Push Service (APNs + FCM) | Live Activity updates go to APNs directly (see below) |
| Location | expo-location + expo-task-manager | Background updates + geofencing |
| Lock | expo-local-authentication, expo-screen-capture, AppState |  |
| Offline | expo-sqlite queue of pending changes for notes/lists | Notes, lists and wishlists work offline |
| Calendar | Google Calendar API v3, called from Convex actions |  |
| Health | react-native-health-connect (Android only) | Her phone only |
| Widgets | expo-widgets (both platforms; Live Activity on iOS) | TypeScript layouts |
| Native modules | Small local Expo modules: Live Update (Kotlin), Background App Refresh state (Swift) |  |
| Distribution | EAS internal build on the registered iPhone; APK installed directly on Android | No store review |

&#91;embedded content: architecture · 2 phones, Convex, 4 outside services\]

Both phones read and write Convex live and upload location in the background. Photos go straight to R2 through upload links that Convex creates, and Google's webhook calls back into Convex.

### Location pipeline

- **Background tracking (low power).**
  - **iOS:** `startLocationUpdatesAsync` at Balanced accuracy every 200 m, pausing when still, with significant-change monitoring, a ~200 m region around where the phone last sat, and an `expo-background-task` heartbeat (15 min minimum; iOS decides when it runs).
  - **Android:** foreground service at Balanced accuracy every 15 min, plus the same stationary region.
  - **Live sharing** is the only high-accuracy mode (every 5 to 10 s).
- **Uploads from the background.** Each phone sends batches of points to a Convex HTTP endpoint. Clerk session tokens are short-lived and unreliable in background tasks. So pairing issues each device a **device upload key**, stored in SecureStore and sent with every upload; the server stores only a hash of it.
- **Storage.** One upserted `latestLocations` row per user, plus raw `locationPoints` kept for 48 h for met detection, then deleted by a cron.
- **Arrive/leave alerts.** `startGeofencingAsync` watches each user's own places. Enter and exit events are posted to the server, which sends a push to the partner.
- **On-demand refresh (no touch).** The asker taps Update; a `refreshRequests` row is written (30 s gap, 20 an hour) and answered by the next fix the other phone uploads.
  - **To Android:** a high-priority FCM data message wakes a headless task, which gets the current position and uploads it.
  - **To iOS:** a silent background push (`content-available`, normal priority). Apple throttles these and never delivers them to a force-quit app. An opt-in fallback sends a tappable notification after 45 s of silence.
  - **Later:** Apple's Location Push Service Extension, once the entitlement is granted (README).
- **Live sharing.** A `liveSessions` row switches the sharer's phone to high accuracy, updating every 5 to 10 s until the session ends or the arrive alert fires.
  - **On the iPhone:** the Live Activity is updated by pushes sent straight to APNs from a Convex action (token-based APNs key); Expo Push doesn't send Live Activity updates.
  - **On her Samsung:** a data push updates the Live Update notification on the phone itself.
- **Freshness thresholds:** green under 20 min, amber under 1 h, grey older. A "may be offline" flag goes up after a long silence away from saved places.

### Met detection

- **Schedule:** a cron runs every 5 min for the couple.
- **Together:** both latest points within 150 m of each other (plus their accuracy radii). A point counts as current if it's under 30 min old, *or* no movement has been reported since. That second rule covers iOS going quiet while you're both sitting still.
- **Not together:** both inside their **own, separate** saved Home places at the same time. Being together at one person's home still counts.
- **Sessions:** open a `togetherSessions` row when together; close it once apart. Two sessions less than 60 min apart merge into one; sessions under 20 min are thrown away.
- **Counting per day:** each Dublin calendar day a session covers for 20+ min gets +1 in `metDays`. Manual additions and removals are kept as overrides and always win.

### Widgets and live surfaces

- **iOS lock screen and home widgets:** `expo-widgets` (lock-screen distance widget; home widget for the partner's latest post). The app writes them when open, after a location upload, and when a new-post push wakes it. iOS limits how often widgets refresh, so distance text always shows how old the data is.
- **iOS Live Activity:** ActivityKit on your iPhone, started when your partner begins a live session and updated by push.
- **Android ongoing notification:** the foreground service's notification shows the distance to the partner and its age, refreshed on each partner update received by data push.
- **Android home widget:** `expo-widgets`, redrawn by a data push.
- **Android Now Bar:** a Live Update (promoted ongoing notification) from the Kotlin module. It needs One UI 8 and the developer option turned on; otherwise the plain ongoing notification is the fallback.
- **Never in any of these:** naughty-mode data.

### Calendar sync

- **Sign-in:** Clerk's Google connection with event read/write and calendar-list read permissions. The Google Cloud project is set to "In production" and left unverified: both of you click past the unverified-app warning once, and refresh tokens don't expire after 7 days.
- **Calendar picker:** `calendarList.list`; the chosen `calendarId` is stored on the couple (default "Us").
- **Writes:** `events.insert` / `events.patch` with `colorId` and `extendedProperties.shared` = { createdBy, kind }.
- **Reads:** an `events.watch` channel points at a Convex HTTP endpoint. Each ping (which contains no event data) triggers `events.list` with the saved `syncToken`. Changes are saved to a `calendarEvents` cache that the apps subscribe to.
- **Upkeep:**
  - **Channel renewal:** a cron renews the channel before it expires.
  - **410 Gone:** a full resync.
  - **Webhook check:** the `X-Goog-Channel-Token` header is verified on every ping.
- **Colours:** `colors.get` fetched once and cached. Events with no `colorId` show in the calendar's own colour.
- **Known lag:** events added in Samsung Calendar reach Google only after Samsung syncs.

### Notes, lists and offline

- **Model:** a note is an ordered set of blocks (text or checkbox). Order uses fractional keys, so inserting an item never rewrites the others.
- **Conflicts:** last edit wins **per block**, not per note, so ticking in the shop and adding from home never overwrite each other.
- **Offline:**
  - **Local copy:** every change is written to SQLite first (local copy + queue of pending changes) and the screen reads the local copy.
  - **Replay:** the queue is sent in order on reconnect, each change carrying a client ID so it is never applied twice.
  - **Not offline:** naughty-mode notes are never stored in the offline copy.
- **Conversion:** note → list splits text lines into checkboxes; list → note keeps the checkboxes as they are.

### Media

- **Compression:** on the phone, about 1600 px and about 300 KB per photo, plus a 400 px thumbnail.
- **Upload:** Convex creates a temporary upload link and the phone uploads straight to R2. Rows store only the object key; viewing uses short-lived signed links.
- **Expected volume:** under 1 GB a year at a few photos a day.

### Security and privacy

- **App lock:** cover shown when the app goes inactive, lock when it goes to the background, biometrics to re-enter. Naughty mode asks again on every entry.
- **Access checks:** every Convex function resolves the caller and their couple through one helper and rejects anything outside that couple. Private notes are checked against the owner too.
- **What biometrics can't do:** the server cannot verify biometric unlock. So naughty data is protected by *where it may appear* (only the gated screens), not by a request header.
- **Secrets:** the Google token comes via Clerk; R2 keys live in Convex environment variables; device upload keys are stored only as hashes.
- **Retention:** raw location points 48 h; naughty data deleted on unpair; period data deleted when she revokes sharing.

### Platform constraints

| Constraint | Impact | Mitigation |
| --- | --- | --- |
| Samsung kills background apps | Her location goes stale | Battery setup screen + stale-update warning |
| iOS sends few updates while you're still | Missed or late meetings | "No movement = still there" rule; manual met-day edits |
| iOS throttles silent pushes | On-demand refresh unreliable on iPhone | Visible tappable prompt |
| Widget refresh limits on iOS | Lock-screen distance can lag 10 to 30 min | Always show the age; Live Activity for live moments |
| Now Bar is allow-listed | Live Updates may not show on her phone | Developer toggle; ongoing notification fallback |
| Google event colours are fixed | No custom colours | Picker limited to Google's 11 |
| Apple Calendar ignores event colours | Colours missing in Apple Calendar | Colours show in TwoGether and the Google Calendar app |
| Health Connect holds logged data only | No predictions from her app | Simple estimate from her average cycle |

## Backend schema

Every row the app shares carries `coupleId`, and every write records who made it. The partner relationship lives in exactly one place, `coupleMembers`. Times are Unix ms; calendar days are `YYYY-MM-DD` strings in Europe/Dublin.

```ts
// convex/schema.ts
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // ---------- identity and pairing ----------
  users: defineTable({
    clerkId: v.string(), name: v.string(), email: v.string(),
    avatarKey: v.optional(v.string()), timezone: v.string(), createdAt: v.number(),
  }).index("by_clerk", ["clerkId"]),

  couples: defineTable({
    status: v.union(v.literal("active"), v.literal("archived")),
    pairedAt: v.number(),
    calendarId: v.optional(v.string()),            // chosen Google calendar
    calendarWatch: v.optional(v.object({
      channelId: v.string(), resourceId: v.string(), token: v.string(),
      expiresAt: v.number(), syncToken: v.optional(v.string()),
    })),
  }),

  coupleMembers: defineTable({
    coupleId: v.id("couples"), userId: v.id("users"),
    partnerNickname: v.optional(v.string()),       // what THIS user calls the partner
    defaultColorId: v.optional(v.string()),        // Google event colour "1"-"11"
    realNameInNotifications: v.boolean(),
    lockGraceSeconds: v.number(),                  // 0, 30, 60
    notificationPrefs: v.record(v.string(), v.boolean()),
    shareNicknameWithPartner: v.boolean(),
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
    liveActivityPushToken: v.optional(v.string()), // iOS only
    uploadKeyHash: v.string(), lastSeenAt: v.number(),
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
  }).index("by_user", ["userId"]).index("by_couple", ["coupleId"]),

  locationPoints: defineTable({                    // deleted after 48 h by a cron
    userId: v.id("users"), lat: v.number(), lng: v.number(),
    accuracyM: v.number(), recordedAt: v.number(),
  }).index("by_user_time", ["userId", "recordedAt"]),

  placeEvents: defineTable({
    userId: v.id("users"), placeId: v.id("places"),
    kind: v.union(v.literal("enter"), v.literal("exit")), at: v.number(),
  }).index("by_user_time", ["userId", "at"]),

  liveSessions: defineTable({
    userId: v.id("users"), coupleId: v.id("couples"),
    mode: v.union(v.literal("timed"), v.literal("onMyWay")),
    destinationPlaceId: v.optional(v.id("places")),
    startedAt: v.number(), endsAt: v.optional(v.number()), endedAt: v.optional(v.number()),
  }).index("by_couple_ended", ["coupleId", "endedAt"]),

  togetherSessions: defineTable({
    coupleId: v.id("couples"), startAt: v.number(), endAt: v.optional(v.number()),
    lastTogetherAt: v.number(),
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
  }).index("by_note", ["noteId"]),

  goalContributions: defineTable({
    goalId: v.id("goals"), userId: v.id("users"), amount: v.number(),
    comment: v.optional(v.string()), at: v.number(),
  }).index("by_goal_time", ["goalId", "at"]),

  appliedMutations: defineTable({                  // makes offline replays safe to repeat
    clientMutationId: v.string(), userId: v.id("users"), at: v.number(),
  }).index("by_client_id", ["clientMutationId"]),

  // ---------- calendar ----------
  calendarEvents: defineTable({                    // cache of the shared Google calendar
    coupleId: v.id("couples"), googleEventId: v.string(), etag: v.string(),
    title: v.string(), start: v.string(), end: v.string(), allDay: v.boolean(),
    colorId: v.optional(v.string()), createdByUserId: v.optional(v.id("users")),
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
  }).index("by_pool", ["pool"]),
  tipVotes: defineTable({ tipId: v.id("tips"), userId: v.id("users"), vote: v.number() })
    .index("by_tip_user", ["tipId", "userId"]),

  challenges: defineTable({                        // built-in decks
    deck: v.union(v.literal("pg"), v.literal("naughty")), title: v.string(), description: v.string(),
    category: v.string(), context: v.union(v.literal("together"), v.literal("apart"), v.literal("either")),
  }).index("by_deck", ["deck"]),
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
    audioKey: v.optional(v.string()), text: v.optional(v.string()),
    createdBy: v.id("users"), createdAt: v.number(),
  }).index("by_couple_time", ["coupleId", "createdAt"]),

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
  positions: defineTable({                         // built-in text cards
    title: v.string(), description: v.string(), difficulty: v.number(), tags: v.array(v.string()),
  }),
  positionMarks: defineTable({
    coupleId: v.id("couples"), userId: v.id("users"), positionId: v.id("positions"),
    wantToTry: v.boolean(), tried: v.boolean(),
  }).index("by_couple_position", ["coupleId", "positionId"]),
  naughtyMapEntries: defineTable({                 // later; never coordinates
    coupleId: v.id("couples"), countryCode: v.string(), city: v.optional(v.string()), date: v.string(),
  }).index("by_couple", ["coupleId"]),
});
```

**Access rules**

- **Couple check:** one helper, `requireCouple(ctx)`, resolves the Clerk user → `coupleMembers` → `coupleId`. Every query and mutation goes through it.
- **Background uploads:** location and geofence endpoints authenticate with the device upload key, not a Clerk token.
- **Private notes:** `visibility: "private"` is returned only to `ownerId`.
- **Wishlist:** `boughtBy` is removed from responses sent to the note's owner.
- **Position library:** `positionMarks` never returns the partner's marks. The match query returns only positions both of you marked `wantToTry`.
- **Naughty data** (naughty tables, `visibility: "naughty"` notes, the spicy tip pool) is served only by `naughty.*` functions, and is never read by widget, notification or calendar code.
- **Period data:** `cycleRecords` are readable by the partner only while `cycleShares.active` is true, and `flow` only at level `dates_flow`.
- **Pairing:** creating a couple checks and inserts in one mutation (Convex mutations are transactional), so two people can't pair twice or race each other.
- **Unpair:** sets the couple to `archived`, deletes the naughty tables' rows for that couple, and removes both `coupleMembers` rows.

## App flow

Every open passes the biometric gate first. A first run then walks through sign-in, pairing, permissions and places before Home. Naughty mode is a second gate inside the app.

&#91;embedded content: app flow · lock, first run, naughty gate\]

Leaving the app from any screen, naughty mode included, covers and locks it, so every return goes back through biometric unlock.

### First run

1. Install: EAS internal build on the iPhone; APK on the Samsung.
2. Sign in with Clerk (Google).
3. Turn on the app lock (biometric test unlock).
4. Pair: generate a code, or enter your partner's code.
5. Set your partner's nickname and your default event colour.
6. Permissions, in this order: notifications → location while using → background location ("Always" on iOS; background location + the ongoing notification on Android).
7. Her phone only: Samsung battery setup (Unrestricted, Never sleeping apps), checked by the app.
8. Save places: Home first, then Work and Gym.
9. Optional: milestones (met, first date, together since).
10. Optional, can be done later: connect Google Calendar and pick the shared calendar.
11. Home.

### Navigation

| Tab | What's on it |
| --- | --- |
| Home | Partner card (status, distance, freshness), nudge button, green met graph, next event countdown, tip of the day, latest moment |
| Map | Partner pin, your saved places, "Update" and "Share live" buttons, Memories map layer (v3) |
| Moments | Feed with Outfit / Food / General filters, camera button, comments and reactions |
| Lists | Keep-style grid: pinned first, then notes, lists, wishlist and goals; private notes marked |
| Calendar | Agenda and month views of the shared Google calendar, colour picker on new events, milestones |

Settings sit behind your avatar on Home. Naughty mode opens with a long-press on the TwoGether logo on Home, followed by biometrics.

### Key journeys

- **Where is she?** Open the app → unlock → Home partner card shows place, distance and age → tap Update for a fresh fix.
- **She got home.** Her phone enters her Home area → server → push to you: "{nickname} got home".
- **On my way.** She taps Share live → On my way → the Live Activity on your lock screen shows the distance shrinking → the session ends when her arrive alert fires.
- **Outfit check.** Moments → camera → Outfit (1 photo, or 2 for "this or that") → urgent push to your partner → they tap a verdict or a photo → you're notified.
- **Grocery run with no signal.** Open the list → tick items offline → changes saved on the phone → sent when signal returns → your partner sees the ticks live.
- **Plan a date.** Calendar → new event → colour defaults to yours → saved to Google → the webhook updates your partner's app.
- **Log an intimate moment.** Long-press the logo → biometrics → pink graph → +1 → the shared counter updates on both phones.
- **Position match.** Naughty mode → library → privately mark "want to try" → a card appears under Matches only when you've both marked it.

### Lock and naughty-mode rules

- **App inactive** (app switcher, incoming call): show the cover.
- **App in background:** lock once the grace time passes. Default is immediately.
- **Return:** biometrics; on failure, fall back to the device passcode; the cover stays until you unlock.
- **Naughty mode:** biometrics on every entry; leaving the app always drops you back to Normal mode; the app never reopens into naughty mode.

## Implementation plan

Build in four phases. The one gate that matters is v1's: her Samsung must report location reliably through a normal week before v2 starts. Tasks are listed in build order.

&#91;embedded content: roadmap · 4 phases, exit gate on each\]

Each phase ends at its exit gate. Phase 2 starts only after her phone passes the soak test.

**Progress key:** `[x]` = fully built (not necessarily tested on both phones); `[ ]` = remaining, with a note on any part already done. Updated after the places map picker.

**Where we stand (36 of 44 roadmap items built, 8 remaining)**

*Code still to build:* nothing from this list; the home widgets, period sharing and naughty map are built.

*Waiting on you (not code), in order:* 1 rotate the Clerk secret · 2 `eas build:configure` (`eas init` is done) · 3 Cloudflare R2 bucket + four `R2_*` Convex env vars · 4 rebuild the iPhone dev client · 5 APNs key (`eas credentials`) · 6 Firebase project, `google-services.json`, FCM key · 7 Google Maps Android key · 8 Samsung dev build and sign-in · 9 Google consent screen to "In production" · 10 the one-week soak test · 11 answer the open questions. Click-by-click steps: README → "Your to-do list".

*Built but never run on a device or against the real service:* low-power location and Update, home posts, period sharing, the naughty map, Moments and R2 uploads, Calendar against real Google, push delivery, the Samsung battery check, the places map picker, the Time together screen, Naughty mode.

*Before release:* remove the dev-only code listed in the README (DevPanel, `convex/dev.ts`, `ALLOW_DEV_PAIR`, the `metro.config.js` workaround).

### Phase 0: Setup

- [x] Repo, Expo app with Router + TypeScript, bundle ID (now com.kaalaaadmi.twogether). Still to do: `eas init` for the EAS project ID
- [ ] Register the iPhone for internal builds; first development build on both phones. iPhone done; Samsung build still to do
- [x] Convex project; Clerk app with Google sign-in; Convex–Clerk integration
- [x] Google Cloud project with the Calendar API enabled and custom OAuth credentials in Clerk; Calendar ran end to end on the iPhone. Still to confirm: consent screen "In production" (otherwise Google tokens expire after 7 days)
- [ ] Cloudflare R2 bucket and API keys in Convex environment variables
- [ ] Expo push credentials (APNs key, FCM) and the Android notification channels (default, nudge vibration, location service). Channels and token registration done; credentials via `eas credentials` still to do

**Exit:** a development build opens on both phones, signs in and calls a Convex query.

### Phase 1: v1 Core

- [x] App lock: biometrics, privacy cover, grace setting, Android secure window
- [x] Users, couples, invites, pairing rules, nicknames, unpair (Settings → Account, typed UNPAIR; archives the couple, deletes naughty data and both member rows)
- [x] Device registration: push tokens and device upload keys
- [x] Background location on both phones → upload endpoint → latestLocations / locationPoints
- [x] Samsung battery setup (last step of first run on Android, and Settings → Battery & background): live checks for background location and battery Unrestricted; "Never sleeping apps" can't be read by any API so it is self-reported. Stale-update warning is on the Map tab. Untested on a Samsung
- [ ] **Soak test:** one week of normal life with tracking on. Log update gaps and battery use on both phones
- [x] Places + geofencing → arrive/leave pushes (needs push credentials to deliver). Map picker built (`src/app/place/add.tsx`): search or tap to drop a pin, name/kind, radius 150 m to 1 km in 50 m steps. Replaces "save at my current position"; untested on device
- [x] Map and Home partner card (status, battery, freshness colours, mood chip when set)
- [x] First-run flow: sign-in, lock, pair, nickname + colour, permissions, Samsung battery, places, milestones, connect Google Calendar (re-runs after Sign out)
- [x] iOS lock-screen distance widget (`expo-widgets`: inline, rectangular, circular, small; the upload reply refreshes it; needs a rebuild and the App Group `group.com.kaalaaadmi.twogether`)
- [x] Android ongoing notification showing the distance (sticky `distance` channel, replaced in place by a data push after each accepted upload). Needs a device test
- [x] Nudge with custom Android vibration
- [x] Met detection cron, metDays, manual edits, green heatmap. Full "Time together" screen (`src/app/met.tsx`): tap a day for its visits, add/remove by hand, best streak

**Exit:** her phone reports during 5 of 7 normal days without manual fixes, battery use is acceptable to her, arrive/leave alerts land within a few minutes, and the met graph matches what actually happened that week.

### Phase 2: v2 Daily use

- [x] Notes and lists on blocks: editor, convert note ↔ list, per-person pins, private notes
- [x] Offline queue (SQLite), replay on reconnect, safe repeats: list/wish/goal edits are journaled in `src/lib/outbox.ts` and replayed on next launch; `addBlock`/`contribute` carry a client id (`convex/once.ts`). Nudges, moments and settings stay online-only
- [x] Wishlist (hidden "bought") and goals (amount, checklist, deadline, contributions). Goal deadlines are written to Google Calendar (see Milestones)
- [x] Google Calendar code: picker, read/write, colours, webhook + syncToken (410 → full resync), hourly sync and channel-renewal cron, Agenda/Month/new/edit/detail screens. Needs the Google Cloud + Clerk setup in the README before it can run, and is untested against real Google. Colours are a fixed local table (Google's palette) rather than a `colors.get` fetch
- [x] Milestones and countdowns; yearly events written to Google; goal deadlines written to Google. Screen is `milestones` (Calendar tab heart icon). First run has a skippable milestones step; Home counts down to the next one; reminders at 7, 1 and 0 days
- [x] R2 upload links (`convex/media.ts`, hand-rolled SigV4 in `convex/presign.ts`), phone-side compression to 1600 px + 400 px thumbnail (`src/lib/photos.ts`). Needs the R2 bucket and `R2_*` env vars; untested against real R2
- [x] Moments feed - Outfit (verdicts, "this or that", urgent push), Food (place name from location, search by place/caption), General, Food month grid, in-app camera, flat comments, 5 emoji reactions, delete (also deletes the R2 objects), note/goal colours, batched unpair. Reaction pushes use generic text on purpose (no captions in notifications). Save to Memories is under Phase 3
- [x] Photo/doodle home widgets on both phones + reactions (`expo-widgets`; `convex/posts.ts`). Needs a rebuild and push credentials; untested on device
- [x] On-demand refresh (Android data push; iOS prompt). Built; the Android push needs FCM credentials and the iOS one APNs, so it can't be tested until `eas credentials` is done
- [x] Live sharing: 15 min / 1 h / until I arrive (`convex/live.ts`, `LiveSheet`, Map banner + card + dashed route), high accuracy 5 to 10 s while sharing, automatic stop (timer, arrive alert, 4 h cap, unpair); iOS Live Activity and Dynamic Island (`src/widgets/LiveShare.tsx`) started and updated by direct APNs (`convex/apns.ts`, needs the `APNS_*` env vars)
- [x] Android Live Update / Now Bar: `modules/live-update` (Kotlin), driven by a `type:'live'` data push (`convex/push.ts livePing`). The Kotlin compiles against the Android 16 APIs; untested on a phone. If the first Android build fails, check them against the SDK. Falls back to a plain ongoing notification
- [x] PG tips of the day (93-tip seed pool, add your own, votes)

**Exit:** a full grocery run works with flight mode on, an event made on either phone shows on the other within a minute, and an outfit check round-trip takes under a minute.

### Phase 3: v3 Fun and naughty mode

- [x] Memories: timeline, map layer, "Save to Memories" (moment screen), together-somewhere-new prompt (after 20 min together, more than 300 m from any earlier visit or saved place; one push + a Home sheet; switch under Notifications). Memories saved from a prompt have no photo. Needs a device test
- [x] Naughty gate (long-press the Home logo ~1.5 s, biometrics every time, drops on inactive/background), pink graph with shared live counter, spicy notes
- [x] Naughty challenge deck (Together/Apart), position library with mutual matches, spicy tips (seed with `npx convex run naughty:seed`)
- [x] Leak checks: `scripts/leak.check.ts` fails if anything outside the naughty screens and `naughty.ts` reaches naughty data (including the outbox, widgets, tasks and calendar), or if period data reaches a widget, push or Google
- [x] PG challenge deck (40 cards, done checkbox, no streaks) and quizzes (24 questions, partner's answer revealed only after yours, custom questions). Reached from Settings › Together and a Home card; the hub shows only what is built
- [x] Bedtime library: 30 ready-made animal stories (`convex/storyLibrary.ts`, seeded with `stories:seedLibrary`), list with read counts per couple (`storyReads`, bumped when a story plays to the end)
- [x] Bedtime stories are text to read (`src/app/stories.tsx`, `story/[id].tsx`: text size, night theme, mark as read). Either partner can record a story while reading it (`story/record.tsx`, `storyRecordings`, one per person per story, audio in R2); the other gets a push and a play bar (speed, sleep timer, background playback). `stories.generate` calls Gemini (`LLM_API_KEY` on Convex), 5 a day per couple. No phone read-aloud. Corner-cut: solid card instead of the mockup's gradient.
- [x] Period sharing via Health Connect (`convex/cycle.ts`, Settings › Period sharing on Android). Off by default; untested against her tracker

**Exit:** each naughty screen is reachable only through the gate, and the leak checks pass on both phones.

### Later

- [x] Naughty map (country/city only, typed by hand; offline SVG world map)

## Open questions and risks

The biggest risk is her Samsung killing background location. Phase 1's soak test exists to find that out before anything else is built on top.

**Open questions**

- [ ] Which period tracker does she use? This decides whether period sharing through Health Connect is possible.
- [ ] What's her Samsung model and One UI version? This decides whether the Now Bar and lock-screen widgets are available.
- [ ] Is "lock immediately" fine in daily use, or should the default grace be 30 s?
- [ ] Does the shared calendar's per-event colour show the same on both phones? Verify in the first week of Phase 2.

**Risks**

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Samsung kills the background location service | Stale location, missed alerts and meetings | Battery setup screen, stale-update warning, soak test before v2 |
| Background uploads lose auth | Silent gaps in location | Device upload keys instead of Clerk tokens in background tasks |
| iOS sends few updates while you're still | Late or missed meetings | "No movement = still there" rule; manual met-day edits |
| Google watch channel expires unnoticed | Calendar stops syncing | Renewal cron + alert when the channel is close to expiry; full resync on 410 |
| Live Activity needs direct APNs pushes | Extra native and server work | Token-based APNs key used from a Convex action; ship plain notifications first |
| Now Bar is allow-listed on One UI 8 | Live view missing on her phone | Developer toggle; ongoing notification fallback |
| Her tracker doesn't write to Health Connect | No period sharing | Drop it, or a simple manual "share my phase" |
| Photo storage grows | Cost and slow feeds | Compression, thumbnails, R2 |
| Naughty data leaks into widgets or notifications | Embarrassment, broken trust | Naughty data only in `naughty.*` functions; Phase 3 leak checks |
| Expo SDK upgrades break native targets | Widgets or Live Activity stop building | Pin the SDK; upgrade on a branch with a test build on both phones |

**Sources**

- [Android 16 QPR2 lock screen widgets (Beebom)](https://gadgets.beebom.com/news/android-16-qpr2-beta-1-adds-lock-screen-widgets)
- [One UI 8 Now Bar and Live Updates (Android Authority)](https://www.androidauthority.com/one-ui-8-live-updates-support-3573794)
- [One UI 8.5 Now Bar additions (SamMobile)](https://www.sammobile.com/news/one-ui-8-5-two-more-additions-now-bar/)
- [Google OAuth production readiness](https://developers.google.com/identity/protocols/oauth2/production-readiness/overview)
- [Google Ads API forum: unverified apps in production](https://groups.google.com/g/adwords-api/c/kAS5ScmeCqw)
- [Health Connect period records (Home Assistant discussion)](https://github.com/orgs/home-assistant/discussions/4499)
- [Flo writes to Health Connect (Sahha)](https://sahha.ai/integrations/flo/)
