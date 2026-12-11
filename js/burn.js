// The Burn's nutrition screens.
//   foodTab:  for members on The Burn. Their targets, today's plan from their coach, and a food log
//             with search, barcode scanning (Open Food Facts) and quick add.
//   burnTab:  for coaches and admins. Every Burn client in green, amber or red against their targets,
//             then per client: set targets, see what they ate, and write their meal plan.
// Who can see what is enforced by the database (supabase/005_burn_nutrition.sql), not just here.
import * as db from './portal.js';
import * as food from './food.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const { iso, addDays, monday } = db;
const parseDay = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dayLabel = (d, long) => d.toLocaleDateString('en-GB', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' });
const MEALS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner'], ['snacks', 'Snacks']];
const MEAL = Object.fromEntries(MEALS);
const r0 = (v) => Math.round(+v || 0);
const r1 = (v) => Math.round((+v || 0) * 10) / 10;
const kc = (v) => r0(v).toLocaleString('en-GB');
const g = (v) => `${r1(v)}g`;
const sum = (rows) => rows.reduce((a, x) => ({ kcal: a.kcal + (+x.kcal || 0), protein: a.protein + (+x.protein || 0), carbs: a.carbs + (+x.carbs || 0), fat: a.fat + (+x.fat || 0) }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
const macroLine = (x) => `${kc(x.kcal)} kcal · P ${r0(x.protein)} · C ${r0(x.carbs)} · F ${r0(x.fat)}`;
const todayIso = () => iso(new Date());

let H = null; // helpers from app.js: flash, nice, armed, gen, me
export function init(helpers) { H = helpers; }

// ============================================================================
// Member: Nutrition
// ============================================================================
let FDAY = todayIso();
export async function foodTab() {
  const g0 = H.gen(), me = H.me();
  const [tg, logs, plans] = await Promise.all([db.targets(me.user_id), db.foodLog(me.user_id, FDAY, FDAY), db.mealPlans(me.user_id, FDAY, FDAY)]);
  if (g0 !== H.gen()) return;
  const t = db.targetOn(tg, FDAY), eaten = sum(logs);
  const isToday = FDAY === todayIso();
  const bar = (label, have, want, unit = 'g') => {
    const pct = want ? Math.min(100, (have / want) * 100) : 0, over = want && have > want * 1.05;
    return `<div class="mbar ${over ? 'over' : ''}"><div class="mtop"><span>${label}</span><b>${r0(have)}${want ? ` / ${r0(want)}` : ''}${unit}</b></div><i style="--w:${pct}%"></i></div>`;
  };
  const left = t ? t.kcal - eaten.kcal : null;
  const loggedPlan = new Set(logs.map((l) => l.plan_id).filter(Boolean));
  $('#pane').innerHTML = `
    <div class="nday" role="group" aria-label="Day">
      <button class="ib" data-d="-1" aria-label="Previous day">‹</button>
      <b>${isToday ? 'Today' : esc(dayLabel(parseDay(FDAY)))}</b>
      <button class="ib" data-d="1" aria-label="Next day" ${FDAY >= iso(addDays(new Date(), 7)) ? 'disabled' : ''}>›</button>
      ${isToday ? '' : '<button class="ib" data-d="0">Today</button>'}
    </div>
    <section class="panel nsum">
      ${t ? `<div class="kleft ${left < 0 ? 'over' : ''}"><b>${kc(Math.abs(left))}</b><span>${left < 0 ? 'kcal over' : 'kcal left'}</span><small>${kc(eaten.kcal)} eaten of ${kc(t.kcal)}</small></div>
        <div class="mbars">${bar('Protein', eaten.protein, t.protein)}${bar('Carbs', eaten.carbs, t.carbs)}${bar('Fat', eaten.fat, t.fat)}</div>
        ${t.note ? `<p class="cnote"><span class="lab">From your coach</span>${esc(t.note)}</p>` : ''}`
      : `<div class="kleft"><b>${kc(eaten.kcal)}</b><span>kcal eaten</span><small>Your coach hasn't set your targets yet.</small></div>
        <div class="mbars">${bar('Protein', eaten.protein, 0)}${bar('Carbs', eaten.carbs, 0)}${bar('Fat', eaten.fat, 0)}</div>`}
    </section>
    ${plans.length ? `<section class="panel plan"><h3 class="grp" style="margin-top:0">Your plan${isToday ? ' for today' : ''}</h3>
      ${MEALS.filter(([k]) => plans.some((p) => p.meal === k)).map(([k, l]) => `<div class="pmeal"><span class="lab">${l}</span>
        ${plans.filter((p) => p.meal === k).map((p) => `<div class="pitem ${loggedPlan.has(p.id) ? 'done' : ''}" data-plan="${esc(p.id)}">
          <div class="txt"><b>${esc(p.title)}</b>${p.details ? `<span>${esc(p.details)}</span>` : ''}${p.kcal != null ? `<small>${macroLine(p)}</small>` : ''}</div>
          ${loggedPlan.has(p.id) ? '<span class="tag">Logged ✓</span>' : `<button class="btn sm ghost" data-logplan>Log it</button>`}</div>`).join('')}</div>`).join('')}
    </section>` : ''}
    ${MEALS.map(([k, l]) => { const rows = logs.filter((x) => x.meal === k), s = sum(rows); return `<section class="panel meal" data-meal="${k}">
      <div class="mhead"><h3>${l}</h3><span>${rows.length ? `${kc(s.kcal)} kcal` : ''}</span></div>
      ${rows.map((x) => `<div class="fitem" data-f="${esc(x.id)}"><div class="txt"><b>${esc(x.name)}</b><span>${x.brand ? esc(x.brand) + ' · ' : ''}${x.grams ? g(x.grams) + ' · ' : ''}${macroLine(x)}</span></div>
        <span class="acts"><button class="ib" data-editf>Edit</button><button class="ib" data-delf>Remove</button></span></div>`).join('')}
      <button class="btn sm ghost addf" data-add="${k}">+ Add to ${l.toLowerCase()}</button></section>`; }).join('')}
    <p class="hint">Food values come from <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener">Open Food Facts</a>, an open database. Check the label if something looks wrong.</p>`;

  $('.nday').onclick = (e) => { const b = e.target.closest('[data-d]'); if (!b) return; FDAY = b.dataset.d === '0' ? todayIso() : iso(addDays(parseDay(FDAY), +b.dataset.d)); foodTab(); };
  $('#pane').onclick = async (e) => {
    const add = e.target.closest('[data-add]'); if (add) return addSheet(add.dataset.add);
    const lp = e.target.closest('[data-logplan]');
    if (lp) {
      const p = plans.find((x) => x.id === lp.closest('[data-plan]').dataset.plan);
      if (p.kcal == null) return addSheet(p.meal, { name: p.title, kcal: '', protein: '', carbs: '', fat: '', plan_id: p.id });
      lp.disabled = true;
      try { await db.addFood({ day: FDAY, meal: p.meal, name: p.title.slice(0, 120), kcal: p.kcal, protein: p.protein || 0, carbs: p.carbs || 0, fat: p.fat || 0, plan_id: p.id }); H.flash(`${p.title} logged.`); foodTab(); }
      catch (ex) { H.flash(H.nice(ex.message)); lp.disabled = false; }
      return;
    }
    const row = e.target.closest('[data-f]'); if (!row) return;
    const item = logs.find((x) => x.id === row.dataset.f);
    if (e.target.closest('[data-editf]')) return editSheet(item);
    const del = e.target.closest('[data-delf]');
    if (del && H.armed(del)) { try { await db.deleteFood(item.id); foodTab(); } catch (ex) { H.flash(H.nice(ex.message)); } }
  };
}

// ---------- The add-food sheet ----------
function sheet(title, body) {
  closeSheet();
  const el = document.createElement('div');
  el.className = 'sheetwrap'; el.id = 'sheet';
  el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="shead"><h2>${esc(title)}</h2><button class="ib" data-close aria-label="Close">✕</button></div><div class="sbody">${body}</div></div>`;
  document.body.append(el); document.documentElement.classList.add('noscroll');
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-close]')) closeSheet(); });
  return $('.sbody', el);
}
function closeSheet() { $('#sheet')?.remove(); document.documentElement.classList.remove('noscroll'); }
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

let ADDMODE = 'search', LASTQ = '';
function addSheet(meal, quick = null) {
  if (quick) ADDMODE = 'quick';
  const body = sheet(`Add to ${MEAL[meal].toLowerCase()}`, `
    <div class="seg" role="tablist">${[['search', 'Search'], ['scan', 'Barcode'], ['recent', 'Recent'], ['quick', 'Quick add']].map(([k, l]) => `<button type="button" role="tab" data-mode="${k}" class="${k === ADDMODE ? 'active' : ''}">${l}</button>`).join('')}</div>
    <div id="amode"></div>`);
  const draw = () => {
    $$('[data-mode]', body).forEach((b) => b.classList.toggle('active', b.dataset.mode === ADDMODE));
    const box = $('#amode', body);
    if (ADDMODE === 'search') {
      box.innerHTML = `<form class="formrow" id="sq"><input id="sq-q" type="search" placeholder="e.g. Warburtons wholemeal, banana, Fage 0%" value="${esc(LASTQ)}" style="flex:1" enterkeyhint="search"><button class="btn sm">Search</button></form><div id="sres" class="reslist"></div>`;
      $('#sq', box).onsubmit = async (e) => {
        e.preventDefault(); const q = $('#sq-q', box).value.trim(); LASTQ = q; if (q.length < 2) return;
        const res = $('#sres', box); res.innerHTML = '<p class="hint">Searching…</p>';
        try { const list = await food.search(q); res.innerHTML = list.length ? list.map((f, i) => resRow(f, i)).join('') : '<p class="hint">Nothing found. Try fewer words, scan the barcode, or use Quick add.</p>'; res.onclick = (ev) => { const r = ev.target.closest('[data-i]'); if (r) portionView(meal, list[+r.dataset.i]); }; }
        catch (ex) { res.innerHTML = `<p class="error">${esc(ex.message)}</p>`; }
      };
      setTimeout(() => $('#sq-q', box)?.focus(), 50);
    } else if (ADDMODE === 'scan') {
      box.innerHTML = `${food.canScan() ? '<button class="btn" type="button" id="scanbtn" style="width:100%">Scan a barcode</button><p class="hint" style="text-align:center">or type the number under the barcode</p>' : '<p class="hint">Type the number under the barcode.</p>'}
        <form class="formrow" id="bq"><input id="bq-n" inputmode="numeric" pattern="[0-9]*" placeholder="5000159407236" style="flex:1"><button class="btn sm ghost">Look up</button></form><div id="bres"></div>`;
      const look = async (code) => {
        const res = $('#bres', box); res.innerHTML = '<p class="hint">Looking it up…</p>';
        try { const f = await food.byBarcode(code); if (f) return portionView(meal, f); res.innerHTML = `<p class="hint">Barcode ${esc(code)} isn't in Open Food Facts yet (or has no calories). Use Quick add with the values from the label.</p><button class="btn sm ghost" type="button" id="toquick">Quick add</button>`; $('#toquick', box).onclick = () => { ADDMODE = 'quick'; draw(); }; }
        catch (ex) { res.innerHTML = `<p class="error">${esc(ex.message)}</p>`; }
      };
      $('#scanbtn', box)?.addEventListener('click', async () => {
        try { const code = await food.scan(); if (code) { $('#bq-n', box).value = code; look(code); } }
        catch (ex) { $('#bres', box).innerHTML = `<p class="error">${esc(ex.message === 'no-scanner' ? 'This browser can\'t scan. Type the number instead.' : ex.message)}</p>`; }
      });
      $('#bq', box).onsubmit = (e) => { e.preventDefault(); look($('#bq-n', box).value); };
    } else if (ADDMODE === 'recent') {
      box.innerHTML = '<p class="hint">Loading…</p>';
      db.recentFoods().then((list) => {
        box.innerHTML = list.length ? `<div class="reslist">${list.map((f, i) => `<button type="button" class="res" data-i="${i}"><b>${esc(f.name)}</b><span>${f.brand ? esc(f.brand) + ' · ' : ''}${f.grams ? g(f.grams) + ' · ' : ''}${macroLine(f)}</span></button>`).join('')}</div>` : '<p class="hint">Foods you log will show here, so you can add them again in one tap.</p>';
        $('.reslist', box)?.addEventListener('click', (ev) => {
          const r = ev.target.closest('[data-i]'); if (!r) return; const f = list[+r.dataset.i];
          if (f.per100) portionView(meal, { name: f.name, brand: f.brand, barcode: f.barcode, per100: f.per100, serving_g: f.grams || null });
          else addRow(meal, { name: f.name, brand: f.brand, barcode: f.barcode, grams: f.grams, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat });
        });
      }).catch((ex) => { box.innerHTML = `<p class="error">${esc(H.nice(ex.message))}</p>`; });
    } else {
      const q = quick || {};
      box.innerHTML = `<form id="qa" novalidate><div class="field"><label for="qa-n">What was it?</label><input id="qa-n" maxlength="120" value="${esc(q.name || '')}" placeholder="Homemade lasagne"></div>
        <div class="four">${[['kcal', 'Calories'], ['protein', 'Protein g'], ['carbs', 'Carbs g'], ['fat', 'Fat g']].map(([k, l]) => `<div class="field"><label for="qa-${k}">${l}</label><input id="qa-${k}" inputmode="decimal" value="${esc(q[k] ?? '')}"></div>`).join('')}</div>
        <button class="btn" style="width:100%">Add</button><p class="error" hidden role="alert"></p></form>`;
      $('#qa', box).onsubmit = (e) => {
        e.preventDefault(); const err = $('.error', box), v = (k) => parseFloat(String($('#qa-' + k, box).value).replace(',', '.'));
        const name = $('#qa-n', box).value.trim(), kcal = v('kcal');
        if (!name) { err.textContent = 'Give it a name.'; err.hidden = false; return; }
        if (!(kcal >= 0 && kcal <= 10000)) { err.textContent = 'Enter the calories (0 is fine for a zero-calorie drink).'; err.hidden = false; return; }
        addRow(meal, { name, kcal: r0(kcal), protein: r1(v('protein') || 0), carbs: r1(v('carbs') || 0), fat: r1(v('fat') || 0), plan_id: q.plan_id || null });
      };
    }
  };
  $('.seg', body).onclick = (e) => { const b = e.target.closest('[data-mode]'); if (b) { ADDMODE = b.dataset.mode; quick = null; draw(); } };
  draw();
}
const resRow = (f, i) => `<button type="button" class="res" data-i="${i}"><b>${esc(f.name)}</b><span>${f.brand ? esc(f.brand) + ' · ' : ''}${kc(f.per100.kcal)} kcal per 100g · P ${r1(f.per100.protein)} · C ${r1(f.per100.carbs)} · F ${r1(f.per100.fat)}</span></button>`;

