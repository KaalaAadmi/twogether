/* TwoGether UI kit: icons, components, registry. Plain JS, no build. */
const REG = [];
const GROUPS = [
  ['ds', 'Design system', 'Tokens, components and rules every screen is built from.'],
  ['lock', 'Lock & privacy', 'Every open and every return passes the biometric gate. Leaving the app always covers it.'],
  ['first', 'First run', 'Sign in, lock, pair, permissions, Samsung battery setup, places, optional milestones and calendar.'],
  ['home', 'Home & settings', 'Partner card with honest freshness, nudge, met graph, countdown, tip and latest moment.'],
  ['map', 'Map & places', 'Partner pin with age colour, saved places, refresh, live sharing and the met graph.'],
  ['live', 'Widgets & live surfaces', 'Lock-screen distance, ongoing notification, Live Activity, Now Bar, photo widgets and notifications.'],
  ['mom', 'Moments', 'Outfit, Food and General posts with flat comments and reactions. No chat, no threads.'],
  ['lists', 'Lists & notes', 'Keep-style grid of notes, lists, wishlist and goals. Works offline.'],
  ['cal', 'Calendar', 'Agenda and month views of the shared Google calendar, with Google\u2019s 11 colours.'],
  ['fun', 'Memories, fun & wellbeing', 'Memories, PG challenges, quizzes, bedtime stories and period sharing.'],
  ['ng', 'Naughty mode', 'A second gate inside the locked app. Dark, separate, and it never reopens by itself.'],
];

