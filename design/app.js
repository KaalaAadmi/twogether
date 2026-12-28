/* Board + clickable prototype renderer. */
const $ = (s, r = document) => r.querySelector(s);
const byId = Object.fromEntries(REG.map((s) => [s.id, s]));
let view = 'board', cur = 'lock', dark = false;

const render = (s) => {
  const h = s.fn();
  return s.wide ? h : h.replace('class="phone ', `class="phone ${dark && !/\b(ng|lk|black)\b/.test(h.slice(0, 80)) ? 'dark ' : ''}`);
};

function board() {
  const nav = GROUPS.map(([g, t]) => `<a href="#g-${g}">${t}</a>`).join('');
  $('#nav').innerHTML = nav;
  $('#app').innerHTML = GROUPS.map(([g, t, d]) => {
    const list = REG.filter((s) => s.g === g);
    return `<section class="blk" id="g-${g}"><h2>${t} <span class="s mono" style="font-size:14px;color:#7B7078">${list.length}</span></h2><p>${d}</p><div class="grid">${list.map((s) =>
      `<figure id="s-${s.id}" class="${s.wide ? 'wide' : ''}">${render(s)}<figcaption><b>${s.title}</b>${s.ver ? `<span class="vr ${s.ver}">${s.ver}</span>` : ''}<p>${s.note}</p>${s.wide ? '' : `<button class="s press" style="text-decoration:underline;margin-top:4px" data-open="${s.id}">Open in prototype</button>`}</figcaption></figure>`).join('')}</div></section>`;
  }).join('');
}

function proto(id) {
  cur = byId[id] ? id : 'lock';
  const s = byId[cur];
  const idx = GROUPS.map(([g, t]) => `<h3>${t}</h3>${REG.filter((x) => x.g === g && !x.wide).map((x) => `<button data-open="${x.id}"${x.id === cur ? ' style="font-weight:700"' : ''}>${x.title}</button>`).join('')}`).join('');
  $('#nav').innerHTML = '';
  $('#app').innerHTML = `<div class="proto"><div class="idx">${idx}</div><div>${s.wide ? '<p class="s">Design-system sheets are board-only.</p>' : render(s)}<p class="s tc m16"><b>${s.title}</b><br>${s.note}</p></div><ul class="hint"><li>Click tabs, rows, buttons and back links to move through the app.</li><li>Toggles, segments and chips respond.</li><li>On Home, long-press the TwoGether logo to try the naughty gate.</li><li>Sheets and states are separate screens: use the index.</li></ul></div>`;
  history.replaceState(null, '', '#p/' + cur);
}

function setView(v) {
  view = v;
  document.querySelectorAll('.mode button').forEach((b) => b.classList.toggle('on', b.dataset.v === v || b.dataset.v === (dark ? 'dark' : 'light') && b.dataset.t));
  v === 'board' ? board() : proto(cur);
}

document.addEventListener('click', (e) => {
  const t = e.target;
  const m = t.closest('[data-v]');
  if (m && !m.dataset.t) return setView(m.dataset.v);
  if (m && m.dataset.t) { dark = m.dataset.v === 'dark'; document.querySelectorAll('[data-t]').forEach((b) => b.classList.toggle('on', b === m)); return setView(view); }
  const o = t.closest('[data-open]');
  if (o) { view = 'proto'; document.querySelectorAll('[data-v]:not([data-t])').forEach((b) => b.classList.toggle('on', b.dataset.v === 'proto')); return proto(o.dataset.open); }
  const tgl = t.closest('[data-tg]');
  if (tgl) return tgl.classList.toggle('on');
  const sl = t.closest('[data-sel] > *');
  if (sl) { [...sl.parentElement.children].forEach((c) => c.classList.toggle('on', c === sl)); return; }
  const go = t.closest('[data-go]');
  if (go) {
    const id = go.dataset.go;
    if (!byId[id]) return;
    if (view === 'proto') return proto(id);
    const f = document.getElementById('s-' + id);
    f?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
});

let hold;
document.addEventListener('pointerdown', (e) => {
  const h = e.target.closest('[data-hold]');
  if (h && view === 'proto') hold = setTimeout(() => proto(h.dataset.hold), 650);
});
['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => document.addEventListener(ev, () => clearTimeout(hold)));

const h = location.hash.match(/^#p\/(.+)/);
if (h && byId[h[1]]) { cur = h[1]; view = 'proto'; document.querySelectorAll('[data-v]:not([data-t])').forEach((b) => b.classList.toggle('on', b.dataset.v === 'proto')); proto(cur); } else board();
