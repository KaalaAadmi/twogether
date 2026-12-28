/* Design-system board sheets (wide). */
const sw = (c, n, v) => `<div><i style="background:${c}"></i><b>${n}</b>${v}</div>`;

S('ds-color', 'ds', 'Colour & type', 'Warm paper neutrals, two person colours, one honest freshness scale. Dark mode and Naughty mode are separate theme sets over the same tokens.', '', () => `<div class="ds">
<div class="cols"><div><h3>Person colours</h3><div class="sw">${sw(him, 'Him', '#4A63D9')}${sw(her, 'Her', '#E2546B')}${sw('#E7EBFC', 'Him tint', '#E7EBFC')}${sw('#FBE4E8', 'Her tint', '#FBE4E8')}</div></div>
<div><h3>Freshness (location age)</h3><div class="sw">${sw('#2FA866', 'Green', '< 15 min')}${sw('#E3A21A', 'Amber', '< 1 hour')}${sw('#A39BA0', 'Grey', 'older')}${sw('#C73B3B', 'Alert', 'errors')}</div></div></div>
<div class="cols"><div><h3>Surfaces: light</h3><div class="sw">${sw('#FAF6F1', 'Paper', 'bg')}${sw('#FFFFFF', 'Card', 'surf')}${sw('#F3ECE5', 'Soft', 'soft')}${sw('#EBE3DC', 'Line', 'line')}${sw('#221D24', 'Ink', 'text')}${sw('#7B7078', 'Muted', 'secondary')}</div></div>
<div><h3>Surfaces: dark</h3><div class="sw">${sw('#170E19', 'Plum', 'bg')}${sw('#241629', 'Card', 'surf')}${sw('#2D1B32', 'Soft', 'soft')}${sw('#38243D', 'Line', 'line')}${sw('#F7EBF2', 'Ink', 'text')}${sw('#E0558F', 'Accent', 'cta')}</div></div>
<div><h3>Naughty mode</h3><div class="sw">${sw('#120810', 'Night', 'bg')}${sw('#201019', 'Card', 'surf')}${sw('#FF4F93', 'Hot pink', 'accent')}${sw('#A32C66', 'Deep', 'graph 4+')}</div></div></div>
<div class="cols"><div><h3>Met graph (green)</h3><div class="sw">${[['#EAF0EA', '0'], ['#CDE8D6', '1'], ['#93D0A9', '2'], ['#52B27C', '3'], ['#1F8A54', '4+']].map(([c, n]) => sw(c, 'Shade ' + n, c)).join('')}</div></div>
<div><h3>Pink graph (naughty)</h3><div class="sw">${[['#F4E8EE', '0'], ['#F4C6DA', '1'], ['#EC93B8', '2'], ['#D4558C', '3'], ['#A32C66', '4+']].map(([c, n]) => sw(c, 'Shade ' + n, c)).join('')}</div></div></div>
<div><h3>Google event colours (fixed, 11)</h3><div class="sw">${GC.map((c, i) => `<div style="width:84px"><i style="background:${c};height:40px"></i><b>${GN[i]}</b>${c}</div>`).join('')}</div></div>
<div><h3>Type</h3><div style="display:grid;gap:10px">
<div class="disp">Display 32 serif: Two lives. One together.</div><div class="h1">Title 28 serif: Home</div><div class="h2">Heading 17 semibold</div><div>Body 15: Bella is 3.2 km away</div><div class="s">Secondary 13: updated 6 min ago</div><div class="cap">CAPTION 11 · SPACED CAPS</div><div class="num">3.2 km</div></div></div></div>`, { wide: 1 });

