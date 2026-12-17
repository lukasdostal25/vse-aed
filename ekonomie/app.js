/* Čtečka učebnice CORE Econ The Economy 2.0: Microeconomics.
   Text 1:1 z učebnice (EN), volitelný český překlad (šifrovaný, jen pro osobní použití),
   doplňky na konci kapitol, vyhledávání, pamatování pozice, offline. */
(() => {
'use strict';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const store = {
  get(k, d) { try { const v = localStorage.getItem('econ:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('econ:' + k, JSON.stringify(v)); } catch (e) {} },
};
const pad = n => String(n).padStart(2, '0');
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pl = (n, a, b, c) => `${n} ${n === 1 ? a : n >= 2 && n <= 4 ? b : c}`;
const BAR = () => $('.bar').getBoundingClientRect().height;

const state = {
  toc: null,
  secIndex: {},           // id -> {unit, i}
  en: {},                 // unit -> {id: section}
  cs: {},                 // unit -> {id: [segments]} (decrypted)
  extra: {},              // unit -> {html}
  lang: store.get('lang', 'en'),
  key: null,
  cur: null,              // {type:'sec'|'extra'|'home', id, unit}
  seen: store.get('seen', {}),
};

/* ---------------- data ---------------- */
async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return r.json();
}
async function loadToc() {
  state.toc = await getJSON('data/toc.json');
  state.toc.forEach(u => u.sections.forEach((s, i) => { state.secIndex[s.id] = { unit: u.unit, i }; }));
}
async function loadUnit(u) {
  if (!state.en[u]) {
    const d = await getJSON(`data/en/u${pad(u)}.json`);
    const m = {}; d.sections.forEach(s => { m[s.id] = s; });
    state.en[u] = m;
  }
  return state.en[u];
}
async function loadExtra(u) {
  if (state.extra[u] === undefined) {
    try { state.extra[u] = await getJSON(`data/extra/u${pad(u)}.json`); } catch (e) { state.extra[u] = null; }
  }
  return state.extra[u];
}
const hasExtra = u => !!(state.toc.find(x => x.unit === u) || {}).extra;

/* ---------------- Czech translation (encrypted) ---------------- */
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
let csMeta = null;
async function csInfo() {
  if (!csMeta) { try { csMeta = await getJSON('data/cs/meta.json'); } catch (e) { csMeta = { units: [] }; } }
  return csMeta;
}
async function deriveKey(pw) {
  const meta = await csInfo();
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(meta.salt), iterations: meta.iter, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, true, ['decrypt']);
}
async function decrypt(key, obj) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(obj.iv) }, key, b64(obj.ct));
  return new TextDecoder().decode(pt);
}
async function unlock(pw) {
  const meta = await csInfo();
  const key = await deriveKey(pw);
  if ((await decrypt(key, meta.check)) !== 'ok') throw new Error('bad');
  state.key = key;
  const raw = await crypto.subtle.exportKey('raw', key);
  store.set('k', btoa(String.fromCharCode(...new Uint8Array(raw))));
}
async function restoreKey() {
  const k = store.get('k', null);
  if (!k) return;
  try { state.key = await crypto.subtle.importKey('raw', b64(k), 'AES-GCM', true, ['decrypt']); } catch (e) { state.key = null; }
}
let csTitles = null;
async function loadTitles() {
  if (csTitles || !state.key) return csTitles;
  try { csTitles = JSON.parse(await decrypt(state.key, await getJSON('data/cs/titles.json'))); } catch (e) { csTitles = null; }
  return csTitles;
}
async function loadCs(u) {
  if (state.cs[u] !== undefined) return state.cs[u];
  const meta = await csInfo();
  if (!state.key || !meta.units.includes(u)) return null;
  try {
    const enc = await getJSON(`data/cs/u${pad(u)}.json`);
    state.cs[u] = JSON.parse(await decrypt(state.key, enc));
  } catch (e) { state.cs[u] = null; }
  return state.cs[u];
}
function askPassword() {
  return new Promise(res => {
    const pop = $('#pop');
    pop.innerHTML = `<button class="close" aria-label="Zavřít">×</button><h4>Český překlad</h4>
      <div>Učebnice je pod licencí CC BY-NC-ND, která nedovoluje veřejně šířit překlady. Překlad je proto
      uzamčený jen pro tebe — zadej heslo (stačí jednou, zařízení si ho zapamatuje).</div>
      <input type="password" id="pw" autocomplete="current-password" placeholder="Heslo">
      <div class="row"><button class="btn ghost" data-a="no">Zrušit</button><button class="btn" data-a="ok">Odemknout</button></div>`;
    pop.hidden = false;
    const inp = $('#pw', pop); setTimeout(() => inp.focus(), 50);
    const done = v => { pop.hidden = true; pop.innerHTML = ''; res(v); };
    const go = async () => {
      try { await unlock(inp.value.trim()); done(true); }
      catch (e) { inp.value = ''; inp.placeholder = 'Špatné heslo, zkus znovu'; }
    };
    pop.onclick = e => {
      const a = e.target.dataset.a;
      if (a === 'ok') go(); else if (a === 'no' || e.target.classList.contains('close')) done(false);
    };
    inp.onkeydown = e => { if (e.key === 'Enter') go(); };
  });
}

/* ---------------- UI helpers ---------------- */
function toast(msg, ms = 2200) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, ms);
}
function setLangButtons() {
  $$('.flag').forEach(b => b.classList.toggle('on', b.dataset.lang === state.lang));
  document.documentElement.lang = state.lang;
}
function applyTheme() {
  const t = store.get('theme', 'auto');
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', t);
}
function applySize() { document.documentElement.style.setProperty('--fs', store.get('fs', 18) + 'px'); }
function openDrawer(on) {
  $('#drawer').classList.toggle('open', on); $('#scrim').classList.toggle('on', on);
  if (on) { buildToc(); const c = $('.toc-sec.cur'); if (c) c.scrollIntoView({ block: 'center' }); }
}
function renderMath(el) {
  if (!window.renderMathInElement) return;
  try {
    renderMathInElement(el, {
      delimiters: [{ left: '\\[', right: '\\]', display: true }, { left: '$$', right: '$$', display: true },
                   { left: '\\(', right: '\\)', display: false }],
      throwOnError: false, ignoredClasses: ['no-math'],
    });
  } catch (e) {}
}
function sectionTitle(id) {
  const ix = state.secIndex[id]; if (!ix) return '';
  const t = state.toc.find(u => u.unit === ix.unit).sections[ix.i].title;
  if (state.lang !== 'cs') return t;
  if (csTitles && csTitles.secs[id]) return csTitles.secs[id];
  return t.replace(/References$/, 'Literatura').replace(/^Glossary$/, 'Glosář');
}
function unitLabel(u) {
  if (state.lang === 'cs' && csTitles && csTitles.units[u.unit]) return csTitles.units[u.unit];
  return u.title.replace(/^Unit \d+\s*/, '');
}
function unitOrder() { return state.toc.filter(u => u.unit > 0).concat(state.toc.filter(u => u.unit === 0)); }
/* reading order: sections of each unit, with the extra page placed before References */
function readingList() {
  const out = [];
  unitOrder().forEach(u => {
    u.sections.forEach(s => {
      if (u.extra && /References$/.test(s.title)) out.push({ type: 'extra', unit: u.unit });
      out.push({ type: 'sec', id: s.id, unit: u.unit });
    });
  });
  return out;
}
const sameItem = (a, b) => a && b && a.type === b.type && (a.type === 'sec' ? a.id === b.id : a.unit === b.unit);
const itemHash = it => it.type === 'sec' ? '#/s/' + it.id : it.type === 'deck' ? '#/d/' + it.id : '#/x/' + it.unit;
const itemTitle = it => it.type === 'sec' ? sectionTitle(it.id) : it.type === 'deck' ? (it.title || 'Prezentace') : `★ Navíc ke kapitole ${it.unit}`;

/* ---------------- table of contents ---------------- */
function buildToc() {
  const el = $('#toc');
  const cur = state.cur || {};
  el.innerHTML = unitOrder().map(u => {
    const secs = u.sections;
    const seen = secs.filter(s => state.seen[s.id]).length;
    const open = cur.unit === u.unit ? ' open' : '';
    const label = u.unit ? unitLabel(u) : 'Glosář a další';
    let items = '';
    secs.forEach(s => {
      if (u.extra && /References$/.test(s.title)) {
        items += `<button class="toc-sec extra${cur.type === 'extra' && cur.unit === u.unit ? ' cur' : ''}" data-go="#/x/${u.unit}">★ Navíc: vysvětlení, příklady, tipy</button>`;
      }
      items += `<button class="toc-sec${state.seen[s.id] ? ' seen' : ''}${cur.id === s.id ? ' cur' : ''}" data-go="#/s/${s.id}">${esc(sectionTitle(s.id))}</button>`;
    });
    return `<details class="toc-unit"${open}><summary><span class="num">${u.unit || '≡'}</span><span>${esc(label)}</span>
      <span class="bar-mini">${seen}/${secs.length}</span></summary>${items}</details>`;
  }).join('');
}

/* ---------------- home ---------------- */
function renderHome() {
  state.cur = { type: 'home', tab: 'book' };
  $('#bar-title').textContent = 'The Economy 2.0 · Microeconomics';
  const pos = store.get('pos', null);
  const bpos = store.get('bookpos', null) || pos;
  const cont = bpos && (bpos.type === 'extra' || state.secIndex[bpos.id])
    ? `<button class="continue" data-go="${itemHash(bpos)}" data-pos="book"><small>Pokračovat, kde jsi skončil(a)</small><span>${esc(itemTitle(bpos))}</span></button>` : '';
  const units = state.toc.filter(u => u.unit > 0).map(u => {
    const seen = u.sections.filter(s => state.seen[s.id]).length;
    return `<button class="unit-card" data-go="#/s/${u.sections[0].id}"><div class="u">Unit ${u.unit}</div>
      <div class="t">${esc(unitLabel(u))}</div>
      <div class="meter"><i style="width:${Math.round(100 * seen / u.sections.length)}%"></i></div></button>`;
  }).join('');
  $('#main').innerHTML = `<div class="home">
    <h1>The Economy 2.0: Microeconomics</h1>
    <p class="lead">Kompletní text učebnice CORE Econ 1:1 v angličtině. Vlajkou vpravo nahoře přepneš na český překlad,
    🔍 hledá v celé knize. Na konci každé kapitoly je <b style="color:var(--extra-ink)">★ Navíc</b> — vysvětlení jinými slovy, řešené příklady a tipy.</p>
    ${cont}
    ${units}
    <button class="unit-card" data-go="#/s/50-02-glossary"><div class="u">Glosář</div><div class="t">Všechny pojmy z učebnice</div></button>
    <div class="tools">
      <button class="chip" id="btn-offline">⬇ Stáhnout vše pro offline</button>
    </div>
    <p class="fine">Zdroj: The CORE Econ Team, <i>The Economy 2.0: Microeconomics</i>, CORE Economics Education 2023,
    <a href="https://books.core-econ.org/the-economy/microeconomics/0-3-contents.html" target="_blank" rel="noopener">books.core-econ.org</a>,
    licence <a href="https://creativecommons.org/licenses/by-nc-nd/4.0/" target="_blank" rel="noopener">CC BY-NC-ND 4.0</a>.
    Anglický text je převzatý beze změn, obrázky se načítají přímo z CORE. Tato čtečka není oficiální produkt CORE Econ ani jimi není schválena.
    Části označené ★ Navíc nejsou součástí učebnice — jsou to samostatné studijní poznámky. Postup se ukládá jen v tomto zařízení.</p>
  </div>`;
  $('#btn-offline').onclick = downloadAll;
  window.scrollTo(0, 0);
  setProgress();
}

