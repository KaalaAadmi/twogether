/* Lock & privacy + First run. */
const lockBody = (inner, sub = 'Unlock with Face ID') => `<div class="body jc ac tc" style="gap:14px;padding-bottom:70px">${logo()}<div class="faceglyph m24">${inner}</div><div class="h2 m16">TwoGether is locked</div><div class="s">${sub}</div></div>`;

S('lock', 'lock', 'Lock · Face ID (iPhone)', 'Shown on every open and every return. Glyph ring breathes while scanning; passcode is the fallback.', 'v1', () =>
  phone({ b: lockBody(ic('face', 46, 'var(--ink)', 'none', 1.6)) + `<div class="body" style="flex:none;padding-bottom:50px">${btn('Use passcode', 'ghost', 'lock-fail')}</div>`, x: `<button ${G('signin')} style="position:absolute;top:60px;right:20px" class="s">skip to first run</button>` }));

S('lock-and', 'lock', 'Lock · Fingerprint (Samsung)', 'Android biometric prompt in the app\u2019s own frame. Window is flagged secure.', 'v1', () =>
  phone({ os: 'android', b: lockBody(ic('finger', 46, 'var(--ink)', 'none', 1.6), 'Touch the sensor to unlock') + `<div class="body" style="flex:none;padding-bottom:36px">${btn('Use PIN', 'ghost', 'lock-fail')}</div>` }));

S('lock-fail', 'lock', 'Lock · Passcode fallback', 'Biometrics failed: the cover stays, the device passcode takes over. Wrong code shakes.', 'v1', () =>
  phone({ b: `<div class="body ac tc" style="padding-top:36px">${ic('lock', 30)}<div class="h2 m12">Enter passcode</div><div class="s m4">Face ID didn\u2019t work. Try again or use your device passcode.</div><div class="dots m24 shake" style="gap:16px">${[1, 1, 1, 0, 0, 0].map((n) => `<i style="width:14px;height:14px;background:${n ? 'var(--ink)' : 'var(--line)'}"></i>`).join('')}</div><div class="s m12" style="color:#C73B3B;font-weight:600">Incorrect passcode</div>${btn('Try Face ID again', 'ghost', 'lock')}</div>`, x: numpad() }));

S('cover', 'lock', 'Privacy cover', 'The moment the app goes inactive (app switcher, incoming call) a full cover hides everything. No content, only the mark.', 'v1', () =>
  phone({ theme: 'black', b: `<div class="body jc ac tc" style="gap:12px">${logoMark(34)}<div class="logo" style="font-size:26px">TwoGether</div><div class="s">Two lives. One together.</div></div>` }));

S('recents', 'lock', 'Android recents · secure window', 'FLAG_SECURE: recents preview is blank and screenshots are blocked.', 'v1', () =>
  phone({ os: 'android', theme: 'black', b: `<div class="body jc ac tc" style="gap:14px">${ic('shield', 40, '#9d909a')}<div class="s" style="max-width:220px">Content hidden. Screenshots and screen recording are blocked in TwoGether.</div></div>` }));

S('lock-set', 'lock', 'Settings · App lock', 'Grace time and the open question on the default (immediate vs 30 s).', 'v1', () =>
  phone({ b: nav('App lock', { back: 'settings' }) + body(`${lbl('Require unlock')}${sel(['Immediately', 'After 30 seconds', 'After 1 minute'], 0, 'grp', (x, on) => `<div class="rw press" style="min-height:52px"><span class="rt"><b>${x}</b>${x === 'Immediately' ? '<small>Default. Safest for daily use.</small>' : ''}</span>${on ? ic('check', 20, 'var(--g)', 'none', 2.6) : ''}</div>`)}${lbl('Biometrics')}${grp(rw('face', 'Face ID', 'Used to unlock', tg(1)), rw('key', 'Device passcode fallback', 'Always on', ic('lock', 16)))}<div class="s m12" style="padding:0 6px">Naughty mode asks for biometrics again on every entry, regardless of this setting.</div>`) }));