S('ds-comp', 'ds', 'Components', 'Every control used in the app. 52 px primary buttons, 44 px minimum targets, 22 px card radius, press state scale .97.', '', () => `<div class="ds"><div class="phone" style="width:100%;height:auto;border-radius:24px;box-shadow:none;background:#FAF6F1;padding:24px;display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:30px">
<div class="fx col g12"><h3 class="cap">Buttons</h3>${btn('Primary')}${btn('Secondary', 'sec')}${btn('Soft', 'soft')}${btn('Send nudge', 'rose', '', 'heart')}${btn('Delete', 'danger')}${btn('Quiet action', 'ghost')}<div class="fx g8">${btn('Small', 'sm')}${btn('Small soft', 'sm soft')}<span class="iconbtn">${ic('plus')}</span></div></div>
<div class="fx col g12"><h3 class="cap">Inputs & selection</h3><div class="input f"><span>Bella</span></div><div class="input"><span class="ph-t">Nickname (20 max)</span></div><div class="input err"><span>ABC12</span></div>${seg(['Dates only', 'Dates + flow'], 0)}${chips(['All', 'Outfit', 'Food', 'General'], 0)}<div class="fx ac jb"><b>Toggle</b>${tg(1)}${tg(0)}</div><div class="fx g8">${badge('v2')}${priv}${fr('g', '2 min ago')}${fr('a', '41 min ago')}${fr('n', '3 h ago')}</div></div>
<div class="fx col g12"><h3 class="cap">Rows, banners, avatars</h3>${grp(rw('bell', 'Notifications', 'Per type', chev), rw('lock', 'App lock', 'Immediately', 'On ' + chev))}${banner('warn', 'warn', 'Updates look stale')}${banner('info', 'info', 'Syncing 3 changes')}${banner('ok', 'check', 'Paired')}<div class="fx g8 ac">${av('him', 44)}${av('her', 44)}${ring(.64, 52, 'var(--her)')}<span class="chip">${ic('pin', 15)}Home</span></div></div>
<div class="fx col g12"><h3 class="cap">Tab bar & freshness pin</h3><div style="position:relative;height:98px;border-radius:18px;overflow:hidden;background:var(--soft)"><div class="tabbar">${TABS.map(([id, t, i], k) => `<button class="${k === 0 ? 'on' : ''}"><span class="p">${ic(i, 22)}</span>${t}</button>`).join('')}</div></div><div style="position:relative;height:120px;background:var(--mapbg);border-radius:18px">${pinw(70, 80, 'her', '#2FA866', '2 min', 'B')}${pinw(180, 80, 'her', '#E3A21A', '41 min', 'B', false)}${pinw(290, 80, 'her', '#A39BA0', '3 h', 'B', false)}</div></div>
</div></div>`, { wide: 1 });

S('ds-rules', 'ds', 'Principles & motion', 'The rules the PRD implies, turned into UI decisions.', '', () => `<div class="ds"><div class="cols">
<div><h3>Design rules</h3><div style="display:grid;gap:9px;font-size:14px">
<div><b>Honest freshness.</b> Every location, distance and status carries its age, and the dot colour comes from the same 15 min / 1 h thresholds everywhere.</div>
<div><b>Two colours, never mixed up.</b> Blue is Arnav, rose is her, on pins, avatars, event defaults and reactions.</div>
<div><b>Private by default.</b> Cover on inactive, lock on background, naughty mode drops to Normal on any exit. Private items always wear a purple eye badge.</div>
<div><b>Dark is separate.</b> Normal dark is plum. Naughty is near-black pink so you always know where you are.</div>
<div><b>No chat, no streaks.</b> Flat comments and reactions only; no counters that nag.</div></div></div>
<div><h3>Motion</h3><div style="display:grid;gap:9px;font-size:14px">
<div><b>Press:</b> scale .97, 140 ms, ease-out. Transform and opacity only.</div>
<div><b>Sheets:</b> rise 350 ms with cubic-bezier(.2,.8,.2,1); scrim fades.</div>
<div><b>Fresh pin:</b> one slow 2.2 s pulse ring, only on green.</div>
<div><b>Nudge:</b> button flips to green &ldquo;Sent&rdquo; for 2 s, plus haptic. Android uses the custom vibration pattern.</div>
<div><b>Lock:</b> Face ID glyph ring breathes; wrong attempt shakes 500 ms.</div>
<div><b>Reduced motion:</b> all animation off, state changes become instant.</div></div></div>
<div><h3>Accessibility & platform</h3><div style="display:grid;gap:9px;font-size:14px">
<div>44 px minimum targets; 4.5:1 text contrast; freshness never colour-only (always text).</div>
<div>iOS: SF, large titles, bottom sheets. Android: Roboto, punch-hole status bar, ongoing notification for the location service.</div>
<div>Android windows flagged secure, so screenshots and recents are blank.</div></div></div>
</div>
<div><h3>Navigation map</h3><div class="tree">Lock gate (every open / return)
 └ First run (once): Sign in → App lock → Pair → Nickname &amp; colour → Permissions → [Samsung battery] → Places → [Milestones] → [Calendar]
 └ Tabs
     ├ Home      → Settings (avatar) → Lock · Nicknames · Notifications · Places · Battery · Calendar · Unpair
     │            → Partner detail · Met graph · Tip · Naughty gate (long-press logo)
     ├ Map       → Partner sheet · Update · Share live → Live active
     ├ Moments   → Camera → Outfit / Food / General → Detail · Food month grid
     ├ Lists     → Note editor · List · Wishlist · Goals
     ├ Calendar  → Agenda / Month · Event · Picker · Milestones
     └ From Home → Memories · Challenges · Quizzes · Stories · Period sharing
Naughty (inside gate): Pink graph · Spicy notes · Challenges · Positions + Matches · Spicy tips</div></div></div>`, { wide: 1 });