/* ---------------- reader ---------------- */
async function renderSection(id, opts = {}) {
  const ix = state.secIndex[id];
  if (!ix) return renderHome();
  const main = $('#main');
  if (!state.en[ix.unit]) main.innerHTML = '<div class="loading">Načítám…</div>';
  const [unit, cs] = await Promise.all([loadUnit(ix.unit), state.lang === 'cs' ? loadCs(ix.unit) : null]);
  const sec = unit[id];
  state.cur = { type: 'sec', id, unit: ix.unit };
  $('#bar-title').textContent = sec.title;
  main.innerHTML = `<article class="reader">${sec.html}</article>${pagerHtml(state.cur)}${attribHtml(id)}`;
  const art = $('.reader', main);
  if (state.lang === 'cs') applyCs(art, cs && cs[id]);
  enhance(art);
  renderMath(art);
  state.seen[id] = 1; store.set('seen', state.seen);
  afterRender(opts);
}
async function renderExtra(u, opts = {}) {
  const main = $('#main');
  main.innerHTML = '<div class="loading">Načítám…</div>';
  const x = await loadExtra(u);
  state.cur = { type: 'extra', unit: u };
  $('#bar-title').textContent = `★ Navíc · ${state.lang === 'cs' ? 'Kapitola' : 'Unit'} ${u}`;
  const t = state.toc.find(z => z.unit === u);
  main.innerHTML = `<article class="reader extra-page">
    <div class="extra-banner"><span style="font-size:24px">★</span><div><b>Navíc ke kapitole ${u} — není součástí učebnice</b>
    <small>Moje doplňující poznámky: látka vysvětlená jinými slovy, řešené příklady krok za krokem, tipy a časté chyby.</small></div></div>
    <h1><strong>${state.lang === 'cs' ? 'Kapitola' : 'Unit'} ${u}</strong>${esc(unitLabel(t))}</h1>
    ${x ? x.html : '<p>Doplňky k této kapitole se připravují.</p>'}</article>${pagerHtml(state.cur)}`;
  const art = $('.reader', main);
  enhance(art);
  renderMath(art);
  afterRender(opts);
}
function pagerHtml(cur) {
  const list = readingList();
  const i = list.findIndex(x => sameItem(x, cur));
  const prev = list[i - 1], next = list[i + 1];
  return `<nav class="pager">${prev ? `<button data-go="${itemHash(prev)}"><small>← Předchozí</small><span>${esc(itemTitle(prev))}</span></button>` : '<span></span>'}
    ${next ? `<button class="next" data-go="${itemHash(next)}"><small>Další →</small><span>${esc(itemTitle(next))}</span></button>` : ''}</nav>`;
}
function attribHtml(id) {
  return `<div class="attrib">© CORE Economics Education 2023, <a href="https://books.core-econ.org/the-economy/microeconomics/${id}.html" target="_blank" rel="noopener">originál této stránky</a>,
    CC BY-NC-ND 4.0.${state.lang === 'cs' ? ' Český překlad je neoficiální, jen pro osobní studium.' : ''}</div>`;
}
function applyCs(art, segs) {
  if (!segs) { toast('Pro tuto stránku zatím překlad není — zobrazuji angličtinu.'); return; }
  $$('[data-t]', art).forEach(el => {
    const s = segs[+el.dataset.t];
    if (s) el.innerHTML = s; else el.classList.add('untranslated');
  });
}

/* make book elements interactive */
function enhance(art) {
  // Excel: step-by-step guides and full-workbook previews
  $$('.xl-guide', art).forEach(g => {
    if (g.dataset.on) return; g.dataset.on = 1;
    const b = document.createElement('button'); b.className = 'xl-btn';
    b.textContent = '🧭 ' + (g.dataset.btn || 'Přesný postup v Excelu');
    b.onclick = () => openGuide(g);
    let bar = g.previousElementSibling;
    if (!bar || !bar.classList.contains('xl-actions')) { bar = document.createElement('div'); bar.className = 'xl-actions'; g.parentNode.insertBefore(bar, g); }
    bar.appendChild(b);
  });
  $$('[data-wb]', art).forEach(b => { b.onclick = () => openWorkbook(b.dataset.wb, b.dataset.title); });
  // step-through figures
  $$('.slides', art).forEach(sl => {
    const figs = $$(':scope > .figure', sl);
    if (figs.length < 2) return;
    const summary = figs[0], steps = figs.slice(1);
    const box = document.createElement('div'); box.className = 'slideshow';
    sl.insertBefore(box, summary.nextSibling);
    steps.forEach(f => box.appendChild(f));
    const nav = document.createElement('div'); nav.className = 'slide-nav';
    nav.innerHTML = `<button aria-label="Předchozí krok">‹</button><div class="dots">${steps.map(() => '<i></i>').join('')}</div>
      <span class="slide-count"></span><button aria-label="Další krok">›</button>`;
    box.appendChild(nav);
    const [bPrev, bNext] = $$('button', nav);
    let k = 0;
    const show = () => {
      steps.forEach((f, j) => { f.hidden = j !== k; });
      $$('.dots i', nav).forEach((d, j) => d.classList.toggle('on', j === k));
      $('.slide-count', nav).textContent = `${k + 1} / ${steps.length}`;
      bPrev.disabled = k === 0; bNext.disabled = k === steps.length - 1;
    };
    bPrev.onclick = () => { if (k > 0) { k--; show(); } };
    bNext.onclick = () => { if (k < steps.length - 1) { k++; show(); } };
    let x0 = null;
    box.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    box.addEventListener('touchend', e => {
      if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 50) (dx < 0 ? bNext : bPrev).click();
    });
    summary.hidden = true; // the steps end with the complete figure; summary duplicates the last step
    const cap = $('p.caption', summary);
    if (cap) box.insertBefore(cap.cloneNode(true), box.firstChild).classList.add('caption');
    show();
  });
  // multiple-choice questions
  $$('.question', art).forEach(q => {
    const opts = $$('ul.mcq-options > li', q), fbs = $$('ul.mcq-feedback > li', q);
    if (!opts.length) return;
    opts.forEach((li, i) => {
      if (fbs[i]) { const d = document.createElement('div'); d.className = 'fb'; d.innerHTML = fbs[i].innerHTML; li.appendChild(d); }
      li.addEventListener('click', e => {
        if (e.target.closest('a')) return;
        if (q.classList.contains('revealed')) return;
        li.classList.toggle('picked');
      });
    });
    const btn = document.createElement('button'); btn.className = 'reveal';
    btn.textContent = state.lang === 'cs' ? 'Zkontrolovat' : 'Check answers';
    btn.onclick = () => {
      if (q.classList.contains('revealed')) {
        q.classList.remove('revealed');
        opts.forEach(li => { li.classList.remove('picked'); li.style.borderColor = ''; $('.mark', li)?.remove(); });
        btn.textContent = state.lang === 'cs' ? 'Zkontrolovat' : 'Check answers';
        return;
      }
      q.classList.add('revealed');
      let allRight = true;
      opts.forEach(li => {
        const ok = li.dataset.ok === '1', picked = li.classList.contains('picked');
        if (ok !== picked) allRight = false;
        li.style.borderColor = ok ? 'var(--ok)' : (picked ? 'var(--bad)' : '');
        const m = document.createElement('b'); m.className = 'mark';
        m.style.color = ok ? 'var(--ok)' : 'var(--bad)'; m.textContent = ok ? '✓ ' : (picked ? '✗ ' : '');
        li.insertBefore(m, li.firstChild);
      });
      btn.textContent = (allRight ? (state.lang === 'cs' ? '✓ Správně! ' : '✓ Correct! ') : '') + (state.lang === 'cs' ? 'Zkusit znovu' : 'Try again');
    };
    $('.question-content', q)?.appendChild(btn) || q.appendChild(btn);
  });
  // extensions collapse
  $$('.expandable-box.extension', art).forEach(x => {
    const h = $(':scope > h3', x);
    if (h) h.addEventListener('click', () => x.classList.toggle('open'));
  });
  // key terms -> definition popup
  $$('strong[data-term]', art).forEach(s => s.addEventListener('click', () => showTerm(s.dataset.term)));
}

/* glossary popup */
let glossary = null;
async function showTerm(term) {
  if (!glossary) {
    const u0 = await loadUnit(0);
    const g = document.createElement('div'); g.innerHTML = u0['50-02-glossary'].html;
    glossary = {};
    $$('dt.glossary-term', g).forEach(dt => {
      const dd = dt.nextElementSibling;
      glossary[dt.textContent.trim().toLowerCase()] = { term: dt.textContent.trim(), en: dd ? dd.innerHTML : '', t: dd ? dd.dataset.t : null, tt: dt.dataset.t };
    });
  }
  const key = term.toLowerCase();
  let g = glossary[key] || Object.values(glossary).find(x => x.term.toLowerCase().startsWith(key.replace(/\s*\(.*\)$/, '')));
  // fall back to the definition box on this page
  let html = g ? g.en : '';
  let title = g ? g.term : term;
  if (!g) {
    const dt = $$('.reader dt.definition-term').find(d => d.textContent.trim().toLowerCase() === key);
    if (dt && dt.nextElementSibling) html = dt.nextElementSibling.innerHTML;
  }
  let csHtml = '';
  if (g && state.key) {
    const cs = await loadCs(0);
    const seg = cs && cs['50-02-glossary'];
    if (seg && seg[g.t]) csHtml = `<div style="margin-top:8px;color:var(--ink-2)"><b>${seg[g.tt] || ''}</b> — ${seg[g.t]}</div>`;
  }
  const pop = $('#pop');
  pop.innerHTML = `<button class="close" aria-label="Zavřít">×</button><h4>${esc(title)}</h4><div>${html || 'Definice nenalezena.'}</div>${csHtml}`;
  pop.hidden = false;
  renderMath(pop);
  pop.onclick = e => { if (e.target.classList.contains('close')) pop.hidden = true; };
}

/* ---------------- position memory ---------------- */
function topAnchor() {
  const bar = BAR();
  const els = $$('#main [data-t], #main .extra > *, #main .reader > *');
  for (const el of els) {
    if (el.offsetParent === null) continue;
    const r = el.getBoundingClientRect();
    if (r.bottom > bar + 4) return { el, off: r.top - bar };
  }
  return null;
}
function anchorKey(el) {
  if (el.dataset.t != null) return { t: +el.dataset.t };
  const all = $$('#main .reader > *, #main .extra > *');
  return { n: all.indexOf(el) };
}
function findAnchor(a) {
  if (!a) return null;
  if (a.t != null) return $(`#main [data-t="${a.t}"]`);
  if (a.n != null) return $$('#main .reader > *, #main .extra > *')[a.n] || null;
  return null;
}
function savePos() {
  const cur = state.cur;
  if (!cur || cur.type === 'home') return;
  const a = topAnchor();
  const pos = { type: cur.type, id: cur.id, unit: cur.unit, a: a ? anchorKey(a.el) : null, off: a ? Math.round(a.off) : 0, y: Math.round(scrollY) };
  store.set('pos', pos);
  if (cur.type !== 'deck') store.set('bookpos', pos);
  if (cur.type === 'deck') pos.title = cur.title;
  const per = store.get('secpos', {}); per[cur.type === 'sec' ? cur.id : cur.type === 'deck' ? 'd:' + cur.id : 'x' + cur.unit] = pos; store.set('secpos', per);
}
let saveT = null;
function onScroll() {
  setProgress();
  clearTimeout(saveT); saveT = setTimeout(savePos, 250);
}
function setProgress() {
  const h = document.documentElement.scrollHeight - innerHeight;
  $('#progress').style.width = (h > 0 && state.cur && state.cur.type !== 'home' ? Math.min(100, 100 * scrollY / h) : 0) + '%';
}
function scrollToAnchor(a, off = 0, flash = false) {
  const el = findAnchor(a);
  if (!el) return false;
  // reveal the element if it sits inside a hidden slide or collapsed extension
  const fig = el.closest('.slideshow .figure[hidden]');
  if (fig) { const box = fig.closest('.slideshow'); const figs = $$(':scope > .figure', box); const k = figs.indexOf(fig);
    for (let i = 0; i < k; i++) $('.slide-nav button:last-child', box).click(); }
  const ext = el.closest('.expandable-box.extension'); if (ext) ext.classList.add('open');
  const y = el.getBoundingClientRect().top + scrollY - BAR() - off;
  window.scrollTo(0, Math.max(0, y));
  if (flash) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
  return true;
}
function afterRender(opts) {
  const restore = () => {
    if (opts.anchorId) {
      const el = document.getElementById(opts.anchorId);
      if (el) { el.closest('.expandable-box.extension')?.classList.add('open'); window.scrollTo(0, el.getBoundingClientRect().top + scrollY - BAR() - 10); }
    } else if (opts.a) {
      if (!scrollToAnchor(opts.a, opts.off || 0, !!opts.flash)) window.scrollTo(0, opts.y || 0);
    } else window.scrollTo(0, 0);
    setProgress();
  };
  restore();
  // images load lazily and shift layout; re-apply once fonts/images settle
  if (opts.a || opts.anchorId) { setTimeout(restore, 120); setTimeout(restore, 600); }
  if (state.cur.type === 'sec' || state.cur.type === 'extra') setTimeout(savePos, 700);
  $('#pop').hidden = true;
}