/* ---------- first run ---------- */
const stepTop = (n, back) => `<div style="padding:2px 0 4px">${prog(n, 8)}</div>${nav('', { back })}`;

S('signin', 'first', 'Welcome · Sign in', 'Clerk with Google. Calendar permissions are requested later, at calendar setup.', 'v1', () =>
  phone({ b: `<div class="body" style="padding-top:34px"><div class="fx jc" style="height:190px;align-items:center;position:relative"><div style="position:absolute;width:190px;height:190px;border-radius:50%;background:${him};left:50px;opacity:.9"></div><div style="position:absolute;width:190px;height:190px;border-radius:50%;background:${her};right:50px;mix-blend-mode:multiply;opacity:.92"></div></div>
  <div class="disp m24">Two lives.<br>One together.</div><div class="s m12" style="font-size:15px;max-width:290px">A private place for exactly two people. Where you are, what you\u2019re planning, the small moments between.</div>
  <div class="mta" style="padding-bottom:46px">${btn(ic('g', 20) + ' Continue with Google', 'sec', 'applock')}<div class="s tc m12">Private app for two. Installed directly, never in a store.</div></div></div>` }));

S('applock', 'first', 'Turn on app lock', 'Step 3. A test unlock must succeed before continuing.', 'v1', () =>
  phone({ b: stepTop(1, 'signin') + body(`<div class="h1 m16">Lock it down</div><div class="s m8" style="font-size:15px">TwoGether covers itself whenever you leave and asks for your face each time you return.</div><div class="faceglyph m24" style="align-self:center">${ic('face', 46, 'var(--ink)', 'none', 1.6)}</div><div class="mta fx col g8" style="padding-bottom:40px">${banner('info', 'info', 'We\u2019ll run a quick test unlock to make sure it works.')}${btn('Turn on Face ID lock', '', 'pair')}</div>`) }));

S('pair', 'first', 'Pair · Choose', 'Generate a code or enter your partner\u2019s. One of you generates, the other enters.', 'v1', () =>
  phone({ b: stepTop(2, 'applock') + body(`<div class="h1 m16">Connect with your person</div><div class="s m8" style="font-size:15px">TwoGether is for one couple. Pairing is single-use and can\u2019t be repeated once you\u2019re connected.</div><div class="fx col g12 m24">
  <div class="card press" ${G('pair-gen')}><div class="fx g12 ac"><span class="ri" style="width:44px;height:44px;border-radius:14px;background:var(--him-t);display:grid;place-items:center;color:var(--him)">${ic('plus', 22)}</span><div class="grow"><b>Create a code</b><div class="s">Share a 6-character code</div></div>${chev}</div></div>
  <div class="card press" ${G('pair-enter')}><div class="fx g12 ac"><span class="ri" style="width:44px;height:44px;border-radius:14px;background:var(--her-t);display:grid;place-items:center;color:var(--her)">${ic('key', 22)}</span><div class="grow"><b>I have a code</b><div class="s">Enter the one they sent</div></div>${chev}</div></div></div>`) }));

S('pair-gen', 'first', 'Pair · Your code', 'Expires in 24 h, single use. Waiting state updates live when they enter it.', 'v1', () =>
  phone({ b: stepTop(2, 'pair') + body(`<div class="h1 m16">Your code</div><div class="s m8" style="font-size:15px">Send this to your partner. It works once and expires in 24 hours.</div><div class="codebox m24">${[...'K7M2QX'].map((c) => `<b>${c}</b>`).join('')}</div><div class="fx g8 m16">${btn('Copy', 'soft sm', '', 'copy')}${btn('Share', 'soft sm', '', 'share')}</div><div class="card flat m24 fx ac g12"><span class="fr g" style="margin:0"><i></i></span><div><b>Waiting for your partner\u2026</b><div class="s">Expires in 23 h 58 min</div></div></div><div class="mta" style="padding-bottom:40px">${btn('Simulate: partner joined', 'sec', 'paired')}</div>`) }));

