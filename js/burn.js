// The Burn's nutrition screens.
//   foodTab:  for members on The Burn. Their targets, today's plan from their coach, and a food log
//             with search, barcode scanning (Open Food Facts) and quick add, plus favourites, saved meals
//             and "same as yesterday" so a regular day is a few taps.
//   burnTab:  for coaches and admins. Every Burn client in green, amber or red against their targets,
//             then per client: set targets, see what they ate, and write their meal plan.
// Steps, active calories and workouts come from Apple Health in the iPhone app (js/health.js).
// Who can see what is enforced by the database (supabase/005_burn_nutrition.sql and 006_activity.sql), not just here.
import { ACTIVITY } from './config.js';
import * as db from './portal.js';
import * as food from './food.js';
import * as health from './health.js';
import * as reminder from './reminder.js';
import { METHODS, SITE_LABEL, sitesFor, bodyFat, kg, stone } from './bodyfat.js';
import { SITE_PAGE } from './config.js';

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
// Daily calories; older targets saved only a weekly figure (supabase/007_daily_kcal.sql fills kcal in).
const kcalOf = (t) => (t ? t.kcal ?? Math.round(t.kcal_week / 7) : 0);
const macroLine = (x) => `${kc(x.kcal)} kcal · P ${r0(x.protein)} · C ${r0(x.carbs)} · F ${r0(x.fat)}`;
const todayIso = () => iso(new Date());

let H = null; // helpers from app.js: flash, nice, armed, gen, me
export function init(helpers) { H = helpers; }

// ============================================================================
// Member: Nutrition
// ============================================================================
let FDAY = todayIso();
// Food, weight, body fat and activity are health data, so a member agrees once before any of it is kept.
function consentCard() {
  $('#pane').innerHTML = `<div class="panel" style="max-width:620px">
    <h3 class="grp" style="margin-top:0">Before you start The Burn</h3>
    <p>To coach you on The Burn, Fitness Pacific keeps some information about your health:</p>
    <ul class="plain">
      <li>the food and water you log, and the calorie and macro targets and meal plans your coach sets</li>
      <li>your weight, and the skinfold (caliper) tests your coach takes at the start and end, with your age and sex, to work out body fat</li>
      ${ACTIVITY ? '<li>if you use the iPhone app and switch it on, your daily steps, active calories and workouts from Apple Health</li>' : ''}
    </ul>
    <p>Only you and Fitness Pacific's coaches and admins can see it. It's never shared with other members or used for advertising. You can stop at any time by asking a coach, and you can delete your account and everything in it from the Account tab. <a href="${SITE_PAGE('privacy.html')}" target="_blank" rel="noopener">Privacy policy</a></p>
    <p class="hint">The Burn gives general nutrition coaching, not medical advice. If you have a medical condition, are pregnant, or have had problems with eating, check with your GP first.</p>
    <div class="formrow"><button class="btn" type="button" id="hc-yes">I agree, start The Burn</button></div>
  </div>`;
  $('#hc-yes').onclick = async (e) => {
    e.target.disabled = true;
    try { await db.giveHealthConsent(); foodTab(); } catch (ex) { e.target.disabled = false; H.flash(H.nice(ex.message)); }
  };
}
export async function foodTab() {
  const g0 = H.gen(), me = H.me();
  const consent = await db.healthConsent();
  if (g0 !== H.gen()) return;
  if (!consent) return consentCard();
  const wMon = iso(monday(parseDay(FDAY))), wSun = iso(addDays(parseDay(wMon), 6)), yday = iso(addDays(parseDay(FDAY), -1));
  const [tg, allLogs, plans, acts, saved, waterRows] = await Promise.all([db.targets(me.user_id), db.foodLog(me.user_id, yday < wMon ? yday : wMon, wSun), db.mealPlans(me.user_id, FDAY, FDAY), db.activity(me.user_id, wMon, wSun).catch(() => []), db.savedFoods().catch(() => []), db.water(me.user_id, FDAY, FDAY).catch(() => null)]);
  if (g0 !== H.gen()) return;
  SAVED = saved; HASLOGS = allLogs.length > 0;
  const weekLogs = allLogs.filter((l) => l.day >= wMon), ydayLogs = allLogs.filter((l) => l.day === yday);
  const glasses = waterRows ? waterRows[0]?.glasses || 0 : null; // null: water isn't set up yet
  const rangeFrom = yday < wMon ? yday : wMon, loggedToday = allLogs.some((l) => l.day === todayIso()), todayInRange = todayIso() >= rangeFrom && todayIso() <= wSun;
  const favOf = (f) => SAVED.find((x) => x.kind === 'food' && db.sameFood(x.items[0], f));
  // Calories, protein, carbs and fat are all daily targets, set by the coach from a given week.
  const t = db.targetOn(tg, wMon), logs = weekLogs.filter((l) => l.day === FDAY), eaten = sum(logs);
  const wdays = [...Array(7)].map((_, i) => { const d = iso(addDays(parseDay(wMon), i)); return { d, kcal: sum(weekLogs.filter((l) => l.day === d)).kcal }; });
  const logged = wdays.filter((x) => x.kcal > 0 && x.d < todayIso()), wkAvg = logged.length ? Math.round(logged.reduce((a, b) => a + b.kcal, 0) / logged.length) : null;
  const guide = t ? kcalOf(t) : 0, top = Math.max(guide * 1.4, ...wdays.map((x) => x.kcal), 1);
  const isToday = FDAY === todayIso();
  const bar = (label, have, want, unit = 'g') => {
    const pct = want ? Math.min(100, (have / want) * 100) : 0, over = want && have > want * 1.05;
    return `<div class="mbar ${over ? 'over' : ''}"><div class="mtop"><span>${label}</span><b>${r0(have)}${want ? ` / ${r0(want)}` : ''}${unit}</b></div><i style="--w:${pct}%"></i></div>`;
  };
  const left = t ? kcalOf(t) - eaten.kcal : null, onDay = isToday ? 'today' : 'on ' + dayLabel(parseDay(FDAY));
  const loggedPlan = new Set(logs.map((l) => l.plan_id).filter(Boolean));
  $('#pane').innerHTML = `
    <div class="nday" role="group" aria-label="Day">
      <button class="ib" data-d="-1" aria-label="Previous day">‹</button>
      <b>${isToday ? 'Today' : esc(dayLabel(parseDay(FDAY)))}</b>
      <button class="ib" data-d="1" aria-label="Next day" ${FDAY >= iso(addDays(new Date(), 7)) ? 'disabled' : ''}>›</button>
      ${isToday ? '' : '<button class="ib" data-d="0">Today</button>'}
    </div>
    <section class="panel nsum">
      ${t ? `<div class="kleft ${left < 0 ? 'over' : ''}"><b>${kc(Math.abs(left))}</b><span>${left < 0 ? `kcal over ${esc(onDay)}` : `kcal left ${esc(onDay)}`}</span>
          <small>${kc(eaten.kcal)} eaten of ${kc(kcalOf(t))} a day</small>
          ${wkAvg != null ? `<small class="today">This week so far: <b>${kc(wkAvg)}</b> a day on average (${logged.length} day${logged.length > 1 ? 's' : ''} logged)</small>` : ''}</div>
        <div class="mbars">${bar('Protein', eaten.protein, t.protein)}${bar('Carbs', eaten.carbs, t.carbs)}${bar('Fat', eaten.fat, t.fat)}
          <div class="wkbars" aria-label="Calories each day this week">${wdays.map((x) => `<div class="${x.d === FDAY ? 'on' : ''}${x.d > todayIso() ? ' future' : ''}"><i style="--h:${Math.round(x.kcal / top * 100)}"></i><span>${parseDay(x.d).toLocaleDateString('en-GB', { weekday: 'narrow' })}</span></div>`).join('')}<em style="--g:${Math.round(guide / top * 100)}" title="Daily calorie target"></em></div></div>
        ${t.note ? `<p class="cnote"><span class="lab">From your coach</span>${esc(t.note)}</p>` : ''}`
      : `<div class="kleft"><b>${kc(eaten.kcal)}</b><span>kcal eaten</span><small>Your coach hasn't set your targets yet.</small></div>
        <div class="mbars">${bar('Protein', eaten.protein, 0)}${bar('Carbs', eaten.carbs, 0)}${bar('Fat', eaten.fat, 0)}</div>`}
    </section>
    ${glasses == null ? '' : `<section class="panel water" id="water"><div class="mhead"><h3>Water</h3><span id="wn">${glasses} of 8 glasses</span></div>
      <div class="glasses">${[...Array(8)].map((_, i) => `<button type="button" class="glass${i < glasses ? ' on' : ''}" data-glass="${i + 1}" aria-label="${i + 1} glass${i ? 'es' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 3h13l-1.7 17.3a1 1 0 0 1-1 .7H8.2a1 1 0 0 1-1-.7z"/></svg></button>`).join('')}</div>
      <p class="hint" style="margin:0">Tap a glass each time you have one (about 250 ml). Tap the last one again to take it off.</p></section>`}
    ${ACTIVITY ? activityPanel(t, acts, wMon, isToday) : ''}
    <section class="panel prog" id="prog" aria-live="polite"></section>
    ${plans.length ? `<section class="panel plan"><h3 class="grp" style="margin-top:0">Your plan${isToday ? ' for today' : ''}</h3>
      ${MEALS.filter(([k]) => plans.some((p) => p.meal === k)).map(([k, l]) => `<div class="pmeal"><span class="lab">${l}</span>
        ${plans.filter((p) => p.meal === k).map((p) => `<div class="pitem ${loggedPlan.has(p.id) ? 'done' : ''}" data-plan="${esc(p.id)}">
          <div class="txt"><b>${esc(p.title)}</b>${p.details ? `<span>${esc(p.details)}</span>` : ''}${p.kcal != null ? `<small>${macroLine(p)}</small>` : ''}</div>
          ${loggedPlan.has(p.id) ? '<span class="tag">Logged ✓</span>' : `<button class="btn sm ghost" data-logplan>Log it</button>`}</div>`).join('')}</div>`).join('')}
    </section>` : ''}
    ${MEALS.map(([k, l]) => { const rows = logs.filter((x) => x.meal === k), s = sum(rows), yrows = ydayLogs.filter((x) => x.meal === k), mine = SAVED.filter((x) => x.kind === 'meal' && x.meal === k); return `<section class="panel meal" data-meal="${k}">
      <div class="mhead"><h3>${l}</h3><span>${rows.length ? `${kc(s.kcal)} kcal` : ''}</span></div>
      ${rows.map((x) => { const fav = favOf(x); return `<div class="fitem" data-f="${esc(x.id)}"><div class="txt"><b>${esc(x.name)}</b><span>${x.brand ? esc(x.brand) + ' · ' : ''}${x.grams ? g(x.grams) + ' · ' : ''}${macroLine(x)}</span></div>
        <span class="acts"><button class="ib star${fav ? ' on' : ''}" data-fav aria-label="${fav ? 'In your favourites (tap to take it out)' : 'Save to your favourites'}" title="${fav ? 'In your favourites' : 'Save to favourites'}">${fav ? '★' : '☆'}</button><button class="ib" data-editf>Edit</button><button class="ib" data-delf>Remove</button></span></div>`; }).join('')}
      ${(!rows.length && yrows.length) || mine.length ? `<div class="mquick">${!rows.length && yrows.length ? `<button class="btn sm ghost" data-same="${k}">↻ Same as ${isToday ? 'yesterday' : 'the day before'} · ${kc(sum(yrows).kcal)} kcal</button>` : ''}${mine.map((m) => `<button class="btn sm ghost" data-usem="${esc(m.id)}">+ ${esc(m.name)} · ${kc(sum(m.items).kcal)} kcal</button>`).join('')}</div>` : ''}
      <div class="mfoot"><button class="btn sm ghost addf" data-add="${k}">+ Add to ${l.toLowerCase()}</button>${rows.length ? `<button class="ib" data-savemeal="${k}">Save as a meal</button>` : ''}</div></section>`; }).join('')}
    ${reminder.canRemind() ? `<section class="panel remind"><div class="formrow" style="justify-content:space-between;flex-wrap:wrap"><label for="rm">Remind me in the evening if I haven't logged</label><select id="rm"><option value="">Off</option>${reminder.TIMES.map((x) => `<option value="${x}" ${x === reminder.remindAt() ? 'selected' : ''}>${x}</option>`).join('')}</select></div></section>` : ''}
    <p class="hint">Food values come from <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener">Open Food Facts</a>, an open database. Check the label if something looks wrong.</p>`;

  drawProgress(g0);
  if (todayInRange) reminder.refresh(loggedToday).catch(() => {});
  $('#rm')?.addEventListener('change', async (e) => {
    const ok = await reminder.set(e.target.value, loggedToday);
    if (!ok) { e.target.value = ''; return H.flash('Notifications are off for Fitness Pacific. Turn them on in Settings → Notifications, then pick a time again.'); }
    H.flash(e.target.value ? `Reminder on: ${e.target.value}, only on days you haven't logged.` : 'Reminder off.');
  });
  $('#water')?.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-glass]'); if (!b) return;
    const cur = $$('.glass.on').length, k = +b.dataset.glass, next = k === cur ? k - 1 : k;
    $$('.glass').forEach((x, i) => x.classList.toggle('on', i < next)); $('#wn').textContent = `${next} of 8 glasses`;
    try { await db.setWater(FDAY, next); } catch (ex) { H.flash(H.nice(ex.message)); $$('.glass').forEach((x, i) => x.classList.toggle('on', i < cur)); $('#wn').textContent = `${cur} of 8 glasses`; }
  });
  $('.nday').onclick = (e) => { const b = e.target.closest('[data-d]'); if (!b) return; FDAY = b.dataset.d === '0' ? todayIso() : iso(addDays(parseDay(FDAY), +b.dataset.d)); foodTab(); };
  $('#pane').onclick = async (e) => {
    const hb = e.target.closest('[data-health]'); if (hb) return healthAction(hb);
    const add = e.target.closest('[data-add]'); if (add) return addSheet(add.dataset.add);
    const same = e.target.closest('[data-same]');
    if (same) {
      const k = same.dataset.same, yrows = ydayLogs.filter((x) => x.meal === k); same.disabled = true;
      try { await db.addFoods(yrows.map((f) => ({ ...db.foodItem(f), day: FDAY, meal: k }))); H.flash(`Added the same ${MEAL[k].toLowerCase()} as the day before (${yrows.length} item${yrows.length > 1 ? 's' : ''}).`); foodTab(); }
      catch (ex) { H.flash(H.nice(ex.message)); same.disabled = false; }
      return;
    }
    const usem = e.target.closest('[data-usem]');
    if (usem) {
      const m = SAVED.find((x) => x.id === usem.dataset.usem), k = usem.closest('[data-meal]').dataset.meal; usem.disabled = true;
      try { await db.useSaved(m, FDAY, k); H.flash(`${m.name} added.`); foodTab(); }
      catch (ex) { H.flash(H.nice(ex.message)); usem.disabled = false; }
      return;
    }
    const sm = e.target.closest('[data-savemeal]'); if (sm) return saveMealSheet(sm.dataset.savemeal, logs.filter((x) => x.meal === sm.dataset.savemeal));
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
    const fb = e.target.closest('[data-fav]');
    if (fb) {
      fb.disabled = true; const fav = favOf(item);
      try { if (fav) { await db.deleteSaved(fav.id); H.flash(`${item.name} taken out of your favourites.`); } else { await db.saveFavourite(item); H.flash(`${item.name} saved. It's under Saved when you add food.`); } foodTab(); }
      catch (ex) { H.flash(H.nice(ex.message)); fb.disabled = false; }
      return;
    }
    if (e.target.closest('[data-editf]')) return editSheet(item);
    const del = e.target.closest('[data-delf]');
    if (del && H.armed(del)) { try { await db.deleteFood(item.id); foodTab(); } catch (ex) { H.flash(H.nice(ex.message)); } }
  };
}

