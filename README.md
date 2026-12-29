# TwoGether

Private iOS + Android app. Spec: `docs/TwoGether — Product & Technical Spec.md`. Mockups: open `design/index.html`.

## Built so far

- NativeWind v5 (RC) styling; tokens in `global.css`, runtime light/dark/naughty swap in `src/lib/theme.tsx`. Settings → Appearance: System/Light/Dark, persisted
- Biometric lock, privacy cover, grace setting (Settings). `src/lib/lock.tsx`
- Home screen (mock data: partner card, nudge, met graph, next event). Other 4 tabs are placeholders. Settings screen.
- Convex schema from the spec, deployed to the dev deployment. Sign-in, pairing, route gating.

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

## Still needed later

Cloudflare R2 bucket, Apple developer account / FCM for pushes. Google Calendar setup is below.

## Checks

    npx tsc --noEmit && npx expo lint

    for f in scripts/*.check.ts src/lib/*.check.ts; do node $f; done

## Location (built, untested on device)
First run after pairing: `src/app/setup.tsx` asks for the partner nickname, then notifications -> location -> Always, registers this phone (`convex/devices.ts`) and starts `src/tasks/location.ts`.
The background task POSTs batches to `<convex site>/location` (`convex/http.ts`) with a per-device upload key (only its SHA-256 is stored; readable on a locked phone after first unlock). Raw points are pruned after 48 h by `convex/crons.ts`.

Low power by design:

| | Samsung (Android) | iPhone |
|---|---|---|
| Heartbeat | every 15 min (foreground service, Balanced) | `expo-background-task`, 15 min minimum; iOS decides when it really runs |
| Moved | leaving the ~200 m stationary circle | the same circle, significant-location changes, and updates every 200 m while iOS has them running (they pause when still) |
| "Update" from partner | high-priority data push | silent background push (no notification, no tap) |
| Live sharing | every 5 to 10 s | every 5 to 10 s |

- **One geofence task** (`src/tasks/regions.ts`) holds the saved places and the stationary circle: on iOS, re-registering any geofence task clears the regions of all of them.
- **Bump `CONFIG_VERSION`** in `src/tasks/location.ts` whenever the tracking options change, so installed phones pick them up.
- **Update** (`convex/refresh.ts`): 30 s gap, 20 an hour. The asker sees "Asking…", "Updated just now", or after 60 s "No answer". The partner can opt in (Settings → Notifications → Ask me to share, off by default) to get a tappable notification after 45 s of silence.
- **Apple throttles silent pushes.** Its guidance is no more than two or three an hour, and it never delivers them to a force-quit app. Expect some iPhone "Update" taps to go unanswered, especially in Low Power Mode.
- Freshness: green under 20 min, amber under 1 h, grey older.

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

**Wishlist:** only the owner adds or edits wishes (a pasted link becomes the item's link; http/https only). The partner ticks "bought"; `convex/notes.ts` never returns that flag to the owner. **Goals** (`convex/goals.ts`, `src/app/goal/`): amount (with a contribution log), tasks, or a date, each with a progress ring. The pure maths (`cleanGoal`, `goalProgress`, `splitLink`) is in `convex/rules.ts`, checked by `scripts/rules.check.ts`. Goals and wishlists are not available offline yet (only list items are).

## Calendar (built, untested against real Google)
`convex/calendar.ts` (Google calls from Convex actions, using the user's Google token fetched from Clerk's backend API), `src/app/(tabs)/calendar.tsx` (Agenda/Month), `src/app/event/` (new/edit/detail), `src/app/calendar-pick.tsx` (Settings -> Shared calendar, or the "Connect Google" button).
Picking a calendar stores it on the couple, opens a Google push channel to `<convex site>/calendar-webhook` (checked with a secret channel token), and does a first sync (30 days back to 400 ahead). Pings and an hourly cron pull changes with a `syncToken`; a 410 triggers a full resync; the cron renews the channel in its last day. Writes use the signed-in person's token, so Google shows their name as editor. Colour defaults to your saved one.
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
Settings shows **Push notifications not set up on this phone** while the server holds no push token for it. To fix:

1. `extra.eas.projectId` is in `app.json` (from `eas init`). `eas.json` isn't there yet: run `eas build:configure`.
2. `eas credentials` → iOS → upload an APNs key; Android → upload the FCM V1 service-account key.
3. Rebuild both dev clients, allow notifications, and restart the app.

Without these, nudges, alerts and Update save on the server but nothing is delivered.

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

## Naughty mode (built, untested on device)
Long-press the "TwoGether" logo on Home (1.5 s), then biometrics every time. `src/app/naughty/*` (Pink graph, Notes, Dares, Map, Library, Tips) on the separate palette. `useLock.inside` is in memory only and is cleared on inactive/background, so the app never reopens into it. `convex/naughty.ts` is the only code that serves this data; `scripts/leak.check.ts` enforces that. Seed content (`convex/naughtySeed.ts`, suggestive not explicit) loads with `npx convex run naughty:seed` (already run on dev). Unpair (Settings → Account) deletes all of it.
**Map**: places typed in by hand (country from a searchable list, optional city, date); the phone's location is never read and no coordinates are stored. Countries are shaded by how many entries they have, drawn offline in SVG from `src/lib/worldMap.ts` (generated from world-atlas / Natural Earth 50m; the list under the map also covers places with no shape).
Not yet: an offline guarantee check on device.

## Battery & background health
`src/components/BackgroundHealth.tsx`, shown as the last first-run step on Android and at Settings → Battery & background (`src/app/background.tsx`). Checks background location and `Battery.isBatteryOptimizationEnabledAsync()` live, re-checking when you return from system Settings; "Never sleeping apps" has no API, so she ticks "I’ve added it". The status banner uses this phone's latest upload age.

## Mockup match (Home, Settings, Map)
- Shared kit in `src/components/ui.tsx`: `Button Banner Label Group Row Card Cap Fresh MiniMap Avatar Logo Slider FirstRun CodeBoxes`. Use these, not ad-hoc pills.
- New routes: `partner`, `nickname`, `notifications`, `lock-settings`, `activity`, `tip`. Convex: `tips.ts` (run `npx convex run tips:seed` once), `activity.ts`, `locations.partnerDetail/myGaps`, `moments.latest`, `pairing.setPref`.
- Notification switches: `push.send` takes a `pref` and skips if the receiver turned that type off (countdowns default off).
- `reportGaps` records the longest silence per day for the Background health chart (starts filling from the first upload after deploy).

## Widget and live sharing (built, untested on device)
**Lock-screen widget:** `src/widgets/DistanceWidget.tsx`; every location upload's reply refreshes it (`src/lib/widget.ts`). **Live sharing:** Map › Share live → 15 min / 1 hour / Until I arrive (+ destination). `convex/live.ts` holds the session; the sharer's phone switches to high accuracy (5 to 10 s) and back (`setLiveAccuracy` in `src/tasks/location.ts`). It stops on its own at the timer, when the arrive alert for the destination fires, after 4 h, or on unpair. Your partner gets the "on my way" push; on an iPhone (17.2+) with APNs set up it starts a Live Activity / Dynamic Island card (`src/widgets/LiveShare.tsx`) and `convex/apns.ts` updates it. Without the `APNS_*` variables she gets a plain push and the card still starts when the app is open. Her Samsung gets the existing ongoing distance notification; on One UI 8 with the developer option on, `modules/live-update` (Kotlin) promotes it to the Now Bar / Live Update; otherwise it is a normal ongoing notification. Needs an Android dev-client rebuild; the Kotlin was never compiled, so check the Android 16 API names if the build fails.

## Bedtime stories
Together › Bedtime stories. **Record** saves an m4a to R2 (`story/record.tsx`); **Write with AI** has `convex/stories.ts generate` ask Gemini for a PG story about the two of you (your names or nicknames, plus your latest memories). The player (`src/components/StoryPlayer.tsx`) has speed and a sleep timer; recordings play in the background. AI stories are read aloud with the phone's own voice. **30 ready-made animal stories** (Pepper the black cat, Marmalade the orange cat, Biscuit the dog) live in `convex/storyLibrary.ts`; `npx convex run stories:seedLibrary` loads them into the `libraryStories` table (already done on dev; re-running only updates text; **run it again against prod before release**). The Stories list shows them under *Bedtime library* with `Read n×` and a tick, counted per couple when a story plays to the end (`stories.markRead`). Needs `LLM_API_KEY` on Convex (and optionally `LLM_MODEL`); 5 AI stories a day per couple. A new dev-client build is needed (`expo-audio`, `expo-speech`).

## Native config
`app.json` has `ios.appleTeamId` (needed so `npx expo prebuild` keeps signing). `ios/` is generated, so after any plugin change run `npx expo prebuild --platform ios` then `npx expo run:ios`. The camera/photo usage strings only exist in builds made after that; an older install shows "missing NSCameraUsageDescription" until rebuilt. Prebuild also adds the Sign in with Apple entitlement; check signing on the rebuild.

## Not built yet
photo/doodle home widgets. The places map picker is built (`src/app/place/add.tsx`).

## Test it
1. Rebuild the dev client on both phones (`npx expo run:ios`, `npx expo run:android`) - new native modules (expo-battery, expo-clipboard).
2. Phone A: sign in, "Create my code". Phone B: sign in, enter the code.
3. Both: set nickname, tap Allow, choose Always. Home should show the other phone's distance within a few minutes of moving 100 m.
4. Stand at home, Settings -> Places -> tick "This is my home" -> Save. Walk out and back; the other phone should get a push.


## Test the low-power location (two real phones)
Rebuild both dev clients first (new native module `expo-background-task`).

1. iPhone locked in a pocket, Samsung taps **Update** → a fresh iPhone fix within about 30 s, and no notification on the iPhone.
2. The reverse, with the Samsung's screen off for 10+ minutes (Doze).
3. Walk 300 m with the app closed (swiped away on Android; only in the background on iPhone) → a new fix without opening the app.
4. Leave both phones still for 2 hours. Android should check in every 15 min; the iPhone as often as iOS allows. Write down the times (Settings → Battery & background shows the gaps).
5. After 24 h, note TwoGether's share in Settings → Battery on each phone.

If step 5 is still high on the iPhone after two days, the next step is a small Swift module using only significant-change and visit monitoring (spec Part 1, item 12).

## Later: iOS Location Push Service Extension
Apple's own way to fetch a location by push with no interaction, even when the app isn't running. It needs the `com.apple.developer.location.push` entitlement, which only Apple can grant, so the extension target is **not** added (signing would fail). When it arrives: the app registers with `CLLocationManager.startMonitoringLocationPushes` and sends that separate token to Convex; `convex/push.ts refreshPing` then sends iOS an APNs request with `apns-push-type: location` and topic `com.kaalaaadmi.twogether.location-query` directly to that token (as `convex/apns.ts` does for Live Activities), not through Expo Push.

## Your to-do list (what only you can do, in order)

1. **Rotate the Clerk secret.** Clerk dashboard → API keys → roll the secret key. Put the new value in `.env.local` as `EXPO_CLERK_SECRET_KEY` and run `npx convex env set CLERK_SECRET_KEY <new key>`. Never use the `EXPO_PUBLIC_` prefix for it.
2. **`eas login`, then `eas init`** in `twogether/` (adds `extra.eas.projectId`, needed for push tokens). Then `eas build:configure` to create `eas.json`.
3. **Cloudflare R2** (Moments photos): Cloudflare dashboard → R2 → Create bucket (private, any name). R2 → Manage API tokens → Create token with Object Read & Write on that bucket. Then `npx convex env set R2_ACCOUNT_ID …`, `R2_ACCESS_KEY_ID …`, `R2_SECRET_ACCESS_KEY …`, `R2_BUCKET …`.
4. **Rebuild the iPhone dev client:** `npx expo run:ios --device`. Needed for expo-maps, the date picker, the camera permission text and Sign in with Apple. Then Settings → Sign out → sign in to see first run.
5. **APNs key (iOS push):** developer.apple.com → Keys → add a key with Apple Push Notifications → download the .p8. Run `eas credentials` → iOS → Push Notifications → upload it.
6. **FCM (Android push):** console.firebase.google.com → new project → add an Android app with package `com.kaalaaadmi.twogether` → download `google-services.json` into `twogether/` and set `android.googleServicesFile` in `app.json`. Project settings → Service accounts → generate a private key, then `eas credentials` → Android → FCM V1 → upload it.
7. **Google Maps key for Android:** Google Cloud → enable *Maps SDK for Android* → create an API key restricted to package `com.kaalaaadmi.twogether` → put it in `app.json` at `android.config.googleMaps.apiKey`.
8. **Samsung build:** install Android Studio (gives you `adb`), turn on Developer options and USB debugging on her phone, then `npx expo run:android --device`. After it opens, she signs in with Google (the Calendar scopes are already set up), pairs, and goes through first run, including the battery steps.
9. **Google OAuth consent screen:** Google Cloud → APIs & Services → OAuth consent screen → Publish app ("In production"). Otherwise Google tokens expire after 7 days and Calendar stops.
10. **Soak test:** a week of normal life with both phones tracking. Settings → Background health shows the gaps.
11. **Open questions:** her period tracker app, her Samsung model and One UI version, and whether the lock default should stay at "immediately".
12. **Live Activity pushes (optional, iPhone):** developer.apple.com → Keys → the same Apple Push Notifications key works (or make a new one) → note its Key ID and your Team ID, then `npx convex env set APNS_KEY "$(cat AuthKey_XXXX.p8)"`, `APNS_KEY_ID …`, `APNS_TEAM_ID …`. A dev-client build is "sandbox" (default); for TestFlight or ad-hoc also `npx convex env set APNS_ENV production`. Rebuild with `npx expo run:ios --device` first. Open the app once on each iPhone so it reports its push-to-start token.
13. **Bedtime stories (AI):** aistudio.google.com → Get API key → create one (needs billing credit), then `npx convex env set LLM_API_KEY <key>` (don't paste it anywhere else). Recorded stories also need the R2 setup in step 3.
14. **Before any release:** remove the dev-only code listed above.