S('pair-enter', 'first', 'Pair · Enter code', 'Max 5 wrong attempts per hour; the field shows the count.', 'v1', () =>
  phone({ b: stepTop(2, 'pair') + body(`<div class="h1 m16">Enter their code</div><div class="s m8" style="font-size:15px">6 characters, from the person who is setting this up.</div><div class="codebox m24">${[...'K7M2'].map((c) => `<b>${c}</b>`).join('')}<b class="f"></b><b></b></div><div class="mta" style="padding-bottom:270px">${btn('Pair', '', 'paired')}</div>`, 'pad'), x: kbd() }));

S('pair-error', 'first', 'Pair · Error & lockout', 'Wrong code, then the hourly limit. Anyone already paired cannot generate a code.', 'v1', () =>
  phone({ b: stepTop(2, 'pair') + body(`<div class="h1 m16">Enter their code</div><div class="codebox m24 shake">${[...'K7M2QO'].map((c) => `<b class="e">${c}</b>`).join('')}</div><div class="s m12 tc" style="color:#C73B3B;font-weight:600">That code isn\u2019t right. 2 attempts left this hour.</div><div class="m24">${banner('bad', 'warn', 'After 5 wrong attempts you\u2019ll have to wait an hour.')}</div><div class="m8">${banner('warn', 'info', 'Codes expire after 24 hours. Ask for a new one if yours is old.')}</div>`) }));

S('paired', 'first', 'Paired', 'Success moment, then nickname and colour.', 'v1', () =>
  phone({ b: `<div class="body jc ac tc" style="gap:10px"><div class="fx" style="margin-bottom:14px">${av('him', 84)}<span style="margin-left:-18px">${av('her', 84)}</span></div><div class="disp">You\u2019re paired</div><div class="s" style="font-size:15px">Arnav + Bella. Just the two of you.</div></div><div class="body" style="flex:none;padding-bottom:46px">${btn('Continue', '', 'nick')}</div>` }));

S('nick', 'first', 'Nickname & your colour', 'Up to 20 characters, emoji allowed. Your default event colour is written to Google Calendar.', 'v1', () =>
  phone({ b: stepTop(3, 'paired') + body(`<div class="h1 m16">What do you call her?</div><div class="s m8">Used in screens, widgets and notifications.</div><div class="input f m16"><span>Bella \ud83c\udf38</span><span class="mla s mono">7/20</span></div>
  ${grp(rw('bell', 'Use real name in notifications', 'Off shows the nickname on lock screens', tg(0)))}
  <div class="lbl">Your event colour</div><div class="sw11">${GC.map((c, i) => `<i style="background:${c}" class="${i === 8 ? 'on' : ''}">${i === 8 ? ic('check', 16, '#fff', 'none', 3) : ''}</i>`).join('')}</div><div class="s m8">Blueberry. Google\u2019s 11 colours only, so it shows in Google Calendar too.</div>
  <div class="mta" style="padding-bottom:40px">${btn('Continue', '', 'perm-notif')}</div>`) }));

const permScr = (n, icon, t, d, cta, go, why, os = 'ios') => phone({ os, b: stepTop(n, 'nick') + body(`<div class="fx jc m24"><div class="faceglyph" style="border-radius:34px;width:104px;height:104px">${ic(icon, 44, 'var(--ink)', 'none', 1.6)}</div></div><div class="h1 tc m24">${t}</div><div class="s tc m8" style="font-size:15px">${d}</div><div class="card flat m24">${why}</div><div class="mta fx col g4" style="padding-bottom:40px">${btn(cta, '', go)}${btn('Not now', 'ghost')}</div>`) });
const why = (a) => a.map(([i, t]) => `<div class="fx g12 ac" style="padding:5px 0">${ic(i, 18)}<span style="font-size:14px">${t}</span></div>`).join('');