// ---------- Activity (Apple Health) ----------
function activityPanel(t, acts, wMon, isToday) {
  const day = acts.find((a) => a.day === FDAY) || null, target = t?.steps || null;
  const wk = [...Array(7)].map((_, i) => { const d = iso(addDays(parseDay(wMon), i)); return { d, steps: acts.find((a) => a.day === d)?.steps || 0 }; });
  const top = Math.max(target ? target * 1.3 : 0, ...wk.map((x) => x.steps), 1);
  const done = acts.filter((a) => a.day < todayIso()), avg = done.length ? Math.round(done.reduce((a, b) => a + b.steps, 0) / done.length) : null;
  const pct = target && day ? Math.min(100, day.steps / target * 100) : 0;
  const app = health.canHealth(), on = health.isOn();
  let foot;
  if (app && !on) foot = `<p class="hint">Connect Apple Health to see your steps, active calories and workouts here. Your coach sees them next to your food. The app only reads from Health; it never writes to it.</p><button class="btn sm" type="button" data-health="connect">Connect Apple Health</button>`;
  else if (app) foot = `<div class="formrow" style="justify-content:space-between"><span class="hint" style="margin:0">From Apple Health${health.lastSync() ? `, synced ${new Date(health.lastSync()).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}</span><span class="formrow"><button class="ib" type="button" data-health="sync">Sync now</button><button class="ib" type="button" data-health="off">Turn off</button></span></div>
    ${acts.length ? '' : '<p class="hint">Nothing yet? Check Settings → Health → Data Access & Devices → Fitness Pacific and switch everything on, then tap Sync now.</p>'}`;
  else foot = acts.length ? '<p class="hint" style="margin-bottom:0">From Apple Health on your iPhone. It updates when you open the Fitness Pacific app.</p>'
    : '<p class="hint" style="margin-bottom:0">Steps, active calories and workouts come from Apple Health. Open the Fitness Pacific iPhone app and connect it on this tab.</p>';
  return `<section class="panel act"><div class="mhead"><h3>Activity</h3><span>${avg != null ? `${kc(avg)} steps a day this week` : ''}</span></div>
    ${day || acts.length ? `<div class="astats">
      <div><b>${day ? kc(day.steps) : '–'}</b><span>steps${target ? ` of ${kc(target)}` : ''}</span></div>
      <div><b>${day ? kc(day.active_kcal) : '–'}</b><span>active kcal</span></div>
      <div><b>${day ? day.workouts : '–'}</b><span>workout${day?.workouts === 1 ? '' : 's'}${day?.workout_min ? ` · ${day.workout_min} min` : ''}</span></div></div>
      ${target ? `<div class="mbar ${day && day.steps >= target ? 'hit' : ''}"><div class="mtop"><span>${isToday ? 'Today' : 'Steps'}</span><b>${day && day.steps >= target ? 'Target hit ✓' : `${kc(Math.max(0, target - (day?.steps || 0)))} to go`}</b></div><i style="--w:${pct}%"></i></div>` : ''}
      <div class="wkbars" aria-label="Steps each day this week">${wk.map((x) => `<div class="${x.d === FDAY ? 'on' : ''}${x.d > todayIso() ? ' future' : ''}"><i style="--h:${Math.round(x.steps / top * 100)}"></i><span>${parseDay(x.d).toLocaleDateString('en-GB', { weekday: 'narrow' })}</span></div>`).join('')}${target ? `<em style="--g:${Math.round(target / top * 100)}" title="Step target"></em>` : ''}</div>` : ''}
    ${foot}</section>`;
}
async function healthAction(b) {
  const what = b.dataset.health;
  if (what === 'off') {
    if (!H.armed(b)) return;
    await health.disconnect(false); H.flash('Apple Health turned off on this phone. What was already synced stays for your coach.'); return foodTab();
  }
  b.disabled = true;
  try {
    const n = what === 'connect' ? await health.connect() : await health.sync(true);
    H.flash(n ? `Synced ${n} day${n > 1 ? 's' : ''} from Apple Health.` : 'Nothing new from Apple Health. If that looks wrong, check Settings → Health → Data Access & Devices → Fitness Pacific.');
    foodTab();
  } catch (ex) { H.flash(H.nice(ex.message || String(ex))); b.disabled = false; }
}

// ---------- The add-food sheet ----------
export function sheet(title, body) {
  closeSheet();
  const el = document.createElement('div');
  el.className = 'sheetwrap'; el.id = 'sheet';
  el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="shead"><h2>${esc(title)}</h2><button class="ib" data-close aria-label="Close">✕</button></div><div class="sbody">${body}</div></div>`;
  document.body.append(el); document.documentElement.classList.add('noscroll');
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-close]')) closeSheet(); });
  return $('.sbody', el);
}
export function closeSheet() { $('#sheet')?.remove(); document.documentElement.classList.remove('noscroll'); }
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

