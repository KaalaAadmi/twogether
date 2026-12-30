# TwoGether

Private iOS + Android app. Spec: `docs/TwoGether — Product & Technical Spec.md`. Mockups: open `design/index.html`.

## Built so far

The lock, pairing, location with a no-touch Update, met graph, places, map, lists, wishlists, goals, shared Google Calendar, milestones with countdowns, moments, memories, stories, challenges and quizzes, naughty mode with its map, home-screen posts and period sharing. Most of it has never run on a real device or against the real service; each section below says so.

## Run

Needs a dev build (background location, Face ID don't work in Expo Go):

    npx expo install expo-dev-client

    npx expo run:ios       # or: eas build --profile development

    npx expo run:android

## Auth and pairing (built)

Clerk hosted sign-in (`@clerk/expo`, not the deprecated `@clerk/clerk-expo`) -> Convex user row -> pair with a 6-char code -> tabs.

Routes are gated in `src/app/_layout.tsx`; backend in `convex/users.ts`, `convex/pairing.ts`, `convex/rules.ts`.

## Do these in the Clerk dashboard (I can't)

1. Native applications: enable the Native API, add iOS `com.kaalaaadmi.twogether` and Android `com.kaalaaadmi.twogether`
2. Integrations: activate **Convex** (needed for the `convex` token the app requests)
3. User & authentication: enable the Google connection
4. Convex env `CLERK_JWT_ISSUER_DOMAIN` is already set to `https://amusing-lobster-7451.clerk.accounts.dev`; change it if you use another Clerk instance

## Checks

    npx tsc --noEmit && npx expo lint

    for f in scripts/*.check.ts src/lib/*.check.ts; do node $f; done
    (cd modules/ios-presence && swiftc ios/Rules.swift check.swift -o /tmp/presence-check && /tmp/presence-check)

## First run
App lock test → pair → nickname → notifications → location (on iPhone "While Using", then straight away "Always") → places, milestones, calendar. `setupDone`, `lockOk` and the upload key sit in the Keychain, which survives deleting the app on iOS, so `src/lib/setup.ts` keeps an install marker in KV (wiped on uninstall). No marker and nothing else in KV = fresh install: those three items are deleted and first run starts over. A phone updating from an older build keeps its setup. Signing out clears all three.

## Location (built, untested on device)
First run after pairing: `src/app/setup.tsx` asks for the partner nickname, then notifications -> location -> Always, registers this phone (`convex/devices.ts`) and starts `src/tasks/location.ts`.
The background task POSTs batches to `<convex site>/location` (`convex/http.ts`) with a per-device upload key (only its SHA-256 is stored; readable on a locked phone after first unlock). Raw points are pruned after 48 h by `convex/crons.ts`.

Low power by design:

| | Samsung (Android) | iPhone |
|---|---|---|
| Heartbeat | every 15 min (foreground service, Balanced) | `expo-background-task`, 15 min minimum; iOS decides when it really runs |
| Moved | leaving the ~200 m stationary circle | significant-location changes (~500 m), visit arrivals and departures, and leaving a circle of 200 m to 2 km (sized by speed). No continuous updates |
| "Update" from partner | high-priority data push | silent background push (no notification, no tap) |
| Live sharing | every 5 to 10 s | every 5 to 10 s |

- **One geofence task** (`src/tasks/regions.ts`) holds the saved places (and on Android the stationary circle): on iOS, re-registering any geofence task clears every region in the app.
- **iPhone normal mode is `modules/ios-presence`** (Swift): its own `CLLocationManager`, created at launch, that uploads by itself (`slc`, `visit-arrive`, `visit-depart`, `region-exit`), so it works when iOS relaunches the app in the background. It keeps its own copy of the upload key, the newest 200 unsent points and the last 50 events (no coordinates) for Background health. Its circle's radius is two minutes of travel at the fix's speed (200 m to 2 km, 200 m when the speed is unknown), and an exit within 60 s of an accepted upload only moves the circle. It is re-armed after every geofence registration (saved places are capped at 19). `expo-location` continuous updates run only during live sharing, which is also the only time the blue indicator shows. Foreground, background-task and "Update" fixes go through it too (`requestFixAndUpload`): `expo-location`'s one-shot fix is not allowed to run in the background.
- **Limits on iPhone:** a force-quit app gets nothing until it is opened. iOS decides how often significant changes and visits fire, and visits can arrive minutes late. There are reports that newer iOS versions don't always relaunch an app the system ended. With only "While Using", nothing happens in the background.
- **Bump `CONFIG_VERSION`** in `src/tasks/location.ts` whenever the tracking options change, so installed phones pick them up.
- **Update** (`convex/refresh.ts`): 30 s gap, 20 an hour. The asker sees "Asking…", "Updated just now", or after 60 s "No answer". The partner can opt in (Settings → Notifications → Ask me to share, off by default) to get a tappable notification after 45 s of silence.
- **Apple throttles silent pushes.** Its guidance is no more than two or three an hour, and it never delivers them to a force-quit app. Expect some iPhone "Update" taps to go unanswered, especially in Low Power Mode.
- Freshness: green under 20 min, amber under 1 h, grey older.

**Every time the app comes to the front** (and at launch), a paired, set-up phone re-checks permission, starts tracking and the geofences if they aren't running or were started with less permission, and sends one fix (`trigger: 'foreground'`). If the server answers 401 to `/location` or `/place-event`, the phone registers a new upload key and retries once; a background wake that can't register keeps the points for later. Background health shows the last attempt, e.g. "Last try 13:36: no connection".

## Daily use (built, untested on device)
- **Upload retry queue:** failed batches wait in `expo-sqlite/kv-store` (newest 200) and go out with the next fix.
- **Met graph:** `convex/met.ts` runs every 5 min; rules in `convex/rules.ts`, checked by `scripts/met.check.ts`. Home reads `met.summary`. Tap the card for the full screen (`src/app/met.tsx`): 26-week heatmap, tap a day for its 20+ min visits (`met.day`), add or remove it by hand (`met.setDay`, manual wins over auto), best streak.
- **Nudge:** `convex/nudges.ts` (5 s gap, 30/hour) -> `convex/push.ts` -> Expo push. Android uses the `nudge` channel with a custom vibration.
- **Places and arrive/leave:** Settings -> Places saves a place at your current position. `src/tasks/geofence.ts` watches them and POSTs enter/exit to `/place-event`; the partner gets "{name} got home" etc.
- **Next event card:** reads the `calendarEvents` cache; empty until a shared calendar is chosen.

## Map tab (built, untested on device)
`src/app/(tabs)/map.tsx` uses `expo-maps` (Apple Maps / Google Maps). Partner pin coloured by freshness, your saved places as circles, age + distance card, offline warning when grey. **Update** button: asks the other phone for a fresh fix without them touching it (see Location above; `src/tasks/refresh.ts`). Needs the push credentials below to work.
Android needs a Maps SDK for Android key in `app.json` -> `android.config.googleMaps.apiKey`.

## Lists (built, untested on device)
`convex/notes.ts` + `src/app/(tabs)/lists.tsx` + `src/app/note/[id].tsx`. Notes and shared checklists: pin (per person), private (owner only), convert note <-> list, clear ticked, last edit wins per line. Naughty notes are never served by these functions. Offline: list ticks/adds/edits are optimistic and Convex replays them in order on reconnect (an "Offline. N changes will sync" pill shows); edits are also journaled in SQLite (`src/lib/outbox.ts`) and replayed on next launch, with a client id (`convex/once.ts`) so repeats are skipped. Not yet: search.

**Wishlist:** only the owner adds or edits wishes (a pasted link becomes the item's link; http/https only). The partner ticks "bought"; `convex/notes.ts` never returns that flag to the owner. **Goals** (`convex/goals.ts`, `src/app/goal/`): amount (with a contribution log), tasks, or a date, each with a progress ring. The pure maths (`cleanGoal`, `goalProgress`, `splitLink`) is in `convex/rules.ts`, checked by `scripts/rules.check.ts`. Wishlist adds, edits and "bought" ticks work offline like list items; goals don't (only a contribution is queued).

## Calendar (built, untested against real Google)
`convex/calendar.ts` (Google calls from Convex actions, using the user's Google token fetched from Clerk's backend API), `src/app/(tabs)/calendar.tsx` (Agenda/Month), `src/app/event/` (new/edit/detail), `src/app/calendar-pick.tsx` (Settings -> Shared calendar, or the "Connect Google" button).
Picking a calendar stores it on the couple, opens a Google push channel to `<convex site>/calendar-webhook` (checked with a secret channel token), and does a first sync (2 years back to 400 days ahead). Pings and an hourly cron pull changes with a `syncToken`; a 410 triggers a full resync; the cron renews the channel in its last day. Writes use the signed-in person's token, so Google shows their name as editor. Colour defaults to your saved one.
The pure mapping (`cleanEvent`, `rowFromGoogle`) is checked by `scripts/rules.check.ts`; UI date helpers by `src/lib/calendar.check.ts`.
An event with no colour of its own shows in the shared calendar's colour, under Google's name for it.

## Milestones (built, untested on device)
Calendar tab -> heart icon -> `src/app/milestones.tsx` (days together, Coming up, Past) and `src/app/milestone/edit.tsx`. `convex/milestones.ts`: met / first date / together since (one each, always yearly) plus custom dates (yearly or one-off) are written to the shared Google calendar as all-day events (`RRULE:FREQ=YEARLY`). Goals with a date are listed too and get a Google event; archiving a goal removes it. If Google is down or no calendar is chosen yet, the milestone still saves and the hourly `calendar.maintain` publishes it later. Changing the shared calendar republishes everything into the new one. The 03:00 UTC hourly run is a full resync, because incremental syncs never add new instances of a yearly event. Pure maths (`cleanMilestone`, `nextOccurrence`, `allDayBody`) is checked by `scripts/rules.check.ts`.
Home shows the next milestone counting down. A daily cron (`milestones.remind`, 08:00 UTC) sends "N days to X" 7 days, 1 day and on the day to whoever turned **Countdowns** on. First-run setup has a skippable milestones step, and a goal's date can be changed or removed on the goal screen (its Google event follows).

Event times use the native date/time pickers (`@react-native-community/datetimepicker`, a native module: rebuild the dev client once).

### Setup you must do (cannot be automated)
1. **Google Cloud** (console.cloud.google.com): create a project -> APIs & Services -> Library -> enable **Google Calendar API**.
2. OAuth consent screen (Google Auth Platform): External, app name TwoGether, your email. Add scopes `.../auth/calendar.events` and `.../auth/calendar.calendarlist.readonly`. Add both of your Google accounts as test users, or Publish -> **In production** (stays unverified; click past the warning once).
3. Credentials -> Create credentials -> OAuth client ID -> **Web application**. Leave the redirect URI empty for now.
4. **Clerk dashboard** -> SSO connections -> Google -> turn on **Use custom credentials**. Copy the **Authorized Redirect URI** shown there into the Google client (step 3), save it, then paste the Google **Client ID** and **Client Secret** back into Clerk. Under the same connection add the two scopes above as additional scopes.
5. Clerk -> API keys -> copy the **Secret key**, then run `npx convex env set CLERK_SECRET_KEY <key>` (do not commit it).
6. On both phones: Calendar tab -> Connect Google -> **Allow Google Calendar**. This asks Google for the two scopes on the account you are already signed in with (no sign-out). Then choose "Us".
7. Sign-in goes straight to Google (`useSSO`, redirect URLs `twogether://sso-callback` and `twogether://calendar-callback` are registered in Clerk). It uses an ephemeral browser session, which should skip iOS's "wants to use ...accounts.dev" prompt (untested; if it still appears, a production Clerk instance on your own domain is the only other fix). Side effect: you pick your Google account each time you sign in.

## Needed before pushes arrive
Settings shows **Push notifications not set up on this phone** while the server holds no push token for it. To fix: steps 4, 5 and 7 of the to-do list below, then allow notifications and restart the app. Without this, nudges, alerts, posts and Update save on the server but nothing is delivered.

## DEV ONLY - remove before release
`convex/dev.ts`, `src/components/DevPanel.tsx`, its two `<DevPanel />` usages (`pair.tsx`, `settings.tsx`) and the Convex env var `ALLOW_DEV_PAIR`. Lets one phone pair with a fake partner, place her 50 m / 2 km / 20 km away, run the met check and push to yourself.
Also `metro.config.js` has a `ponytail:` workaround for react-native-css hiding `AssetRegistry` (broke every icon); remove it when react-native-css fixes it.

## Moments (built, untested on device)
`src/app/(tabs)/moments.tsx` (feed, filters, search), `src/app/moment/new.tsx` (camera/library, 1 photo or 2 for outfit "this or that", place from location for Food), `src/app/moment/[id].tsx` (verdict or vote, reactions, flat comments). `convex/moments.ts`, `convex/media.ts` (R2 upload links and signed view links), `convex/presign.ts` (SigV4, checked by `scripts/presign.check.ts`). Photos are compressed on the phone (1600 px + 400 px thumbnail) and PUT straight to R2; rows hold only keys, and a client can only attach keys under its own couple. Deleting a moment also deletes its R2 objects (`media.purge`). Outfit posts send an urgent push (Android channel `urgent`); all moment pushes use generic wording, never the caption.
Needs: a private Cloudflare R2 bucket and `npx convex env set R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY / R2_BUCKET` (Convex env, NOT `.env.local`, which is bundled into the app), and a dev-client rebuild (expo-camera, expo-image-picker, expo-image-manipulator).

## Memories, challenges and quizzes (built, untested on device)
Settings › Together (and a Home card) opens `src/app/together.tsx`, which lists only what exists: **Memories** (`memories.tsx` list/map, `memory/[id].tsx`), **Challenges** (`challenges.tsx`, 40 PG cards, done checkbox, no streaks) and **Quizzes** (`quiz.tsx`, 24 questions; your partner's answer is hidden until you have answered; `question-new.tsx` adds your own). Backend: `convex/memories.ts`, `convex/fun.ts`, `convex/funSeed.ts` (load with `npx convex run fun:seed`).
"Save to Memories" is on the moment screen; the memory shares the moment's photos. "Together somewhere new": `met.ts` checks 20 minutes into a visit whether it is over 300 m from every earlier visit and saved place; if so it sends one generic push (Notifications › New place together) and Home shows the `VisitPrompt` sheet, which either of you can answer. A memory saved from that sheet has no photo.

## Note, list and goal colours
Six pastels (`NOTE_COLORS` in `convex/rules.ts`), set from a swatch row (`NoteColors`) in the note and goal editors; the mockup editor has no picker, this is an addition. Unpair is batched (members removed first, naughty rows purged 400 at a time).

## Home AI box (built, untested with a real model)
Bedtime stories and new naughty cards are written by a model on your own box. The box **pulls** jobs, so it needs no open port: `tools/ai-worker/` polls `POST /ai/next` and posts to `POST /ai/result` (`convex/http.ts`, `Authorization: Bearer $AI_WORKER_SECRET`). Queue in `convex/ai.ts` (`aiJobs`), prompts and checks in `convex/aiRules.ts`, checked by `scripts/ai.check.ts`.

- A job left running 10 minutes goes back in the queue; after 3 failed attempts it is `failed`. Offline box: jobs wait.
- **Stories** only: with `LLM_API_KEY` set, Gemini writes one no worker has claimed within 2 minutes (one attempt; if that fails, the app says so). Naughty jobs never leave the box.
- **Naughty cards:** topped up daily (04:00 UTC) while a pool has under 60 unseen, plus *Ask for new ones* (once a day per kind). Saved in the same tables as the built-in ones, marked `source: 'ai'`, seen only by that couple, deleted on unpair. *Not for us* (tips: *Skip*) hides one for you and tells the next prompt to avoid its like.
- Naughty prompts contain card text only, never names, places or tips you typed, and only on signals you both see: tried, mutual matches, skipped. One person's *want to try* or *Love it* is never used. Story prompts do contain names and recent memory titles with their places, as before.
- The content rules are in the prompt and in a word list that drops bad items; a word list is not a moderator.

## Naughty mode (built, untested on device)
Long-press the "TwoGether" logo on Home (1.5 s), then biometrics every time. `src/app/naughty/*` (Pink graph, Notes, Dares, Map, Library, Tips) on the separate palette. `useLock.inside` is in memory only and is cleared on inactive/background, so the app never reopens into it. `convex/naughty.ts` is the only code that serves this data; `scripts/leak.check.ts` enforces that. Seed content (`convex/naughtySeed.ts`, suggestive not explicit) loads with `npx convex run naughty:seed` (already run on dev). Unpair (Settings → Account) deletes all of it.
**Map**: places typed in by hand (country from a searchable list, optional city, date); the phone's location is never read and no coordinates are stored. Countries are shaded by how many entries they have, drawn offline in SVG from `src/lib/worldMap.ts` (generated from world-atlas / Natural Earth 50m; the list under the map also covers places with no shape).
Not yet: an offline guarantee check on device.

## Battery & background health
`src/components/BackgroundHealth.tsx`, shown as the last first-run step on Android and at Settings → Battery & background (`src/app/background.tsx`). On iPhone it also shows which low-power services are running, the last move update and the recent location events. Checks background location and `Battery.isBatteryOptimizationEnabledAsync()` live, re-checking when you return from system Settings; "Never sleeping apps" has no API, so she ticks "I’ve added it". The status banner uses this phone's latest upload age; under it, "Last try …" says what happened to the last upload from this phone.

## Mockup match (Home, Settings, Map)
- Shared kit in `src/components/ui.tsx`: `Button Banner Label Group Row Card Cap Fresh MiniMap Avatar Logo Slider FirstRun CodeBoxes`. Use these, not ad-hoc pills.
- New routes: `partner`, `nickname`, `notifications`, `lock-settings`, `activity`, `tip`. Convex: `tips.ts` (run `npx convex run tips:seed` once), `activity.ts`, `locations.partnerDetail/myGaps`, `moments.latest`, `pairing.setPref`.
- Notification switches: `push.send` takes a `pref` and skips if the receiver turned that type off (countdowns default off).
- `reportGaps` records the longest silence per day for the Background health chart (starts filling from the first upload after deploy).

## Widget and live sharing (built, untested on device)
**Lock-screen widget:** `src/widgets/DistanceWidget.tsx`; every location upload's reply refreshes it (`src/lib/widget.ts`). **Live sharing:** Map › Share live → 15 min / 1 hour / Until I arrive (+ destination). `convex/live.ts` holds the session; the sharer's phone switches to high accuracy (5 to 10 s) and back (`setLiveAccuracy` in `src/tasks/location.ts`). It stops on its own at the timer, when the arrive alert for the destination fires, after 4 h, or on unpair. Your partner gets the "on my way" push; on an iPhone (17.2+) with APNs set up it starts a Live Activity / Dynamic Island card (`src/widgets/LiveShare.tsx`) and `convex/apns.ts` updates it. The phone keeps its Live Activity tokens in KV (`src/lib/live.ts`) and sends them once signed in, paired and set up, and again when one changes; `live.setTokens` does nothing without a signed-in user. Without the `APNS_*` variables she gets a plain push and the card still starts when the app is open. Her Samsung gets the existing ongoing distance notification; on One UI 8 with the developer option on, `modules/live-update` (Kotlin) promotes it to the Now Bar / Live Update; otherwise it is a normal ongoing notification. Needs an Android dev-client rebuild. The Kotlin compiles against the Android 16 APIs; the Now Bar itself is untested on a phone.

## Bedtime stories
Together › Bedtime stories. Stories are **text to read**. The list has the *Bedtime library* (30 ready-made animal stories: Pepper the black cat, Marmalade the orange cat, Biscuit the dog) and *Written for us* (`stories.generate` asks Gemini for a PG story about the two of you, from your names or nicknames and latest memories). The reading screen (`src/app/story/[id].tsx`) is always dark, has A− / A+ (saved per phone) and **Mark as read**, which counts per couple (`stories.markRead`).

**Record this story** (`story/record.tsx`) shows the text while you record, with re-take and preview. It saves an m4a to R2 and a `storyRecordings` row, one per person per story (a new one replaces it after asking), and sends your partner "{nickname} recorded "{title}" for you" (Settings › Notifications › **Story recordings**, on by default). A recorded story gets a play bar (`src/components/StoryPlayer.tsx`: speed, sleep timer, background playback) under the text. Stand-alone recordings made before this are under *Our recordings*. Unpair deletes recordings and their R2 objects.

The library lives in `convex/storyLibrary.ts`; `npx convex run stories:seedLibrary` loads it into `libraryStories` (already done on dev; re-running only updates text; **run it again against prod before release**). AI stories are written by the home AI box (below); 5 a day per couple. A new dev-client build is needed (`expo-audio`, `expo-keep-awake`).

## Native config
`app.json` has `ios.appleTeamId` (needed so `npx expo prebuild` keeps signing). `ios/` is generated, so after any plugin change run `npx expo prebuild --platform ios` then `npx expo run:ios`. The camera/photo usage strings only exist in builds made after that; an older install shows "missing NSCameraUsageDescription" until rebuilt. Prebuild also adds the Sign in with Apple entitlement; check signing on the rebuild.

## Home-screen posts (built, untested on device)
Home › **Send to their widget**: a photo, a note (140 characters) or a doodle (drawn with `react-native-svg`, saved as a picture). The partner's **From your partner** widget (iPhone small/medium, Android) shows the newest one. A tap opens the post, where one-tap reactions notify the sender. `convex/posts.ts`, `src/app/post/`, `src/lib/postWidget.ts`, `src/widgets/PostWidget(.android).tsx`; pictures use the Moments R2 upload.
- A new post sends one generic notification ("{name} sent you a photo"); it also wakes the phone to redraw the widget. iOS may delay that in the background, and with **Widget photos & notes** switched off an iPhone widget updates only when the app is opened.
- Deleting a post clears their widget the next time their app opens. Posts are kept on unpair (archived, like moments); both widgets are cleared.

## Period sharing (built, untested on device)
Her Samsung: Settings › **Period sharing** → Dates only, or Dates and flow. The app reads Health Connect when it is opened (there is no background read) and replaces the server copy. **Stop sharing** deletes it at once. The partner's Home shows "Period likely in ~N days (estimate)", from the average of her last six cycles; nothing appears until there are two periods. Never in a widget or notification. `convex/cycle.ts`, `src/app/cycle.tsx`, `src/lib/health.android.ts`. The screen shows which app wrote the records.
`react-native-health-connect` is held at 5.2.0: 6.x needs React Native 0.89. Android's minimum is now 8.0 (`minSdkVersion` 26).

## Test it
1. Rebuild both dev clients (new native modules and widgets): `npx expo prebuild --platform ios && npx expo run:ios --device`, and `npx expo prebuild --platform android && npx expo run:android --device`. The prebuild matters: an existing `ios/` or `android/` folder is not regenerated by `run:*`.
2. Phone A: sign in, "Create my code". Phone B: sign in, enter the code.
3. Both: set nickname, tap Allow, choose Always. Home should show the other phone's distance within seconds of finishing setup.
   - iPhone: delete and reinstall the app. First run must start again and ask for location, then "Always".
   - iPhone: on the "Always" prompt keep While Using, tap **Open Settings**, pick Always, come back: setup moves on by itself.
   - Settings → Background health shows "Last try HH:MM: sent". In aeroplane mode, reopen the app: "no connection".
4. Stand at home, Settings -> Places -> tick "This is my home" -> Save. Walk out and back; the other phone should get a push.
5. Add the **From your partner** widget on both phones. Send a photo, a note and a doodle each way, with the other app closed. Tap the widget with the app lock on: it should ask to unlock and then open that post.
6. Samsung: Settings › Period sharing → Dates only. Check "Records written by" names her tracker, and the iPhone's Home shows an estimate. Switch to flow, then stop sharing and check the card goes.
7. Map tab inside naughty mode: add, edit and delete a place; the iPhone and Samsung should match.
8. Turn **Countdowns** on and add a milestone 7 days away: a push arrives at 08:00 UTC.

9. Bedtime stories: open a library story, change the text size, close and reopen (size kept), tap **Mark as read**. Tap **Record this story**, read for a minute, preview, save: the other phone gets a push and a play bar. Record it again: it asks before replacing. Lock the phone while it plays.

## Test the low-power location (two real phones)
Rebuild both dev clients first (new native modules).

1. iPhone locked in a pocket, Samsung taps **Update** → a fresh iPhone fix within about 30 s, and no notification on the iPhone.
2. The reverse, with the Samsung's screen off for 10+ minutes (Doze).
3. Walk 300 m with the app closed (swiped away on Android; only in the background on iPhone) → a new fix without opening the app.
4. Leave both phones still for 2 hours. Android should check in every 15 min; the iPhone as often as iOS allows. Write down the times (Settings → Battery & background shows the gaps).
5. After 24 h, note TwoGether's share in Settings → Battery on each phone.

### iPhone low-power module
**In Xcode, without going out:** run the app on the iPhone from `ios/TwoGether.xcworkspace`, background it, lock the screen, then Debug → Simulate Location → Add GPX File → `modules/ios-presence/walk.gpx` (3 km walk). Background health should then list `region-exit` and `slc` events marked "sent".

**In the field** (install with `npx expo run:ios --device --configuration Release`: a Debug build loads its JS from the Mac, so away from home "Update" can fail and the battery figure means little):
1. Leave the phone still for 2 h: no blue arrow, and only occasional events.
2. Walk or drive 2 km with the app closed (not force-quit): the partner sees new positions.
3. After 24 h, note TwoGether's share in iPhone Settings → Battery.

## Later: iOS Location Push Service Extension
Apple's own way to fetch a location by push with no interaction, even when the app isn't running. It needs the `com.apple.developer.location.push` entitlement, which only Apple can grant, so the extension target is **not** added (signing would fail). When it arrives: the app registers with `CLLocationManager.startMonitoringLocationPushes` and sends that separate token to Convex; `convex/push.ts refreshPing` then sends iOS an APNs request with `apns-push-type: location` and topic `com.kaalaaadmi.twogether.location-query` directly to that token (as `convex/apns.ts` does for Live Activities), not through Expo Push.

## Your to-do list (what only you can do, in order)

1. **Check the Convex deployment is current.** `npx convex dev` (or `deploy`) must have pushed this branch before new builds are opened: they call functions the old backend doesn't have.
2. **Restrict the two Google keys, or make the repo private.** `app.json` holds a Maps key and `google-services.json` a Firebase key, in a public repo. Google Cloud → Credentials → each key: Application restriction *Android apps*, package `com.kaalaaadmi.twogether` + your signing SHA-1 (`eas credentials` shows it; a local debug build has its own), and an API restriction. Don't rotate anything unless you see misuse.
3. **Rotate the Clerk secret** if you haven't: Clerk dashboard → API keys. Put it in `.env.local` as `EXPO_CLERK_SECRET_KEY` and run `npx convex env set CLERK_SECRET_KEY <new key>`. Never use the `EXPO_PUBLIC_` prefix.
4. **`eas login`, then `eas init`** (the project id is already in `app.json`, so it should just confirm it), then **`eas build:configure`** to create `eas.json`.
5. **Push credentials:** `eas credentials` → iOS → upload an APNs key (developer.apple.com → Keys); Android → FCM V1 → upload the Firebase service-account key.
6. **Cloudflare R2** (moments, posts, stories): private bucket + Object Read & Write token, then `npx convex env set R2_ACCOUNT_ID …`, `R2_ACCESS_KEY_ID …`, `R2_SECRET_ACCESS_KEY …`, `R2_BUCKET …`.
7. **Rebuild both dev clients** (see Test it, step 1).
8. **Live Activity pushes (optional, iPhone):** `npx convex env set APNS_KEY "$(cat AuthKey_XXXX.p8)"`, `APNS_KEY_ID …`, `APNS_TEAM_ID …` (`APNS_ENV production` for TestFlight or ad-hoc).
9. **Request Apple's Location Push Service Extension entitlement** (see above).
10. **Google OAuth consent screen:** Publish app ("In production"), or Calendar tokens expire after 7 days.
11. **Samsung:** Developer options + USB debugging for the install, then her first run including the battery steps. Make sure her tracker writes to Health Connect.
12. **Soak test:** a week of normal life with both phones tracking. Settings → Background health shows the gaps.
13. **AI box:** set `AI_WORKER_SECRET` and start the worker on your box (`tools/ai-worker/README.md`). Optional cloud fallback for stories: `npx convex env set LLM_API_KEY <key>` (a Gemini key with billing credit); leave it unset to keep everything at home.
14. **Before any release:** remove the dev-only code listed above.