function portionView(meal, f) {
  const body = sheet(`Add to ${MEAL[meal].toLowerCase()}`, `
    <div class="pview"><b>${esc(f.name)}</b><span>${f.brand ? esc(f.brand) : ''}${f.barcode ? ` · ${esc(f.barcode)}` : ''}</span></div>
    <div class="chips">${f.serving_g ? `<button type="button" class="chip" data-gr="${f.serving_g}">1 serving (${r1(f.serving_g)}g)</button>` : ''}<button type="button" class="chip" data-gr="100">100g</button>${f.serving_g ? `<button type="button" class="chip" data-gr="${f.serving_g * 2}">2 servings</button>` : ''}</div>
    <div class="field"><label for="pv-g">How much? (grams or ml)</label><input id="pv-g" inputmode="decimal" value="${r1(f.serving_g || 100)}"></div>
    <div class="ptot" id="pv-t"></div>
    <button class="btn" type="button" id="pv-add" style="width:100%">Add</button><button class="btn ghost" type="button" id="pv-back" style="width:100%;margin-top:8px">Back</button>`);
  const totals = () => { const gr = parseFloat($('#pv-g', body).value.replace(',', '.')) || 0; const p = food.portion(f.per100, gr); $('#pv-t', body).innerHTML = `<b>${kc(p.kcal)} kcal</b><span>Protein ${r1(p.protein)}g · Carbs ${r1(p.carbs)}g · Fat ${r1(p.fat)}g</span>`; return { gr, p }; };
  $('#pv-g', body).oninput = totals; totals();
  $('.chips', body).onclick = (e) => { const c = e.target.closest('[data-gr]'); if (c) { $('#pv-g', body).value = r1(c.dataset.gr); totals(); } };
  $('#pv-back', body).onclick = () => addSheet(meal);
  $('#pv-add', body).onclick = () => { const { gr, p } = totals(); if (!(gr > 0 && gr <= 5000)) return H.flash('Enter an amount in grams.'); addRow(meal, { name: f.name, brand: f.brand, barcode: f.barcode, grams: r1(gr), ...p, per100: f.per100 }); };
}
async function addRow(meal, row) {
  try { await db.addFood({ day: FDAY, meal, ...row }); closeSheet(); H.flash(`${row.name} added to ${MEAL[meal].toLowerCase()}.`); foodTab(); }
  catch (ex) { H.flash(H.nice(ex.message)); }
}
function editSheet(item) {
  const body = sheet('Change this entry', `
    <div class="pview"><b>${esc(item.name)}</b><span>${esc(MEAL[item.meal])}</span></div>
    ${item.per100 ? `<div class="field"><label for="ed-g">Grams</label><input id="ed-g" inputmode="decimal" value="${r1(item.grams || 100)}"></div><div class="ptot" id="ed-t"></div>`
      : `<div class="four">${[['kcal', 'Calories'], ['protein', 'Protein g'], ['carbs', 'Carbs g'], ['fat', 'Fat g']].map(([k, l]) => `<div class="field"><label for="ed-${k}">${l}</label><input id="ed-${k}" inputmode="decimal" value="${r1(item[k])}"></div>`).join('')}</div>`}
    <div class="field"><label for="ed-m">Meal</label><select id="ed-m">${MEALS.map(([k, l]) => `<option value="${k}" ${k === item.meal ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <button class="btn" type="button" id="ed-save" style="width:100%">Save</button>`);
  const tot = () => { if (!item.per100) return null; const gr = parseFloat($('#ed-g', body).value) || 0, p = food.portion(item.per100, gr); $('#ed-t', body).innerHTML = `<b>${kc(p.kcal)} kcal</b><span>Protein ${r1(p.protein)}g · Carbs ${r1(p.carbs)}g · Fat ${r1(p.fat)}g</span>`; return { gr, p }; };
  if (item.per100) { $('#ed-g', body).oninput = tot; tot(); }
  $('#ed-save', body).onclick = async () => {
    let patch = { meal: $('#ed-m', body).value };
    if (item.per100) { const { gr, p } = tot(); if (!(gr > 0)) return H.flash('Enter an amount in grams.'); patch = { ...patch, grams: r1(gr), ...p }; }
    else { const v = (k) => parseFloat($('#ed-' + k, body).value) || 0; patch = { ...patch, kcal: r0(v('kcal')), protein: r1(v('protein')), carbs: r1(v('carbs')), fat: r1(v('fat')) }; }
    try { await db.updateFood(item.id, patch); closeSheet(); foodTab(); } catch (ex) { H.flash(H.nice(ex.message)); }
  };
}

// ============================================================================
// Coaches and admins: The Burn dashboard
// ============================================================================
let BEND = iso(addDays(new Date(), -1)), CLIENT = null, PDAY = todayIso(), CFG = null, SHOWCFG = false;
const LEVEL = { g: 'On track', a: 'Keep an eye', r: 'Needs attention', n: 'No data' };
function rate(row, cfg, days) {
  const c = {};
  if (!row.kcal_target || row.avg_kcal == null) c.kcal = 'n';
  else { const off = Math.abs(row.avg_kcal - row.kcal_target) / row.kcal_target * 100; c.kcal = off <= cfg.kcal_green ? 'g' : off <= cfg.kcal_amber ? 'a' : 'r'; }
  if (!row.protein_target || row.avg_protein == null) c.protein = 'n';
  else { const pct = row.avg_protein / row.protein_target * 100; c.protein = pct >= cfg.protein_green ? 'g' : pct >= cfg.protein_amber ? 'a' : 'r'; }
  const dg = Math.round(cfg.days_green * days / 7), da = Math.round(cfg.days_amber * days / 7);
  c.days = row.days_logged >= dg ? 'g' : row.days_logged >= da ? 'a' : 'r';
  if (!row.sessions_set) c.sessions = 'n';
  else { const pct = row.sessions_done / row.sessions_set * 100; c.sessions = pct >= cfg.sessions_green ? 'g' : pct >= cfg.sessions_amber ? 'a' : 'r'; }
  const vals = Object.values(c);
  c.all = vals.includes('r') ? 'r' : vals.includes('a') ? 'a' : vals.every((v) => v === 'n') ? 'n' : 'g';
  if (!row.kcal_target) c.all = c.all === 'g' ? 'a' : c.all; // no targets set yet is worth a look
  return c;
}
const dot = (lvl, label = LEVEL[lvl]) => `<span class="dot ${lvl}" title="${esc(label)}"><span class="sr">${esc(label)}</span></span>`;

export async function burnTab() {
  if (CLIENT) return clientView();
  const g0 = H.gen(), from = iso(addDays(parseDay(BEND), -6));
  const [rows, cfg] = await Promise.all([db.burnSummary(from, BEND), db.burnConfig()]);
  if (g0 !== H.gen()) return;
  CFG = cfg;
  const order = { r: 0, a: 1, n: 2, g: 3 };
  const rated = rows.map((r) => ({ r, c: rate(r, cfg, 7) })).sort((a, b) => order[a.c.all] - order[b.c.all] || String(a.r.name || a.r.email).localeCompare(b.r.name || b.r.email));
  const count = (l) => rated.filter((x) => x.c.all === l).length;
  const isAdmin = H.me().role === 'admin';
  const yesterday = iso(addDays(new Date(), -1));
  $('#pane').innerHTML = `
    <p class="hint" style="margin-bottom:14px">Everyone on The Burn, worst first, for the 7 days to ${esc(dayLabel(parseDay(BEND)))}. Averages are over the days they logged food. Tap a client to set targets, see their food and write their meal plan.</p>
    <div class="formrow" style="justify-content:space-between;margin-bottom:14px">
      <div class="formrow"><button class="ib" data-w="-7" aria-label="Previous 7 days">‹ Earlier</button><button class="ib" data-w="7" ${BEND >= yesterday ? 'disabled' : ''}>Later ›</button>${BEND !== yesterday ? '<button class="ib" data-w="0">Latest</button>' : ''}</div>
      <div class="legend">${dot('r')} ${count('r')} need attention ${dot('a')} ${count('a')} keep an eye ${dot('g')} ${count('g')} on track</div>
    </div>
    ${rated.length ? `<div class="bgrid">${rated.map(({ r, c }) => `<button type="button" class="bcard lvl-${c.all}" data-u="${esc(r.user_id)}">
      <div class="bhead"><span class="bname">${dot(c.all)}<b>${esc(r.name || r.email)}</b></span><small>${r.last_logged ? `last logged ${esc(dayLabel(parseDay(r.last_logged)))}` : 'nothing logged yet'}</small></div>
      <div class="bstats">
        <div class="bst ${c.kcal}"><span>Calories</span><b>${r.avg_kcal != null ? kc(r.avg_kcal) : '–'}</b><small>${r.kcal_target ? `target ${kc(r.kcal_target)}${r.avg_kcal != null ? ` · ${r.avg_kcal >= r.kcal_target ? '+' : ''}${Math.round((r.avg_kcal - r.kcal_target) / r.kcal_target * 100)}%` : ''}` : 'no target set'}</small></div>
        <div class="bst ${c.protein}"><span>Protein</span><b>${r.avg_protein != null ? r0(r.avg_protein) + 'g' : '–'}</b><small>${r.protein_target ? `target ${r.protein_target}g${r.avg_protein != null ? ` · ${Math.round(r.avg_protein / r.protein_target * 100)}%` : ''}` : 'no target set'}</small></div>
        <div class="bst ${c.days}"><span>Food logged</span><b>${r.days_logged}/7</b><small>days</small></div>
        <div class="bst ${c.sessions}"><span>Sessions</span><b>${r.sessions_set ? `${r.sessions_done}/${r.sessions_set}` : '–'}</b><small>${r.sessions_set ? 'scores logged' : 'none tracked'}</small></div>
      </div></button>`).join('')}</div>`
    : '<p class="hint">Nobody is on a nutrition programme yet. Admins add people under Programmes → The Burn → Who is on it.</p>'}
    <details class="panel cfg" ${SHOWCFG ? 'open' : ''}><summary>How the colours work${isAdmin ? ' (change them)' : ''}</summary>
      <form id="cfg" novalidate><div class="cfgrid">
        ${[['kcal', 'Calories: average within this % of target', '%'], ['protein', 'Protein: average at least this % of target', '%'], ['days', 'Food logged: days out of 7', 'days'], ['sessions', 'Sessions: % of tracked Burn sessions with a score', '%']].map(([k, l, u]) => `
          <div class="cfrow"><span>${l}</span><label>${dot('g')}<input id="cf-${k}g" inputmode="numeric" value="${cfg[k + '_green']}" ${isAdmin ? '' : 'disabled'}> ${u}</label><label>${dot('a')}<input id="cf-${k}a" inputmode="numeric" value="${cfg[k + '_amber']}" ${isAdmin ? '' : 'disabled'}> ${u}</label></div>`).join('')}
      </div><p class="hint">Anything worse than amber is red. A client with no targets set shows amber until you set them.</p>
      ${isAdmin ? '<button class="btn sm">Save colours</button>' : ''}</form></details>`;
  $('#pane').onclick = (e) => {
    const w = e.target.closest('[data-w]'); if (w) { BEND = w.dataset.w === '0' ? yesterday : iso(addDays(parseDay(BEND), +w.dataset.w)); if (BEND > yesterday) BEND = yesterday; return burnTab(); }
    const c = e.target.closest('[data-u]'); if (c) { CLIENT = rated.find((x) => x.r.user_id === c.dataset.u).r; PDAY = todayIso(); window.scrollTo(0, 0); return burnTab(); }
  };
  $('details.cfg').ontoggle = (e) => { SHOWCFG = e.target.open; };
  $('#cfg').onsubmit = async (e) => {
    e.preventDefault(); if (!isAdmin) return;
    const v = (id) => parseInt($('#cf-' + id).value, 10), next = {};
    for (const k of ['kcal', 'protein', 'days', 'sessions']) { next[k + '_green'] = v(k + 'g'); next[k + '_amber'] = v(k + 'a'); }
    if (Object.values(next).some((x) => !Number.isFinite(x) || x < 0 || x > 100)) return H.flash('Use whole numbers from 0 to 100.');
    if (next.kcal_green > next.kcal_amber || next.protein_green < next.protein_amber || next.days_green < next.days_amber || next.sessions_green < next.sessions_amber || next.days_green > 7) return H.flash('Green has to be stricter than amber (and days can be at most 7).');
    try { await db.saveBurnConfig(next); H.flash('Colours saved.'); burnTab(); } catch (ex) { H.flash(H.nice(ex.message)); }
  };
}

// ---------- One client ----------
async function clientView() {
  const g0 = H.gen(), c = CLIENT, u = c.user_id;
  const wkFrom = iso(addDays(new Date(), -6)), wkTo = todayIso();
  const pMon = monday(parseDay(PDAY)), pFrom = iso(pMon), pTo = iso(addDays(pMon, 6));
  const [tg, logs, plans, others] = await Promise.all([db.targets(u), db.foodLog(u, wkFrom, wkTo), db.mealPlans(u, pFrom, pTo), db.burnSummary(wkFrom, wkTo)]);
  if (g0 !== H.gen()) return;
  const t = db.targetOn(tg, todayIso());
  const days = [...Array(7)].map((_, i) => iso(addDays(new Date(), -i)));
  const dayPlans = plans.filter((p) => p.day === PDAY);
  const dayClass = (tot, tday) => { if (!tday || !tot.kcal) return 'n'; const off = Math.abs(tot.kcal - tday.kcal) / tday.kcal * 100; return off <= (CFG?.kcal_green ?? 10) ? 'g' : off <= (CFG?.kcal_amber ?? 20) ? 'a' : 'r'; };
  $('#pane').innerHTML = `
    <div class="formrow" style="justify-content:space-between;margin-bottom:14px"><button class="btn sm ghost" id="back">‹ All Burn clients</button><span class="hint">${esc(c.programmes || 'The Burn')}${c.email ? ' · ' + esc(c.email) : ''}</span></div>
    <h2 class="cname">${esc(c.name || c.email)}</h2>
    <div class="split">
      <form class="panel" id="tg" novalidate><h3 class="grp" style="margin-top:0">Daily targets</h3>
        ${t ? `<p class="hint">Now: <b>${kc(t.kcal)} kcal</b> · P ${t.protein}g · C ${t.carbs}g · F ${t.fat}g, from ${esc(dayLabel(parseDay(t.starts_on)))}.</p>` : '<p class="hint">No targets yet. They see "Your coach hasn\'t set your targets yet" until you do.</p>'}
        <div class="four">${[['kcal', 'Calories'], ['protein', 'Protein g'], ['carbs', 'Carbs g'], ['fat', 'Fat g']].map(([k, l]) => `<div class="field"><label for="tg-${k}">${l}</label><input id="tg-${k}" inputmode="numeric" value="${t ? t[k] : ''}"></div>`).join('')}</div>
        <p class="hint" id="tg-calc"></p>
        <div class="two"><div class="field"><label for="tg-from">Starting</label><input id="tg-from" type="date" value="${todayIso()}"></div>
          <div class="field"><label for="tg-note">Note for them (optional)</label><input id="tg-note" maxlength="300" value="${esc(t?.note || '')}" placeholder="Hit protein first"></div></div>
        <div class="formrow"><button class="btn sm">Save targets</button><button class="ib" type="button" id="tg-fill">Set calories from macros</button></div>
        ${tg.length > 1 ? `<details><summary class="hint">Earlier targets</summary>${tg.slice(1).map((x) => `<div class="rw" data-t="${esc(x.id)}"><div class="txt"><b>${kc(x.kcal)} kcal · P ${x.protein} · C ${x.carbs} · F ${x.fat}</b><span>from ${esc(dayLabel(parseDay(x.starts_on)))}</span></div><div class="acts"><button class="ib" data-delt>Delete</button></div></div>`).join('')}</details>` : ''}
      </form>
      <section class="panel"><h3 class="grp" style="margin-top:0">Last 7 days</h3>
        ${days.map((d) => { const rows = logs.filter((l) => l.day === d), tot = sum(rows), td = db.targetOn(tg, d), cl = d === todayIso() ? 'n' : dayClass(tot, td); return `<details class="fday"><summary>${dot(rows.length ? cl : 'n', d === todayIso() ? 'Today is not over yet' : rows.length ? LEVEL[cl] : 'Nothing logged')}<b>${esc(d === todayIso() ? 'Today (so far)' : dayLabel(parseDay(d)))}</b><span>${rows.length ? `${kc(tot.kcal)}${td ? ` / ${kc(td.kcal)}` : ''} kcal · P ${r0(tot.protein)}${td ? `/${td.protein}` : ''}g` : 'nothing logged'}</span></summary>
          ${rows.length ? MEALS.filter(([k]) => rows.some((r) => r.meal === k)).map(([k, l]) => `<div class="fdm"><span class="lab">${l}</span>${rows.filter((r) => r.meal === k).map((r) => `<div class="fdi"><span>${esc(r.name)}${r.grams ? ` (${g(r.grams)})` : ''}</span><small>${macroLine(r)}</small></div>`).join('')}</div>`).join('') : ''}</details>`; }).join('')}
      </section>
    </div>
    <section class="panel" style="margin-top:18px"><div class="formrow" style="justify-content:space-between"><h3 class="grp" style="margin:0">Meal plan</h3>
      <div class="pnav"><button class="ib" data-pd="-1" aria-label="Previous day">‹</button><input id="pday" type="date" value="${PDAY}" aria-label="Plan day"><button class="ib" data-pd="1" aria-label="Next day">›</button></div></div>
      <div class="weekstrip">${[...Array(7)].map((_, i) => { const d = iso(addDays(pMon, i)), n = plans.filter((p) => p.day === d).length; return `<button type="button" class="${d === PDAY ? 'on' : ''}" data-day="${d}"><span>${parseDay(d).toLocaleDateString('en-GB', { weekday: 'short' })}</span><b>${parseDay(d).getDate()}</b><small>${n ? `${n} item${n > 1 ? 's' : ''}` : '–'}</small></button>`; }).join('')}</div>
      <div class="split" style="margin-top:14px"><div>
        ${dayPlans.length ? MEALS.filter(([k]) => dayPlans.some((p) => p.meal === k)).map(([k, l]) => `<div class="pmeal"><span class="lab">${l}</span>${dayPlans.filter((p) => p.meal === k).map((p) => `<div class="pitem" data-p="${esc(p.id)}"><div class="txt"><b>${esc(p.title)}</b>${p.details ? `<span>${esc(p.details)}</span>` : ''}${p.kcal != null ? `<small>${macroLine(p)}</small>` : ''}</div><span class="acts"><button class="ib" data-editp>Edit</button><button class="ib" data-delp>Delete</button></span></div>`).join('')}</div>`).join('')
          + `<p class="hint">Day total: ${macroLine(sum(dayPlans))}${t ? ` · target ${kc(t.kcal)} kcal, P ${t.protein}g` : ''}</p>`
          : `<p class="hint">Nothing planned for ${esc(dayLabel(parseDay(PDAY), true))}.</p>`}
        <div class="copytools"><span class="lab">Copy</span>
          <div class="formrow"><button class="ib" type="button" id="cp-next">This week → next week</button><button class="ib" type="button" id="cp-dayweek">This day → rest of the week</button></div>
          <div class="formrow cpother"><select id="cp-who" aria-label="Copy this week to another client"><option value="">This week → another client…</option>${others.filter((o) => o.user_id !== u).map((o) => `<option value="${esc(o.user_id)}">${esc(o.name || o.email)}</option>`).join('')}</select><button class="ib" type="button" id="cp-other">Copy</button></div>
          <label class="check"><input type="checkbox" id="cp-replace" checked> Replace what's already planned on those days</label></div>
      </div>
      <form id="pf" novalidate class="pform"><h4 id="pf-h">Add to ${esc(dayLabel(parseDay(PDAY)))}</h4>
        <div class="two"><div class="field"><label for="pf-meal">Meal</label><select id="pf-meal">${MEALS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div>
          <div class="field"><label for="pf-title">What</label><input id="pf-title" maxlength="120" placeholder="Chicken and rice bowl"></div></div>
        <div class="field"><label for="pf-det">Details (optional)</label><textarea id="pf-det" rows="2" maxlength="600" placeholder="150g chicken, 125g cooked rice, peppers"></textarea></div>
        <div class="four">${[['kcal', 'Calories'], ['protein', 'Protein g'], ['carbs', 'Carbs g'], ['fat', 'Fat g']].map(([k, l]) => `<div class="field"><label for="pf-${k}">${l}</label><input id="pf-${k}" inputmode="decimal"></div>`).join('')}</div>
        <p class="hint">With calories filled in, they can log it in one tap. Without, they add the values themselves.</p>
        <div class="formrow"><button class="btn sm" id="pf-save">Add to plan</button><button class="btn sm ghost" type="button" id="pf-cancel" hidden>Cancel</button></div></form></div>
    </section>`;

  $('#back').onclick = () => { CLIENT = null; burnTab(); };
  // Targets
  const calc = () => { const v = (k) => parseFloat($('#tg-' + k).value) || 0; const k = Math.round(v('protein') * 4 + v('carbs') * 4 + v('fat') * 9); $('#tg-calc').textContent = k ? `Macros add up to ${kc(k)} kcal${v('kcal') ? (Math.abs(k - v('kcal')) > 50 ? ` (${v('kcal') > k ? 'under' : 'over'} the calorie target by ${kc(Math.abs(k - v('kcal')))})` : ', matches the calories') : ''}.` : ''; return k; };
  for (const k of ['kcal', 'protein', 'carbs', 'fat']) $('#tg-' + k).oninput = calc; calc();
  $('#tg-fill').onclick = () => { const k = calc(); if (k) { $('#tg-kcal').value = k; calc(); } };
  $('#tg').onsubmit = async (e) => {
    e.preventDefault(); const v = (k) => parseInt($('#tg-' + k).value, 10);
    const row = { user_id: u, starts_on: $('#tg-from').value, kcal: v('kcal'), protein: v('protein'), carbs: v('carbs'), fat: v('fat'), note: $('#tg-note').value.trim() || null };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.starts_on)) return H.flash('Choose the date these start.');
    if (!(row.kcal >= 800 && row.kcal <= 6000)) return H.flash('Calories need to be between 800 and 6000.');
    if ([row.protein, row.carbs, row.fat].some((x) => !(x >= 0))) return H.flash('Fill in protein, carbs and fat in grams.');
    try { await db.saveTarget(row); H.flash(`Targets saved from ${dayLabel(parseDay(row.starts_on))}.`); clientView(); } catch (ex) { H.flash(H.nice(ex.message)); }
  };
  $('#tg').onclick = async (e) => { const d = e.target.closest('[data-delt]'); if (d && H.armed(d)) { try { await db.deleteTarget(d.closest('[data-t]').dataset.t); clientView(); } catch (ex) { H.flash(H.nice(ex.message)); } } };
  // Plan day navigation
  const goDay = (d) => { PDAY = d; clientView(); };
  $('#pday').onchange = (e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) goDay(e.target.value); };
  $$('[data-pd]').forEach((b) => (b.onclick = () => goDay(iso(addDays(parseDay(PDAY), +b.dataset.pd)))));
  $('.weekstrip').onclick = (e) => { const b = e.target.closest('[data-day]'); if (b) goDay(b.dataset.day); };
  // Plan items
  let editing = null;
  const form = $('#pf'), fv = (k) => { const x = $('#pf-' + k).value.trim(); return x === '' ? null : parseFloat(x.replace(',', '.')); };
  const fill = (p) => { editing = p; $('#pf-h').textContent = p ? 'Change this item' : `Add to ${dayLabel(parseDay(PDAY))}`; $('#pf-meal').value = p?.meal || 'breakfast'; $('#pf-title').value = p?.title || ''; $('#pf-det').value = p?.details || ''; for (const k of ['kcal', 'protein', 'carbs', 'fat']) $('#pf-' + k).value = p?.[k] ?? ''; $('#pf-save').textContent = p ? 'Save changes' : 'Add to plan'; $('#pf-cancel').hidden = !p; };
  $('#pf-cancel').onclick = () => fill(null);
  form.onsubmit = async (e) => {
    e.preventDefault(); const title = $('#pf-title').value.trim(); if (!title) return H.flash('Say what the meal is.');
    const row = { ...(editing ? { id: editing.id } : {}), user_id: u, day: PDAY, meal: $('#pf-meal').value, title, details: $('#pf-det').value.trim() || null, kcal: fv('kcal'), protein: fv('protein'), carbs: fv('carbs'), fat: fv('fat') };
    if ([row.kcal, row.protein, row.carbs, row.fat].some((x) => x != null && !(x >= 0))) return H.flash('Numbers only for calories and macros.');
    try { await db.saveMealPlan(row); H.flash(editing ? 'Changed.' : 'Added to the plan.'); clientView(); } catch (ex) { H.flash(H.nice(ex.message)); }
  };
  $('#pane').onclick = async (e) => {
    const it = e.target.closest('[data-p]'); if (!it) return;
    const p = dayPlans.find((x) => x.id === it.dataset.p);
    if (e.target.closest('[data-editp]')) { fill(p); $('#pf-title').focus(); }
    const d = e.target.closest('[data-delp]'); if (d && H.armed(d)) { try { await db.deleteMealPlan(p.id); clientView(); } catch (ex) { H.flash(H.nice(ex.message)); } }
  };
  // Copy tools
  const week = [...Array(7)].map((_, i) => iso(addDays(pMon, i)));
  const doCopy = async (toUser, pairs, what) => {
    try { const n = await db.copyMealPlans(u, toUser, pairs, $('#cp-replace').checked); H.flash(n ? `Copied ${n} item${n > 1 ? 's' : ''} ${what}.` : 'Nothing to copy on those days.'); clientView(); } catch (ex) { H.flash(H.nice(ex.message)); }
  };
  $('#cp-next').onclick = () => doCopy(u, week.map((d) => ({ from: d, to: iso(addDays(parseDay(d), 7)) })), 'to next week');
  $('#cp-dayweek').onclick = () => doCopy(u, week.filter((d) => d !== PDAY).map((d) => ({ from: PDAY, to: d })), `from ${dayLabel(parseDay(PDAY))} to the rest of the week`);
  $('#cp-other').onclick = () => { const to = $('#cp-who').value; if (!to) return H.flash('Pick who to copy to.'); const name = $('#cp-who').selectedOptions[0].textContent; doCopy(to, week.map((d) => ({ from: d, to: d })), `to ${name}`); };
}