/* ---------- icons (24px grid, stroke) ---------- */
const I = {
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  img: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-9 9"/>',
  list: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="m8 12 3 3 5-6"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="3"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  unlock: '<rect x="4.5" y="10.5" width="15" height="10" rx="3"/><path d="M8 10.5V8a4 4 0 0 1 7.5-2"/>',
  face: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M9 10v1.5M15 10v1.5M12 10v3.5h-1M9 16.5c1.8 1.2 4.2 1.2 6 0"/>',
  finger: '<path d="M12 11v4c0 2-.5 4-1.5 6M8 14v1c0 2-.5 4-1.5 5.5M16 12v3c0 1.5.3 3 1 4.5M5 10a7 7 0 0 1 13.5-2.5M8.5 7A5 5 0 0 1 17 10M12 7.5a2.6 2.6 0 0 1 2.6 2.7"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4 4-6 8-6s7.2 2 8 6"/>',
  users: '<circle cx="9" cy="8" r="3.6"/><path d="M2.5 20c.6-3.4 3.3-5 6.5-5s5.900 1.600 6.500 5M16 4.600a3.600 3.600 0 0 1 0 6.800M18 15.400c1.900.700 3.100 2.200 3.500 4.600"/>',
  heart: '<path d="M12 20s-8-4.600-8-10.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8 2.500C20 15.400 12 20 12 20z"/>',
  send: '<path d="M21 3 10 14M21 3l-7 18-4-7-7-4z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  chevl: '<path d="m15 6-6 6 6 6"/>',
  chevd: '<path d="m6 9 6 6 6-6"/>',
  chevu: '<path d="m6 15 6-6 6 6"/>',
  search: '<circle cx="11" cy="11" r="6.500"/><path d="m20 20-4.200-4.200"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  batt: '<rect x="2" y="7" width="18" height="10" rx="3"/><path d="M22 10.500v3"/><rect x="4.500" y="9.500" width="11" height="5" rx="1" fill="currentColor" stroke="none"/>',
  nav: '<path d="m3 11 18-8-8 18-2-8z"/>',
  pin: '<path d="M12 21s7-5.800 7-11a7 7 0 0 0-14 0c0 5.200 7 11 7 11z"/><circle cx="12" cy="10" r="2.500"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7"/>',
  cam: '<path d="M4 8h3l1.500-2.500h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.600"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  play: '<path d="M7 4.500v15l12-7.500z" fill="currentColor"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="3.200"/>',
  pen: '<path d="m4 20 1-4L16 5l3 3L8 19z"/><path d="m14 7 3 3"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12M12 8c-1-4-6-4-5-1 .5 1.500 3 1 5 1zM12 8c1-4 6-4 5-1-.5 1.500-3 1-5 1z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.200" fill="currentColor"/>',
  spark: '<path d="M12 3l1.800 5.200L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800zM19 16l.8 2.200L22 19l-2.200.8L19 22l-.8-2.200L16 19l2.200-.8z"/>',
  flame: '<path d="M12 21c-4 0-6.500-2.600-6.500-6 0-3 2-4.500 3-7 1 1 1.500 2 1.500 3 1.500-1.500 2-4 1.500-7 4 2 6.500 6 6.500 10.500 0 3.500-2.500 6.500-6 6.500z"/>',
  eyeoff: '<path d="M3 3l18 18M10.600 6.100A9 9 0 0 1 12 6c5 0 8.500 4 9.500 6a14 14 0 0 1-3 3.700M6.500 7.500C4.500 9 3.200 11 2.500 12c1 2 4.500 6 9.500 6 1.300 0 2.500-.3 3.600-.8M9.900 9.900a3 3 0 0 0 4.200 4.200"/>',
  eye: '<path d="M2.500 12C3.500 10 7 6 12 6s8.500 4 9.500 6c-1 2-4.500 6-9.500 6s-8.500-4-9.500-6z"/><circle cx="12" cy="12" r="3"/>',
  shield: '<path d="M12 3 5 6v6c0 4.500 3 7.500 7 9 4-1.500 7-4.500 7-9V6z"/><path d="m9 12 2 2 4-4"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
  moon: '<path d="M20 14.500A8 8 0 0 1 9.500 4 8 8 0 1 0 20 14.500z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M5 5l1.800 1.800M17.200 17.200 19 19M5 19l1.800-1.800M17.200 6.800 19 5"/>',
  drop: '<path d="M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M8 7h7"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="17.500" cy="16" r="2.500"/>',
  share: '<path d="M12 15V3M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.500-5.800M20 4v5h-5"/>',
  zap: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8.500 14c1 1.500 2 2 3.500 2s2.500-.5 3.500-2M9 9.500v.5M15 9.500v.5"/>',
  msg: '<path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-5 4V6a1 1 0 0 1 1-1z"/>',
  more: '<circle cx="5" cy="12" r="1.600" fill="currentColor"/><circle cx="12" cy="12" r="1.600" fill="currentColor"/><circle cx="19" cy="12" r="1.600" fill="currentColor"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
  cloud: '<path d="M7 18a4.500 4.500 0 0 1-.5-9A6 6 0 0 1 18 9.500a4 4 0 0 1-.5 8.500z"/>',
  food: '<path d="M7 3v8a2 2 0 0 0 2 2v8M7 3v6M11 3v6M11 9a2 2 0 0 1-2 2M17 21V3c-2.500 1.500-3 5-3 8h3"/>',
  shirt: '<path d="M8 3 3 6l2 5 3-1v11h8V10l3 1 2-5-5-3c-.5 1.500-2 2.500-4 2.500S8.500 4.500 8 3z"/>',
  star: '<path d="m12 3 2.700 5.600 6.100.8-4.500 4.200 1.100 6-5.400-3-5.400 3 1.100-6L3.200 9.400l6.100-.8z"/>',
  up: '<path d="M7 11v9H4v-9zM7 11l4-8c2 0 3 1.500 2.500 3.500L13 9h6a2 2 0 0 1 2 2.300l-1.200 7A2 2 0 0 1 17.800 20H7"/>',
  down: '<path d="M17 13V4h3v9zM17 13l-4 8c-2 0-3-1.500-2.500-3.500L11 15H5a2 2 0 0 1-2-2.300l1.200-7A2 2 0 0 1 6.200 4H17"/>',
  cake: '<path d="M4 21h16v-7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2zM4 17c2 1.500 3.500 1.500 5 0s3-1.500 5 0 3.500 1.500 6 0M12 12V8M12 8c-1-1-1-2 0-3 1 1 1 2 0 3z"/>',
  flag: '<path d="M5 21V4M5 4h12l-2 4 2 4H5"/>',
  wifioff: '<path d="M3 3l18 18M8.500 16.500a5 5 0 0 1 7 0M2 9c1.800-1.600 3.800-2.700 6-3.300M22 9a15 15 0 0 0-8-3.800M5.500 12.500a10 10 0 0 1 3.200-2M18.500 12.500c-.8-.8-1.700-1.400-2.700-1.900M12 20h.01"/>',
  wifi: '<path d="M2 9a15 15 0 0 1 20 0M5.500 12.500a10 10 0 0 1 13 0M9 16a5 5 0 0 1 6 0M12 20h.01"/>',
  signal: '<path d="M5 20v-3M10 20v-7M15 20V9M20 20V4" stroke-width="3"/>',
  key: '<circle cx="8" cy="15" r="4.500"/><path d="m11.500 12 9-9M16 7l3 3"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
  warn: '<path d="M12 3 2 20h20z"/><path d="M12 10v5M12 17.500v.01"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 8l-4 4 4 4M6 12h10"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  flower: '<circle cx="12" cy="12" r="2.500"/><path d="M12 9.500C10 7 10 4 12 3c2 1 2 4 0 6.500zM14.500 12C17 10 20 10 21 12c-1 2-4 2-6.500 0zM12 14.500c2 2.500 2 5.500 0 6.500-2-1-2-4 0-6.500zM9.500 12C7 14 4 14 3 12c1-2 4-2 6.500 0z"/>',
  hand: '<path d="M8 12V5.500a1.500 1.500 0 0 1 3 0V11M11 11V4a1.500 1.500 0 0 1 3 0v7M14 11V5.500a1.500 1.500 0 0 1 3 0V13M17 9.500a1.500 1.500 0 0 1 3 0V15c0 4-3 6-6.500 6S8 19 6 16l-2-3a1.500 1.500 0 0 1 2.400-1.800L8 13"/>',
  stack: '<rect x="4" y="6" width="16" height="13" rx="3"/><path d="M7 3h10"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="9" cy="9" r="1.200" fill="currentColor"/><circle cx="15" cy="15" r="1.200" fill="currentColor"/><circle cx="12" cy="12" r="1.200" fill="currentColor"/>',
  quest: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.600 2.600 0 1 1 3.700 2.400c-.8.400-1.200 1-1.200 1.800M12 17v.01"/>',
  bed: '<path d="M3 18V6M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="1.800"/>',
  brush: '<path d="M18 3 9 12l3 3 9-9zM9 12c-3 0-4 2.500-4.500 4.500S3 20 3 20c4 1 7 .5 8-2 .8-2 .5-4-2-6z"/>',
  text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.500" cy="8.500" r="1.200" fill="currentColor"/>',
  pinned: '<path d="M9 3h6l-1 6 3 3v2H7v-2l3-3zM12 14v7"/>',
  drag: '<path d="M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01" stroke-width="3"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  couple: '<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="3" fill="currentColor"/>',
  repeat: '<path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/>',
  swap: '<path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
  rec: '<circle cx="12" cy="12" r="6" fill="currentColor"/>',
  android: '<path d="M6 18V9h12v9a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1zM8 5l1.500 2.500M16 5l-1.500 2.500M6 9a6 6 0 0 1 12 0"/>',
  apple: '<path d="M12 7c-1-2 .5-4 2.500-4 0 2-1 3.500-2.500 4zM12 7c-2-1.500-6 0-6 5 0 4 3 8 5 8 .8 0 1-.5 1-.5s.2.5 1 .5c2 0 5-4 5-8 0-4-3.500-6-6-5z"/>',
  g: '<path d="M21 12.200c0-.7-.1-1.300-.2-1.900H12v3.600h5a4.300 4.300 0 0 1-1.900 2.800v2.300h3A9 9 0 0 0 21 12.200z" fill="#4285F4" stroke="none"/><path d="M12 21c2.500 0 4.600-.8 6.100-2.300l-3-2.300c-.8.600-1.900.9-3.100.9a5.400 5.400 0 0 1-5.100-3.700H3.800v2.400A9 9 0 0 0 12 21z" fill="#34A853" stroke="none"/><path d="M6.900 13.600a5.400 5.400 0 0 1 0-3.200V8H3.800a9 9 0 0 0 0 8z" fill="#FBBC05" stroke="none"/><path d="M12 6.800c1.400 0 2.600.5 3.600 1.400l2.700-2.700A9 9 0 0 0 3.800 8l3.100 2.400A5.400 5.400 0 0 1 12 6.800z" fill="#EA4335" stroke="none"/>',
};
const ic = (n, s = 22, c = 'currentColor', f = 'none', w = 1.9) =>
  `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="${f}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${I[n] ?? ''}</svg>`;