// SAVED: the member's favourites and saved meals, refreshed each time the Nutrition tab draws.
let ADDMODE = null, LASTQ = '', SAVED = [], HASLOGS = false;
function addSheet(meal, quick = null) {
  if (quick) ADDMODE = 'quick';
  // First time: open where a one-tap add is most likely (saved, then recent), else search.
  if (!ADDMODE) ADDMODE = SAVED.length ? 'saved' : HASLOGS ? 'recent' : 'search';
  const body = sheet(`Add to ${MEAL[meal].toLowerCase()}`, `
    <div class="seg" role="tablist">${[['saved', 'Saved'], ['recent', 'Recent'], ['search', 'Search'], ['scan', 'Scan'], ['quick', 'Quick add']].map(([k, l]) => `<button type="button" role="tab" data-mode="${k}" class="${k === ADDMODE ? 'active' : ''}">${l}</button>`).join('')}</div>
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
    } else if (ADDMODE === 'saved') {
      const meals = SAVED.filter((x) => x.kind === 'meal'), favs = SAVED.filter((x) => x.kind === 'food');
      const srow = (x) => `<div class="resrow"><button type="button" class="res" data-s="${esc(x.id)}"><b>${esc(x.name)}</b><span>${x.items.length > 1 ? `${x.items.length} foods · ` : x.items[0].grams ? g(x.items[0].grams) + ' · ' : ''}${macroLine(sum(x.items))}</span></button><button type="button" class="ib" data-sdel="${esc(x.id)}" aria-label="Remove ${esc(x.name)} from saved">✕</button></div>`;
      box.innerHTML = SAVED.length ? `<p class="hint">Tap one to add it straight in. You can change the amount after with Edit.</p>
        ${meals.length ? `<h3 class="grp">Your meals</h3><div class="reslist">${meals.map(srow).join('')}</div>` : ''}
        ${favs.length ? `<h3 class="grp">Favourite foods</h3><div class="reslist">${favs.map(srow).join('')}</div>` : ''}`
        : '<p class="hint">Nothing saved yet. Tap ☆ next to any food you\'ve logged to keep it here, or tap "Save as a meal" under a meal to add the whole thing in one tap next time.</p>';
      box.onclick = async (ev) => {
        const d = ev.target.closest('[data-sdel]');
        if (d) { if (!H.armed(d)) return; try { await db.deleteSaved(d.dataset.sdel); SAVED = SAVED.filter((x) => x.id !== d.dataset.sdel); draw(); } catch (ex) { H.flash(H.nice(ex.message)); } return; }
        const r = ev.target.closest('[data-s]'); if (!r) return;
        const x = SAVED.find((y) => y.id === r.dataset.s); r.disabled = true;
        try { await db.useSaved(x, FDAY, meal); closeSheet(); H.flash(`${x.name} added to ${MEAL[meal].toLowerCase()}.`); foodTab(); }
        catch (ex) { H.flash(H.nice(ex.message)); r.disabled = false; }
      };
    } else if (ADDMODE === 'recent') {
      box.innerHTML = '<p class="hint">Loading…</p>';
      db.recentFoods().then((list) => {
        const fav = (f) => SAVED.some((x) => x.kind === 'food' && db.sameFood(x.items[0], f));
        box.innerHTML = list.length ? `<p class="hint">Tap one to add it again, same amount as last time. ☆ keeps it in Saved.</p><div class="reslist">${list.map((f, i) => `<div class="resrow"><button type="button" class="res" data-i="${i}"><b>${esc(f.name)}</b><span>${f.brand ? esc(f.brand) + ' · ' : ''}${f.grams ? g(f.grams) + ' · ' : ''}${macroLine(f)}</span></button><button type="button" class="ib star${fav(f) ? ' on' : ''}" data-star="${i}" aria-label="${fav(f) ? 'In your favourites' : 'Save to your favourites'}">${fav(f) ? '★' : '☆'}</button></div>`).join('')}</div>` : '<p class="hint">Foods you log will show here, so you can add them again in one tap.</p>';
        box.onclick = async (ev) => {
          const st = ev.target.closest('[data-star]');
          if (st) { const f = list[+st.dataset.star]; if (fav(f)) return H.flash('Already in your favourites.'); st.disabled = true; try { await db.saveFavourite(f); SAVED = await db.savedFoods(); st.textContent = '★'; st.classList.add('on'); H.flash(`${f.name} saved to favourites.`); } catch (ex) { H.flash(H.nice(ex.message)); } st.disabled = false; return; }
          const r = ev.target.closest('[data-i]'); if (r) addRow(meal, db.foodItem(list[+r.dataset.i]));
        };
      }).catch((ex) => { box.innerHTML = `<p class="error">${esc(H.nice(ex.message))}</p>`; });
    } else {
      const q = quick || {};
      box.innerHTML = `<form id="qa" novalidate><div class="field"><label for="qa-n">What was it?</label><input id="qa-n" maxlength="120" value="${esc(q.name || '')}" placeholder="Homemade lasagne"></div>
        <div class="four">${[['kcal', 'Calories'], ['protein', 'Protein g'], ['carbs', 'Carbs g'], ['fat', 'Fat g']].map(([k, l]) => `<div class="field"><label for="qa-${k}">${l}</label><input id="qa-${k}" inputmode="decimal" value="${esc(q[k] ?? '')}"></div>`).join('')}</div>
        <label class="chk"><input type="checkbox" id="qa-fav"> Save to my favourites too</label>
        <button class="btn" style="width:100%">Add</button><p class="error" hidden role="alert"></p></form>`;
      $('#qa', box).onsubmit = (e) => {
        e.preventDefault(); const err = $('.error', box), v = (k) => parseFloat(String($('#qa-' + k, box).value).replace(',', '.'));
        const name = $('#qa-n', box).value.trim(), kcal = v('kcal');
        if (!name) { err.textContent = 'Give it a name.'; err.hidden = false; return; }
        if (!(kcal >= 0 && kcal <= 10000)) { err.textContent = 'Enter the calories (0 is fine for a zero-calorie drink).'; err.hidden = false; return; }
        const row = { name, kcal: r0(kcal), protein: r1(v('protein') || 0), carbs: r1(v('carbs') || 0), fat: r1(v('fat') || 0) };
        if ($('#qa-fav', box).checked) db.saveFavourite(row).catch(() => H.flash("Couldn't save it to favourites."));
        addRow(meal, { ...row, plan_id: q.plan_id || null });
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
    ${SAVED.some((x) => x.kind === 'food' && db.sameFood(x.items[0], f)) ? '' : '<label class="chk"><input type="checkbox" id="pv-fav"> Save to my favourites too</label>'}
    <button class="btn" type="button" id="pv-add" style="width:100%">Add</button><button class="btn ghost" type="button" id="pv-back" style="width:100%;margin-top:8px">Back</button>`);
  const totals = () => { const gr = parseFloat($('#pv-g', body).value.replace(',', '.')) || 0; const p = food.portion(f.per100, gr); $('#pv-t', body).innerHTML = `<b>${kc(p.kcal)} kcal</b><span>Protein ${r1(p.protein)}g · Carbs ${r1(p.carbs)}g · Fat ${r1(p.fat)}g</span>`; return { gr, p }; };
  $('#pv-g', body).oninput = totals; totals();
  $('.chips', body).onclick = (e) => { const c = e.target.closest('[data-gr]'); if (c) { $('#pv-g', body).value = r1(c.dataset.gr); totals(); } };
  $('#pv-back', body).onclick = () => addSheet(meal);
  $('#pv-add', body).onclick = async () => {
    const { gr, p } = totals(); if (!(gr > 0 && gr <= 5000)) return H.flash('Enter an amount in grams.');
    const row = { name: f.name, brand: f.brand, barcode: f.barcode, grams: r1(gr), ...p, per100: f.per100 };
    if ($('#pv-fav', body)?.checked) await db.saveFavourite(row).catch(() => H.flash("Couldn't save it to favourites."));
    addRow(meal, row);
  };
}
async function addRow(meal, row) {
  try { await db.addFood({ day: FDAY, meal, ...row }); closeSheet(); H.flash(`${row.name}${row.grams ? ` (${g(row.grams)})` : ''} added to ${MEAL[meal].toLowerCase()}.`); foodTab(); }
  catch (ex) { H.flash(H.nice(ex.message)); }
}
// Saves what's in a meal now as one tap for next time ("My usual breakfast").
function saveMealSheet(meal, rows) {
  const body = sheet('Save as a meal', `
    <p class="hint">Next time, one tap under ${esc(MEAL[meal].toLowerCase())} adds all of this.</p>
    <div class="field"><label for="sm-n">Call it</label><input id="sm-n" maxlength="60" value="My ${esc(MEAL[meal].toLowerCase())}"></div>
    <div class="reslist">${rows.map((x) => `<div class="res static"><b>${esc(x.name)}</b><span>${x.grams ? g(x.grams) + ' · ' : ''}${macroLine(x)}</span></div>`).join('')}</div>
    <p class="hint">Total: ${macroLine(sum(rows))}</p>
    <button class="btn" type="button" id="sm-save" style="width:100%">Save meal</button>`);
  const n = $('#sm-n', body); setTimeout(() => n.select(), 50);
  $('#sm-save', body).onclick = async (e) => {
    const name = n.value.trim(); if (!name) return H.flash('Give it a name, like "Usual breakfast".');
    e.target.disabled = true;
    try { await db.saveMeal(name, meal, rows); closeSheet(); H.flash(`Saved. Tap "+ ${name}" under ${MEAL[meal].toLowerCase()} next time.`); foodTab(); }
    catch (ex) { H.flash(H.nice(ex.message)); e.target.disabled = false; }
  };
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
let BWEEK = iso(monday()), CLIENT = null, PDAY = todayIso(), CWEEK = iso(monday()), CFG = null, SHOWCFG = false;
// Days of a week (from its Monday) that have started, so this week isn't judged on days still to come.
const daysIn = (mon) => Math.max(1, Math.min(7, Math.floor((parseDay(todayIso()) - parseDay(mon)) / 864e5) + 1));
const LEVEL = { g: 'On track', a: 'Keep an eye', r: 'Needs attention', n: 'No data' };
function rate(row, cfg, days) {
  const c = {};
  // Calories: the average on logged days against the daily target.
  const kt = row.kcal_target ?? (row.kcal_week ? Math.round(row.kcal_week / 7) : null);
  if (!kt || row.avg_kcal == null) c.kcal = 'n';
  else { const off = Math.abs(row.avg_kcal - kt) / kt * 100; c.kcal = off <= cfg.kcal_green ? 'g' : off <= cfg.kcal_amber ? 'a' : 'r'; }
  if (!row.protein_target || row.avg_protein == null) c.protein = 'n';
  else { const pct = row.avg_protein / row.protein_target * 100; c.protein = pct >= cfg.protein_green ? 'g' : pct >= cfg.protein_amber ? 'a' : 'r'; }
  const dg = Math.round(cfg.days_green * days / 7), da = Math.round(cfg.days_amber * days / 7);
  c.days = row.days_logged >= dg ? 'g' : row.days_logged >= da ? 'a' : 'r';
  // Steps: average over the week's finished days that synced, against the daily target.
  if (!ACTIVITY || !row.steps_target || row.avg_steps == null) c.steps = 'n';
  else { const pct = row.avg_steps / row.steps_target * 100; c.steps = pct >= (cfg.steps_green ?? 100) ? 'g' : pct >= (cfg.steps_amber ?? 75) ? 'a' : 'r'; }
  if (!row.sessions_set) c.sessions = 'n';
  else { const pct = row.sessions_done / row.sessions_set * 100; c.sessions = pct >= cfg.sessions_green ? 'g' : pct >= cfg.sessions_amber ? 'a' : 'r'; }
  const vals = Object.values(c);
  c.all = vals.includes('r') ? 'r' : vals.includes('a') ? 'a' : vals.every((v) => v === 'n') ? 'n' : 'g';
  if (!kt) c.all = c.all === 'g' ? 'a' : c.all; // no targets set yet is worth a look
  return c;
}
const dot = (lvl, label = LEVEL[lvl]) => `<span class="dot ${lvl}" title="${esc(label)}"><span class="sr">${esc(label)}</span></span>`;

export async function burnTab() {
  if (CLIENT) return clientView();
  const g0 = H.gen(), to = iso(addDays(parseDay(BWEEK), 6)), nDays = daysIn(BWEEK), thisWeek = BWEEK === iso(monday());
  const [rows, cfg, consents] = await Promise.all([db.burnSummary(BWEEK, to), db.burnConfig(), db.healthConsents().catch(() => null)]);
  if (g0 !== H.gen()) return;
  CFG = cfg;
  const order = { r: 0, a: 1, n: 2, g: 3 };
  const rated = rows.map((r) => ({ r, c: rate(r, cfg, nDays) })).sort((a, b) => order[a.c.all] - order[b.c.all] || String(a.r.name || a.r.email).localeCompare(b.r.name || b.r.email));
  const count = (l) => rated.filter((x) => x.c.all === l).length;
  const isAdmin = H.me().role === 'admin';
  $('#pane').innerHTML = `
    <p class="hint" style="margin-bottom:14px">Everyone on The Burn, worst first, for the week of ${esc(dayLabel(parseDay(BWEEK)))}${thisWeek ? ` (${nDays} day${nDays > 1 ? 's' : ''} in so far)` : ''}. The calories colour compares their average on the days they logged with their daily target.${ACTIVITY ? ' Steps come from Apple Health in the iPhone app and only count finished days.' : ''} Tap a client to set targets, see their food and write their meal plan.</p>
    <div class="formrow" style="justify-content:space-between;margin-bottom:14px">
      <div class="formrow"><button class="ib" data-w="-7" aria-label="Previous week">‹ Earlier</button><button class="ib" data-w="7" ${thisWeek ? 'disabled' : ''}>Later ›</button>${thisWeek ? '' : '<button class="ib" data-w="0">This week</button>'}</div>
      <div class="legend">${dot('r')} ${count('r')} need attention ${dot('a')} ${count('a')} keep an eye ${dot('g')} ${count('g')} on track</div>
    </div>
    ${rated.length ? `<div class="bgrid">${rated.map(({ r, c }) => `<button type="button" class="bcard lvl-${c.all}" data-u="${esc(r.user_id)}">
      <div class="bhead"><span class="bname">${dot(c.all)}<b>${esc(r.name || r.email)}</b></span><small>${consents && !consents[r.user_id] ? 'hasn\'t agreed to the health data terms yet' : r.last_logged ? `last logged ${esc(dayLabel(parseDay(r.last_logged)))}` : 'nothing logged yet'}</small></div>
      ${r.weight_now != null || r.bf_start != null ? `<p class="bcline">${r.weight_now != null ? `<span>Weight <b>${kg(r.weight_now)}</b>${r.weight_start != null && r.weight_start !== r.weight_now ? ` <em class="${r.weight_now < r.weight_start ? 'down' : 'up'}">${r.weight_now < r.weight_start ? '−' : '+'}${kg(Math.abs(r.weight_now - r.weight_start))}</em>` : ''}</span>` : ''}${r.bf_start != null ? `<span>Body fat <b>${r.bf_start}%</b>${r.bf_end != null ? ` → <b>${r.bf_end}%</b> <em class="${r.bf_end < r.bf_start ? 'down' : 'up'}">${r.bf_end < r.bf_start ? '−' : '+'}${Math.abs(Math.round((r.bf_end - r.bf_start) * 10) / 10)} pts</em>` : ' at the start'}</span>` : ''}</p>` : ''}
      <div class="bstats${ACTIVITY ? '' : ' four'}">
        <div class="bst ${c.kcal}"><span>Calories</span><b>${r.avg_kcal != null ? kc(r.avg_kcal) : '–'}</b><small>${(() => { const kt = r.kcal_target ?? (r.kcal_week ? Math.round(r.kcal_week / 7) : null); return kt ? `a day, target ${kc(kt)}${r.avg_kcal != null ? ` (${r.avg_kcal >= kt ? '+' : ''}${Math.round((r.avg_kcal - kt) / kt * 100)}%)` : ''}` : 'no target set'; })()}</small></div>
        <div class="bst ${c.protein}"><span>Protein</span><b>${r.avg_protein != null ? r0(r.avg_protein) + 'g' : '–'}</b><small>${r.protein_target ? `target ${r.protein_target}g${r.avg_protein != null ? ` · ${Math.round(r.avg_protein / r.protein_target * 100)}%` : ''}` : 'no target set'}</small></div>
        <div class="bst ${c.days}"><span>Food logged</span><b>${r.days_logged}/${nDays}</b><small>days</small></div>
        ${ACTIVITY ? `<div class="bst ${c.steps}"><span>Steps</span><b>${r.avg_steps != null ? kc(r.avg_steps) : '–'}</b><small>${r.avg_steps != null ? `a day${r.steps_target ? ` · ${Math.round(r.avg_steps / r.steps_target * 100)}% of ${kc(r.steps_target)}` : ''}` : r.last_synced ? 'no full days yet' : 'Health not connected'}</small></div>` : ''}
        <div class="bst ${c.sessions}"><span>Sessions</span><b>${r.sessions_set ? `${r.sessions_done}/${r.sessions_set}` : '–'}</b><small>${r.sessions_set ? 'scores logged' : 'none tracked'}</small></div>
      </div></button>`).join('')}</div>`
    : '<p class="hint">Nobody is on a nutrition programme yet. Admins add people under Programmes → The Burn → Who is on it.</p>'}
    <details class="panel cfg" ${SHOWCFG ? 'open' : ''}><summary>How the colours work${isAdmin ? ' (change them)' : ''}</summary>
      <form id="cfg" novalidate><div class="cfgrid">
        ${[['kcal', 'Calories: average a day within this % of the daily target', '%'], ['protein', 'Protein: average at least this % of the daily target', '%'], ['days', 'Food logged: days out of 7 (scaled for a week in progress)', 'days'], ...(ACTIVITY ? [['steps', 'Steps: average a day (finished days) at least this % of the step target', '%']] : []), ['sessions', 'Sessions: % of tracked Burn sessions with a score', '%']].map(([k, l, u]) => `
          <div class="cfrow"><span>${l}</span><label>${dot('g')}<input id="cf-${k}g" inputmode="numeric" value="${cfg[k + '_green'] ?? ''}" ${isAdmin ? '' : 'disabled'}> ${u}</label><label>${dot('a')}<input id="cf-${k}a" inputmode="numeric" value="${cfg[k + '_amber'] ?? ''}" ${isAdmin ? '' : 'disabled'}> ${u}</label></div>`).join('')}
      </div><p class="hint">Anything worse than amber is red. A client with no targets set shows amber until you set them.</p>
      ${isAdmin ? '<button class="btn sm">Save colours</button>' : ''}</form></details>`;
  $('#pane').onclick = (e) => {
    const w = e.target.closest('[data-w]'); if (w) { BWEEK = w.dataset.w === '0' ? iso(monday()) : iso(addDays(parseDay(BWEEK), +w.dataset.w)); if (BWEEK > iso(monday())) BWEEK = iso(monday()); return burnTab(); }
    const c = e.target.closest('[data-u]'); if (c) { CLIENT = rated.find((x) => x.r.user_id === c.dataset.u).r; PDAY = todayIso(); CWEEK = BWEEK; window.scrollTo(0, 0); return burnTab(); }
  };
  $('details.cfg').ontoggle = (e) => { SHOWCFG = e.target.open; };
  $('#cfg').onsubmit = async (e) => {
    e.preventDefault(); if (!isAdmin) return;
    const v = (id) => parseInt($('#cf-' + id).value, 10), next = {};
    for (const k of ['kcal', 'protein', 'days', ...(ACTIVITY ? ['steps'] : []), 'sessions']) { next[k + '_green'] = v(k + 'g'); next[k + '_amber'] = v(k + 'a'); }
    if (Object.values(next).some((x) => !Number.isFinite(x) || x < 0 || x > 100)) return H.flash('Use whole numbers from 0 to 100.');
    if (next.kcal_green > next.kcal_amber || next.protein_green < next.protein_amber || next.days_green < next.days_amber || next.steps_green < next.steps_amber || next.sessions_green < next.sessions_amber || next.days_green > 7) return H.flash('Green has to be stricter than amber (and days can be at most 7).');
    try { await db.saveBurnConfig(next); H.flash('Colours saved.'); burnTab(); } catch (ex) { H.flash(H.nice(ex.message)); }
  };
}

// ---------- One client ----------
async function clientView() {
  const g0 = H.gen(), c = CLIENT, u = c.user_id;
  const wkFrom = CWEEK, wkTo = iso(addDays(parseDay(CWEEK), 6));
  const pMon = monday(parseDay(PDAY)), pFrom = iso(pMon), pTo = iso(addDays(pMon, 6));
  const [tg, logs, plans, others, acts, wat] = await Promise.all([db.targets(u), db.foodLog(u, wkFrom, wkTo), db.mealPlans(u, pFrom, pTo), db.burnSummary(wkFrom, wkTo), db.activity(u, wkFrom, wkTo).catch(() => []), db.water(u, wkFrom, wkTo).catch(() => [])]);
  if (g0 !== H.gen()) return;
  const t = db.targetOn(tg, iso(monday())), tw = db.targetOn(tg, CWEEK);
  const days = [...Array(7)].map((_, i) => iso(addDays(parseDay(CWEEK), i))).filter((d) => d <= todayIso());
  const wkTot = sum(logs), wkLvl = (() => { if (!tw || !logs.length) return 'n'; const n = new Set(logs.map((l) => l.day)).size, avg = wkTot.kcal / n, d = kcalOf(tw), off = Math.abs(avg - d) / d * 100; return off <= (CFG?.kcal_green ?? 10) ? 'g' : off <= (CFG?.kcal_amber ?? 20) ? 'a' : 'r'; })();
  const dayPlans = plans.filter((p) => p.day === PDAY);
  $('#pane').innerHTML = `
    <div class="formrow" style="justify-content:space-between;margin-bottom:14px"><button class="btn sm ghost" id="back">‹ All Burn clients</button><span class="hint">${esc(c.programmes || 'The Burn')}${c.email ? ' · ' + esc(c.email) : ''}</span></div>
    <h2 class="cname">${esc(c.name || c.email)}</h2>
    <div class="split">
      <form class="panel" id="tg" novalidate><h3 class="grp" style="margin-top:0">Targets</h3>
        ${t ? `<p class="hint">This week: <b>${kc(kcalOf(t))} kcal a day</b> · P ${t.protein}g · C ${t.carbs}g · F ${t.fat}g a day${ACTIVITY && t.steps ? ` · ${kc(t.steps)} steps a day` : ''}, since the week of ${esc(dayLabel(parseDay(t.starts_on)))}.</p>` : '<p class="hint">No targets yet. They see "Your coach hasn\'t set your targets yet" until you do.</p>'}
        <div class="four">${[['kcal', 'Calories a day'], ['protein', 'Protein g a day'], ['carbs', 'Carbs g a day'], ['fat', 'Fat g a day']].map(([k, l]) => `<div class="field"><label for="tg-${k}">${l}</label><input id="tg-${k}" inputmode="numeric" value="${t ? (k === 'kcal' ? kcalOf(t) : t[k]) : ''}"></div>`).join('')}</div>
        <p class="hint" id="tg-calc"></p>
        <div class="two">${ACTIVITY ? `<div class="field"><label for="tg-steps">Steps a day (optional)</label><input id="tg-steps" inputmode="numeric" value="${t?.steps ?? ''}" placeholder="10000"></div>` : ''}<div class="field"><label for="tg-from">Starting the week of</label><select id="tg-from">${[0, 1, 2, 3].map((n) => { const d = iso(addDays(monday(), n * 7)); return `<option value="${d}">${n === 0 ? 'This week' : n === 1 ? 'Next week' : 'Week'} (${esc(dayLabel(parseDay(d)))})</option>`; }).join('')}</select></div></div>
          <div class="field"><label for="tg-note">Note for them (optional)</label><input id="tg-note" maxlength="300" value="${esc(t?.note || '')}" placeholder="Hit protein first"></div>
        <div class="formrow"><button class="btn sm">Save targets</button><button class="ib" type="button" id="tg-fill">Set calories from macros</button></div>
        ${tg.length ? `<details><summary class="hint">All targets (${tg.length})</summary>${tg.map((x) => `<div class="rw" data-t="${esc(x.id)}"><div class="txt"><b>${kc(kcalOf(x))} kcal · P ${x.protein} · C ${x.carbs} · F ${x.fat}${ACTIVITY && x.steps ? ` · ${kc(x.steps)} steps` : ''}</b><span>from the week of ${esc(dayLabel(parseDay(x.starts_on)))}</span></div><div class="acts"><button class="ib" data-delt>Delete</button></div></div>`).join('')}</details>` : ''}
      </form>
      <section class="panel"><div class="formrow" style="justify-content:space-between"><h3 class="grp" style="margin:0">Week of ${esc(dayLabel(parseDay(CWEEK)))}</h3>
          <span class="formrow"><button class="ib" data-cw="-7" aria-label="Previous week">‹</button><button class="ib" data-cw="7" aria-label="Next week" ${CWEEK >= iso(monday()) ? 'disabled' : ''}>›</button></span></div>
        ${(() => { const n = new Set(logs.map((l) => l.day)).size; return `<p class="wktot">${dot(wkLvl)}${n ? `<b>${kc(wkTot.kcal / n)}</b> kcal a day on average${tw ? ` against ${kc(kcalOf(tw))}` : ''} · ${n} day${n > 1 ? 's' : ''} logged` : 'Nothing logged this week'}</p>`; })()}
        ${ACTIVITY ? (() => { const fin = acts.filter((a) => a.day < todayIso()), avg = fin.length ? Math.round(fin.reduce((a, b) => a + b.steps, 0) / fin.length) : null, ts = tw?.steps;
          const lvl = !ts || avg == null ? 'n' : avg / ts * 100 >= (CFG?.steps_green ?? 100) ? 'g' : avg / ts * 100 >= (CFG?.steps_amber ?? 75) ? 'a' : 'r';
          return `<p class="wktot steps">${dot(lvl)}${avg != null ? `<b>${kc(avg)}</b> steps a day${ts ? ` against ${kc(ts)}` : ''} · ${kc(fin.reduce((a, b) => a + b.active_kcal, 0))} active kcal · ${fin.reduce((a, b) => a + b.workouts, 0)} workouts` : acts.length ? 'Steps: only today so far' : 'No steps synced from Apple Health this week'}</p>`; })() : ''}
        ${days.slice().reverse().map((d) => { const rows = logs.filter((l) => l.day === d), tot = sum(rows), td = tw; const pOk = td && rows.length ? (tot.protein >= td.protein * (CFG?.protein_green ?? 90) / 100 ? 'g' : tot.protein >= td.protein * (CFG?.protein_amber ?? 75) / 100 ? 'a' : 'r') : 'n'; return `<details class="fday"><summary>${dot(d === todayIso() ? 'n' : pOk, d === todayIso() ? 'Today is not over yet' : rows.length ? 'Protein: ' + LEVEL[pOk] : 'Nothing logged')}<b>${esc(d === todayIso() ? 'Today (so far)' : dayLabel(parseDay(d)))}</b><span>${rows.length ? `${kc(tot.kcal)}${td ? `/${kc(kcalOf(td))}` : ''} kcal · P ${r0(tot.protein)}${td ? `/${td.protein}` : ''}g` : 'nothing logged'}${(() => { const a = ACTIVITY && acts.find((x) => x.day === d); return a ? ` · ${kc(a.steps)} steps` : ''; })()}${(() => { const w = wat.find((x) => x.day === d); return w?.glasses ? ` · ${w.glasses} glass${w.glasses > 1 ? 'es' : ''} of water` : ''; })()}</span></summary>
          ${rows.length ? MEALS.filter(([k]) => rows.some((r) => r.meal === k)).map(([k, l]) => `<div class="fdm"><span class="lab">${l}</span>${rows.filter((r) => r.meal === k).map((r) => `<div class="fdi"><span>${esc(r.name)}${r.grams ? ` (${g(r.grams)})` : ''}</span><small>${macroLine(r)}</small></div>`).join('')}</div>`).join('') : ''}</details>`; }).join('')}
      </section>
    </div>
    <section class="panel bodyc" id="bc" style="margin-top:18px"></section>
    <section class="panel" style="margin-top:18px"><div class="formrow" style="justify-content:space-between"><h3 class="grp" style="margin:0">Meal plan</h3>
      <div class="pnav"><button class="ib" data-pd="-1" aria-label="Previous day">‹</button><input id="pday" type="date" value="${PDAY}" aria-label="Plan day"><button class="ib" data-pd="1" aria-label="Next day">›</button></div></div>
      <div class="weekstrip">${[...Array(7)].map((_, i) => { const d = iso(addDays(pMon, i)), n = plans.filter((p) => p.day === d).length; return `<button type="button" class="${d === PDAY ? 'on' : ''}" data-day="${d}"><span>${parseDay(d).toLocaleDateString('en-GB', { weekday: 'short' })}</span><b>${parseDay(d).getDate()}</b><small>${n ? `${n} item${n > 1 ? 's' : ''}` : '–'}</small></button>`; }).join('')}</div>
      <div class="split" style="margin-top:14px"><div>
        ${dayPlans.length ? MEALS.filter(([k]) => dayPlans.some((p) => p.meal === k)).map(([k, l]) => `<div class="pmeal"><span class="lab">${l}</span>${dayPlans.filter((p) => p.meal === k).map((p) => `<div class="pitem" data-p="${esc(p.id)}"><div class="txt"><b>${esc(p.title)}</b>${p.details ? `<span>${esc(p.details)}</span>` : ''}${p.kcal != null ? `<small>${macroLine(p)}</small>` : ''}</div><span class="acts"><button class="ib" data-editp>Edit</button><button class="ib" data-delp>Delete</button></span></div>`).join('')}</div>`).join('')
          + `<p class="hint">Day total: ${macroLine(sum(dayPlans))}${t ? ` · target ${kc(kcalOf(t))} kcal, P ${t.protein}g` : ''}</p>`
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
  drawBody(g0, c);
  $$('[data-cw]').forEach((b) => (b.onclick = () => { CWEEK = iso(addDays(parseDay(CWEEK), +b.dataset.cw)); if (CWEEK > iso(monday())) CWEEK = iso(monday()); clientView(); }));
  // Targets
  // The macros' calories at 4/4/9 kcal per gram, against the calories a day.
  const calc = () => { const v = (k) => parseFloat($('#tg-' + k).value) || 0, day = v('kcal'); const k = Math.round(v('protein') * 4 + v('carbs') * 4 + v('fat') * 9); $('#tg-calc').textContent = k ? `These macros are ${kc(k)} kcal a day${day ? (Math.abs(k - day) > 50 ? `, ${day > k ? 'under' : 'over'} the calories by ${kc(Math.abs(k - day))}` : ', which matches the calories') : ''}.` : ''; return k; };
  for (const k of ['kcal', 'protein', 'carbs', 'fat']) $('#tg-' + k).oninput = calc; calc();
  $('#tg-fill').onclick = () => { const k = calc(); if (k) { $('#tg-kcal').value = k; calc(); } };
  $('#tg').onsubmit = async (e) => {
    e.preventDefault(); const v = (k) => parseInt($('#tg-' + k).value, 10);
    const stepsIn = ACTIVITY ? $('#tg-steps').value.replace(/[,\s]/g, '') : '';
    const row = { user_id: u, starts_on: $('#tg-from').value, kcal: v('kcal'), protein: v('protein'), carbs: v('carbs'), fat: v('fat'), steps: stepsIn ? parseInt(stepsIn, 10) : null, note: $('#tg-note').value.trim() || null };
    if (row.steps != null && !(row.steps >= 1000 && row.steps <= 50000)) return H.flash('Steps a day need to be between 1,000 and 50,000, or leave it empty.');
    if (!(row.kcal >= 800 && row.kcal <= 6000)) return H.flash('Calories a day need to be between 800 and 6,000.');
    if ([row.protein, row.carbs, row.fat].some((x) => !(x >= 0))) return H.flash('Fill in protein, carbs and fat in grams.');
    try { await db.saveTarget(row); H.flash(`Targets saved from the week of ${dayLabel(parseDay(row.starts_on))}.`); clientView(); } catch (ex) { H.flash(H.nice(ex.message)); }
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

// ============================================================================
// Weigh-ins and caliper tests (supabase/009_body_comp.sql)
// Members log their weight; coaches log weight too and do the caliper test at the start and end of
// each Burn block. Body fat % comes from the skinfolds, age and sex (js/bodyfat.js).
// ============================================================================
const signed = (v, unit) => `${v < 0 ? '−' : '+'}${unit === 'kg' ? kg(Math.abs(v)) : `${Math.abs(Math.round(v * 10) / 10)}${unit}`}`;
const methodName = (p) => { const m = METHODS.find(([k]) => k === p); return m ? `${m[1]} (${m[2]})` : p; };
// The Burn block a member is on: the nutrition programme's start date and length.
function burnBlock() {
  const t = (H.tracks?.() || []).filter((x) => x.nutrition && x.starts_on).sort((a, b) => b.starts_on.localeCompare(a.starts_on))[0];
  return t ? { start: t.starts_on, weeks: t.weeks || null } : null;
}
const fatKg = (test) => (test?.weight_kg && test.body_fat != null ? test.weight_kg * test.body_fat / 100 : null);

// ---------- Member: Progress on the Nutrition tab ----------
async function drawProgress(g0) {
  const el = $('#prog'); if (!el) return;
  const me = H.me(), block = burnBlock(), from = block?.start || iso(addDays(new Date(), -84));
  let wis, tests;
  try { [wis, tests] = await Promise.all([db.weighins(me.user_id, iso(addDays(parseDay(from), -14)), todayIso()), db.skinfolds(me.user_id)]); }
  catch { el.remove(); return; }
  if (g0 !== H.gen() || !document.body.contains(el)) return;
  const inBlock = wis.filter((w) => w.day >= from), start = inBlock[0] || null, now = wis.at(-1) || null, onDay = wis.find((w) => w.day === FDAY);
  const cur = tests.length ? tests.filter((x) => x.block_start === tests[0].block_start) : [];
  const ts = cur.find((x) => x.stage === 'start'), te = cur.find((x) => x.stage === 'end');
  const isToday = FDAY === todayIso();
  el.innerHTML = `<div class="mhead"><h3>Progress</h3><span>${block ? `The Burn from ${esc(dayLabel(parseDay(block.start)))}` : ''}</span></div>
    <div class="astats">
      <div><b>${now ? kg(now.weight_kg) : '–'}</b><span>${now ? `weight · ${esc(stone(now.weight_kg))}` : 'weight'}</span></div>
      <div><b class="${start && now && now.weight_kg < start.weight_kg ? 'good' : ''}">${start && now && start.id !== now.id ? signed(now.weight_kg - start.weight_kg, 'kg') : '–'}</b><span>since the start${start ? ` (${kg(start.weight_kg)})` : ''}</span></div>
      <div><b class="${ts && te && te.body_fat < ts.body_fat ? 'good' : ''}">${te ? `${te.body_fat}%` : ts ? `${ts.body_fat}%` : '–'}</b><span>${te && ts ? `body fat, ${signed(te.body_fat - ts.body_fat, ' pts')}` : ts ? 'body fat at the start' : 'body fat'}</span></div>
    </div>
    <form class="formrow wform" id="wi" novalidate><label for="wi-kg">${onDay ? `Weight ${isToday ? 'today' : 'that day'}` : `Log ${isToday ? "today's" : "that day's"} weight`}</label>
      <span class="kgin"><input id="wi-kg" inputmode="decimal" placeholder="e.g. 82.4" value="${onDay ? onDay.weight_kg : ''}" aria-describedby="wi-st"><span>kg</span></span>
      <button class="btn sm">${onDay ? 'Update' : 'Save'}</button></form>
    <p class="hint" id="wi-st">${onDay ? esc(stone(onDay.weight_kg)) : 'Weigh first thing in the morning for the fairest number.'}</p>
    <p class="hint" style="margin-bottom:0">${ts ? `Caliper test at the start: <b>${ts.body_fat}%</b> body fat (${esc(dayLabel(parseDay(ts.tested_on)))}).` : 'Your coach does a caliper test at the start of The Burn.'} ${te ? `At the end: <b>${te.body_fat}%</b>${fatKg(ts) != null && fatKg(te) != null ? `, that's ${kg(Math.abs(fatKg(ts) - fatKg(te)))} of fat ${fatKg(te) < fatKg(ts) ? 'lost' : 'gained'}` : ''}.` : ts ? 'Your coach does the end test in the last week.' : ''}</p>`;
  const inp = $('#wi-kg', el);
  inp.oninput = () => { const v = parseFloat(inp.value.replace(',', '.')); $('#wi-st', el).textContent = v >= 25 && v <= 350 ? stone(v) : ''; };
  $('#wi', el).onsubmit = async (e) => {
    e.preventDefault(); const v = Math.round(parseFloat(inp.value.replace(',', '.')) * 10) / 10;
    if (!(v >= 25 && v <= 350)) return H.flash('Enter your weight in kg, like 82.4.');
    try { await db.saveWeighin(me.user_id, FDAY, v); H.flash(`Weight saved: ${kg(v)}.`); drawProgress(H.gen()); } catch (ex) { H.flash(H.nice(ex.message)); }
  };
}

// ---------- Coach: Body composition on a client's page ----------
async function drawBody(g0, c) {
  const el = $('#bc'); if (!el) return;
  const u = c.user_id, block = c.block_start || null, from = block || iso(addDays(new Date(), -84));
  const [wis, tests] = await Promise.all([db.weighins(u, iso(addDays(parseDay(from), -14)), todayIso()), db.skinfolds(u)]);
  if (g0 !== H.gen() || !document.body.contains(el)) return;
  const bs = block || iso(monday()), here = tests.filter((x) => x.block_start === bs);
  const ts = here.find((x) => x.stage === 'start'), te = here.find((x) => x.stage === 'end');
  const inBlock = wis.filter((w) => w.day >= from), first = inBlock[0];
  const end = block && c.block_weeks ? iso(addDays(parseDay(block), c.block_weeks * 7 - 1)) : null;
  const card = (stage, x) => `<div class="bctest">
      <span class="lab">${stage === 'start' ? 'Start of The Burn' : 'End of The Burn'}</span>
      ${x ? `<b>${x.body_fat}%</b><span>${esc(methodName(x.protocol))} · ${esc(dayLabel(parseDay(x.tested_on)))}${x.weight_kg ? ` · ${kg(x.weight_kg)}, ${kg(fatKg(x))} fat, ${kg(x.weight_kg - fatKg(x))} lean` : ''}</span>
        <button class="ib" type="button" data-test="${stage}">Edit</button>`
      : `<span>${stage === 'end' && !ts ? 'Do the start test first.' : stage === 'end' && end ? `Due in the last week (ends ${esc(dayLabel(parseDay(end)))}).` : 'Not done yet.'}</span>
        <button class="btn sm ${stage === 'end' && !ts ? 'ghost' : ''}" type="button" data-test="${stage}">Add ${stage} test</button>`}</div>`;
  el.innerHTML = `<h3 class="grp" style="margin-top:0">Body composition</h3>
    ${block ? '' : '<p class="hint">The Burn programme has no start date, so tests are filed under this week. Set the start date on the Programming tab.</p>'}
    <div class="split">
      <div>
        <div class="bctests">${card('start', ts)}${card('end', te)}</div>
        ${ts && te ? `<p class="wktot">${dot(te.body_fat < ts.body_fat ? 'g' : 'r')}Body fat <b>${signed(te.body_fat - ts.body_fat, ' pts')}</b>${fatKg(ts) != null && fatKg(te) != null ? ` · fat ${signed(fatKg(te) - fatKg(ts), 'kg')} · lean ${signed((te.weight_kg - fatKg(te)) - (ts.weight_kg - fatKg(ts)), 'kg')}` : ''}${ts.protocol !== te.protocol ? ' · different methods, so treat the change with care' : ''}</p>` : ''}
      </div>
      <div>
        <form class="formrow wform" id="cw" novalidate><input id="cw-d" type="date" value="${todayIso()}" max="${todayIso()}" aria-label="Weigh-in date"><span class="kgin"><input id="cw-kg" inputmode="decimal" placeholder="Weight" aria-label="Weight in kg"><span>kg</span></span><button class="btn sm">Add weigh-in</button></form>
        ${wis.length ? `<div class="wlist">${wis.slice().reverse().slice(0, 12).map((w) => `<div class="rw" data-w="${esc(w.id)}"><div class="txt"><b>${kg(w.weight_kg)}</b><span>${esc(dayLabel(parseDay(w.day)))} · ${esc(stone(w.weight_kg))}${first && w.day > first.day ? ` · ${signed(w.weight_kg - first.weight_kg, 'kg')} since the start` : w === first ? ' · start' : ''}</span></div><div class="acts"><button class="ib" type="button" data-wdel>Delete</button></div></div>`).join('')}</div>`
          : '<p class="hint">No weigh-ins yet. They can log their own on their Nutrition tab, or add them here.</p>'}
      </div>
    </div>`;
  el.onclick = async (e) => {
    const t = e.target.closest('[data-test]'); if (t) return testSheet(c, bs, t.dataset.test, t.dataset.test === 'start' ? ts : te, ts, wis);
    const d = e.target.closest('[data-wdel]');
    if (d && H.armed(d)) { try { await db.deleteWeighin(d.closest('[data-w]').dataset.w); drawBody(H.gen(), c); } catch (ex) { H.flash(H.nice(ex.message)); } }
  };
  $('#cw', el).onsubmit = async (e) => {
    e.preventDefault(); const v = Math.round(parseFloat($('#cw-kg', el).value.replace(',', '.')) * 10) / 10, day = $('#cw-d', el).value;
    if (!(v >= 25 && v <= 350)) return H.flash('Enter the weight in kg, like 82.4.');
    if (!day || day > todayIso()) return H.flash('Pick the day they were weighed.');
    try { await db.saveWeighin(u, day, v); H.flash('Weigh-in saved.'); drawBody(H.gen(), c); } catch (ex) { H.flash(H.nice(ex.message)); }
  };
}

// The caliper test form: pick the method (3, 7 or 4 sites), then only those sites are asked for.
function testSheet(c, blockStart, stage, existing, startTest, wis) {
  const base = existing || (stage === 'end' && startTest ? { protocol: startTest.protocol, sex: startTest.sex, age: startTest.age } : {});
  const st = { protocol: base.protocol || 'jp7', sex: base.sex || '', age: base.age || '', sites: { ...(existing?.sites || {}) } };
  const day0 = existing?.tested_on || todayIso();
  const wOn = (d) => (wis.filter((w) => w.day <= d).at(-1) || null)?.weight_kg ?? '';
  const body = sheet(`${stage === 'start' ? 'Start' : 'End'} caliper test · ${c.name || c.email}`, `
    <div class="field"><span class="lab">Method</span><div class="chips" id="t-m">${METHODS.map(([k, n, who]) => `<button type="button" class="chip ${k === st.protocol ? 'on' : ''}" data-m="${k}">${n}<small>${who}</small></button>`).join('')}</div></div>
    ${stage === 'end' && startTest ? `<p class="hint" id="t-same">The start test used ${esc(methodName(startTest.protocol))}. Use the same method so the change is fair.</p>` : ''}
    <div class="two"><div class="field"><span class="lab">Sex</span><div class="chips" id="t-s">${[['male', 'Male'], ['female', 'Female']].map(([k, l]) => `<button type="button" class="chip ${k === st.sex ? 'on' : ''}" data-s="${k}">${l}</button>`).join('')}</div></div>
      <div class="field"><label for="t-age">Age</label><input id="t-age" inputmode="numeric" value="${esc(String(st.age))}" placeholder="35"></div></div>
    <div class="two"><div class="field"><label for="t-d">Tested on</label><input id="t-d" type="date" value="${day0}" max="${todayIso()}"></div>
      <div class="field"><label for="t-w">Weight (kg)</label><input id="t-w" inputmode="decimal" value="${existing?.weight_kg ?? wOn(day0)}" placeholder="82.4"></div></div>
    <div id="t-sites"></div>
    <div class="ptot" id="t-res"></div>
    <div class="field"><label for="t-n">Note (optional)</label><input id="t-n" maxlength="300" value="${esc(existing?.note || '')}"></div>
    <button class="btn" type="button" id="t-save" style="width:100%">Save test</button>
    ${existing ? '<button class="btn ghost" type="button" id="t-del" style="width:100%;margin-top:8px">Delete this test</button>' : ''}`);
  const num = (id) => parseFloat(String($(id, body).value).replace(',', '.'));
  const result = () => {
    st.age = parseInt($('#t-age', body).value, 10) || '';
    const bf = st.sex ? bodyFat(st.protocol, st.sex, st.age, st.sites) : null, w = num('#t-w');
    $('#t-res', body).innerHTML = !st.sex ? '<span>Pick male or female to see the result.</span>'
      : bf == null ? `<span>Fill in ${st.age ? 'each site' : 'the age and each site'} to see the body fat.</span>`
      : `<b>${bf}% body fat</b><span>${w >= 25 ? `${kg(w * bf / 100)} fat · ${kg(w - w * bf / 100)} lean · ` : ''}sum of sites ${Math.round(sitesFor(st.protocol, st.sex).reduce((a, k) => a + +st.sites[k], 0) * 10) / 10} mm</span>`;
    return bf;
  };
  const drawSites = () => {
    const need = st.sex ? sitesFor(st.protocol, st.sex) : [];
    $('#t-sites', body).innerHTML = need.length ? `<span class="lab">Skinfolds (mm)</span><div class="four">${need.map((k) => `<div class="field"><label for="t-${k}">${SITE_LABEL[k]}</label><input id="t-${k}" data-site="${k}" inputmode="decimal" value="${st.sites[k] ?? ''}"></div>`).join('')}</div>` : '';
    result();
  };
  $('#t-m', body).onclick = (e) => { const b = e.target.closest('[data-m]'); if (!b) return; st.protocol = b.dataset.m; $$('[data-m]', body).forEach((x) => x.classList.toggle('on', x === b)); drawSites(); };
  $('#t-s', body).onclick = (e) => { const b = e.target.closest('[data-s]'); if (!b) return; st.sex = b.dataset.s; $$('[data-s]', body).forEach((x) => x.classList.toggle('on', x === b)); drawSites(); };
  $('#t-sites', body).oninput = (e) => { const k = e.target.dataset.site; if (k) { st.sites[k] = parseFloat(e.target.value.replace(',', '.')) || ''; result(); } };
  $('#t-age', body).oninput = result; $('#t-w', body).oninput = result;
  $('#t-d', body).onchange = () => { if (!$('#t-w', body).value) $('#t-w', body).value = wOn($('#t-d', body).value); result(); };
  drawSites();
  $('#t-save', body).onclick = async (e) => {
    const bf = result(), w = num('#t-w'), day = $('#t-d', body).value;
    if (!st.sex) return H.flash('Pick male or female.');
    if (!(st.age >= 16 && st.age <= 90)) return H.flash('Enter their age (16 to 90).');
    if (bf == null) return H.flash('Fill in every skinfold in mm.');
    if (!day || day > todayIso()) return H.flash('Pick the day of the test.');
    if ($('#t-w', body).value && !(w >= 25 && w <= 350)) return H.flash('Enter the weight in kg, like 82.4, or leave it empty.');
    const need = sitesFor(st.protocol, st.sex), sites = Object.fromEntries(need.map((k) => [k, +st.sites[k]]));
    e.target.disabled = true;
    try {
      await db.saveSkinfold({ user_id: c.user_id, stage, block_start: blockStart, tested_on: day, protocol: st.protocol, sex: st.sex, age: st.age, weight_kg: w >= 25 ? Math.round(w * 10) / 10 : null, sites, note: $('#t-n', body).value.trim() || null });
      if (w >= 25) await db.saveWeighin(c.user_id, day, Math.round(w * 10) / 10).catch(() => {});
      closeSheet(); H.flash(`${stage === 'start' ? 'Start' : 'End'} test saved: ${bf}% body fat.`); drawBody(H.gen(), c);
    } catch (ex) { H.flash(H.nice(ex.message)); e.target.disabled = false; }
  };
  $('#t-del', body)?.addEventListener('click', async (e) => {
    if (!H.armed(e.target)) return;
    try { await db.deleteSkinfold(existing.id); closeSheet(); drawBody(H.gen(), c); } catch (ex) { H.flash(H.nice(ex.message)); }
  });
}