/* ---------------- routing ---------------- */
let pendingOpts = null;
async function route() {
  const h = location.hash;
  const opts = pendingOpts || {}; pendingOpts = null;
  let m;
  if ((m = h.match(/^#\/s\/([^/?#]+)(?:\/(.+))?$/))) {
    const id = decodeURIComponent(m[1]);
    if (m[2]) opts.anchorId = decodeURIComponent(m[2]);
    if (!opts.a && !opts.anchorId && opts.fromNav !== true) {
      const per = store.get('secpos', {})[id]; if (per && opts.resume) Object.assign(opts, per);
    }
    await renderSection(id, opts);
  } else if ((m = h.match(/^#\/x\/(\d+)/))) {
    await renderExtra(+m[1], opts);
  } else if (h === '#/book') {
    renderHome();
  } else if ((m = h.match(/^#\/(lec|sem|hw)$/))) {
    await renderDeckList(m[1]);
  } else if (h === '#/r') {
    await renderFinal();
  } else if (h === '#/p') {
    await renderStudy();
  } else if ((m = h.match(/^#\/p\/c\/([\w-]+)/))) {
    await renderStudyFam(m[1]);
  } else if ((m = h.match(/^#\/p\/([ls]\d+)(?:\/([\w-]+))?/))) {
    await renderStudyCh(m[1], m[2], opts);
  } else if (h === '#/f') {
    await renderFormulaList();
  } else if ((m = h.match(/^#\/f\/([^/?#]+)/))) {
    await renderFormulaLec(decodeURIComponent(m[1]), opts);
  } else if (h === '#/x') {
    await renderExamList();
  } else if ((m = h.match(/^#\/x\/([A-G])$/))) {
    await renderExam(m[1]);
  } else if (h === '#/t') {
    await renderTrainer();
  } else if ((m = h.match(/^#\/t\/(\w+)(?:\/(\w+))?$/))) {
    await startTrainer(m[1], m[2] || '');
  } else if ((m = h.match(/^#\/d\/([^/?#]+)/))) {
    await renderDeck(decodeURIComponent(m[1]), opts);
  } else {
    await renderHub();
  }
  setTabs();
  openDrawer(false);
}
function go(hash, opts) {
  pendingOpts = opts || null;
  if (location.hash === hash) route(); else location.hash = hash;
}

/* ---------------- language switch ---------------- */
async function setLang(lang) {
  if (lang === state.lang) return;
  if (lang === 'cs') {
    if (!state.key) {
      const meta = await csInfo();
      if (!meta.units.length && !(await portalInfo()).locked) { toast('Český překlad se teprve připravuje.'); return; }
      if (!(await askPassword())) return;
    }
  }
  const a = topAnchor();
  const keep = a ? { a: anchorKey(a.el), off: a.off } : null;
  if (lang === 'cs') await loadTitles();
  state.lang = lang; store.set('lang', lang); setLangButtons();
  if ($('#drawer').classList.contains('open')) buildToc();
  const cur = state.cur;
  if (cur && cur.type === 'home' && cur.tab === 'book') renderHome();
  if (cur && cur.type === 'sec') await renderSection(cur.id, keep || {});
  else if (cur && cur.type === 'extra') await renderExtra(cur.unit, keep || {});
  else if (cur && cur.type === 'deck') await renderDeck(cur.id, keep || {});
}

/* ---------------- search ---------------- */
let searchIndex = null; // [{id, unit, t, en, cs}]
const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const strip = h => h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
async function buildIndex() {
  const units = unitOrder().map(u => u.unit);
  await Promise.all(units.map(u => loadUnit(u).catch(() => null)));
  if (state.key) await Promise.all(units.map(u => loadCs(u).catch(() => null)));
  const idx = [];
  const tmp = document.createElement('div');
  units.forEach(u => {
    const secs = state.en[u]; if (!secs) return;
    const cs = state.cs[u] || {};
    Object.values(secs).forEach(sec => {
      if (sec.id === '50-03-bibliography') return;
      tmp.innerHTML = sec.html;
      $$('[data-t]', tmp).forEach(el => {
        const t = +el.dataset.t;
        const en = strip(el.innerHTML);
        const c = cs[sec.id] && cs[sec.id][t] ? strip(cs[sec.id][t]) : '';
        idx.push({ id: sec.id, unit: u, t, en, cs: c, n: norm(en + ' \u0001 ' + c) });
      });
    });
  });
  searchIndex = idx;
}
function snippet(text, q) {
  const n = norm(text); const i = n.indexOf(q);
  if (i < 0) return esc(text.slice(0, 160));
  const s = Math.max(0, i - 60), e = Math.min(text.length, i + q.length + 100);
  return (s ? '…' : '') + esc(text.slice(s, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length, e)) + (e < text.length ? '…' : '');
}
async function doSearch(qs) {
  const box = $('#results');
  const q = norm(qs.trim());
  if (q.length < 2) { box.innerHTML = '<div class="search-note">Napiš aspoň 2 znaky. Hledá se v anglickém textu' + (state.key ? ' i v českém překladu' : '') + '.</div>'; return; }
  if (!searchIndex) { box.innerHTML = '<div class="search-note">Připravuji vyhledávání…</div>'; await buildIndex(); }
  if (norm($('#q').value.trim()) !== q) return;
  const hits = [];
  for (const r of searchIndex) {
    if (r.n.includes(q)) { hits.push(r); if (hits.length >= 150) break; }
  }
  if (!hits.length) { box.innerHTML = '<div class="search-note">Nic nenalezeno.</div>'; return; }
  box.innerHTML = `<div class="search-note">${hits.length >= 150 ? '150+' : hits.length} výsledků</div>` + hits.map((r, i) => {
    const inEn = norm(r.en).includes(q);
    const txt = inEn ? r.en : r.cs;
    return `<button class="res" data-i="${i}"><div class="res-sec">${esc(sectionTitle(r.id))}${inEn ? '' : ' · CZ'}</div><div class="res-txt">${snippet(txt, q)}</div></button>`;
  }).join('');
  box.onclick = e => {
    const b = e.target.closest('.res'); if (!b) return;
    const r = hits[+b.dataset.i];
    closeSearch();
    go('#/s/' + r.id, { a: { t: r.t }, off: 60, flash: true });
  };
}
function openSearch() {
  $('#search').hidden = false;
  const q = $('#q'); q.focus(); q.select();
  if (!q.value) doSearch('');
}
function closeSearch() { $('#search').hidden = true; $('#q').blur(); }

/* ---------------- offline ---------------- */
async function downloadAll() {
  const btn = $('#btn-offline');
  const urls = ['data/toc.json', 'data/trainer.json', ...state.toc.map(u => `data/en/u${pad(u.unit)}.json`)];
  state.toc.forEach(u => { if (u.extra) urls.push(`data/extra/u${pad(u.unit)}.json`); });
  const meta = await csInfo();
  meta.units.forEach(u => urls.push(`data/cs/u${pad(u)}.json`));
  let done = 0;
  btn.disabled = true;
  for (const u of urls) { try { await fetch(u); } catch (e) {} done++; btn.textContent = `⬇ Stahuji text… ${done}/${urls.length}`; }
  // figures
  await Promise.all(state.toc.map(u => loadUnit(u.unit).catch(() => null)));
  const imgs = new Set();
  Object.values(state.en).forEach(m => Object.values(m).forEach(s => {
    for (const x of s.html.matchAll(/src="(https:\/\/core-media[^"]+)"/g)) imgs.add(x[1]);
  }));
  const list = [...imgs]; let k = 0;
  const worker = async () => {
    while (k < list.length) {
      const u = list[k++];
      try { await fetch(u, { mode: 'no-cors' }); } catch (e) {}
      btn.textContent = `⬇ Stahuji obrázky… ${k}/${list.length}`;
    }
  };
  await Promise.all([1, 2, 3, 4, 5, 6].map(worker));
  btn.textContent = '✓ Vše uloženo pro offline';
}

/* ---------------- events ---------------- */
function bind() {
  $('#btn-menu').onclick = () => openDrawer(true);
  $('#btn-close-drawer').onclick = () => openDrawer(false);
  $('#scrim').onclick = () => openDrawer(false);
  $('#btn-search').onclick = openSearch;
  $('#btn-close-search').onclick = closeSearch;
  let qt = null;
  $('#q').addEventListener('input', e => { clearTimeout(qt); qt = setTimeout(() => doSearch(e.target.value), 200); });
  $('#btn-home').onclick = () => go('#/');
  $$('.tab').forEach(t => t.onclick = () => go(t.dataset.href));
  $('#btn-theme').onclick = () => {
    const order = ['auto', 'light', 'dark']; const t = store.get('theme', 'auto');
    const n = order[(order.indexOf(t) + 1) % 3]; store.set('theme', n); applyTheme();
    toast({ auto: 'Motiv: podle systému', light: 'Motiv: světlý', dark: 'Motiv: tmavý' }[n]);
  };
  $('#btn-size').onclick = () => {
    const sizes = [16, 17, 18, 19, 20, 22]; const f = store.get('fs', 18);
    const n = sizes[(sizes.indexOf(f) + 1) % sizes.length]; store.set('fs', n); applySize(); toast('Velikost písma: ' + n + ' px');
  };
  $$('.flag').forEach(b => b.onclick = () => setLang(b.dataset.lang));
  document.addEventListener('click', e => {
    const g = e.target.closest('[data-go]');
    if (g) { e.preventDefault(); const h = g.dataset.go; const c = g.closest('.continue'); go(h, c ? { ...(store.get(c.dataset.pos === 'book' ? 'bookpos' : 'pos', {})) } : {}); return; }
    const a = e.target.closest('a[data-sec]');
    if (a) {
      e.preventDefault();
      const sec = a.dataset.sec, anc = a.dataset.anchor;
      if (sec === '50-02-glossary' && anc) {
        const term = a.textContent.trim(); showTerm(term); return;
      }
      go('#/s/' + sec + (anc ? '/' + encodeURIComponent(anc) : ''));
      return;
    }
    const fn = e.target.closest('a[href^="#fn"]');
    if (fn) {
      e.preventDefault();
      const t = document.getElementById(fn.getAttribute('href').slice(1));
      if (t) {
        const pop = $('#pop'); pop.innerHTML = `<button class="close">×</button>${t.innerHTML}`; pop.hidden = false;
        pop.onclick = ev => { if (ev.target.classList.contains('close')) pop.hidden = true; };
      }
    }
    if (!e.target.closest('#pop') && !e.target.closest('strong[data-term]')) $('#pop').hidden = true;
  });
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') savePos(); });
  addEventListener('pagehide', savePos);
  addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeSearch(); openDrawer(false); $('#pop').hidden = true; }
    if (e.key === '/' && document.activeElement.tagName !== 'INPUT') { e.preventDefault(); openSearch(); }
  });
}

/* ---------------- portal: hub, lecture slides, seminars, homework ---------------- */
const KINDS = {
  lec: { name: 'Přednášky', one: 'Přednáška', icon: '▤', hint: 'Slidy z přednášek 1:1, s českým překladem textu a mými vloženými slidy ★.' },
  sem: { name: 'Cvičení', one: 'Cvičení', icon: '▦', hint: 'Prezentace ze cvičení a excelové úlohy: data, vzorce a graf řešení.' },
  hw:  { name: 'Domácí úkoly', one: 'Domácí úkol', icon: '✎', hint: 'Zadání domácích úkolů k procvičení, upozornění na záludnosti a nové podobné úlohy.' },
};
let portal = null;
async function portalInfo() {
  if (!portal) { try { portal = await getJSON('data/portal.json'); } catch (e) { portal = { locked: false, lec: [], sem: [], hw: [] }; } }
  return portal;
}
function setTabs() {
  const c = state.cur || {};
  const tab = c.tab || (c.type === 'sec' || c.type === 'extra' ? 'book' : 'hub');
  $$('.tab').forEach(t => t.classList.toggle('on', t.dataset.tab === tab));
}
async function renderHub() {
  state.cur = { type: 'home', tab: 'hub' };
  $('#bar-title').textContent = 'Ekonomie · studijní portál';
  const p = await portalInfo();
  const pos = store.get('pos', null);
  const okPos = pos && (pos.type === 'extra' || pos.type === 'deck' || state.secIndex[pos.id]);
  const seen = Object.keys(state.seen).length, total = Object.keys(state.secIndex).length;
  const card = (href, icon, name, sub, meter) => `<button class="unit-card hub-card" data-go="${href}"><div class="hub-ico">${icon}</div>
    <div><div class="t">${name}</div><div class="hub-sub">${sub}</div>${meter != null ? `<div class="meter"><i style="width:${meter}%"></i></div>` : ''}</div></button>`;
  const cnt = k => p[k].length ? `${p[k].length} ${p[k].length === 1 ? 'položka' : p[k].length < 5 ? 'položky' : 'položek'}` : 'připravuje se';
  $('#main').innerHTML = `<div class="home">
    <h1>Principles of Economics</h1>
    <p class="lead">Všechno k předmětu na jednom místě. Vlajka vpravo nahoře přepíná EN/CZ všude, 🔍 hledá v učebnici,
    a aplikace si pamatuje, kde jsi skončil(a).</p>
    ${okPos ? `<button class="continue" data-go="${itemHash(pos)}" data-pos="all"><small>Pokračovat, kde jsi skončil(a)</small><span>${esc(itemTitle(pos))}</span></button>` : ''}
    ${card('#/r', '🏁', 'Finální opakování', 'To nejdůležitější z každé lekce na grafech, s pastmi z úkolů · asi 1 hodina')}
    ${card('#/p', '🎓', 'Studium', 'Začni tady: všechny přednášky slide po slidu, krokovací grafy a propojení pojmů')}
    ${card('#/book', '📖', 'Učebnice', 'The Economy 2.0: Microeconomics · 10 kapitol + ★ Navíc', Math.round(100 * seen / total))}
    ${card('#/lec', KINDS.lec.icon, 'Přednášky', cnt('lec'))}
    ${card('#/sem', KINDS.sem.icon, 'Cvičení', cnt('sem'))}
    ${card('#/hw', KINDS.hw.icon, 'Domácí úkoly', cnt('hw'))}
    ${card('#/f', '∑', 'Vzorce a grafy', (p.frm || []).length ? `Ke každé přednášce: vzorce s rozpisem symbolů a grafy s popisem os · ${pl((p.frm || []).reduce((s, x) => s + x.nf, 0), 'vzorec', 'vzorce', 'vzorců')}, ${pl((p.frm || []).reduce((s, x) => s + x.ng, 0), 'graf', 'grafy', 'grafů')}` : 'připravuje se')}
    ${card('#/t', '🎯', 'Trenažér', 'Otázky stejného typu jako v domácích úkolech – trénink na test')}
    ${card('#/x', '📝', 'Závěrečný test', '7 variant nanečisto · 13 otázek, 40 bodů')}
  </div>`;
  window.scrollTo(0, 0); setProgress();
}
async function renderDeckList(kind) {
  state.cur = { type: 'home', tab: kind };
  const K = KINDS[kind], p = await portalInfo();
  $('#bar-title').textContent = K.name;
  const per = store.get('secpos', {});
  const items = p[kind].map(d => {
    const seenN = (store.get('deckseen', {})[d.id] || []).length;
    return `<button class="unit-card" data-go="#/d/${d.id}"><div class="u">${esc(d.label || K.one)}</div><div class="t">${esc(d.title)}</div>
      <div class="hub-sub">${d.n ? d.n + ' slidů' : ''}${d.extra ? ` · ${d.extra} ★ navíc` : ''}${per['d:' + d.id] ? ' · rozpracováno' : ''}</div>
      ${d.n ? `<div class="meter"><i style="width:${Math.round(100 * Math.min(1, seenN / d.n))}%"></i></div>` : ''}</button>`;
  }).join('');
  $('#main').innerHTML = `<div class="home"><h1>${K.name}</h1><p class="lead">${K.hint}</p>
    ${items || `<div class="extra"><span class="tag">Připravuje se</span><p>Sem přijdou ${K.name.toLowerCase()}, jakmile nahraješ podklady.</p></div>`}
    ${kind === 'hw' && p.hw_note ? `<p class="fine">${esc(p.hw_note)}</p>` : ''}
    ${kind === 'hw' ? '<button class="unit-card hub-card" data-go="#/t"><div class="hub-ico">🎯</div><div><div class="t">Trenažér</div><div class="hub-sub">Nové otázky jako v DÚ 1–4, s vysvětlením každé možnosti</div></div></button>' : ''}
    ${p.locked ? '<p class="fine">Materiály z VŠE jsou autorské dílo vyučujících, proto jsou zašifrované a otevřou se jen s tvým heslem.</p>' : ''}</div>`;
  window.scrollTo(0, 0); setProgress();
}

/* ---------- vzorce a grafy: přehled ke každé přednášce (šifrovaný obsah) ---------- */
let formulaData = null;
async function loadFormulas() {
  if (formulaData) return formulaData;
  const d = await getJSON('data/formulas.json');
  if (!state.key && !(await askPassword())) return null;
  formulaData = JSON.parse(await decrypt(state.key, d));
  return formulaData;
}
const fmDone = () => store.get('fmdone', {});
function fmSym(s) {
  const math = /[\\_^=<>]/.test(s) || /^[A-Za-zα-ωΑ-Ω]$/.test(s);
  return math ? `\\(${esc(s)}\\)` : `<b>${esc(s)}</b>`;
}
async function renderFormulaList() {
  state.cur = { type: 'home', tab: 'uc' };
  $('#bar-title').textContent = 'Vzorce a grafy';
  const p = await portalInfo(), done = fmDone();
  const items = (p.frm || []).map(d => {
    const k = (done[d.id] || []).length, tot = d.nf + d.ng;
    return `<button class="unit-card" data-go="#/f/${d.id}"><div class="u">${esc(d.label)}</div><div class="t">${esc(d.title)}</div>
      <div class="hub-sub">${pl(d.nf, 'vzorec', 'vzorce', 'vzorců')} · ${pl(d.ng, 'graf', 'grafy', 'grafů')}${k ? ` · umím ${k}/${tot}` : ''}</div>
      <div class="meter"><i style="width:${Math.round(100 * Math.min(1, k / tot))}%"></i></div></button>`;
  }).join('');
  const big = '<button class="unit-card hub-card ov-card" data-go="#/p"><div class="hub-ico">🎓</div><div><div class="t">Studium</div><div class="hub-sub">Výklad všech přednášek s krokovacími grafy a propojením pojmů</div></div></button>';
  $('#main').innerHTML = `<div class="home"><h1>Vzorce a grafy</h1>
    <p class="lead">Z každé přednášky všechny vzorce (co znamená každý symbol) a všechny grafy (co je na osách, co která křivka ukazuje a jak graf číst). U každé položky si můžeš odškrtnout „umím“.</p>
    ${items || '<div class="extra"><span class="tag">Připravuje se</span></div>'}
    ${big}
    ${p.locked ? '<p class="fine">Obsah vychází z přednášek VŠE, proto je zašifrovaný a otevře se s tvým heslem. Jde o můj přehled a doplnění, ne o kopii slidů.</p>' : ''}</div>`;
  window.scrollTo(0, 0); setProgress();
}
function fmSlide(x) {
  return `<figure class="fm-slide"><img alt="Slide ${x.s}" data-fs="${x.deck}/${String(x.s).padStart(2, '0')}.bin"><figcaption>Slide ${x.s} · přednáška ${+x.deck.slice(1)}</figcaption></figure>`;
}
function fmFormula(f, i, id, done) {
  const key = id + ':f' + i, on = done.includes(key);
  return `<section class="fm" id="f${i}"><div class="fm-h"><span class="fm-no">F${i + 1}</span><h3>${esc(f.n)}</h3><span class="fm-s">sl. ${f.s}</span></div>
    ${fmSlide(f)}
    ${f.tex ? `<div class="fm-tex">\\[${esc(f.tex)}\\]</div>` : ''}
    ${f.p && f.p.length ? `<dl class="fm-parts">${f.p.map(([s, t]) => `<div><dt>${fmSym(s)}</dt><dd>${esc(t)}</dd></div>`).join('')}</dl>` : ''}
    ${f.m ? `<p class="fm-m">${esc(f.m)}</p>` : ''}
    <button class="fm-ok${on ? ' on' : ''}" data-fk="${key}">${on ? '✓ Umím' : 'Označit „umím“'}</button></section>`;
}
function fmGraph(g, i, id, done) {
  const key = id + ':g' + i, on = done.includes(key);
  return `<section class="fm gr" id="g${i}"><div class="fm-h"><span class="fm-no g">G${i + 1}</span><h3>${esc(g.n)}</h3><span class="fm-s">sl. ${g.s}</span></div>
    ${fmSlide(g)}
    ${g.x || g.y ? `<dl class="fm-axes">${g.x ? `<div><dt>Osa x</dt><dd>${esc(g.x)}</dd></div>` : ''}${g.y ? `<div><dt>Osa y</dt><dd>${esc(g.y)}</dd></div>` : ''}</dl>` : ''}
    ${g.c && g.c.length ? `<ul class="fm-curves">${g.c.map(([a, b]) => `<li><b>${esc(a)}</b> – ${esc(b)}</li>`).join('')}</ul>` : ''}
    ${g.m ? `<p class="fm-m">${esc(g.m)}</p>` : ''}
    <button class="fm-ok${on ? ' on' : ''}" data-fk="${key}">${on ? '✓ Umím' : 'Označit „umím“'}</button></section>`;
}
function fmLoadSlides(root) {
  const io = new IntersectionObserver(es => es.forEach(async e => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    try { e.target.src = await slideImg({ enc: true }, e.target.dataset.fs); } catch (_) { e.target.alt = 'Slide se nepodařilo načíst'; }
  }), { rootMargin: '400px' });
  $$('img[data-fs]', root).forEach(im => io.observe(im));
}
async function renderFormulaLec(id, opts = {}) {
  const main = $('#main');
  main.innerHTML = '<div class="loading">Načítám…</div>';
  const all = await loadFormulas().catch(() => null);
  const d = all && all.find(x => x.id === id);
  if (!d) { main.innerHTML = '<div class="loading">Tento přehled se nepodařilo otevřít.</div>'; return; }
  state.cur = { type: 'formulas', id, tab: 'uc', title: d.label };
  $('#bar-title').textContent = d.label + ' · vzorce a grafy';
  const done = fmDone()[id] || [];
  main.innerHTML = `<article class="reader fmpage">
    <h1><strong>${esc(d.label)}</strong>${esc(d.title)}</h1>
    <p class="subheadline">${pl(d.f.length, 'vzorec', 'vzorce', 'vzorců')} · ${pl(d.g.length, 'graf', 'grafy', 'grafů')} <span class="fm-cnt"></span></p>
    <div class="fm-jump"><a href="#" data-j="vz">Vzorce (${d.f.length})</a><a href="#" data-j="gr">Grafy (${d.g.length})</a></div>
    <h2 id="vz">Vzorce</h2>${d.f.map((f, i) => fmFormula(f, i, id, done)).join('')}
    <h2 id="gr">Grafy</h2>${d.g.map((g, i) => fmGraph(g, i, id, done)).join('')}
  </article>
  <nav class="pager"><button data-go="#/f"><small>← Zpět</small><span>Vzorce a grafy</span></button></nav>`;
  const art = $('.reader', main);
  const cnt = () => { const n = $$('.fm-ok.on', art).length; $('.fm-cnt', art).textContent = n ? `· umím ${n}/${d.f.length + d.g.length}` : ''; };
  cnt();
  art.addEventListener('click', e => {
    const j = e.target.closest('a[data-j]');
    if (j) { e.preventDefault(); window.scrollTo(0, document.getElementById(j.dataset.j).getBoundingClientRect().top + scrollY - BAR() - 8); return; }
    const b = e.target.closest('.fm-ok'); if (!b) return;
    const all2 = fmDone(), set = new Set(all2[id] || []), k = b.dataset.fk;
    if (set.has(k)) set.delete(k); else set.add(k);
    all2[id] = [...set]; store.set('fmdone', all2);
    b.classList.toggle('on', set.has(k)); b.textContent = set.has(k) ? '✓ Umím' : 'Označit „umím“'; cnt();
  });
  renderMath(art);
  fmLoadSlides(art);
  afterRender(opts);
}

/* ---------- studium: lessons for every lecture + cross-course concepts (encrypted) ---------- */
let studyData = null;
async function loadStudy() {
  if (!studyData) {
    const d = await getJSON('data/overview.json');
    if (state.key || (await askPassword())) studyData = JSON.parse(await decrypt(state.key, d));
  }
  return studyData;
}
const ucDone = () => store.get('ucdone', {});
const ucBar = (k, n) => `<div class="meter"><i style="width:${n ? Math.round(100 * k / n) : 0}%"></i></div>`;
function ucFill(html) { return html.replace(/\{\{g:(\w+)\}\}/g, '<div class="uc-g" data-g="$1"></div>'); }
async function studyPage(title) {
  const main = $('#main');
  main.innerHTML = '<div class="loading">Načítám…</div>';
  const D = await loadStudy().catch(() => null);
  if (!D) { main.innerHTML = '<div class="loading">Studium se nepodařilo otevřít.</div>'; return null; }
  state.cur = { type: 'home', tab: 'uc' };
  $('#bar-title').textContent = title;
  return D;
}
function ucWire(D, root) {
  $$('.uc-g', root).forEach(el => stepper(el, D.graphs[el.dataset.g]));
  $$('span[data-ref]', root).forEach(s => { s.textContent = D.names[s.dataset.ref] || s.dataset.ref; });
  renderMath(root);
}
async function renderStudy() {
  const D = await studyPage('Studium'); if (!D) return;
  const done = ucDone(), last = store.get('uclast', null);
  const all = D.chapters.reduce((s, c) => s + c.topics.length, 0);
  const got = D.chapters.reduce((s, c) => s + c.topics.filter(t => (done[c.id] || []).includes(t.id)).length, 0);
  $('#main').innerHTML = `<div class="home uc-home">
    <header class="uc-hero"><h1>Studium</h1><p>Celý předmět na jednom místě: každá přednáška i cvičení slide po slidu, grafy krok po kroku a propojení mezi lekcemi.</p>
      ${ucBar(got, all)}<small>Rozumím ${got} z ${all} témat</small></header>
    <button class="uc-card uc-defs" data-go="#/p/c/definice"><b class="uc-num">🇬🇧</b><div><div class="t">Definice anglicky</div><div class="hub-sub">Všechny pojmy z přednášek i cvičení: anglická definice + český překlad, k procvičení zpaměti</div></div></button>
    ${last && D.names[last] ? `<button class="continue" data-go="#/p/${last}"><small>Pokračovat ve studiu</small><span>${esc(D.names[last])}</span></button>` : ''}
    ${[['lec', 'Přednášky'], ['sem', 'Cvičení (semináře 3–5, podle zkouškových požadavků)']].map(([kind, h]) => `<h2>${h}</h2>
    <div class="uc-grid">${D.chapters.filter(c => (c.kind || 'lec') === kind).map(c => {
      const k = c.topics.filter(t => (done[c.id] || []).includes(t.id)).length;
      return `<button class="uc-card" data-go="#/p/${c.id}"><b class="uc-num">${kind === 'sem' ? 'C' : ''}${c.num || c.n}</b><div><div class="t">${esc(c.title)}</div>
        <div class="hub-sub">${c.topics.length} témat${k ? ` · rozumím ${k}` : ''}</div>${ucBar(k, c.topics.length)}</div></button>`;
    }).join('')}</div>`).join('')}
    <h2>Pojmy napříč předmětem</h2>
    <p class="lead">Stejná myšlenka pod různými jmény: tady ji vidíš vedle sebe na grafech.</p>
    <div class="uc-grid">${D.families.filter(f => f.id !== 'definice').map(f => `<button class="uc-card fam" data-go="#/p/c/${f.id}"><b class="uc-num">${f.icon}</b><div><div class="t">${esc(f.title)}</div><div class="hub-sub">${f.lead}</div></div></button>`).join('')}</div>
    <h2>Rychlé opakování</h2>
    <button class="uc-card" data-go="#/f"><b class="uc-num">∑</b><div><div class="t">Vzorce a grafy</div><div class="hub-sub">Vzorce a slidy s grafy po přednáškách</div></div></button>
  </div>`;
  window.scrollTo(0, 0); setProgress();
}
const rvDone = () => store.get('rvdone', {});
async function renderFinal() {
  const D = await studyPage('Finální opakování'); if (!D) return;
  const R = D.final || [], done = new Set(rvDone().ids || []);
  const total = R.reduce((s, x) => s + x.min, 0);
  const left = () => R.filter(x => !done.has(x.id)).reduce((s, x) => s + x.min, 0);
  $('#main').innerHTML = `<article class="reader uc-page rv">
    <header class="uc-head"><b class="uc-num big">🏁</b><h1>Finální opakování</h1></header>
    <div class="uc-story"><p>Z každé lekce jen to nejdůležitější: pojmy, <b>jak se kreslí</b> křivky, <b>jak spolu souvisí</b> a kde se v úkolech a kvízech chybovalo.
    Čas u každé části je odhad čtení s proklikáním grafů, dohromady asi <b>${total} minut</b>. Začni rozcestníkem (kdo má jakou křivku), pak jdi lekci po lekci.</p>
    <p class="rv-left"></p></div>
    <nav class="uc-map"><div class="uc-lab">Mapa</div>${R.map(x => `<a href="#" data-j="r-${x.id}" class="${done.has(x.id) ? 'ok' : ''}"><b>${x.n || '★'}</b>${esc(x.title)} · ${x.min} min</a>`).join('')}</nav>
    ${R.map(x => `<section class="uc-topic" id="r-${x.id}">
      <div class="uc-th"><b class="uc-num">${x.n || '★'}</b><div><h2>${esc(x.title)}</h2><small>asi ${x.min} min · ${x.n ? 'přednáška ' + x.n : 'rozcestník'}</small></div></div>
      ${ucFill(x.html)}
      <button class="fm-ok${done.has(x.id) ? ' on' : ''}" data-rk="${x.id}">${done.has(x.id) ? '✓ Hotovo' : 'Označit „hotovo“'}</button>
    </section>`).join('')}
  </article>
  <nav class="pager"><button data-go="#/"><small>← Zpět</small><span>Přehled</span></button><button class="next" data-go="#/x"><small>Pak →</small><span>Závěrečný test nanečisto</span></button></nav>`;
  const art = $('.reader', $('#main'));
  const upd = () => { const l = left(); $('.rv-left', art).textContent = l ? `Zbývá asi ${l} minut.` : '✓ Všechno hotovo.'; };
  upd();
  art.addEventListener('click', e => {
    const j = e.target.closest('a[data-j]');
    if (j) { e.preventDefault(); const el = document.getElementById(j.dataset.j); window.scrollTo(0, el.getBoundingClientRect().top + scrollY - BAR() - 8); return; }
    const b = e.target.closest('.fm-ok'); if (!b) return;
    const k = b.dataset.rk; if (done.has(k)) done.delete(k); else done.add(k);
    store.set('rvdone', { ids: [...done] });
    b.classList.toggle('on', done.has(k)); b.textContent = done.has(k) ? '✓ Hotovo' : 'Označit „hotovo“';
    const m = $(`.uc-map a[data-j="r-${k}"]`, art); if (m) m.classList.toggle('ok', done.has(k));
    upd();
  });
  ucWire(D, art);
  window.scrollTo(0, 0); setProgress();
}
async function renderStudyCh(id, tid, opts = {}) {
  const D = await studyPage('Studium'); if (!D) return;
  const i = D.chapters.findIndex(c => c.id === id);
  if (i < 0) return renderStudy();
  const c = D.chapters[i], done = ucDone()[id] || [];
  const sem = c.kind === 'sem', cl = sem ? 'Cvičení' : 'Přednáška', num = c.num || c.n;
  $('#bar-title').textContent = `${cl} ${num} · studium`;
  const fam = Object.fromEntries(D.families.map(f => [f.id, f]));
  const range = a => a.length ? `slidy ${a.length > 2 && a[a.length - 1] - a[0] === a.length - 1 ? a[0] + '–' + a[a.length - 1] : a.join(', ')}` : '';
  const fig = s => `<figure class="fm-slide"><img alt="Slide ${s}" data-fs="${id}/${String(s).padStart(2, '0')}.bin"><figcaption>Slide ${s}</figcaption></figure>`;
  const sameKind = D.chapters.filter(x => (x.kind || 'lec') === (c.kind || 'lec')), j = sameKind.indexOf(c);
  const nav = [sameKind[j - 1], sameKind[j + 1]];
  $('#main').innerHTML = `<article class="reader uc-page">
    <header class="uc-head"><b class="uc-num big">${sem ? 'C' : ''}${num}</b><h1>${esc(c.title)}</h1></header>
    <div class="uc-story">${c.story}</div>
    <nav class="uc-map"><div class="uc-lab">Mapa ${sem ? 'cvičení' : 'přednášky'}</div>${c.topics.map((t, k) => `<a href="#" data-j="t-${t.id}" class="${done.includes(t.id) ? 'ok' : ''}"><b>${k + 1}</b>${esc(t.title)}</a>`).join('')}</nav>
    ${c.topics.map((t, k) => `<section class="uc-topic" id="t-${t.id}">
      <div class="uc-th"><b class="uc-num">${k + 1}</b><div><h2>${esc(t.title)}</h2><small>${range(t.slides)}</small></div></div>
      ${t.slides.length ? `<details class="uc-slides"><summary>📄 Ukázat slidy z přednášky (${t.slides.length})</summary>${t.slides.map(fig).join('')}</details>` : ''}
      ${ucFill(t.html)}
      ${t.tags.length ? `<div class="uc-tags">${t.tags.filter(x => fam[x]).map(x => `<a href="#/p/c/${x}">${fam[x].icon} ${esc(fam[x].title)}</a>`).join('')}</div>` : ''}
      <button class="fm-ok${done.includes(t.id) ? ' on' : ''}" data-tk="${t.id}">${done.includes(t.id) ? '✓ Rozumím' : 'Označit „rozumím“'}</button>
    </section>`).join('')}
    ${c.exam ? `<section class="uc-topic uc-exam"><h2>🎯 ${sem ? 'Co z tohohle cvičení čekat u zkoušky' : 'Co z téhle přednášky čekat v testu'}</h2>${ucFill(c.exam)}</section>` : ''}
  </article>
  <nav class="pager">${nav[0] ? `<button data-go="#/p/${nav[0].id}"><small>← ${cl} ${nav[0].num || nav[0].n}</small><span>${esc(nav[0].title)}</span></button>` : '<button data-go="#/p"><small>← Zpět</small><span>Studium</span></button>'}
    ${nav[1] ? `<button class="next" data-go="#/p/${nav[1].id}"><small>${cl} ${nav[1].num || nav[1].n} →</small><span>${esc(nav[1].title)}</span></button>` : '<button class="next" data-go="#/p"><small>Hotovo →</small><span>Studium</span></button>'}</nav>`;
  const art = $('.reader', $('#main'));
  const jump = x => { const el = document.getElementById(x); if (el) window.scrollTo(0, el.getBoundingClientRect().top + scrollY - BAR() - 8); };
  art.addEventListener('click', e => {
    const j = e.target.closest('a[data-j]');
    if (j) { e.preventDefault(); store.set('uclast', `${id}/${j.dataset.j.slice(2)}`); return jump(j.dataset.j); }
    const im = e.target.closest('.fm-slide img');
    if (im && im.src) return openViewer({ pages: [`<img src="${im.src}" alt="${im.alt}" class="uc-zoom">`], label: im.alt });
    const b = e.target.closest('.fm-ok'); if (!b) return;
    const all = ucDone(), set = new Set(all[id] || []), k = b.dataset.tk;
    if (set.has(k)) set.delete(k); else set.add(k);
    all[id] = [...set]; store.set('ucdone', all); store.set('uclast', `${id}/${k}`);
    b.classList.toggle('on', set.has(k)); b.textContent = set.has(k) ? '✓ Rozumím' : 'Označit „rozumím“';
    const m = $(`.uc-map a[data-j="t-${k}"]`, art); if (m) m.classList.toggle('ok', set.has(k));
  });
  ucWire(D, art);
  fmLoadSlides(art);
  store.set('uclast', tid ? `${id}/${tid}` : id);
  window.scrollTo(0, 0); setProgress();
  if (tid) { jump('t-' + tid); setTimeout(() => jump('t-' + tid), 250); }
}
async function renderStudyFam(fid) {
  const D = await studyPage('Studium'); if (!D) return;
  const f = D.families.find(x => x.id === fid);
  if (!f) return renderStudy();
  $('#bar-title').textContent = f.title;
  const occ = D.chapters.flatMap(c => c.topics.filter(t => t.tags.includes(fid)).map(t => ({ c, t })));
  $('#main').innerHTML = `<article class="reader uc-page">
    <header class="uc-head"><b class="uc-num big">${f.icon}</b><h1>${esc(f.title)}</h1></header>
    <div class="uc-story">${f.lead}</div>
    <section class="uc-topic">${ucFill(f.html)}</section>
    ${occ.length ? `<section class="uc-topic"><h2>Kde všude to v předmětu je</h2><div class="uc-occ">${occ.map(o => `<a href="#/p/${o.c.id}/${o.t.id}"><b>${o.c.kind === 'sem' ? 'C' : 'L'}${o.c.num || o.c.n}</b>${esc(o.t.title)}</a>`).join('')}</div></section>` : ''}
  </article>
  <nav class="pager"><button data-go="#/p"><small>← Zpět</small><span>Studium</span></button></nav>`;
  ucWire(D, $('.reader', $('#main')));
  window.scrollTo(0, 0); setProgress();
}
function stepper(el, g) {
  const n = g.steps.length;
  el.innerHTML = `<div class="uc-gt">${esc(g.title)}</div><div class="uc-svg">${g.svg}</div>
    <div class="slide-nav"><button aria-label="Předchozí krok">‹</button><div class="dots">${g.steps.map(() => '<i></i>').join('')}</div>
    <span class="slide-count"></span><button aria-label="Další krok" class="nx">›</button></div><div class="uc-cap" aria-live="polite"></div>`;
  const [bPrev, bNext] = $$('.slide-nav button', el);
  let k = 0;
  const show = () => {
    const faded = new Set(g.steps.slice(0, k + 1).flatMap(s => s.fade));
    $$('.gs', el).forEach(x => {
      const s = +x.dataset.s;
      x.style.display = s <= k ? '' : 'none';
      x.style.opacity = faded.has(x.dataset.id) ? .18 : 1;
      x.classList.toggle('now', s === k && k > 0);
    });
    $('.uc-cap', el).innerHTML = g.steps[k].cap;
    $$('.dots i', el).forEach((d, j) => d.classList.toggle('on', j === k));
    $('.slide-count', el).textContent = `${k + 1} / ${n}`;
    bPrev.disabled = k === 0; bNext.disabled = k === n - 1;
  };
  bPrev.onclick = () => { if (k > 0) { k--; show(); } };
  bNext.onclick = () => { if (k < n - 1) { k++; show(); } };
  $('.uc-svg', el).onclick = () => { k = (k + 1) % n; show(); };
  show();
}

/* ---------- quiz trainer: questions of the same type as the homework quizzes ---------- */
let trainerData = null, trSess = null;
async function loadTrainer() {
  if (!trainerData) trainerData = await getJSON('data/trainer.json');
  // categories built from the (licensed) textbook are encrypted like the translation; add them once unlocked
  for (const e of trainerData.enc || []) {
    if (e.loaded || !state.key || trainerData.cats.some(c => c.id === e.id)) continue;
    try { trainerData.cats.push(JSON.parse(await decrypt(state.key, await getJSON(e.src)))); e.loaded = true; } catch (err) {}
  }
  return trainerData;
}
const trStats = () => store.get('trainer', {});
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
async function renderTrainer() {
  state.cur = { type: 'home', tab: 'tr' };
  $('#bar-title').textContent = 'Trenažér';
  const D = await loadTrainer(), st = trStats();
  const info = c => {
    const ids = c.q.map((_, i) => c.id + ':' + i), done = ids.filter(k => st[k]);
    const ok = done.filter(k => st[k].last).length;
    return { n: ids.length, done: done.length, ok, wrong: done.length - ok, fig: c.q.filter(q => q.svg || q.table).length };
  };
  const all = D.cats.reduce((s, c) => { const x = info(c); s.n += x.n; s.done += x.done; s.ok += x.ok; s.wrong += x.wrong; s.fig += x.fig; return s; }, { n: 0, done: 0, ok: 0, wrong: 0, fig: 0 });
  const units = c => {
    const us = [...new Set(c.q.map(q => q.unit).filter(Boolean))].sort((a, b) => a - b);
    return us.length ? `<div class="tr-btns tr-units">${us.map(u => `<button class="tr-go ghost" data-go="#/t/${c.id}/u${u}">Kap. ${u} (${c.q.filter(q => q.unit === u).length})</button>`).join('')}</div>` : '';
  };
  const card = c => {
    const x = info(c);
    return `<div class="unit-card tr-cat"><div class="u">${esc(c.name)}</div><div class="t">${esc(c.topic)}</div>
      <div class="hub-sub">${x.n} otázek · procvičeno ${x.done}${x.done ? ` · naposledy správně ${x.ok}/${x.done}` : ''}</div>
      <div class="meter"><i style="width:${Math.round(100 * x.ok / x.n)}%"></i></div>
      <div class="tr-btns"><button class="tr-go" data-go="#/t/${c.id}">▶ 10 náhodných</button>
      ${x.fig ? `<button class="tr-go ghost" data-go="#/t/${c.id}/fig">📈 Grafy a tabulky (${x.fig})</button>` : ''}
      <button class="tr-go ghost" data-go="#/t/${c.id}/all">Všech ${x.n}</button>
      ${x.wrong ? `<button class="tr-go ghost" data-go="#/t/${c.id}/wrong">Chyby (${x.wrong})</button>` : ''}</div>
      ${units(c)}</div>`;
  };
  $('#main').innerHTML = `<div class="home"><h1>Trenažér</h1>
    <p class="lead">Nové otázky stejného typu jako v domácích úkolech – na trénink na test. Otázky jsou anglicky jako v Moodlu,
    tlačítkem <b>CZ</b> si zobrazíš překlad. Po kontrole uvidíš u každé možnosti, proč je správně / špatně.</p>
    <button class="unit-card hub-card tr-mix" data-go="#/x"><div class="hub-ico">📝</div><div><div class="t">Závěrečný test nanečisto</div><div class="hub-sub">7 variant · 13 otázek, 40 bodů</div></div></button>
    <div class="unit-card tr-cat tr-mix"><div class="u">Mix všech úkolů</div><div class="t">Test nanečisto</div>
      <div class="hub-sub">${all.n} otázek celkem · procvičeno ${all.done} · naposledy správně ${all.ok}</div>
      <div class="tr-btns"><button class="tr-go" data-go="#/t/mix">▶ 15 náhodných ze všeho</button>
      ${all.fig ? `<button class="tr-go ghost" data-go="#/t/mix/fig">📈 15 s grafy a tabulkami</button>` : ''}
      ${all.wrong ? `<button class="tr-go ghost" data-go="#/t/mix/wrong">Všechny chyby (${all.wrong})</button>` : ''}</div></div>
    ${D.cats.map(card).join('')}
    ${(D.enc || []).filter(e => !D.cats.some(c => c.id === e.id)).map(e => `<div class="unit-card tr-cat"><div class="u">🔒 ${esc(e.name)}</div>
      <div class="t">${esc(e.topic)}</div><div class="hub-sub">${e.n} otázek · obsahuje český překlad učebnice, proto je pod heslem</div>
      <div class="tr-btns"><button class="tr-go" id="tr-unlock">Odemknout heslem</button></div></div>`).join('')}
    ${all.done ? '<p class="fine"><button class="linkish" id="tr-reset">Vymazat statistiky trenažéru</button></p>' : ''}</div>`;
  const ul = $('#tr-unlock'); if (ul) ul.onclick = async e => { e.stopPropagation(); if (await askPassword()) renderTrainer(); };
  const r = $('#tr-reset'); if (r) r.onclick = () => { if (confirm('Opravdu vymazat statistiky trenažéru?')) { store.set('trainer', {}); renderTrainer(); } };
  window.scrollTo(0, 0); setProgress();
}
async function startTrainer(cat, mode) {
  const D = await loadTrainer(), st = trStats();
  const cats = cat === 'mix' ? D.cats : D.cats.filter(c => c.id === cat);
  if (!cats.length) return renderTrainer();
  let pool = [];
  cats.forEach(c => c.q.forEach((q, i) => pool.push({ c, q, id: c.id + ':' + i })));
  if (mode === 'wrong') pool = pool.filter(x => st[x.id] && !st[x.id].last);
  if (mode === 'fig') pool = pool.filter(x => x.q.svg || x.q.table);
  if (/^u\d+$/.test(mode)) pool = pool.filter(x => x.q.unit === +mode.slice(1));
  // prefer questions not yet seen / answered wrong
  pool = shuffle(pool).sort((a, b) => (st[a.id] ? (st[a.id].last ? 2 : 1) : 0) - (st[b.id] ? (st[b.id].last ? 2 : 1) : 0));
  const n = mode === 'all' || mode === 'wrong' || /^u\d+$/.test(mode) ? pool.length : cat === 'mix' ? 15 : mode === 'fig' ? 12 : 10;
  // options are shuffled like in Moodle, except panel labels such as "(a)" that must keep their order
  const order = q => { const k = q.opts.map((_, i) => i); return q.opts.every(o => /^\([a-z]\)$/i.test(o.en.trim())) ? k : shuffle(k); };
  const list = shuffle(pool.slice(0, n)).map(x => ({ ...x, order: order(x.q) }));
  if (!list.length) return renderTrainer();
  trSess = { cat, mode, list, i: 0, score: 0, res: [] };
  renderTrQ();
}
function renderTrQ() {
  const S = trSess; if (!S) return renderTrainer();
  state.cur = { type: 'home', tab: 'tr' };
  if (S.i >= S.list.length) return renderTrEnd();
  const it = S.list[S.i], q = it.q, cz = store.get('trCs', false);
  $('#bar-title').textContent = `Trenažér · ${S.i + 1}/${S.list.length}`;
  const opts = it.order.map((k, j) => {
    const o = q.opts[k];
    return `<li class="tr-opt" data-k="${k}"><span class="tr-box"></span><span class="tr-l">${String.fromCharCode(97 + j)}.</span>
      <span class="tr-t">${o.en}${cz ? `<span class="tr-cs">${o.cs}</span>` : ''}</span></li>`;
  }).join('');
  $('#main').innerHTML = `<div class="home trq">
    <div class="tr-head"><span class="tr-chip">${esc(it.c.name.replace('Otázky jako z ', ''))}</span><span class="tr-topic">${esc(q.t || '')}</span>
      <button class="tr-cz${cz ? ' on' : ''}" title="Český překlad">CZ</button></div>
    <div class="tr-prog"><i style="width:${Math.round(100 * S.i / S.list.length)}%"></i></div>
    <div class="tr-card"><p class="tr-stem">${q.en}</p>${cz ? `<p class="tr-stem cs">${q.cs}</p>` : ''}
      ${q.table ? `<div class="tr-table">${q.table}</div>` : ''}${q.svg ? `<div class="tr-fig">${q.svg}</div>` : ''}
      <ul class="tr-opts">${opts}</ul>
      <div class="tr-fb" hidden></div>
      <div class="tr-actions"><button class="tr-go" id="tr-check">Zkontrolovat</button>
      <button class="tr-go ghost" id="tr-quit">Ukončit</button></div></div></div>`;
  $$('.tr-opt').forEach(li => li.onclick = () => { if (!$('.trq').classList.contains('done')) li.classList.toggle('picked'); });
  $('.tr-cz').onclick = () => { store.set('trCs', !cz); const picked = $$('.tr-opt.picked').map(l => l.dataset.k); const done = $('.trq').classList.contains('done'); renderTrQ(); picked.forEach(k => $(`.tr-opt[data-k="${k}"]`).classList.add('picked')); if (done) checkTrQ(true); };
  $('#tr-quit').onclick = () => { S.list = S.list.slice(0, S.i); renderTrEnd(); };
  $('#tr-check').onclick = () => checkTrQ(false);
  window.scrollTo(0, 0);
}
function checkTrQ(again) {
  const S = trSess, it = S.list[S.i], q = it.q;
  const lis = $$('.tr-opt');
  if (!again && !lis.some(l => l.classList.contains('picked'))) { toast('Vyber aspoň jednu možnost'); return; }
  let right = true;
  lis.forEach(li => {
    const o = q.opts[+li.dataset.k], picked = li.classList.contains('picked');
    if (o.ok !== picked) right = false;
    li.classList.add(o.ok ? 'is-ok' : (picked ? 'is-bad' : 'is-no'));
    li.insertAdjacentHTML('beforeend', `<span class="tr-why"><b>${o.ok ? '✓ Správně' : '✗ Špatně'}${picked ? ' · tvoje volba' : ''}:</b> ${o.why}</span>`);
  });
  $('.trq').classList.add('done');
  if (!again) {
    S.res[S.i] = right; if (right) S.score++;
    const st = trStats(), r = st[it.id] || { n: 0, ok: 0 };
    r.n++; if (right) r.ok++; r.last = right; st[it.id] = r; store.set('trainer', st);
  } else right = S.res[S.i];
  const fb = $('.tr-fb'); fb.hidden = false;
  fb.className = 'tr-fb ' + (right ? 'ok' : 'bad');
  fb.innerHTML = (right ? '<b>✓ Správně!</b>' : '<b>✗ Ne úplně.</b> Správně: ' + $$('.tr-opt.is-ok .tr-l').map(x => x.textContent.replace('.', '')).join(', '))
    + (q.tip ? `<div class="tr-tip">💡 ${q.tip}</div>` : '');
  const b = $('#tr-check'); b.textContent = S.i + 1 < S.list.length ? 'Další otázka →' : 'Výsledek';
  b.onclick = () => { S.i++; renderTrQ(); };
}
function renderTrEnd() {
  const S = trSess; if (!S) return renderTrainer();
  const n = S.res.filter(x => x != null).length;
  const pct = n ? Math.round(100 * S.score / n) : 0;
  const wrong = S.list.filter((_, i) => S.res[i] === false);
  $('#bar-title').textContent = 'Trenažér · výsledek';
  $('#main').innerHTML = `<div class="home"><h1>${n ? `${S.score} / ${n}` : 'Bez odpovědí'}</h1>
    <p class="lead">${!n ? '' : pct >= 85 ? 'Výborně, tohle téma máš v malíčku. 🎉' : pct >= 60 ? 'Dobrý základ – projdi si chyby a zkus to znovu.' : 'Tohle chce ještě potrénovat. Projdi vysvětlení u chyb a zopakuj kolo.'}</p>
    ${n ? `<div class="tr-prog big"><i style="width:${pct}%"></i></div>` : ''}
    ${wrong.length ? `<h3>Chyby v tomto kole</h3><ul class="tr-miss">${wrong.map(x => `<li><span class="tr-chip">${esc(x.c.name.replace('Otázky jako z ', ''))}</span> ${esc(x.q.t || '')}</li>`).join('')}</ul>` : ''}
    <div class="tr-btns">${wrong.length ? '<button class="tr-go" id="tr-redo">Zopakovat chyby</button>' : ''}
      <button class="tr-go${wrong.length ? ' ghost' : ''}" data-go="#/t/${S.cat}" id="tr-again">Nové kolo</button>
      <button class="tr-go ghost" data-go="#/t">Zpět na kategorie</button></div></div>`;
  const rd = $('#tr-redo');
  if (rd) rd.onclick = () => { trSess = { ...S, list: shuffle(wrong).map(x => ({ ...x, order: x.q.opts.every(o => /^\([a-z]\)$/i.test(o.en.trim())) ? x.order : shuffle(x.order) })), i: 0, score: 0, res: [] }; renderTrQ(); };
  const ag = $('#tr-again'); ag.onclick = e => { e.stopPropagation(); startTrainer(S.cat, S.mode === 'wrong' ? '' : S.mode); };
  window.scrollTo(0, 0); setProgress();
}

/* ---------- practice final exams: 5 variants, 13 questions, 40 points (encrypted) ---------- */
let examData = null;
async function loadExam() {
  if (examData) return examData;
  const d = await getJSON('data/exam.json');
  if (!state.key && !(await askPassword())) return null;
  examData = JSON.parse(await decrypt(state.key, d));
  return examData;
}
const EXQ = 13, EXP = 40 / EXQ;
const examStore = () => store.get('exam3', {});
const exSave = (id, a) => { const all = examStore(); all[id] = a; store.set('exam3', all); };
const exPts = x => String(Math.round(x * 10) / 10).replace('.', ',');
// each correct pick is worth its share of the question's points (40/13); no more options can be picked than are correct
function exScore(q, picks) {
  // pravidlo ze zkoušky: správná možnost + EXP/n, nesprávná − EXP/m (m = počet nesprávných); označit všechno = 0; pod nulu nejde
  const n = q.opts.filter(o => o.ok).length, m = q.opts.length - n;
  const good = picks.filter(k => q.opts[k].ok).length, bad = picks.length - good;
  return Math.max(0, EXP * good / n - EXP * bad / m);
}
async function renderExamList() {
  state.cur = { type: 'home', tab: 'tr' };
  $('#bar-title').textContent = 'Závěrečný test';
  const st = examStore();
  const card = id => {
    const a = st[id], n = a ? a.pick.filter(p => p.length).length : 0;
    const sub = !a || !a.pick.length ? '13 otázek · 40 bodů' : a.done ? `hotovo · ${exPts(a.score)} / 40 bodů` : `rozpracováno · zodpovězeno ${n} / ${EXQ}`;
    return `<button class="unit-card hub-card" data-go="#/x/${id}"><div class="hub-ico">${id}</div>
      <div><div class="t">Varianta ${id}</div><div class="hub-sub">${sub}${a && a.best != null ? ` · nejlépe ${exPts(a.best)}` : ''}</div>
      ${a && a.done ? `<div class="meter"><i style="width:${Math.round(a.score / 0.4)}%"></i></div>` : ''}</div></button>`;
  };
  $('#main').innerHTML = `<div class="home"><h1>Závěrečný test nanečisto</h1>
    <p class="lead">7 variant: v každé 13 otázek za celkem 40 bodů, z toho 9 z přednášek a 4 ze cvičení, promíchaně. <b>A–E</b> vynechávají vždy jiné přednášky a jedno cvičení, dohromady pokrývají všechno. <b>F a G</b> jsou sestavené z toho, co ti nešlo: externality a vyjednávání, daně, elasticita a sklon ze dvou bodů, mezičasová volba a trh práce.
    Otázky jsou anglicky. Vysvětlení se ukážou až po odevzdání.</p>
    ${['A', 'B', 'C', 'D', 'E', 'F', 'G'].map(card).join('')}
    <p class="fine">Bodování v aplikaci: jako u zkoušky: každá správně označená možnost přidá poměrnou část z bodů za otázku (40 / 13 ≈ 3,1), každá nesprávně označená stejně jako ve zkoušce body ubere
    (označíš-li všechny možnosti, máš za otázku 0; pod nulu se otázka nedostane). Označit můžeš libovolný počet možností. Otázky nejsou z ostrých testů, jsou sestavené podle stylu kvízů a látky.</p></div>`;
  window.scrollTo(0, 0); setProgress();
}
async function renderExam(id) {
  const D = await loadExam();
  if (!D) return renderExamList();
  const V = D.variants.find(v => v.id === id);
  if (!V) return renderExamList();
  let a = examStore()[id];
  if (!a || a.pick.length !== V.q.length) {
    a = { ord: V.q.map(q => shuffle(q.opts.map((_, i) => i))), pick: V.q.map(() => []), done: false, best: a ? a.best : null };
    exSave(id, a);
  }
  state.cur = { type: 'home', tab: 'tr' };
  $('#bar-title').textContent = `Závěrečný test · ${id}`;
  const scores = V.q.map((q, i) => exScore(q, a.pick[i]));
  const qs = V.q.map((q, i) => {
    const n = q.opts.filter(o => o.ok).length;
    const opts = a.ord[i].map((k, j) => {
      const o = q.opts[k], picked = a.pick[i].includes(k);
      const cls = (picked ? ' picked' : '') + (a.done ? (o.ok ? ' is-ok' : picked ? ' is-bad' : ' is-no') : '');
      return `<li class="tr-opt${cls}" data-i="${i}" data-k="${k}"><span class="tr-box${n === 1 ? ' one' : ''}"></span><span class="tr-l">${String.fromCharCode(97 + j)}.</span>
        <span class="tr-t">${esc(o.en)}${a.done && o.why ? `<span class="tr-ow ${o.ok ? 'ok' : 'no'}"><b>${o.ok ? '✓ Platí:' : '✗ Neplatí:'}</b> ${esc(o.why)}${picked ? (o.ok ? ' <i>(správně jsi to označil(a))</i>' : ' <i>(tohle jsi označil(a) chybně)</i>') : (o.ok ? ' <i>(tohle jsi neoznačil(a))</i>' : '')}</span>` : ''}</span></li>`;
    }).join('');
    const fb = !a.done ? '' : `<div class="tr-fb ${scores[i] > EXP - 1e-9 ? 'ok' : 'bad'}"><b>${scores[i] > EXP - 1e-9 ? '✓' : '✗'} ${exPts(scores[i])} / ${exPts(EXP)} b.</b>
      <div class="tr-tip">💡 ${q.why}</div>${q.sol ? `<div class="ex-solh">📈 Jak na to graficky, krok za krokem</div><div class="uc-g ex-sol" data-sol="${i}"></div>` : ''}<div class="ex-src">${q.area[0] === 'S' ? 'Cvičení' : 'Přednáška'} ${+q.area.slice(1)} · ${esc(q.t)}</div></div>`;
    return `<div class="tr-card ex-q"><div class="ex-n">Question ${i + 1}</div>
      <p class="tr-stem">${esc(q.en)}</p>
      <p class="ex-how">${n === 1 ? 'Choose one answer.' : `There are ${n} correct answers.`}</p>
      ${q.table ? `<div class="tr-table">${q.table}</div>` : ''}${q.svg ? `<div class="uc-g"><div class="uc-svg">${q.svg}</div></div>` : ''}
      <ul class="tr-opts">${opts}</ul>${fb}</div>`;
  }).join('');
  $('#main').innerHTML = `<div class="home trq ex${a.done ? ' done' : ''}">
    ${a.done ? `<h1>${exPts(a.score)} / 40 bodů</h1><p class="lead">Plně správně ${scores.filter(x => x > EXP - 1e-9).length} z ${EXQ} otázek.</p>
      <div class="tr-prog big"><i style="width:${Math.round(a.score / 0.4)}%"></i></div>` : `<h1>Varianta ${id}</h1>`}
    ${qs}
    <div class="tr-actions">${a.done ? '<button class="tr-go" id="ex-new">Zkusit znovu</button>' : '<button class="tr-go" id="ex-send">Odevzdat test</button>'}
      <button class="tr-go ghost" data-go="#/x">Všechny varianty</button></div>
    ${a.done ? '' : '<p class="fine ex-count"></p>'}</div>`;
  $$('.ex-sol').forEach(el => stepper(el, V.q[+el.dataset.sol].sol));
  const count = () => { const c = $('.ex-count'); if (c) c.textContent = `Zodpovězeno ${a.pick.filter(p => p.length).length} / ${EXQ}`; };
  count();
  $$('.ex .tr-opt').forEach(li => li.onclick = () => {
    if (a.done) return;
    const i = +li.dataset.i, k = +li.dataset.k, n = V.q[i].opts.filter(o => o.ok).length;
    let p = a.pick[i];
    if (p.includes(k)) p = p.filter(x => x !== k);
    else if (n === 1) p = [k];
    else p = [...p, k];
    a.pick[i] = p; exSave(id, a); count();
    $$(`.ex .tr-opt[data-i="${i}"]`).forEach(x => x.classList.toggle('picked', p.includes(+x.dataset.k)));
  });
  const send = $('#ex-send');
  if (send) send.onclick = () => {
    const open = a.pick.filter(p => !p.length).length;
    if (open && !confirm(`Nezodpovězené otázky: ${open}. Opravdu odevzdat?`)) return;
    a.done = true; a.score = V.q.reduce((s, q, i) => s + exScore(q, a.pick[i]), 0);
    a.best = Math.max(a.best || 0, a.score); exSave(id, a);
    renderExam(id);
  };
  const again = $('#ex-new');
  if (again) again.onclick = () => { exSave(id, { pick: [], best: a.best }); renderExam(id); };
  window.scrollTo(0, 0); setProgress();
}

const deckCache = {}, blobCache = {};
async function loadDeck(id) {
  if (deckCache[id]) return deckCache[id];
  let d = await getJSON(`data/decks/${id}.json`);
  if (d.ct) {
    if (!state.key && !(await askPassword())) return null;
    d = JSON.parse(await decrypt(state.key, d));
  }
  deckCache[id] = d;
  return d;
}
async function slideImg(d, src) {
  if (!d.enc) return src;
  if (blobCache[src]) return blobCache[src];
  const buf = new Uint8Array(await (await fetch('data/decks/' + src)).arrayBuffer());
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, state.key, buf.slice(12));
  return (blobCache[src] = URL.createObjectURL(new Blob([pt], { type: src.endsWith('.png') ? 'image/png' : 'image/webp' })));
}
function slideHtml(sl, i, lang) {
  const cs = lang === 'cs' && sl.cs;
  const tag = { extra: '★ Navíc – není z originálu', excel: 'Excel' }[sl.k] || '';
  const num = sl.k === 'orig' ? `<span class="slide-no">${sl.no || i + 1}</span>` : '';
  const title = sl.k === 'orig' ? (cs ? sl.title_cs : sl.title) : sl.title;
  let text = '';
  if (sl.k === 'orig') {
    if (cs) text = `<div class="slide-text">${sl.title_cs ? `<h4>${sl.title_cs}</h4>` : ''}${sl.cs}</div>`;
    else if (sl.en && !sl.img) text = `<div class="slide-text">${sl.title ? `<h4>${sl.title}</h4>` : ''}${sl.en}</div>`;
    else if (sl.en) text = `<details class="slide-en"><summary>Text slidu</summary><div class="slide-text">${sl.en}</div></details>`;
  }
  return `<section class="slide slide-${sl.k}" data-t="${i}">
    <div class="slide-head">${num}${tag ? `<span class="tag">${tag}</span>` : ''}${title && sl.k !== 'orig' ? `<b>${title}</b>` : ''}<button class="slide-full" aria-label="Celá obrazovka">⛶</button></div>
    ${sl.img ? `<div class="slide-img"><img data-src="${esc(sl.img)}" alt="${esc(sl.title || 'Slide ' + (sl.no || i + 1))}"></div>` : ''}
    ${text}
    ${sl.html ? `<div class="slide-html">${sl.html}</div>` : ''}
  </section>`;
}
async function renderDeck(id, opts = {}) {
  const main = $('#main');
  main.innerHTML = '<div class="loading">Načítám…</div>';
  const p = await portalInfo();
  let kind = 'lec', meta = null;
  for (const k of Object.keys(KINDS)) { const f = p[k].find(x => x.id === id); if (f) { kind = k; meta = f; } }
  const d = await loadDeck(id).catch(() => null);
  if (!d) { main.innerHTML = '<div class="loading">Tento materiál se nepodařilo otevřít.</div>'; return; }
  state.cur = { type: 'deck', id, tab: kind, title: d.title };
  $('#bar-title').textContent = d.title;
  const lang = state.lang;
  main.innerHTML = `<article class="reader deck">
    <h1><strong>${esc((meta && meta.label) || KINDS[kind].one)}</strong>${esc((lang === 'cs' && d.title_cs) || d.title)}</h1>
    ${d.intro ? `<p class="subheadline">${d.intro}</p>` : ''}
    <button class="deck-play">▶ Prezentační režim</button>
    ${d.slides.map((sl, i) => slideHtml(sl, i, lang)).join('')}
  </article>
  <nav class="pager"><button data-go="#/${kind}"><small>← Zpět</small><span>${KINDS[kind].name}</span></button></nav>`;
  const art = $('.reader', main);
  // decrypt / load images lazily as they approach the viewport
  const io = new IntersectionObserver(es => es.forEach(async e => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    try { e.target.src = await slideImg(d, e.target.dataset.src); } catch (err) {}
  }), { rootMargin: '1200px 0px' });
  $$('img[data-src]', art).forEach(im => io.observe(im));
  $('.deck-play', art).onclick = () => {
    const s = $$('.slide', art).findIndex(x => x.getBoundingClientRect().bottom > 80);
    openDeckViewer(d, Math.max(0, s));
  };
  art.addEventListener('click', e => {
    const t = e.target.closest('.slide-img, .slide-full'); if (!t) return;
    openDeckViewer(d, +t.closest('.slide').dataset.t);
  });
  renderMath(art);
  enhance(art);
  // remember which slides were seen
  const seenAll = store.get('deckseen', {}); const set = new Set(seenAll[id] || []);
  const so = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { set.add(+e.target.dataset.t); seenAll[id] = [...set]; store.set('deckseen', seenAll); }
  }), { threshold: 0.5 });
  $$('.slide', art).forEach(s => so.observe(s));
  afterRender(opts);
}

/* ---------------- fullscreen viewer: presentation mode, Excel guides, workbook ---------------- */
let vw = null;
function openViewer({ pages, start = 0, label = '', onShow }) {
  closeViewer(true);
  const el = document.createElement('div');
  el.className = 'viewer';
  el.innerHTML = `<div class="vw-top"><span class="vw-label">${esc(label)}</span><span class="vw-count"></span>
    <button class="vw-close" aria-label="Zavřít">×</button></div>
    <div class="vw-track">${pages.map((h, i) => `<div class="vw-page" data-i="${i}"><div class="vw-inner">${h}</div></div>`).join('')}</div>
    ${pages.length > 1 ? '<button class="vw-nav prev" aria-label="Předchozí">‹</button><button class="vw-nav next" aria-label="Další">›</button>' : ''}`;
  document.body.appendChild(el); document.body.classList.add('vw-open');
  const track = $('.vw-track', el), n = pages.length;
  const cur = () => Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
  let idx = start, t;
  const show = i => { idx = i; $('.vw-count', el).textContent = n > 1 ? `${i + 1} / ${n}` : ''; if (onShow) onShow(i, el); };
  const go = i => { i = Math.max(0, Math.min(n - 1, i)); track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' }); };
  track.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(() => { const i = cur(); if (i !== idx) show(i); }, 80); }, { passive: true });
  if (n > 1) { $('.prev', el).onclick = () => go(idx - 1); $('.next', el).onclick = () => go(idx + 1); }
  $('.vw-close', el).onclick = () => closeViewer();
  const key = e => {
    if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); go(idx + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(idx - 1); }
    else if (e.key === 'Escape') closeViewer();
  };
  const rs = () => { track.scrollLeft = idx * track.clientWidth; };
  document.addEventListener('keydown', key); addEventListener('resize', rs);
  vw = { el, key, rs };
  requestAnimationFrame(() => { track.scrollLeft = start * track.clientWidth; show(start); });
  if (el.requestFullscreen && matchMedia('(pointer: fine)').matches) el.requestFullscreen().catch(() => {});
  history.pushState({ viewer: 1 }, '', location.href);
  return el;
}
function closeViewer(silent) {
  if (!vw) return;
  document.removeEventListener('keydown', vw.key); removeEventListener('resize', vw.rs); removeEventListener('orientationchange', vw.rs);
  try { screen.orientation?.unlock?.(); } catch (e) {}
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  vw.el.remove(); vw = null; document.body.classList.remove('vw-open');
  if (!silent && history.state && history.state.viewer) history.back();
}
addEventListener('popstate', () => { if (vw) closeViewer(true); });

/* presentation mode: landscape stage like a native slideshow; in portrait the stage is rotated 90°
   so the slide uses the whole screen (works with iOS orientation lock, where the Screen Orientation API is unavailable) */
function presSlide(sl, lang) {
  const cs = lang === 'cs' && sl.cs;
  if (sl.k === 'orig' && sl.img) {
    const note = cs ? `${sl.title_cs ? `<h4>${sl.title_cs}</h4>` : ''}${sl.cs}` : '';
    return `<div class="pr-img"><img data-src="${esc(sl.img)}" alt=""></div>${note ? `<div class="pr-note">${note}</div>` : ''}`;
  }
  const tag = { extra: '★ Navíc – není z originálu', excel: 'Excel' }[sl.k];
  const title = sl.k === 'orig' ? (cs ? sl.title_cs : sl.title) : sl.title;
  const body = sl.k === 'orig' ? (cs ? sl.cs : sl.en) : sl.html;
  return `<div class="pr-card"><div class="pr-card-in">${tag ? `<span class="tag">${tag}</span>` : ''}${title ? `<h3>${title}</h3>` : ''}<div class="slide-html">${body || ''}</div></div></div>`;
}
function openDeckViewer(d, start) {
  closeViewer(true);
  const lang = state.lang, n = d.slides.length;
  let notes = false;
  try { notes = localStorage.getItem('econ:prNotes') === '1'; } catch (e) {}
  const hasNotes = d.slides.some(sl => lang === 'cs' && sl.k === 'orig' && sl.img && sl.cs);
  const el = document.createElement('div');
  el.className = 'pres' + (notes ? ' notes-on' : '');
  el.innerHTML = `<div class="pr-stage"><div class="pr-track">${d.slides.map((sl, i) => `<div class="pr-page" data-i="${i}">${presSlide(sl, lang)}</div>`).join('')}</div>
    <div class="pr-ui"><div class="pr-top"><span class="pr-label">${esc((lang === 'cs' && d.title_cs) || d.title)}</span><span class="pr-count"></span>
      ${hasNotes ? '<button class="pr-btn pr-cz" aria-label="Český překlad">CZ</button>' : ''}<button class="pr-btn pr-x" aria-label="Zavřít">×</button></div>
      <div class="pr-hint">Klepni vpravo / vlevo nebo táhni prstem · klepnutím doprostřed skryješ ovládání</div></div>
    <div class="pr-bar"><i></i></div></div>`;
  document.body.appendChild(el); document.body.classList.add('vw-open');
  const stage = $('.pr-stage', el), track = $('.pr-track', el);
  let idx = Math.max(0, Math.min(n - 1, start)), W = 0, H = 0, rot = false, hideT;
  const layout = () => {
    const vw_ = innerWidth, vh_ = innerHeight;
    rot = vh_ > vw_;
    W = rot ? vh_ : vw_; H = rot ? vw_ : vh_;
    Object.assign(stage.style, { width: W + 'px', height: H + 'px', transform: rot ? `translateX(${vw_}px) rotate(90deg)` : 'none' });
    el.classList.toggle('rot', rot);
    $$('.pr-card-in', el).forEach(c => {
      const s = Math.min(W / 960, H / 540) * .96;
      c.style.transform = `translate(-50%,-50%) scale(${s})`;
    });
    place(0, false);
  };
  const place = (dx, anim) => {
    track.style.transition = anim ? 'transform .28s cubic-bezier(.2,.7,.2,1)' : 'none';
    track.style.transform = `translateX(${-idx * W + dx}px)`;
  };
  const load = () => {
    for (const j of [idx - 1, idx, idx + 1, idx + 2]) {
      const im = $(`.pr-page[data-i="${j}"] img[data-src]`, el);
      if (im && !im.src) slideImg(d, im.dataset.src).then(u => { im.src = u; }).catch(() => {});
    }
    $('.pr-count', el).textContent = `${idx + 1} / ${n}`;
    $('.pr-bar i', el).style.width = ((idx + 1) / n * 100) + '%';
    const s = $$('.slide')[idx]; if (s) s.scrollIntoView({ block: 'start' });
  };
  const go = i => { idx = Math.max(0, Math.min(n - 1, i)); place(0, true); load(); };
  const ui = show => { el.classList.toggle('ui-on', show); clearTimeout(hideT); if (show) hideT = setTimeout(() => el.classList.remove('ui-on'), 3000); };
  // gestures: pointer coordinates are converted to stage coordinates (rotated in portrait)
  let p0 = null;
  const pt = e => rot ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY };
  stage.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    const p = pt(e);
    p0 = { ...p, t: Date.now(), mode: null, sc: e.target.closest('.pr-card-in, .pr-note'), top: 0 };
    if (p0.sc) p0.top = p0.sc.scrollTop;
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', e => {
    if (!p0) return;
    const p = pt(e), dx = p.x - p0.x, dy = p.y - p0.y;
    if (!p0.mode && Math.hypot(dx, dy) > 8) p0.mode = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    if (p0.mode === 'x') {
      const edge = (idx === 0 && dx > 0) || (idx === n - 1 && dx < 0);
      place(edge ? dx / 3 : dx, false);
    } else if (p0.mode === 'y' && p0.sc) {
      const s = p0.sc.matches('.pr-card-in') ? (parseFloat(p0.sc.style.transform.match(/scale\(([\d.]+)/)?.[1]) || 1) : 1;
      p0.sc.scrollTop = p0.top - dy / s;
    }
  });
  const end = e => {
    if (!p0) return;
    const p = pt(e), dx = p.x - p0.x, dt = Date.now() - p0.t, mode = p0.mode;
    p0 = null;
    if (mode === 'x') {
      if (dx < -W * .15 || (dx < -30 && dt < 300)) go(idx + 1);
      else if (dx > W * .15 || (dx > 30 && dt < 300)) go(idx - 1);
      else place(0, true);
    } else if (!mode) {
      if (p.x > W * .7) go(idx + 1);
      else if (p.x < W * .3) go(idx - 1);
      else ui(!el.classList.contains('ui-on'));
    }
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', () => { p0 = null; place(0, true); });
  stage.addEventListener('wheel', e => {
    const sc = e.target.closest('.pr-card-in, .pr-note');
    if (sc && sc.scrollHeight > sc.clientHeight + 2) return;
    if (Math.abs(e.deltaX) > 30 || Math.abs(e.deltaY) > 30) { e.preventDefault(); go(idx + ((e.deltaX || e.deltaY) > 0 ? 1 : -1)); }
  }, { passive: false });
  $('.pr-x', el).onclick = () => closeViewer();
  if (hasNotes) $('.pr-cz', el).onclick = () => {
    notes = !notes; el.classList.toggle('notes-on', notes);
    try { localStorage.setItem('econ:prNotes', notes ? '1' : '0'); } catch (e) {}
    ui(true);
  };
  const key = e => {
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); go(idx + 1); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); go(idx - 1); }
    else if (e.key === 'Home') go(0); else if (e.key === 'End') go(n - 1);
    else if (e.key === 'Escape') closeViewer();
  };
  const rs = () => setTimeout(layout, 60);
  document.addEventListener('keydown', key); addEventListener('resize', rs); addEventListener('orientationchange', rs);
  vw = { el, key, rs };
  renderMath(el); enhance(el);
  layout(); load(); ui(true);
  // Android/desktop: real fullscreen + landscape lock where supported (no-op on iPhone, the rotation above covers it)
  if (el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).then(() => {}, () => {});
  history.pushState({ viewer: 1 }, '', location.href);
}

/* step-by-step Excel guide: <div class="xl-guide" data-title="…"><section class="g-step">…</section>…</div> */
function openGuide(g) {
  const steps = $$('.g-step', g).map(x => `<div class="g-step">${x.innerHTML}</div>`);
  const el = openViewer({ pages: steps, label: '🧭 ' + (g.dataset.title || 'Přesný postup v Excelu') });
  renderMath(el);
}

/* full workbook preview, data/decks/<deck>/wb_<name>.json (encrypted) */
const wbCache = {};
async function loadWorkbook(path) {
  if (!wbCache[path]) wbCache[path] = getJSON(`data/decks/${path}.json`).then(async e => JSON.parse(await decrypt(state.key, e)));
  return wbCache[path];
}
const colName = i => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
async function openWorkbook(path, title) {
  let wb;
  try { wb = await loadWorkbook(path); } catch (e) { toast('Soubor se nepodařilo otevřít.'); return; }
  const el = openViewer({ pages: ['<div class="wb"></div>'], label: '📗 ' + (title || wb.name) });
  const box = $('.wb', el);
  const draw = si => {
    const sh = wb.sheets[si];
    const nc = Math.max(1, ...sh.rows.map(r => r.length));
    let h = `<div class="xl-fx"><b class="wb-ref">A1</b><i>fx</i><code class="wb-f"></code></div><div class="wb-grid"><table><tr><th class="rh"></th>`;
    for (let c = 0; c < nc; c++) h += `<th>${colName(c)}</th>`;
    h += '</tr>';
    sh.rows.forEach((r, ri) => {
      h += `<tr><th class="rh">${ri + 1}</th>`;
      for (let c = 0; c < nc; c++) {
        const v = r[c];
        if (v == null) { h += '<td></td>'; continue; }
        const o = typeof v === 'object' ? v : { v };
        const cls = [o.t ? 't' : '', o.f ? 'f' : ''].join(' ').trim();
        h += `<td${cls ? ` class="${cls}"` : ''}${o.bg ? ` style="background:${o.bg}"` : ''} data-r="${ri}" data-c="${c}">${esc(String(o.v ?? ''))}</td>`;
      }
      h += '</tr>';
    });
    h += `</table></div>${sh.note ? `<div class="wb-note">${esc(sh.note)}</div>` : ''}<div class="wb-tabs">${wb.sheets.map((x, i) => `<button data-s="${i}"${i === si ? ' class="on"' : ''}>${esc(x.name)}</button>`).join('')}</div>`;
    box.innerHTML = h;
    $$('.wb-tabs button', box).forEach(b => b.onclick = () => draw(+b.dataset.s));
    $('.wb-grid', box).onclick = e => {
      const td = e.target.closest('td[data-r]'); if (!td) return;
      $$('td.on', box).forEach(x => x.classList.remove('on')); td.classList.add('on');
      const o = sh.rows[+td.dataset.r][+td.dataset.c];
      $('.wb-ref', box).textContent = colName(+td.dataset.c) + (+td.dataset.r + 1);
      $('.wb-f', box).textContent = o && typeof o === 'object' && o.f ? o.f : String(o && typeof o === 'object' ? o.v ?? '' : o ?? '');
    };
  };
  draw(0);
}

/* ---------------- boot ---------------- */
async function boot() {
  applyTheme(); applySize();
  bind();
  try { await loadToc(); } catch (e) { $('#main').innerHTML = '<div class="loading">Nepodařilo se načíst obsah. Jsi online?</div>'; return; }
  await restoreKey();
  if (state.lang === 'cs' && !state.key) state.lang = 'en';
  if (state.lang === 'cs') await loadTitles();
  setLangButtons();
  // reopen exactly where the reader left off
  const pos = store.get('pos', null);
  if (!location.hash || location.hash === '#' ) {
    if (pos && (pos.type === 'extra' || pos.type === 'deck' || state.secIndex[pos.id])) {
      pendingOpts = { a: pos.a, off: pos.off, y: pos.y };
      history.replaceState(null, '', itemHash(pos));
    }
  } else if (pos && location.hash === itemHash(pos)) {
    pendingOpts = { a: pos.a, off: pos.off, y: pos.y };
  }
  await route();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
boot();
})();