/* ---------- registry + helpers ---------- */
const S = (id, g, title, note, ver, fn, o = {}) => REG.push({ id, g, title, note, ver, fn, ...o });
const G = (id) => `data-go="${id}"`;
const him = '#4A63D9', her = '#E2546B';
const GC = ['#7986cb', '#33b679', '#8e24aa', '#e67c73', '#f6bf26', '#f4511e', '#039be5', '#616161', '#3f51b5', '#0b8043', '#d50000'];
const GN = ['Lavender', 'Sage', 'Grape', 'Flamingo', 'Banana', 'Tangerine', 'Peacock', 'Graphite', 'Blueberry', 'Basil', 'Tomato'];

const av = (w, s = 40, t) => `<div class="av ${w}" style="--s:${s}px">${t || (w === 'her' ? 'B' : 'A')}</div>`;
const fr = (k, t) => `<span class="fr ${k}"><i></i>${t}</span>`;
const tg = (on) => `<span class="tg${on ? ' on' : ''}" data-tg><i></i></span>`;
const rw = (i, t, sub, r, go, col) =>
  `<div class="rw press" ${go ? G(go) : ''}>${i ? `<span class="ri"${col ? ` style="background:${col}22;color:${col}"` : ''}>${ic(i, 18)}</span>` : ''}<span class="rt"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span>${r != null ? `<span class="rr">${r}</span>` : ''}</div>`;