S('perm-notif', 'first', 'Permission 1 · Notifications', 'Asked first. Sensitive types use generic text on the lock screen.', 'v1', () => permScr(4, 'bell', 'Stay in the loop', 'Arrive and leave alerts, nudges and outfit checks arrive as notifications.', 'Allow notifications', 'perm-loc', why([['pin', 'Arrived \u00b7 left'], ['heart', 'Nudges'], ['shirt', 'Outfit checks']])));
S('perm-loc', 'first', 'Permission 2 · Location while using', 'Explained before the system prompt.', 'v1', () => permScr(4, 'pin', 'Share where you are', 'TwoGether shows your partner\u2019s pin and your distance to each other.', 'Allow location', 'perm-bg', why([['eye', 'Only your partner sees it'], ['clock', 'Always shows how old it is'], ['trash', 'Raw points deleted after 48 h']])));
S('perm-bg', 'first', 'Permission 3 · Always (iPhone)', 'Background location: \u201cAlways\u201d. Explains why before the iOS prompt, with a clear off switch.', 'v1', () => permScr(4, 'nav', 'Keep it fresh in the background', 'Choose \u201cAlways\u201d so your partner\u2019s view stays current when the app is closed.', 'Open settings and choose Always', 'places-setup', why([['batt', 'Balanced accuracy to save battery'], ['pin', 'Arrive and leave alerts work app-closed'], ['stop', 'Turn it off any time in Settings']])));
S('perm-and', 'first', 'Permission · Background (Samsung)', 'Android: background location plus the required ongoing notification that shows distance.', 'v1', () => permScr(4, 'pin', 'Allow all the time', 'On Samsung, choose \u201cAllow all the time\u201d. A small notification will show your distance to Arnav.', 'Continue to permission', 'battery', why([['bell', 'Ongoing notification: 3.2 km \u00b7 2 min ago'], ['batt', 'Next: two battery settings that matter']]), 'android'));

S('battery', 'first', 'Samsung battery setup', 'Her phone only. Two guided steps, checked by the app, because Samsung kills background apps.', 'v1', () =>
  phone({ os: 'android', time: '9:41', b: stepTop(5, 'perm-and') + body(`<div class="h1 m16">Keep TwoGether alive</div><div class="s m8" style="font-size:15px">Samsung stops background apps to save power. Two settings stop that.</div>
  <div class="card m16"><div class="fx g12 ac"><span class="pill-cnt" style="background:var(--g)">${ic('check', 12, '#fff', 'none', 3)}</span><div class="grow"><b>Battery: Unrestricted</b><div class="s">Settings \u203a Apps \u203a TwoGether \u203a Battery</div></div></div></div>
  <div class="card m12" style="border-color:var(--a)"><div class="fx g12 ac"><span class="pill-cnt" style="background:var(--a)">2</span><div class="grow"><b>Never sleeping apps</b><div class="s">Battery \u203a Background usage limits \u203a Never sleeping apps \u203a add TwoGether</div></div></div>${btn('Open Samsung settings', 'soft sm', '', 'sliders').replace('class="btn', 'style="margin-top:12px;width:100%" class="btn')}</div>
  <div class="m12">${banner('warn', 'warn', 'Not set yet. The app checks again when you return.')}</div>
  <div class="mta" style="padding-bottom:30px">${btn('Check again', '', 'places-setup')}</div>`) }));