const chev = ic('chev', 17);
const grp = (...r) => `<div class="grp">${r.join('')}</div>`;
const lbl = (t) => `<div class="lbl">${t}</div>`;
const btn = (t, cls = '', go = '', icn) => `<button class="btn ${cls}" ${go ? G(go) : ''}>${icn ? ic(icn, 19) : ''}${t}</button>`;
const sel = (a, i, cls = 'fx g8 wr', fn) => `<div class="${cls}" data-sel>${a.map((x, k) => fn(x, k === i)).join('')}</div>`;
const seg = (a, i) => sel(a, i, 'seg', (x, on) => `<b${on ? ' class="on"' : ''}>${x}</b>`);
const chips = (a, i) => sel(a, i, 'fx g8 wr', (x, on) => `<span class="chip${on ? ' on' : ''}">${x}</span>`);
const badge = (t, c = '') => `<span class="badge ${c}">${t}</span>`;
const priv = badge(ic('eyeoff', 11) + ' Private', 'priv');
const vr = (v) => `<span class="vr ${v}">${v}</span>`;
const ph = (c, h, inner = '') => `<div class="ph" style="--c:${c};height:${h}px">${inner}</div>`;
const ring = (p, s = 56, c = 'var(--g)', t = '') => {
  const r = (s - 8) / 2, k = 2 * Math.PI * r;
  return `<div class="ring" style="width:${s}px;height:${s}px"><svg width="${s}" height="${s}"><circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" stroke="var(--line)" stroke-width="6"/><circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${k * p} ${k}"/></svg><span>${t || Math.round(p * 100) + '%'}</span></div>`;
};
const prog = (n, t) => `<div class="fx g4" style="padding:6px 0 0">${Array.from({ length: t }, (_, i) => `<i style="flex:1;height:4px;border-radius:2px;background:${i < n ? 'var(--ink)' : 'var(--line)'}"></i>`).join('')}</div>`;
const logoMark = (s = 28) => `<svg width="${s * 1.6}" height="${s}" viewBox="0 0 32 20"><circle cx="11" cy="10" r="9" fill="${him}"/><circle cx="21" cy="10" r="9" fill="${her}"/></svg>`;
const logo = (extra = '') => `<div class="logo" ${extra}>${logoMark(18)}TwoGether</div>`;

function heat(weeks = 26, seed = 3, pre = 'hg') {
  let x = seed, c = '';
  for (let i = 0; i < weeks * 7; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    let r = x / 0x7fffffff;
    if (i % 7 > 4) r += 0.22;
    c += `<i class="${pre}${r < 0.55 ? 0 : r < 0.74 ? 1 : r < 0.87 ? 2 : r < 0.95 ? 3 : 4}"></i>`;
  }
  return `<div class="hm" style="--w:${weeks}">${c}</div>`;
}
const legend = (pre = 'hg') => `<div class="lg">Less ${[0, 1, 2, 3, 4].map((n) => `<i class="${pre}${n}"></i>`).join('')} More</div>`;

/* ---------- chrome ---------- */
const sbar = (t) => `<div class="sb"><span>${t}</span><span>${ic('signal', 15)}${ic('wifi', 16)}${ic('batt', 24)}</span></div>`;
const TABS = [['home', 'Home', 'home'], ['map', 'Map', 'map'], ['moments', 'Moments', 'img'], ['lists', 'Lists', 'list'], ['calendar', 'Calendar', 'cal']];
const tabbar = (a) => `<div class="tabbar">${TABS.map(([id, t, i]) => `<button class="${id === a ? 'on' : ''}" ${G(id === 'calendar' ? 'cal-agenda' : id)}><span class="p">${ic(i, 22, 'currentColor', 'none', id === a ? 2.3 : 1.9)}</span>${t}</button>`).join('')}</div>`;
const nav = (title, { back, right = '', close } = {}) =>
  `<div class="nav"><div class="sd">${back ? `<button class="lnk press" ${G(back)}>${ic('chevl', 24, 'var(--him)', 'none', 2.4)}<span style="font-size:16px;margin-left:-2px">Back</span></button>` : ''}${close ? `<button class="iconbtn press" ${G(close)} style="width:36px;height:36px">${ic('x', 18)}</button>` : ''}</div><div class="t">${title}</div><div class="sd r">${right}</div></div>`;
const big = (title, right = '') => `<div class="bighd"><div class="h1">${title}</div><div class="fx g8 ac">${right}</div></div>`;
const body = (html, cls = '') => `<div class="body ${cls}">${html}</div>`;
const sheet = (html, close = '') => `<div class="scrim" ${close ? G(close) : ''}></div><div class="sheet"><i class="grab"></i>${html}</div>`;
const toast = (t, i = 'check') => `<div class="toast">${ic(i, 18, '#7FE3A8')}${t}</div>`;
const banner = (k, i, t) => `<div class="banner ${k}">${ic(i, 18)}<span>${t}</span></div>`;

function phone({ b, tab, theme = '', os = 'ios', time = '9:41', x = '', h } = {}) {
  return `<div class="phone ${theme} ${os}"${h ? ` style="height:${h}px"` : ''}>${sbar(time)}<div class="scr${tab ? ' has-tab' : ''}">${b}</div>${tab ? tabbar(tab) : ''}${x}<div class="hi"></div></div>`;
}

/* ---------- map ---------- */
function mapv(inner = '', labels = true) {
  const road = (d, w = 9) => `<path d="${d}" fill="none" stroke="var(--mapr)" stroke-width="${w}" stroke-linecap="round"/>`;
  return `<div class="map"><svg viewBox="0 0 375 790" preserveAspectRatio="xMidYMid slice"><rect width="375" height="790" style="fill:var(--mapbg)"/>
  <path d="M-20 600 C60 560 130 650 230 600 S360 540 400 570 L400 640 C350 620 270 690 220 660 S70 620 -20 665z" style="fill:var(--mapw)"/>
  <rect x="24" y="110" width="120" height="86" rx="26" style="fill:var(--mapg)"/><rect x="250" y="380" width="150" height="110" rx="34" style="fill:var(--mapg)"/><rect x="-20" y="430" width="110" height="80" rx="30" style="fill:var(--mapg)"/>
  ${road('M-10 250 C100 230 200 270 390 220', 11)}${road('M60 -10 C80 200 40 400 90 800', 11)}${road('M300 -10 C280 160 330 300 280 800', 11)}
  ${road('M-10 380 L390 350')}${road('M-10 520 C120 500 250 540 390 480')}${road('M150 -10 L170 800', 7)}${road('M-10 120 L390 90', 7)}${road('M-10 700 L390 730', 7)}${road('M200 250 L200 330 L130 345', 5)}${road('M230 440 L330 460', 5)}${road('M30 300 L130 320', 5)}
  ${labels ? '<g style="font:600 10px -apple-system,sans-serif;fill:#8f8590;letter-spacing:.08em"><text x="96" y="168">GRAND CANAL</text><text x="270" y="445">DUNDRUM</text><text x="14" y="476">RATHMINES</text><text x="160" y="318">RANELAGH</text></g>' : ''}
  ${inner}</svg></div>`;
}
const pinw = (x, y, who, c, age, t = '', pulse = true) =>
  `<div class="pinw" style="left:${x}px;top:${y}px">${pulse ? `<i class="pulse" style="--c:${c}"></i>` : ''}${av(who, 46, t)}<i class="tail"></i><span class="age"><i style="background:${c}"></i>${age}</span></div>`;
const youdot = (x, y) => `<div class="me" style="left:${x}px;top:${y}px"></div>`;
const zone = (x, y, r, c, name) => `<div class="zone" style="left:${x}px;top:${y}px;width:${r * 2}px;height:${r * 2}px;--c:${c}"><span>${name}</span></div>`;

/* ---------- shared pieces used across files ---------- */
const kbd = () => `<div class="kb">${['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].map((r) => `<div>${[...r].map((c) => `<b>${c}</b>`).join('')}</div>`).join('')}<div><b style="max-width:70px;font-size:14px">123</b><b style="flex:5;max-width:none"></b><b style="max-width:80px;font-size:14px">return</b></div></div>`;
const numpad = () => `<div class="kb" style="height:250px">${[['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['', '0', '\u232b']].map((r) => `<div>${r.map((c) => `<b style="max-width:110px">${c}</b>`).join('')}</div>`).join('')}</div>`;
const evrow = (t, sub, c, time) => `<div class="ev press" ${G('ev-detail')}><div class="bar" style="--c:${c}"></div><div class="grow"><b style="font-weight:650">${t}</b><div class="s">${sub}</div></div><div class="s" style="text-align:right">${time}</div></div>`;