S('places-setup', 'first', 'Save your places', 'Home first, then Work and Gym. Radius is at least 150 m. These drive arrive and leave alerts.', 'v1', () =>
  phone({ b: stepTop(6, 'perm-bg') + body(`<div class="h1 m16">Your places</div><div class="s m8">Your partner gets a note when you arrive or leave. Only you edit yours.</div><div class="m16">${grp(
    `<div class="rw press"><span class="ri" style="background:#DDF1E5;color:#17784a">${ic('home', 18)}</span><span class="rt"><b>Home</b><small>Ranelagh Rd \u00b7 150 m</small></span>${ic('check', 20, 'var(--g)', 'none', 2.6)}</div>`,
    rw('tag', 'Work', 'Add a place', ic('plus', 18), 'place-add'), rw('zap', 'Gym', 'Add a place', ic('plus', 18), 'place-add'))}</div>
  <div class="m12">${banner('info', 'info', 'Only places you save here trigger alerts. You can add more later.')}</div><div class="mta" style="padding-bottom:40px">${btn('Continue', '', 'milestones')}</div>`) }));

S('place-add', 'first', 'Add a place', 'Search or drop a pin; drag the ring to resize. Minimum radius 150 m.', 'v1', () =>
  phone({ b: `<div class="map">${mapv(zone(190, 330, 56, '#4A63D9', 'Gym') + youdot(190, 330), false).replace('class="map"', '')}</div><div style="position:relative;z-index:6">${nav('', { close: 'places-setup' })}<div class="input" style="background:var(--surf);margin-top:2px">${ic('search', 18)}<span class="ph-t">Search address or place</span></div></div>`, x: `<div class="sheet">${'<i class="grab"></i>'}<div class="fx ac jb"><b class="h2">Gym</b>${chips(['Home', 'Work', 'Gym', 'Other'], 2)}</div><div class="lbl" style="margin-top:12px">Radius <span class="mono" style="float:right;color:var(--ink)">180 m</span></div><div style="height:6px;background:var(--line);border-radius:3px;position:relative"><i style="position:absolute;left:0;width:24%;top:0;bottom:0;background:var(--ink);border-radius:3px"></i><i style="position:absolute;left:24%;top:-9px;width:24px;height:24px;border-radius:50%;background:#fff;box-shadow:0 1px 6px #0004;margin-left:-12px"></i></div><div class="s m8">Min 150 m. GPS drifts, so small rings miss arrivals.</div><div class="m16">${btn('Save place', '', 'places-setup')}</div></div>` }));

S('milestones', 'first', 'Milestones (optional)', 'Dates for countdowns. Saved as yearly events in Google Calendar, once connected.', 'v2', () =>
  phone({ b: stepTop(7, 'places-setup') + body(`<div class="h1 m16">Your milestones</div><div class="s m8">Optional. Add dates you want to count up from or down to.</div><div class="m16">${grp(
    rw('heart', 'The day we met', 'Add date', ic('plus', 18), '', her), rw('couple', 'First date', '14 Feb 2025', chev, '', her), rw('cake', 'Together since', '2 Mar 2025', chev, '', her))}</div>
  <div class="m12">${banner('info', 'info', 'Birthdays and anniversaries repeat every year.')}</div><div class="mta fx col g4" style="padding-bottom:40px">${btn('Continue', '', 'cal-connect')}${btn('Skip for now', 'ghost', 'cal-connect')}</div>`) }));

S('cal-connect', 'first', 'Connect Google Calendar', 'Optional, can be done later. Both of you click past Google\u2019s unverified-app warning once.', 'v2', () =>
  phone({ b: stepTop(8, 'milestones') + body(`<div class="fx jc m24"><div class="faceglyph" style="width:104px;height:104px;border-radius:34px">${ic('cal', 44, 'var(--ink)', 'none', 1.6)}</div></div><div class="h1 tc m24">Plan together</div><div class="s tc m8" style="font-size:15px">Events live in Google Calendar, on one shared calendar you both can use.</div>
  <div class="m16">${banner('warn', 'warn', 'Google will say \u201cGoogle hasn\u2019t verified this app\u201d. That\u2019s expected. Tap Advanced, then Continue.')}</div>
  <div class="mta fx col g4" style="padding-bottom:40px">${btn(ic('g', 20) + ' Connect Google Calendar', 'sec', 'cal-pick')}${btn('Later', 'ghost', 'home')}</div>`) }));
