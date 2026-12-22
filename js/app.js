// Member and coach portal. Members see their programming with their own numbers, log scores,
// choose whether each score goes on the leaderboard, keep personal bests and book classes.
// Coaches write the programming. Admins also manage people and programmes.
import * as auth from './data.js';
import * as db from './portal.js';
import { DAYS } from './defaults.js';
import { APP, NATIVE, STANDALONE, SITE_PAGE, GOOGLE_REVIEW_URL } from './config.js';
import * as burn from './burn.js';
import * as health from './health.js';
import * as fb from './feedback.js';

if (APP) document.documentElement.classList.add('appmode');

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const t12 = (t) => { const [h, m] = String(t).split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')}${h >= 12 ? 'pm' : 'am'}`; };
const { iso, monday, addDays } = db;
const parseDay = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dayLabel = (d, long) => d.toLocaleDateString('en-GB', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' });
const SETUP_MSG = "The members area isn't switched on yet: supabase/002_portal.sql still needs to be run.";
const nice = (m) => (/schema cache|does not exist|Could not find the (table|function)/i.test(m || '') ? SETUP_MSG : (m || 'Something went wrong'));
let ME = null, TRACKS = [], PBS = {}, LINKED = false, DEFS = [], LOG = [], BENCH = {}, NUTRITION = false;
// In the app everyone, coaches and admins included, gets the member view: programming and admin
// tools stay on the website.
const isStaff = () => !APP && (ME.role === 'admin' || ME.role === 'coach');
// The one coaching tool in the app as well as on the website: the class register.
const isCoach = () => ME.role === 'admin' || ME.role === 'coach';
const initials = (n) => String(n || '?').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const avatar = (url, name, cls = '') => (url ? `<img class="av ${cls}" src="${esc(url)}" alt="">` : `<span class="av ${cls}" aria-hidden="true">${esc(initials(name))}</span>`);
const whoLine = () => (ME.demo ? '' : APP ? (ME.name || ME.email) : `${ME.name || ME.email} · ${ME.role}`);

// ---------- Benchmarks and the percentage engine ----------
// A lift percentage is a straight share of the 1 rep max, rounded to the nearest 2.5kg.
// A timed percentage is effort: pace scales with power to the minus one third, so 80% is
// about 8% slower, not 20% faster.
// What can be tracked comes from the database (coaches manage it on the PBs tab). A member's PB
// for each is their best logged result: the heaviest lift, most reps, or fastest time.
const better = (kind) => (kind === 'time' ? (a, b) => a < b : (a, b) => a > b);
async function loadBench() {
  [DEFS, LOG] = await Promise.all([db.benchDefs(), db.benchLog()]);
  BENCH = Object.fromEntries(DEFS.map((d) => [d.name, { type: d.kind, dist: d.distance_m || null }]));
  PBS = {};
  for (const e of LOG) { const def = BENCH[e.name]; if (def && (PBS[e.name] == null || better(def.type)(e.value, PBS[e.name]))) PBS[e.name] = e.value; }
}
const fmtKg = (v) => parseFloat((+v).toFixed(2)) + 'kg';
const fmtTime = (s) => { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const parseTime = (raw) => { const p = String(raw).trim().replace(/\./g, ':').split(':').map((n) => parseInt(n, 10)); if (p.some((n) => !Number.isFinite(n))) return NaN; return p.length === 1 ? p[0] : p.length === 2 ? p[0] * 60 + p[1] : p[0] * 3600 + p[1] * 60 + p[2]; };
const load = (max, pct) => Math.round(max * pct / 100 / 2.5) * 2.5;
const effort = (secs, pct) => secs / Math.cbrt(pct / 100);
function resolve(text, pbs) {
  return esc(text).replace(/\{(\d+(?:\.\d+)?)%\s+([^}\/]+?)\s*(?:\/(\d+)m)?\}/g, (m, p, name, per) => {
    name = name.trim().replace(/&amp;/g, '&');
    const def = BENCH[name]; if (!def) return m;
    const pb = pbs[name];
    if (pb == null) return `<span class="tok miss">${p}% ${esc(name)} (add your PB)</span>`;
    if (def.type === 'lift') return `<span class="tok"><b>${fmtKg(load(pb, +p))}</b><i>${p}% of ${fmtKg(pb)}</i></span>`;
    if (def.type === 'reps') return `<span class="tok"><b>${Math.max(1, Math.round(pb * p / 100))} reps</b><i>${p}% of ${pb}</i></span>`;
    const t = effort(pb, +p);
    if (per && def.dist) return `<span class="tok"><b>${fmtTime(t / def.dist * per)} /${per}m</b><i>${p}% of ${fmtTime(pb)}</i></span>`;
    return `<span class="tok"><b>${fmtTime(t)}</b><i>${p}% of ${fmtTime(pb)}</i></span>`;
  }).replace(/\n/g, '<br>');
}

// ---------- Scores ----------
const SCORE = {
  time: { label: 'Time', lowerWins: true, show: (v) => fmtTime(v) },
  rounds_reps: { label: 'Rounds and reps', show: (v) => `${Math.floor(v / 1000)}+${v % 1000}` },
  reps: { label: 'Reps', show: (v) => `${v} reps` },
  load: { label: 'Load in kg', show: (v) => fmtKg(v) },
  distance: { label: 'Distance in metres', show: (v) => `${v}m` },
};
function scoreInputs(type, v) {
  const f = (label, key, val, mode, ph = '') => `<label class="field"><span class="lab">${label}</span><input data-sc="${key}" inputmode="${mode}" placeholder="${ph}" value="${val}"></label>`;
  if (type === 'rounds_reps') return f('Rounds', 'a', v != null ? Math.floor(v / 1000) : '', 'numeric') + f('Reps', 'b', v != null ? v % 1000 : '', 'numeric');
  if (type === 'time') return f('Time (m:ss)', 'a', v != null ? fmtTime(v) : '', 'numeric', '7:21');
  return f(SCORE[type].label, 'a', v ?? '', 'decimal');
}
function readScore(type, form) {
  const a = $('[data-sc=a]', form).value.trim();
  if (type === 'rounds_reps') { const r = parseInt(a, 10), reps = parseInt($('[data-sc=b]', form).value || '0', 10); return Number.isFinite(r) && r >= 0 && reps >= 0 && reps < 1000 ? r * 1000 + reps : NaN; }
  if (type === 'time') return parseTime(a);
  return parseFloat(a.replace(/[^\d.]/g, ''));
}

// ---------- Sign in ----------
const authHash = new URLSearchParams(location.hash.slice(1));
// A reset link, or an invite sent from Supabase (Authentication → Users → Invite): both land here signed in
// and need a password chosen.
const arrivedFromReset = ['recovery', 'invite'].includes(authHash.get('type'));
const CONFIRMED = authHash.get('type') === 'signup' && !APP;
const linkError = authHash.get('error_description');
let mode = 'signin', inRecovery = false;
const views = ['#login-view', '#reset-view', '#wait-view', '#app-view'];
const show = (id) => views.forEach((v) => ($(v).hidden = v !== id));
const signOut = async () => { await auth.signOut(); location.href = location.pathname; };

async function boot() {
  if (arrivedFromReset || inRecovery) return showReset();
  try { ME = await db.me($('#l-name').value.trim()); } catch (e) { return showLogin(nice(e.message)); }
  if (!ME) return showLogin(linkError ? 'That link has expired or was already used. Request a new one below.' : auth.idleSignedOut ? "You haven't been on for 30 days, so you've been signed out to keep your account safe. Sign in again below." : new URLSearchParams(location.search).has('deleted') ? 'Your account and everything in it has been deleted.' : '');
  $('#signout').hidden = !!ME.demo; $('#signout').onclick = signOut;
  if (ME.status !== 'active') return showWait();
  show('#app-view');
  $('#fb-open').hidden = false; $('#fb-open').onclick = () => fb.open();
  $('#site-link').hidden = APP || ME.role !== 'admin'; if (ME.demo) $('#site-link').href = 'admin.html?demo';
  $('#demo-banner').hidden = !ME.demo;
  if (ME.demo) $('#demo-banner').innerHTML = `Demo mode: you are looking at the ${esc(ME.role)} view. Nothing is saved outside this browser. Switch to ${['member', 'coach', 'admin'].filter((r) => r !== ME.role).map((r) => `<a href="?demo=${r}">${r}</a>`).join(' or ')}.`;
  $('#who').textContent = whoLine();
  if (APP) $('.head .brand')?.removeAttribute('href');
  [TRACKS] = await Promise.all([db.tracks(), loadBench()]);
  // Members on The Burn (a programme with nutrition switched on) get the Nutrition tab.
  NUTRITION = await db.hasNutrition(TRACKS).catch(() => false);
  // In the iPhone app, Burn members who switched on Apple Health sync their steps on opening the app.
  if (NUTRITION && health.isOn()) health.sync().then((n) => { if (n && TAB === 'food') openTab('food'); }).catch(() => {});
  db.teamup('status').then((r) => {
    LINKED = !!r.linked;
    if (['training', 'book', 'account', 'register'].includes(TAB)) openTab(TAB);
    // Keep the membership shown on the Account tab fresh: check TeamUp once a day.
    if (LINKED && !ME.demo && (!ME.teamup_checked_at || Date.now() - new Date(ME.teamup_checked_at).getTime() > 864e5))
      db.teamup('sync').then(() => db.me()).then((m) => { if (m) ME = m; }).catch(() => {});
  });
  drawTabs(); openTab(TAB);
  installHint();
  if (CONFIRMED) flash('Email confirmed. If you signed up in the Fitness Pacific app, go back to the app and sign in.');
  // Back from TeamUp's sign-in page ("Connect TeamUp").
  const back = (location.search.match(/[?&]teamup=(\w+)/) || [])[1];
  if (back) {
    const msg = { connected: ['TeamUp connected.', false], cancelled: ['TeamUp sign-in cancelled.', false], expired: ['TeamUp sign-in timed out. Try again.', true], failed: ["TeamUp didn't connect. Try again.", true] }[back];
    if (msg) flash(...msg);
    history.replaceState(null, '', location.pathname + location.search.replace(/([?&])teamup=\w+(&|$)/, (m, a, b) => (b ? a : '')).replace(/[?&]$/, '') + location.hash);
  }
}
// On a phone browser (not the app, not already on the Home Screen), a one-off tip to add the site to the
// Home Screen: it then opens full screen like an app and, on iPhone, Safari doesn't clear its sign-in.
let installEvt = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; installHint(); });
function installHint() {
  const el = $('#install-hint');
  if (!el || NATIVE || STANDALONE || !ME || ME.demo) return;
  try { if (localStorage.getItem('fp-install-hint') === 'no') return; } catch { /* private mode */ }
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
  if (!ios && !android) return;
  const how = installEvt ? '' : ios
    ? (/CriOS|FxiOS|EdgiOS/.test(ua) ? 'Tap the Share button, then <b>Add to Home Screen</b>.' : 'Tap the Share button <span aria-hidden="true">(the square with an arrow)</span> at the bottom, then <b>Add to Home Screen</b>.')
    : 'Tap the ⋮ menu, then <b>Add to Home screen</b> or <b>Install app</b>.';
  el.innerHTML = `<span><b>Add Fitness Pacific to your Home Screen.</b> It opens like an app and keeps you signed in. ${how}</span>
    <span class="formrow">${installEvt ? '<button class="btn sm" type="button" data-inst="go">Add it</button>' : ''}<button class="ib" type="button" data-inst="no">Not now</button></span>`;
  el.hidden = false;
  el.onclick = async (e) => {
    const b = e.target.closest('[data-inst]'); if (!b) return;
    if (b.dataset.inst === 'go' && installEvt) { installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; }
    try { localStorage.setItem('fp-install-hint', 'no'); } catch { /* private mode */ }
    el.hidden = true;
  };
}
function showLogin(msg) { show('#login-view'); if (msg) { $('#l-error').textContent = msg; $('#l-error').hidden = false; } }
let AUTO_SYNCED = false;
async function showWait() {
  show('#wait-view');
  const blocked = ME.status === 'blocked';
  $('#wt-title').textContent = blocked ? 'Account paused' : 'Nearly there';
  $('#wt-signout').onclick = signOut;
  const st = blocked ? { linked: false } : await db.teamup('status');
  $('#wt-text').textContent = blocked ? 'This account has been paused. Please speak to the gym.'
    : `You are signed in as ${ME.email}. Your account is waiting for a coach at Fitness Pacific to approve it. You'll be able to see the programming${st.linked ? ' and book classes' : ''} as soon as that's done.`;
  if (CONFIRMED) $('#wt-text').textContent = 'Email confirmed. ' + $('#wt-text').textContent;
  // Accounts are only switched on by a coach or admin. With TeamUp linked, the check below still
  // matches their TeamUp membership so the coach sees it when approving them on the People tab.
  $('#wt-check').hidden = true;
  const msg = (t) => { $('#wt-msg').textContent = t; $('#wt-msg').hidden = !t; };
  const check = async () => {
    $('#wt-check').disabled = true; msg('Checking TeamUp…');
    const r = await db.teamup('sync'); $('#wt-check').disabled = false;
    if (r.active) return boot();
    msg('');
  };
  $('#wt-check').onclick = check;
  if (st.linked && !AUTO_SYNCED) { AUTO_SYNCED = true; check(); }
}
async function showReset() {
  inRecovery = true; show('#reset-view');
  try { const who = await auth.currentAdmin(); $('#r-email').textContent = who?.email || 'your account'; } catch { $('#r-email').textContent = 'your account'; }
  history.replaceState(null, '', location.pathname + location.search);
  $('#r-pass').focus();
}
auth.onPasswordRecovery(() => { if (!inRecovery) showReset(); });

function setMode(m) {
  mode = m; const up = m === 'signup', forgot = m === 'forgot';
  $('#l-title').textContent = up ? 'Create your account' : forgot ? 'Reset your password' : 'Member login';
  $('#l-submit').textContent = up ? 'Create account' : forgot ? 'Email me a reset link' : 'Sign in';
  $('#l-toggle').textContent = m === 'signin' ? 'New here? Create an account' : 'Back to sign in';
  $('#l-pass-field').hidden = forgot; $('#l-name-field').hidden = !up; $('#l-forgot').hidden = m !== 'signin'; $('#l-intro').hidden = m !== 'signin';
  $('#l-pass').autocomplete = up ? 'new-password' : 'current-password';
  $('#l-hint').hidden = !up; $('#l-error').hidden = true; $('#l-ok').hidden = true;
}
$('#l-toggle').onclick = () => setMode(mode === 'signin' ? 'signup' : 'signin');
$('#l-forgot').onclick = () => { setMode('forgot'); $('#l-email').focus(); };
$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('#l-error'), ok = $('#l-ok'); err.hidden = true; ok.hidden = true;
  const email = $('#l-email').value.trim(), pass = $('#l-pass').value, btn = $('#l-submit'); btn.disabled = true;
  try {
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Please enter your email address.');
    if (mode === 'forgot') {
      await auth.requestPasswordReset(email);
      ok.innerHTML = `If <strong>${esc(email)}</strong> has an account, a reset link is on its way. Check your inbox and spam, then follow the link to choose a new password.`; ok.hidden = false;
    } else if (mode === 'signup') {
      if (!$('#l-name').value.trim()) throw new Error('Please add your name.');
      if (pass.length < 8) throw new Error('Password must be at least 8 characters.');
      const { needsConfirm } = await auth.signUp(email, pass);
      if (needsConfirm) {
        try { localStorage.setItem('fp-pending-name', $('#l-name').value.trim()); } catch {}
        setMode('signin');
        ok.innerHTML = `Check <strong>${esc(email)}</strong> for a confirmation link, then sign in here. If nothing arrives, you may already have an account: use "Forgot password?" to set a new password.`; ok.hidden = false;
      } else await boot();
    } else { await auth.signIn(email, pass); try { $('#l-name').value = localStorage.getItem('fp-pending-name') || ''; localStorage.removeItem('fp-pending-name'); } catch {} await boot(); }
  } catch (ex) {
    const m = ex.message || 'Something went wrong';
    err.textContent = /confirm/i.test(m) ? 'Please click the confirmation link in your email first.'
      : /rate limit|too many|seconds/i.test(m) ? 'Too many requests just now. Please wait a minute and try again.'
      : /invalid login/i.test(m) ? 'Email or password is wrong. Use "Forgot password?" if you need a new one.' : nice(m);
    err.hidden = false;
  } finally { btn.disabled = false; }
});
$('#reset-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('#r-error'); err.hidden = true;
  const p1 = $('#r-pass').value, p2 = $('#r-pass2').value;
  if (p1.length < 8) { err.textContent = 'Password must be at least 8 characters.'; err.hidden = false; return; }
  if (p1 !== p2) { err.textContent = "The two passwords don't match."; err.hidden = false; return; }
  const btn = $('#r-submit'); btn.disabled = true;
  try { await auth.updatePassword(p1); inRecovery = false; await boot(); flash('Password updated. You are signed in, and you can use the new password in the Fitness Pacific app too.'); }
  catch (ex) { err.textContent = /same|different/i.test(ex.message || '') ? 'Choose a password different from your old one.' : /session|expired|jwt/i.test(ex.message || '') ? 'This reset link has expired. Go back to the login page and request a new one.' : (ex.message || 'Could not save the new password.'); err.hidden = false; }
  finally { btn.disabled = false; }
});

// ---------- Tabs ----------
let TAB = 'training', WEEK = monday(), DAY = iso(new Date()), EDIT = null, PENDING = 0, FB_NEW = 0;
function tabList() {
  const t = [['training', 'Training'], ...(NUTRITION ? [['food', 'Nutrition']] : []), ...(APP ? [] : [['book', 'Book']])];
  if (isCoach()) t.push(['register', 'Register']);
  t.push(['pbs', 'PBs']);
  if (isStaff()) t.push(['programming', 'Programming'], ['burn', 'The Burn']);
  if (!APP && ME.role === 'admin') t.push(['people', 'People'], ['programmes', 'Programmes'], ['feedback', 'Feedback']);
  t.push(['account', 'Account']);
  return t;
}
function drawTabs() {
  $('#tabs').innerHTML = tabList().map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" class="${k === TAB ? 'active' : ''}">${l}${k === 'people' && PENDING ? `<span class="count">${PENDING}</span>` : ''}${k === 'feedback' && FB_NEW ? `<span class="count">${FB_NEW}</span>` : ''}</button>`).join('');
}
$('#tabs').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (b) { EDIT = null; openTab(b.dataset.tab); } };
// Shown as a toast at the bottom of the screen, so it is seen wherever the page is scrolled.
function flash(msg, bad = false) { const f = $('#flash'); f.textContent = msg; f.classList.toggle('bad', !!bad); f.hidden = false; clearTimeout(flash.t); flash.t = setTimeout(() => (f.hidden = true), bad ? 8000 : 5000); }
// Each draw takes a number; a slower, older draw that finishes late is dropped.
let GEN = 0;
async function openTab(k) {
  GEN++;
  if (k === 'book' && (APP || matchMedia('(max-width:900px)').matches)) k = 'training';
  TAB = k; drawTabs();
  $('#hello').textContent = Object.fromEntries(tabList())[k];
  const pane = $('#pane'); pane.onclick = null; if (!pane.children.length) pane.innerHTML = '<p class="hint">Loading…</p>';
  try { await ({ training: trainingTab, book: bookTab, pbs: pbsTab, programming: programmingTab, people: peopleTab, programmes: programmesTab, account: accountTab, register: registerTab, food: burn.foodTab, burn: burn.burnTab, feedback: fb.adminTab }[k])(); }
  catch (e) { pane.innerHTML = `<p class="error">${esc(nice(e.message))}</p>`; }
  if (!APP && ME.role === 'admin' && k !== 'people') db.people().then((p) => { PENDING = p.filter((x) => x.status === 'pending').length; drawTabs(); }).catch(() => {});
  if (!APP && ME.role === 'admin') fb.newCount().then((n) => { FB_NEW = n; drawTabs(); }).catch(() => {});
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && ME && !ME.demo) auth.touchSeen(); // coming back counts as a visit
  if (document.visibilityState === 'visible' && NUTRITION && health.isOn()) health.sync().then((n) => { if (n && TAB === 'food') openTab('food'); }).catch(() => {});
});
burn.init({ flash: (m) => flash(m), nice: (m) => nice(m), armed: (b) => armed(b), gen: () => GEN, me: () => ME, tracks: () => TRACKS });
fb.init({ flash: (m) => flash(m), nice: (m) => nice(m), armed: (b) => armed(b), tabs: () => tabList(), tab: () => TAB });
function armed(btn) {
  if (btn.classList.contains('armed')) return true;
  btn.classList.add('armed'); btn.dataset.label = btn.textContent; btn.textContent = 'Sure?';
  setTimeout(() => { if (btn.isConnected) { btn.classList.remove('armed'); btn.textContent = btn.dataset.label; } }, 3500);
  return false;
}
const trackName = (id) => TRACKS.find((t) => t.id === id)?.name || 'Programme';
const trackOf = (id) => TRACKS.find((t) => t.id === id) || null;
// Secret sessions: a "next_day" programme (the classes) keeps each session hidden from members on its
// own day, when it is on the board in the gym. It goes live, with its leaderboard, the next day.
const TODAY = () => db.todayIso();
const secret = (w) => !db.revealed(trackOf(w.track_id), w.day, w.show_now);
const nextDay = (dayIso) => iso(addDays(parseDay(dayIso), 1));
// Blocks with a set length, such as a 6 week Burn: "Week 2 of 6", "Starts Mon 5 January", "Finished".
function blockLine(t, dayIso) {
  if (!t || !t.starts_on || !t.weeks) return '';
  const start = parseDay(t.starts_on), end = addDays(start, t.weeks * 7 - 1), d = parseDay(dayIso);
  if (d < start) return `Starts ${dayLabel(start, true)} · ${t.weeks} weeks`;
  if (d > end) return `Finished ${dayLabel(end, true)}`;
  return `Week ${Math.floor((d - start) / 864e5 / 7) + 1} of ${t.weeks}`;
}
function weekNav(ws, strip = true) {
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(WEEK, i));
  return `<div class="weeknav"><button class="ib" data-week="-1" aria-label="Previous week">‹</button><b>Week of ${dayLabel(WEEK)}</b><button class="ib" data-week="1" aria-label="Next week">›</button>
    <button class="ib" data-week="0">This week</button></div>
    ${!strip ? '' : `<div class="daystrip">${days.map((d) => { const k = iso(d), n = ws.filter((w) => w.day === k).length; return `<button type="button" data-day="${k}" class="${n ? 'has' : ''}" aria-pressed="${k === DAY}"><b>${DAYS[(d.getDay() + 6) % 7].slice(0, 3)}</b><span>${d.getDate()}</span><em></em></button>`; }).join('')}</div>`}`;
}
function wireWeek(redraw0) {
  const redraw = () => { GEN++; return redraw0(); };
  $$('[data-week]').forEach((b) => (b.onclick = () => { const n = +b.dataset.week; WEEK = n ? addDays(WEEK, 7 * n) : monday(); DAY = n ? iso(WEEK) : iso(new Date()); redraw(); }));
  $$('[data-day]').forEach((b) => (b.onclick = () => { DAY = b.dataset.day; redraw(); }));
}
const inWeek = () => { if (DAY < iso(WEEK) || DAY > iso(addDays(WEEK, 6))) DAY = iso(WEEK); };

// ---------- Training ----------
// ---------- Classes and booking (shared by the day view and the week calendar) ----------
const nowHM = () => { const n = new Date(); return `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`; };
const finished = (dayIso, start) => dayIso < iso(new Date()) || (dayIso === iso(new Date()) && start <= nowHM());
const classesOn = (cls, dayIso) => { const wd = ((parseDay(dayIso).getDay() + 6) % 7) + 1; return cls.filter((c) => c.day === wd); };
const PREVIEW_NOTE = 'TeamUp is not linked yet, so a booking here is a preview and holds no place. Use TeamUp for a real booking until the gym switches the link on.';
// When TeamUp is linked, classes, spaces and the member's own bookings come live from TeamUp and
// booking goes straight into it. Until then the timetable from the website is shown and a booking
// is a preview. Rows look the same either way.
let TT = { key: '', at: 0, data: null }, TT_NOTE = '';
const dropTT = () => { TT = { key: '', at: 0, data: null }; };
const staticRows = (cls, from, to, mine = []) => {
  const rows = [];
  for (let d = parseDay(from); iso(d) <= to; d = addDays(d, 1)) {
    const k = iso(d);
    for (const c of classesOn(cls, k)) {
      const b = mine.find((x) => x.class_id === c.id && x.day === k);
      rows.push({ key: c.id + '|' + k, cls: c.id, booking: b?.id || '', day: k, start_time: c.start_time, name: c.name, coach: c.coach || '', note: c.note || '', mine: b ? 'preview' : '' });
    }
  }
  return rows;
};
async function timetable(from, to) {
  const key = `${LINKED}|${from}|${to}`;
  if (TT.key === key && Date.now() - TT.at < 60000) return TT.data;
  let data = null; TT_NOTE = '';
  if (LINKED) {
    const r = await db.liveTimetable(from, to);
    if (r.ok && Array.isArray(r.events)) data = { live: true, matched: r.matched !== false, rows: r.events.map((e) => ({ key: 'e' + e.id, event: String(e.id), day: e.day, start_time: e.time, name: e.name, coach: e.coach || '', note: e.note || '', capacity: e.capacity ?? null, booked: e.booked ?? null, waiting: e.waiting ?? null, mine: e.mine ? 'booked' : e.waitlisted ? 'waitlist' : '', url: e.url || '' })) };
    else TT_NOTE = `Live classes could not be loaded from TeamUp${r.error ? ` (${r.error})` : ''}, so the usual timetable is shown and bookings here are previews.`;
  }
  if (!data) { const [cls, mine] = await Promise.all([db.classes(), db.myBookings(from)]); data = { live: false, rows: staticRows(cls, from, to, mine) }; }
  TT = { key, at: Date.now(), data };
  return data;
}
const ttNote = (tt) => (tt.live ? (tt.matched ? '' : 'Your email is not matched to a TeamUp account yet, so booking will not work. Check your membership on the Account tab.') : TT_NOTE || PREVIEW_NOTE);
const full = (r) => r.capacity != null && r.booked != null && r.booked >= r.capacity;
const spaces = (r) => (r.capacity == null || r.booked == null ? '' : full(r) ? 'Full' : `${r.capacity - r.booked} space${r.capacity - r.booked === 1 ? '' : 's'} left`);
// Booked/waitlist state only: the numbers are shown by the capacity meter below.
const stateText = (r) => ({ booked: 'Booked', waitlist: 'On the waitlist', preview: 'Preview booking' }[r.mine] || (capMeter(r) ? '' : finished(r.day, r.start_time) ? '' : spaces(r)));
// How full a class is, from TeamUp: "6 / 14" with a bar, so members see at a glance how busy it
// is. Amber when 3 or fewer places are left, red when full (with how many are waiting).
function capMeter(r) {
  if (r.capacity == null || r.booked == null || !r.capacity || finished(r.day, r.start_time)) return '';
  const n = Math.min(r.booked, r.capacity), left = r.capacity - n, pct = Math.round((n / r.capacity) * 100);
  const lvl = left <= 0 ? 'full' : left <= 3 ? 'low' : '';
  const note = left <= 0 ? (r.waiting ? `Full · ${r.waiting} waiting` : 'Full') : `${left} left`;
  return `<div class="cap ${lvl}" title="${n} of ${r.capacity} places booked"><span class="cap-n"><b>${n}</b> / ${r.capacity}</span>
    <span class="cap-bar" aria-hidden="true"><i style="width:${pct}%"></i></span><span class="cap-l">${esc(note)}</span></div>`;
}
// A full TeamUp class offers its waitlist; someone on it can leave it.
const rowActions = (r) => (finished(r.day, r.start_time) ? '<span class="hint">Finished</span>'
  : r.mine === 'waitlist' ? '<button class="ib" data-unwait>Leave waitlist</button>'
  : r.mine ? '<button class="ib" data-cancel>Cancel</button>'
  : full(r) ? (r.event ? '<button class="btn sm ghost wl" data-wait>Join waitlist</button>' : '<button class="ib" disabled>Full</button>')
  : '<button class="btn sm" data-book>Book</button>');
function classRow(r) {
  return `<div class="rw cl ${r.mine ? 'mine' : ''} ${finished(r.day, r.start_time) ? 'off' : ''}" data-key="${esc(r.key)}"><span class="cltime">${t12(r.start_time)}</span>
    <div class="txt"><b>${esc(r.name)}${r.note ? ` <em class="pill">${esc(r.note)}</em>` : ''}</b><span>${esc([r.coach, stateText(r)].filter(Boolean).join(' · '))}</span>${capMeter(r)}</div>
    <div class="acts">${rowActions(r)}</div></div>`;
}
function wireBooking(root, tt, redraw) {
  if (!root) return;
  root.onclick = async (e) => {
    const bk = e.target.closest('[data-book]'), cx = e.target.closest('[data-cancel]'), el = e.target.closest('[data-key]');
    const wj = e.target.closest('[data-wait]'), wl = e.target.closest('[data-unwait]');
    if (el && (wj || wl)) {
      const r = tt.rows.find((x) => x.key === el.dataset.key); if (!r) return;
      const btn = wj || wl; if (btn.disabled) return;
      const label = btn.textContent; btn.disabled = true; btn.textContent = wj ? 'Joining…' : 'Leaving…'; btn.setAttribute('aria-busy', 'true');
      const reset = () => { btn.disabled = false; btn.textContent = label; btn.removeAttribute('aria-busy'); };
      try {
        const res = await db.waitlistEvent(r.event, !!wj);
        if (res.connect || res.external) { reset(); return waitlistSheet(r, res, !!wj); }
        r.mine = res.waitlist ? 'waitlist' : '';
        flash(res.waitlist ? "You're on the waitlist. TeamUp will let you know if a space opens up." : "You've left the waitlist.");
      } catch (ex) { reset(); return flash(nice(ex.message), true); }
      GEN++; await redraw();
      setTimeout(() => { dropTT(); if (TAB === 'training' || TAB === 'book') { GEN++; redraw(); } }, 4000);
      return;
    }
    if ((!bk && !cx) || !el) return;
    const r = tt.rows.find((x) => x.key === el.dataset.key); if (!r) return;
    const btn = bk || cx; if (btn.disabled) return;
    btn.disabled = true; btn.textContent = bk ? 'Booking…' : 'Cancelling…'; btn.setAttribute('aria-busy', 'true');
    try {
      if (r.event && bk) {
        const res = await db.bookEvent(r.event);
        if (res.pay) { btn.disabled = false; btn.textContent = 'Book'; btn.removeAttribute('aria-busy'); return dropIn(r, res); }
        // Show it as booked straight away; the fresh list from TeamUp follows in the background.
        r.mine = res.waitlist ? 'waitlist' : 'booked'; if (!res.waitlist && r.booked != null) r.booked++;
        flash(res.waitlist ? "You're on the waitlist. TeamUp will let you know if a space opens up." : `Booked: ${r.name}, ${t12(r.start_time)}.`);
      } else if (r.event) {
        await db.cancelEvent(r.event);
        if (r.mine === 'booked' && r.booked) r.booked--; r.mine = '';
        flash(`Cancelled: ${r.name}, ${t12(r.start_time)}.`);
      } else if (bk) { await db.book(r.cls, r.day); flash('Preview booking saved. No place is held in TeamUp yet.'); dropTT(); }
      else { await db.cancelBooking(r.booking); dropTT(); }
    } catch (ex) { flash(nice(ex.message), true); }
    GEN++; await redraw();
    if (r.event) setTimeout(() => { dropTT(); if (TAB === 'training' || TAB === 'book') { GEN++; redraw(); } }, 4000);
  };
}
// No live membership: TeamUp takes a drop-in payment on its own page for the class, with the card
// it already holds (or asks for one), the same as booking in the TeamUp app.
function dropIn(r, res) {
  const url = /^https:\/\/([a-z0-9-]+\.)*goteamup\.com\//i.test(res.url || '') ? res.url : TEAMUP_SHOP;
  const body = burn.sheet('Book as a drop-in', `
    <p><b>${esc(r.name)}</b><br>${esc(dayLabel(parseDay(r.day), true))}, ${t12(r.start_time)}</p>
    <p class="hint" style="margin:10px 0 16px">${esc(res.error || 'There is no membership on your TeamUp account that covers this class.')} Book it as a £8 Single Session on TeamUp, paid with the card saved there.</p>
    <a class="btn" style="width:100%;justify-content:center" href="${esc(url)}" target="_blank" rel="noopener" data-go>Book a £8 single session on TeamUp</a>
    <a class="btn ghost" style="width:100%;justify-content:center;margin-top:10px" href="${esc(TEAMUP_SHOP)}memberships/" target="_blank" rel="noopener" data-go>See memberships</a>
`);
  body.addEventListener('click', (e) => { if (e.target.closest('[data-go]')) { burn.closeSheet(); setTimeout(() => { dropTT(); GEN++; openTab(TAB); }, 1500); } });
}
const TEAMUP_SHOP = 'https://goteamup.com/p/88113-fitness-pacific/';
// Off to TeamUp's sign-in page; TeamUp sends them back to app.html?teamup=connected.
async function connectTeamup(btn) {
  if (btn) { btn.disabled = true; btn.textContent = 'Opening TeamUp…'; }
  try { location.href = await db.teamupConnect(); }
  catch (ex) { if (btn) { btn.disabled = false; btn.textContent = 'Connect TeamUp'; } flash(nice(ex.message), true); }
}
// Waitlists are joined as the member, so they connect their TeamUp account once (TeamUp's own sign-in
// page). Until then, or if TeamUp refuses, they can do it on TeamUp's page for the class instead.
function waitlistSheet(r, res, join) {
  const url = /^https:\/\/([a-z0-9-]+\.)*goteamup\.com\//i.test(res.url || '') ? res.url : /^https:\/\/([a-z0-9-]+\.)*goteamup\.com\//i.test(r.url || '') ? r.url : `${TEAMUP_SHOP}c/schedule`;
  const canConnect = res.connect && res.configured;
  const body = burn.sheet(join ? 'Join the waitlist' : 'Leave the waitlist', `
    <p><b>${esc(r.name)}</b><br>${esc(dayLabel(parseDay(r.day), true))}, ${t12(r.start_time)}${join && r.waiting ? `<br><span class="hint">${r.waiting} already waiting</span>` : ''}</p>
    ${canConnect ? `<p class="hint" style="margin:10px 0 16px">${res.error ? esc(res.error) + ' ' : ''}Connect your TeamUp account once to ${join ? 'join' : 'manage'} waitlists here.</p>
    <button class="btn" type="button" style="width:100%;justify-content:center" data-connect>Connect TeamUp</button>
    <a class="btn ghost" style="width:100%;justify-content:center;margin-top:10px" href="${esc(url)}" target="_blank" rel="noopener" data-go>${join ? 'Join on TeamUp instead' : 'Open the class on TeamUp'}</a>`
    : `<p class="hint" style="margin:10px 0 16px">${res.error ? esc(res.error) + ' ' : ''}${join ? "This class is full. Join the waitlist on TeamUp and it will let you know if a space opens up." : 'Leave the waitlist on TeamUp.'}</p>
    <a class="btn" style="width:100%;justify-content:center" href="${esc(url)}" target="_blank" rel="noopener" data-go>${join ? 'Join the waitlist on TeamUp' : 'Open the class on TeamUp'}</a>`}
`);
  body.querySelector('[data-connect]')?.addEventListener('click', (e) => connectTeamup(e.target));
  body.addEventListener('click', (e) => { if (e.target.closest('[data-go]')) { burn.closeSheet(); setTimeout(() => { dropTT(); GEN++; openTab(TAB); }, 1500); } });
}

// ---------- Training: one day at a time ----------
// The programme switch starts on the first programme (Classes). Others, such as The Burn,
// only show when chosen.
let ASMEMBER = false, TRACKSEL = null;
const pickTrack = (list) => (list.some((t) => t.id === TRACKSEL) ? TRACKSEL : (TRACKSEL = list[0]?.id || null));
const progChips = (list, sel, inert) => (list.length < 2 ? '' : `<div class="pchips" role="group" aria-label="Programme" ${inert ? 'inert' : ''}>${list.map((t) => `<button type="button" class="pchip" data-prog="${esc(t.id)}" aria-pressed="${t.id === sel}">${esc(t.name)}</button>`).join('')}</div>`);
const classList = (rows, inert) => `<h3 class="dayhead">Classes</h3><div class="rows classlist" ${inert ? 'inert' : ''}>${rows.length ? rows.map(classRow).join('') : '<p class="hint">No classes on this day.</p>'}</div>`;
async function trainingTab() {
  inWeek();
  const g = GEN, asM = isStaff() && ASMEMBER, mv = APP || asM, from = iso(WEEK), to = iso(addDays(WEEK, 6));
  const [all, tt] = await Promise.all([db.workouts(from, to), timetable(from, to)]);
  if (g !== GEN) return;
  const tracks = TRACKS.filter((t) => !mv || t.audience !== 'coaches'), sel = pickTrack(tracks), selT = trackOf(sel), todayIso = TODAY();
  // In the member view, secret sessions are left out; today's become score boxes with no workout shown.
  const mvs = mv || !isStaff(); // everyone who gets the member's rules: members, and staff previewing or in the app
  const ws = all.filter((w) => w.track_id === sel && (!mvs || (w.published && !secret(w)))), today = ws.filter((w) => w.day === DAY);
  const onBoard = !mvs || DAY !== todayIso ? []
    : (isCoach() ? all.filter((w) => w.track_id === sel && w.published && w.day === DAY && secret(w)).map((w, i) => ({ id: w.id, track_id: w.track_id, day: w.day, tracked: w.tracked, score_type: w.score_type, part: i + 1 }))
      : (await db.boardToday()).filter((w) => w.track_id === sel));
  const boards = await Promise.all(today.map((w) => (w.tracked ? db.leaderboard(w.id) : [])));
  const bboards = await Promise.all(onBoard.map((w) => (w.tracked ? db.leaderboard(w.id) : [])));
  if (g !== GEN) return;
  const waiting = mvs && selT?.reveal === 'next_day' && DAY >= todayIso && !today.length;
  const cards = (today.length ? today.map((w, i) => workoutCard(w, boards[i], { asMember: mv })).join('') : '')
    + onBoard.map((w, i) => boardCard(w, bboards[i], onBoard.length)).join('')
    + (today.length || onBoard.length ? ''
      : waiting ? `<p class="hint">${DAY === todayIso ? 'Nothing to log for today yet.' : `Sessions go live here the day after they are done, so you find out what it is when you turn up.`}</p>`
      : `<p class="hint">Nothing programmed for ${esc(trackName(sel))} on this day${isStaff() && !asM ? '. Add a session from the Programming tab.' : ' yet.'}</p>`);
  const bl = blockLine(selT, DAY), block = bl ? `<p class="blockline"><b>${esc(trackName(sel))}</b> ${esc(bl)}</p>` : '';
  const note = ttNote(tt), classes = classList(tt.rows.filter((r) => r.day === DAY)) + (note ? `<p class="hint">${esc(note)}</p>` : '');
  const head = isStaff() ? `<div class="formrow" style="justify-content:space-between;margin-bottom:12px"><h3 class="dayhead" style="margin:0">${dayLabel(parseDay(DAY), true)}</h3>
      <button class="ib" id="as-member" aria-pressed="${asM}">${asM ? 'Back to coach view' : 'See this day as a member'}</button></div>` : `<h3 class="dayhead">${dayLabel(parseDay(DAY), true)}</h3>`;
  $('#pane').innerHTML = weekNav(ws) + head + (asM
    ? `<p class="hint" style="margin-bottom:12px">Member view on a phone: published sessions only, no coach notes, with your own PBs filling in the numbers. Class sessions stay secret on their own day: members get a score box instead.</p>${phone(progChips(tracks, sel) + block + cards + classes, dayLabel(parseDay(DAY), true))}`
    : `${progChips(tracks, sel)}${block}<div class="daycols"><div class="stackcol">${cards}</div><div class="stackcol">${classes}</div></div>`);
  wireWeek(trainingTab);
  if ($('#as-member')) $('#as-member').onclick = () => { ASMEMBER = !ASMEMBER; trainingTab(); };
  $$('[data-prog]').forEach((b) => (b.onclick = () => { TRACKSEL = b.dataset.prog; trainingTab(); }));
  wireBooking($('.classlist'), tt, trainingTab);
  today.forEach((w, i) => wireWorkout(w, boards[i]));
  onBoard.forEach((w, i) => wireWorkout(w, bboards[i], true));
}
// Today's secret session, seen by a member: no title, no workout, just a box for the score.
function boardCard(w, board, count) {
  const mine = board.find((r) => r.is_me), sc = SCORE[w.score_type];
  return `<article class="panel wk secretwk" data-w="${esc(w.id)}">
    <div class="formrow" style="justify-content:space-between"><span class="tag">${esc(trackName(w.track_id))}</span><span class="tag out">Live tomorrow</span></div>
    <h3 class="wtitle">Today's workout${count > 1 ? ` · part ${w.part}` : ''}</h3>
    <p class="wbody">${w.tracked ? "Today's session is on the board! Log your score now, then check back tomorrow to see the workout and leaderboard." : "Today's session is on the board! Check back tomorrow to see the workout."}</p>
    ${w.tracked ? `<div class="scorebox">
      ${mine ? `<div class="formrow" style="justify-content:space-between"><div><span class="lab">Your score</span><div class="myscore">${sc.show(mine.value)} <small>${mine.rx ? 'Rx' : 'Scaled'} · ${mine.is_public ? 'shared' : 'private'}</small></div>${scoreMeta(mine) ? `<small class="lbmeta">${scoreMeta(mine)}</small>` : ''}</div>
          <span class="formrow"><button class="ib" data-rescore>Change</button><button class="ib" data-unscore>Remove</button></span></div>` : ''}
      <form class="scoreform" ${mine ? 'hidden' : ''} novalidate>
        <span class="lab" style="width:100%">${mine ? "Change your score" : "Log your score"}</span>
        ${scoreInputs(w.score_type, mine?.value)}
        ${rxToggle(mine)}
        ${scoreExtras(w, mine)}
        <label class="check" style="width:100%"><input type="checkbox" data-sc="pub" ${(mine ? mine.is_public : ME.board_default) ? 'checked' : ''}> Share on the leaderboard</label>
        <button class="btn sm" type="submit">Save score</button><p class="error" hidden role="alert" style="width:100%"></p>
      </form></div>` : ''}
  </article>`;
}
// A phone-sized frame showing what the app looks like to a member.
function phone(inner, sub = '') {
  return `<div class="phone"><div class="phone-top"><img src="img/logo.png" alt=""><span><b>Fitness Pacific</b><small>${esc(sub)}</small></span></div><div class="phone-screen">${inner}</div>
    <div class="phone-tabs" aria-hidden="true"><span class="on">Training</span><span>PBs</span><span>Account</span></div></div>`;
}
const SAMPLE_PBS = { 'Back Squat': 90, 'Front Squat': 75, 'Deadlift': 120, 'Clean & Jerk': 62.5, 'Snatch': 47.5, 'Strict Press': 42.5, 'Bench Press': 65, '2k Row': 470, '500m Row': 104, '5k Row': 1260, '1k Ski': 245, '1k Run': 275, '5k Run': 1560 };
function rank(rows, type) {
  const dir = SCORE[type].lowerWins ? 1 : -1;
  return rows.slice().sort((a, b) => (b.rx - a.rx) || dir * (a.value - b.value));
}
// Who they worked with (team workouts only) and a short comment, both optional, shown on the leaderboard.
function scoreExtras(w, mine) {
  return `${w.team ? `<label class="field" style="flex:1 1 220px"><span class="lab">Worked with <span class="opt">optional</span></span><input data-sc="with" maxlength="120" placeholder="e.g. Jenny and Mark" value="${esc(mine?.partners || '')}"></label>` : ''}
    <label class="field" style="flex:1 1 220px"><span class="lab">Comment <span class="opt">optional</span></span><textarea data-sc="note" rows="2" maxlength="200" placeholder="${w.team ? 'e.g. split the rowing 50/50' : 'e.g. first time Rx!'}">${esc(mine?.note || '')}</textarea></label>`;
}
// The line under a name on the leaderboard and under your own score.
const scoreMeta = (r) => [r.partners ? `with ${esc(r.partners)}` : '', r.note ? `“${esc(r.note).replace(/\n/g, '<br>')}”` : ''].filter(Boolean).join(' · ');
// Rx / Scaled switch on the score form. The hidden input keeps the value the save code reads.
const rxToggle = (mine) => { const rx = !mine || mine.rx; return `<div class="field rxfield"><span class="lab">Level</span>
  <div class="rxtog" role="group" aria-label="Level"><button type="button" data-rxv="1" aria-pressed="${rx}">Rx</button><button type="button" data-rxv="0" aria-pressed="${!rx}">Scaled</button></div>
  <input type="hidden" data-sc="rx" value="${rx ? 1 : 0}"></div>`; };
function wireRx(scope) {
  $$('.rxtog', scope).forEach((g) => $$('[data-rxv]', g).forEach((b) => (b.onclick = () => {
    $$('[data-rxv]', g).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    g.parentElement.querySelector('[data-sc=rx]').value = b.dataset.rxv;
  })));
}
// All / Rx / Scaled filter on a leaderboard: hides the other rows and renumbers the ranks.
function wireLbFilter(card) {
  const box = $('.lbfilter', card); if (!box) return;
  $$('[data-lbf]', box).forEach((b) => (b.onclick = () => {
    $$('[data-lbf]', box).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    let n = 0;
    $$('.lbrow', card).forEach((r) => { const show = b.dataset.lbf === 'all' || r.dataset.rx === b.dataset.lbf; r.hidden = !show; if (show) $('.rk', r).textContent = ++n; });
  }));
}
function workoutCard(w, board, opt = {}) {
  const staffView = isStaff() && !opt.asMember, pbs = opt.pbs || PBS;
  const mine = board.find((r) => r.is_me), sc = SCORE[w.score_type], pub = rank(board.filter((r) => r.is_public), w.score_type);
  return `<article class="panel wk" data-w="${esc(w.id)}">
    <div class="formrow" style="justify-content:space-between"><span class="tag">${esc(trackName(w.track_id))}</span>
      <span class="formrow">${w.published ? '' : '<span class="tag out">Draft</span>'}${staffView && w.published && secret(w) ? `<span class="tag out" title="Members get a score box only until then">Members see it ${esc(dayLabel(parseDay(nextDay(w.day))))}</span>` : ''}${w.tracked ? '<span class="tag out">Tracked</span>' : ''}${staffView ? '<button class="ib" data-editw>Edit</button>' : ''}</span></div>
    <h3 class="wtitle">${esc(w.title)}</h3>
    <p class="wbody">${resolve(w.body, pbs)}</p>
    ${staffView && w.notes ? `<p class="coachnote"><b>Coach notes.</b> ${esc(w.notes).replace(/\n/g, '<br>')}</p>` : ''}
    ${w.tracked ? `<div class="scorebox" ${opt.inert ? 'inert' : ''}>
      ${mine ? `<div class="formrow" style="justify-content:space-between"><div><span class="lab">Your score</span><div class="myscore">${sc.show(mine.value)} <small>${mine.rx ? 'Rx' : 'Scaled'} · ${mine.is_public ? 'shared' : 'private, only you can see it'}</small></div>${scoreMeta(mine) ? `<small class="lbmeta">${scoreMeta(mine)}</small>` : ''}</div>
          <span class="formrow"><button class="ib" data-rescore>Change</button><button class="ib" data-unscore>Remove</button></span></div>` : ''}
      <form class="scoreform" ${mine ? 'hidden' : ''} novalidate>
        <span class="lab" style="width:100%">${mine ? 'Change your score' : 'Log your score'}</span>
        ${scoreInputs(w.score_type, mine?.value)}
        ${rxToggle(mine)}
        ${scoreExtras(w, mine)}
        <label class="check" style="width:100%"><input type="checkbox" data-sc="pub" ${(mine ? mine.is_public : ME.board_default) ? 'checked' : ''}> Share on the leaderboard</label>
        <button class="btn sm" type="submit">Save score</button><p class="error" hidden role="alert" style="width:100%"></p>
      </form>
      <div class="lb"><div class="lbhead"><span class="lab">Leaderboard${pub.length ? ` · ${pub.length}` : ''}</span>
        ${pub.some((r) => r.rx) && pub.some((r) => !r.rx) ? `<div class="rxtog lbfilter" role="group" aria-label="Show"><button type="button" data-lbf="all" aria-pressed="true">All</button><button type="button" data-lbf="1" aria-pressed="false">Rx</button><button type="button" data-lbf="0" aria-pressed="false">Scaled</button></div>` : ''}</div>
        ${pub.length ? pub.map((r, i) => `<div class="lbrow ${r.is_me ? 'you' : ''}" data-rx="${r.rx ? 1 : 0}"><span class="rk">${i + 1}</span><span class="nm"><b>${esc(r.name)}${r.is_me ? ' (you)' : ''}</b><small>${r.rx ? 'Rx' : 'Scaled'}</small>${scoreMeta(r) ? `<span class="lbmeta">${scoreMeta(r)}</span>` : ''}</span><span class="sc">${sc.show(r.value)}</span>
          <button type="button" class="five" data-five="${esc(r.score_id)}" aria-pressed="${r.i_fived}" ${r.is_me ? 'disabled' : ''} aria-label="High five ${esc(r.name)}">🙌 ${r.fives}</button></div>`).join('')
          : '<p class="hint">No scores yet.</p>'}</div></div>` : ''}
  </article>`;
}
function wireWorkout(w, board, onBoard = false) {
  const card = $(`[data-w="${CSS.escape(w.id)}"]`), mine = board.find((r) => r.is_me);
  $('[data-editw]', card)?.addEventListener('click', () => { EDIT = w.id; openTab('programming'); });
  if (!w.tracked) return;
  const form = $('.scoreform', card);
  wireRx(form); wireLbFilter(card);
  $('[data-rescore]', card)?.addEventListener('click', () => { form.hidden = false; $('[data-sc=a]', form).focus(); });
  $('[data-unscore]', card)?.addEventListener('click', async (e) => { if (armed(e.currentTarget)) { await db.deleteScore(mine.score_id); trainingTab(); } });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const err = $('.error', form), v = readScore(w.score_type, form); err.hidden = true;
    if (!Number.isFinite(v) || v < 0) { err.textContent = w.score_type === 'time' ? 'Enter your time as m:ss, for example 7:21.' : 'Enter your score as a number.'; err.hidden = false; return; }
    const pub = $('[data-sc=pub]', form).checked;
    try { await db.saveScore({ workout_id: w.id, value: v, rx: $('[data-sc=rx]', form).value === '1', note: $('[data-sc=note]', form)?.value.trim(), partners: $('[data-sc=with]', form)?.value.trim(), isPublic: pub }); flash(pub ? 'Score saved.' : 'Score saved. Only you can see it.'); trainingTab(); }
    catch (ex) { err.textContent = nice(ex.message); err.hidden = false; }
  };
  $$('[data-five]', card).forEach((b) => (b.onclick = async () => { await db.toggleFive(b.dataset.five); trainingTab(); }));
}

// ---------- Programming (coaches and admins) ----------
async function programmingTab() {
  inWeek();
  const [ws, pcls] = await Promise.all([db.workouts(iso(WEEK), iso(addDays(WEEK, 6))), db.classes()]), editing = ws.find((w) => w.id === EDIT) || null;
  const w = editing || { day: DAY, track_id: TRACKS[0]?.id, title: '', body: '', notes: '', tracked: true, score_type: 'time', team: false, published: true };
  $('#pane').innerHTML = weekNav(ws) + `<div class="split three">
    <div class="rows">${ws.length ? [...new Set(ws.map((x) => x.day))].map((d) => `<h3>${dayLabel(parseDay(d), true)}</h3>` + ws.filter((x) => x.day === d).map((x) => `<div class="rw ${x.published ? '' : 'off'} ${editing?.id === x.id ? 'editing' : ''}" data-id="${esc(x.id)}">
        <div class="txt"><b>${esc(x.title)}</b><span>${esc(trackName(x.track_id))}${x.tracked ? ' · tracked' : ''}${x.published ? (secret(x) ? ' · secret until the next day' : '') : ' · draft'}</span></div>
        <div class="acts"><button class="ib" data-copy title="Copy to the same day next week">Copy +7</button><button class="ib" data-edit>Edit</button><button class="ib" data-del>Delete</button></div></div>`).join('')).join('')
      : '<p class="hint">Nothing programmed this week yet. Add the first session with the form.</p>'}</div>
    <form class="panel" id="w-form" novalidate>
      <h2 style="font-size:21px">${editing ? 'Edit session' : 'Add a session'}</h2>
      <div class="two"><div class="field"><label for="w-day">Date</label><input id="w-day" type="date" value="${esc(w.day)}" required></div>
        <div class="field"><label for="w-track">Programme</label><select id="w-track">${TRACKS.map((t) => `<option value="${esc(t.id)}" ${t.id === w.track_id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></div></div>
      <div class="field"><label for="w-title">Title</label><input id="w-title" maxlength="100" value="${esc(w.title)}" required></div>
      <div class="field"><label for="w-body">Session</label><textarea id="w-body" rows="7" maxlength="4000" placeholder="A. Back squat 5 x 3 @ {80% Back Squat}">${esc(w.body)}</textarea>
        <div class="tokrow" role="group" aria-label="Add a load or pace from a PB">
          <select id="tok-name" aria-label="Lift or test"><option value="">Add a load or pace…</option>${Object.entries(KIND).map(([k, l]) => { const ds = DEFS.filter((d) => d.kind === k); return ds.length ? `<optgroup label="${l}">${ds.map((d) => `<option value="${esc(d.name)}">${esc(d.name)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select>
          <label class="tokpct"><input id="tok-pct" type="number" inputmode="decimal" min="1" max="150" step="0.5" value="80" aria-label="Percentage"><span>%</span></label>
          <select id="tok-per" aria-label="Show as" hidden><option value="">As a total time</option><option value="500">As a pace per 500m</option><option value="1000">As a pace per km</option></select>
          <button type="button" class="btn sm" id="tok-add" disabled>Insert</button></div>
        <p class="hint">Percentages in curly brackets turn into each member's own load, reps or split from their PBs. Change the 80 to whatever you need.</p></div>
      <div class="field"><label for="w-notes">Coach notes <span class="opt">only coaches see these</span></label><textarea id="w-notes" rows="3" maxlength="3000">${esc(w.notes || '')}</textarea></div>
      <label class="check"><input type="checkbox" id="w-tracked" ${w.tracked ? 'checked' : ''}> Tracked: members can record a score and choose whether it goes on the leaderboard</label>
      <div class="field" id="w-type-field"><label for="w-type">Scored by</label><select id="w-type">${Object.entries(SCORE).map(([k, v]) => `<option value="${k}" ${k === w.score_type ? 'selected' : ''}>${v.label}</option>`).join('')}</select></div>
      <label class="check" id="w-team-field"><input type="checkbox" id="w-team" ${w.team ? 'checked' : ''}> Team workout: members can say who they worked with (in pairs or teams, each person logs their own score)</label>
      <label class="check"><input type="checkbox" id="w-pub" ${w.published ? 'checked' : ''}> Published: members can see it</label>
      <label class="check" id="w-now-field"><input type="checkbox" id="w-now" ${w.show_now ? 'checked' : ''}> Show members now: skip the next-day wait for this session, so members see it and its leaderboard straight away</label>
      <p class="hint" id="w-when"></p>
      <div class="formrow"><button class="btn" type="submit" id="w-save">${editing ? 'Save changes' : 'Add session'}</button>${editing ? '<button class="btn ghost" type="button" id="w-cancel">Cancel</button>' : ''}</div>
      <p class="error" id="w-error" hidden role="alert"></p>
    </form>
    <div class="pvcol"><div class="formrow" style="justify-content:space-between;margin-bottom:10px"><span class="lab">What members see in the app</span>
        <select id="w-pv-as" aria-label="Whose numbers to show" style="width:auto"><option value="me">With my PBs</option><option value="sample">A sample member</option><option value="none">A member with no PBs yet</option></select></div>
      <div id="w-prev"></div>
      <p class="hint" style="margin-top:10px">Updates as you type. Coach notes never appear here. A draft is shown as it will look once published.</p></div></div>`;
  wireWeek(() => { EDIT = null; programmingTab(); });
  const form = $('#w-form'), body = $('#w-body');
  const prev = () => {
    const as = $('#w-pv-as').value, pbs = as === 'me' ? PBS : as === 'sample' ? SAMPLE_PBS : {}, day = $('#w-day').value;
    const draft = { id: 'preview', track_id: $('#w-track').value, day, title: $('#w-title').value.trim() || 'Session title', body: body.value.trim() || 'Your session text appears here.', tracked: $('#w-tracked').checked, score_type: $('#w-type').value, team: $('#w-team').checked, published: true };
    const okDay = /^\d{4}-\d{2}-\d{2}$/.test(day), memberTracks = TRACKS.filter((t) => t.audience !== 'coaches');
    const t = trackOf(draft.track_id), bl = okDay ? blockLine(t, day) : '';
    $('#w-prev').innerHTML = phone(progChips(memberTracks, draft.track_id, true) + (bl ? `<p class="blockline"><b>${esc(t.name)}</b> ${esc(bl)}</p>` : '') + workoutCard(draft, [], { asMember: true, pbs, inert: true }) + (okDay ? classList(staticRows(pcls, day, day), true) : ''), okDay ? dayLabel(parseDay(day), true) : 'Training');
    $('#w-now-field').hidden = !(t?.reveal === 'next_day' && $('#w-pub').checked && (!okDay || day >= TODAY()));
    const now = !$('#w-now-field').hidden && $('#w-now').checked;
    $('#w-when').textContent = !okDay ? '' : !$('#w-pub').checked ? 'Draft: members will not see it until you publish it.'
      : now ? `Shown early: members see it and its leaderboard as soon as it is saved${t?.audience === 'selected' ? ', if they are on this programme' : ''}.`
      : t?.reveal === 'next_day' ? `Secret until ${dayLabel(parseDay(nextDay(day)), true)}. On ${dayLabel(parseDay(day), true)} members only get a box to log their score, then the session and its leaderboard go live the next day.`
      : `Members see it as soon as it is saved${t?.audience === 'selected' ? ', if they are on this programme' : ''}.`;
  };
  const typeVis = () => { $('#w-type-field').hidden = !$('#w-tracked').checked; $('#w-team-field').hidden = !$('#w-tracked').checked; };
  form.addEventListener('input', prev); form.addEventListener('change', () => { typeVis(); prev(); }); $('#w-pv-as').onchange = prev; typeVis(); prev();
  const tokName = $('#tok-name'), tokPer = $('#tok-per'), tokAdd = $('#tok-add');
  tokName.onchange = () => {
    const d = DEFS.find((x) => x.name === tokName.value);
    tokAdd.disabled = !d;
    tokPer.hidden = !(d && d.kind === 'time' && d.distance_m);
    if (!tokPer.hidden) tokPer.value = /row|ski|bike|erg/i.test(d.name) ? '500' : d.distance_m >= 1000 ? '1000' : '';
  };
  tokAdd.onclick = () => {
    const name = tokName.value, pct = parseFloat($('#tok-pct').value); if (!name) return;
    if (!(pct > 0 && pct <= 150)) { $('#tok-pct').focus(); return; }
    const tok = `{${parseFloat(pct.toFixed(1))}% ${name}${!tokPer.hidden && tokPer.value ? ` /${tokPer.value}m` : ''}}`;
    const s = body.selectionStart ?? body.value.length; body.setRangeText(tok, s, body.selectionEnd ?? s, 'end'); body.focus(); prev();
  };
  if (editing) { $('#w-cancel').onclick = () => { EDIT = null; programmingTab(); }; if (matchMedia('(max-width:900px)').matches) form.scrollIntoView({ block: 'start' }); }
  form.onsubmit = async (e) => {
    e.preventDefault();
    const err = $('#w-error'); err.hidden = true;
    const row = { day: $('#w-day').value, track_id: $('#w-track').value, title: $('#w-title').value.trim(), body: body.value.trim(), notes: $('#w-notes').value.trim(), tracked: $('#w-tracked').checked, score_type: $('#w-type').value, team: $('#w-tracked').checked && $('#w-team').checked, published: $('#w-pub').checked, show_now: !$('#w-now-field').hidden && $('#w-now').checked };
    if (editing) row.id = editing.id;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.day)) { err.textContent = 'Please choose a date.'; err.hidden = false; return; }
    if (!row.track_id) { err.textContent = 'Add a programme first, on the Programmes tab.'; err.hidden = false; return; }
    if (!row.title) { err.textContent = 'Please give the session a title.'; err.hidden = false; $('#w-title').focus(); return; }
    const secretNow = row.published && !row.show_now && trackOf(row.track_id)?.reveal === 'next_day' && row.day >= TODAY();
    try { await db.saveWorkout(row); EDIT = null; WEEK = monday(parseDay(row.day)); DAY = row.day; flash(!row.published ? 'Saved as a draft.' : secretNow ? `Saved. Members can log a score on the day, and see the session from ${dayLabel(parseDay(nextDay(row.day)), true)}.` : 'Saved. Members can see it now.'); programmingTab(); }
    catch (ex) { err.textContent = nice(ex.message); err.hidden = false; }
  };
  $('.rows').onclick = async (e) => {
    const rw = e.target.closest('.rw'); if (!rw) return; const x = ws.find((r) => r.id === rw.dataset.id);
    try {
      if (e.target.closest('[data-edit]')) { EDIT = x.id; return programmingTab(); }
      if (e.target.closest('[data-copy]')) { const { id, created_at, created_by, ...copy } = x; await db.saveWorkout({ ...copy, day: iso(addDays(parseDay(x.day), 7)), published: false }); return flash('Copied to next week as a draft.'); }
      const del = e.target.closest('[data-del]');
      if (del && armed(del)) { await db.deleteWorkout(x.id); EDIT = null; flash('Deleted.'); return programmingTab(); }
    } catch (ex) { flash(nice(ex.message)); }
  };
}

// ---------- Book: the week as a calendar (web layout) ----------
// On a phone this tab is not shown: the Training day view carries that day's classes instead.
async function bookTab() {
  const g = GEN, from = iso(WEEK), to = iso(addDays(WEEK, 6)), todayIso = iso(new Date());
  const tt = await timetable(from, to), note = ttNote(tt);
  if (g !== GEN) return;
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(WEEK, i)).filter((d, i) => i < 6 || tt.rows.some((r) => r.day === iso(d)));
  const slot = (r) => `<div class="slot ${r.mine ? 'mine' : ''} ${finished(r.day, r.start_time) ? 'off' : ''}" data-key="${esc(r.key)}"><span class="t">${t12(r.start_time)}</span>
      <span class="n">${esc(r.name)}${r.note ? ` <em>${esc(r.note)}</em>` : ''}</span><span class="c">${esc(r.coach)}</span>${stateText(r) ? `<span class="st ${r.mine ? '' : 'plain'}">${esc(stateText(r))}</span>` : ''}${capMeter(r)}
      ${rowActions(r)}</div>`;
  $('#pane').innerHTML = weekNav([], false) + (note ? `<p class="banner">${esc(note)}</p>` : '') +
    `<div class="week cal" style="--cols:${days.length}">${days.map((d) => { const k = iso(d), rows = tt.rows.filter((r) => r.day === k);
      return `<div class="day ${k === todayIso ? 'today' : ''}"><h3>${DAYS[(d.getDay() + 6) % 7].slice(0, 3)} ${d.getDate()}${k === todayIso ? ' · today' : ''}</h3>${rows.length ? rows.map(slot).join('') : '<p class="rest">No classes</p>'}</div>`; }).join('')}</div>`;
  wireWeek(bookTab);
  wireBooking($('.cal'), tt, bookTab);
}

// ---------- PBs ----------
// Each tracked lift or test keeps every dated result, so a member can see how far they have come.
let PBSEL = null;
const KIND = { lift: 'Lifts', time: 'Timed tests', reps: 'Max reps' };
const showVal = (def, v) => (def.type === 'lift' ? fmtKg(v) : def.type === 'time' ? fmtTime(v) : `${parseFloat((+v).toFixed(1))} reps`);
const shortDay = (d) => parseDay(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' });
// Improvement from one result to another, as a percentage: heavier, more, or faster.
const gain = (def, from, to) => (def.type === 'time' ? (from - to) / from : (to - from) / from) * 100;
const pct = (g) => `${g >= 0 ? '+' : '−'}${Math.abs(g).toFixed(1)}%`;
function trend(def, entries, big) {
  if (entries.length < 2) return '';
  const W = big ? 560 : 120, H = big ? 150 : 34, pad = big ? 18 : 4, t0 = parseDay(entries[0].day).getTime(), t1 = parseDay(entries.at(-1).day).getTime();
  const vs = entries.map((e) => e.value), lo = Math.min(...vs), hi = Math.max(...vs), span = hi - lo || 1;
  const x = (e, i) => pad + (t1 > t0 ? (parseDay(e.day).getTime() - t0) / (t1 - t0) : i / (entries.length - 1)) * (W - 2 * pad);
  const y = (v) => { const r = (v - lo) / span; return pad + (def.type === 'time' ? r : 1 - r) * (H - 2 * pad - (big ? 16 : 0)); }; // better is always higher on the chart
  const pts = entries.map((e, i) => [x(e, i), y(e.value)]), best = PBS[entries[0].name];
  return `<svg class="trend ${big ? 'big' : ''}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Results over time">
    <polyline points="${pts.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="#fff" stroke-width="${big ? 2 : 1.5}" stroke-linejoin="round"/>
    ${pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${big ? 4.5 : 2.5}" fill="${entries[i].value === best ? '#f0c02c' : '#fff'}" stroke="#000" stroke-width="${big ? 1.5 : 0}"/>`).join('')}
    ${big ? `<text x="${pad}" y="${H - 3}">${shortDay(entries[0].day)} · ${showVal(def, entries[0].value)}</text><text x="${W - pad}" y="${H - 3}" text-anchor="end">${shortDay(entries.at(-1).day)} · ${showVal(def, entries.at(-1).value)}</text>` : ''}</svg>`;
}
async function pbsTab() {
  await loadBench();
  const today = iso(new Date());
  const row = (d) => {
    const def = BENCH[d.name], es = LOG.filter((e) => e.name === d.name), best = PBS[d.name], open = PBSEL === d.name, g = es.length > 1 ? gain(def, es[0].value, best) : null;
    return `<div class="pb ${open ? 'open' : ''}" data-name="${esc(d.name)}">
      <button type="button" class="pbhead" aria-expanded="${open}">
        <span class="txt"><b>${esc(d.name)}</b><span>${es.length ? (g != null ? `${pct(g)} since ${shortDay(es[0].day)} · ${es.length} results` : `First result ${shortDay(es[0].day)}`) : 'No result yet'}</span></span>
        ${trend(def, es, false)}
        <span class="pbval">${best != null ? showVal(def, best) : '—'}${best != null && def.type === 'time' && def.dist && def.dist !== 500 ? `<small>${fmtTime(best / def.dist * 500)} /500m</small>` : ''}</span></button>
      ${open ? `<div class="pbbody">
        ${g != null ? `<p class="pbgain"><b>${pct(g)}</b> ${def.type === 'time' ? 'faster' : def.type === 'lift' ? 'heavier' : 'more'} than your first result (${showVal(def, es[0].value)} on ${shortDay(es[0].day)}).</p>` : ''}
        ${trend(def, es, true)}
        <form class="scoreform pbadd" novalidate><label class="field"><span class="lab">${def.type === 'lift' ? 'Weight in kg' : def.type === 'time' ? 'Time (m:ss)' : 'Reps'}</span><input data-v inputmode="${def.type === 'time' ? 'numeric' : 'decimal'}" placeholder="${def.type === 'time' ? '7:21' : ''}"></label>
          <label class="field" style="width:160px"><span class="lab">Date</span><input data-d type="date" value="${today}" max="${today}"></label>
          <button class="btn sm" type="submit">Add result</button><p class="error" hidden role="alert" style="width:100%"></p></form>
        ${es.length ? `<div class="lb">${es.slice().reverse().map((e) => `<div class="lbrow" style="grid-template-columns:minmax(0,1fr) auto auto auto"><span class="nm"><b>${shortDay(e.day)}</b></span><span class="hint">${e === es[0] ? 'first' : pct(gain(def, es[0].value, e.value))}</span>
          <span class="sc">${showVal(def, e.value)}${e.value === best ? ' <span class="tag">PB</span>' : ''}</span><button type="button" class="ib" data-del="${esc(e.id)}">Delete</button></div>`).join('')}</div>` : ''}</div>` : ''}</div>`;
  };
  $('#pane').innerHTML = `<p class="hint" style="margin-bottom:16px">Your results are private. The best one for each lift or test is your PB, and it turns the percentages in the programming into your own numbers. Tap one to add a result or see your history.</p>
    <div class="pbs">${Object.keys(KIND).map((k) => { const ds = DEFS.filter((d) => d.kind === k); return ds.length ? `<h3 class="dayhead" style="margin-top:18px">${KIND[k]}</h3>${ds.map(row).join('')}` : ''; }).join('') || '<p class="hint">Nothing is being tracked yet.</p>'}</div>
    ${isStaff() ? `<h3 class="grp" style="margin-top:34px">Tracked lifts and tests (coaches)</h3>
      <p class="hint" style="margin:10px 0 14px">This list is what every member can log and what you can use in programming, written as {80% Name}. Removing one hides it from members; their results are kept and come back if you add the same name again.</p>
      <div class="split"><div class="rows">${DEFS.map((d) => `<div class="rw" data-def="${esc(d.id)}"><div class="txt"><b>${esc(d.name)}</b><span>${d.kind === 'lift' ? 'Lift, in kg' : d.kind === 'time' ? `Timed test${d.distance_m ? `, ${d.distance_m}m` : ''}` : 'Max reps'}</span></div><div class="acts"><button class="ib" data-deldef>Remove</button></div></div>`).join('')}</div>
        <form class="panel" id="def-form" novalidate><h2 style="font-size:21px">Add a lift or test</h2>
          <div class="field"><label for="d-name">Name</label><input id="d-name" maxlength="40" placeholder="Thruster, 400m Run, Max pull-ups"></div>
          <div class="field"><label for="d-kind">Measured as</label><select id="d-kind"><option value="lift">Lift, in kg (heavier is better)</option><option value="time">Timed test (faster is better)</option><option value="reps">Max reps (more is better)</option></select></div>
          <div class="field" id="d-dist-field" hidden><label for="d-dist">Distance in metres <span class="opt">optional, for pace per 500m</span></label><input id="d-dist" inputmode="numeric" placeholder="2000"></div>
          <div class="formrow"><button class="btn" type="submit">Add to the list</button></div><p class="error" id="d-error" hidden role="alert"></p></form></div>` : ''}`;

  $('.pbs').onclick = async (e) => {
    const box = e.target.closest('.pb'); if (!box) return;
    if (e.target.closest('.pbhead')) { PBSEL = PBSEL === box.dataset.name ? null : box.dataset.name; return pbsTab(); }
    const del = e.target.closest('[data-del]');
    if (del && armed(del)) { await db.deleteBenchEntry(del.dataset.del); pbsTab(); }
  };
  const add = $('.pbadd');
  if (add) add.onsubmit = async (e) => {
    e.preventDefault();
    const name = add.closest('.pb').dataset.name, def = BENCH[name], err = $('.error', add), raw = $('[data-v]', add).value.trim(), day = $('[data-d]', add).value; err.hidden = true;
    const v = def.type === 'time' ? parseTime(raw) : parseFloat(raw.replace(/[^\d.]/g, ''));
    if (!Number.isFinite(v) || v <= 0) { err.textContent = def.type === 'time' ? 'Enter the time as m:ss, for example 7:21.' : 'Enter a number.'; err.hidden = false; return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > today) { err.textContent = 'Choose a date that is today or earlier.'; err.hidden = false; return; }
    const before = PBS[name];
    try { await db.addBenchEntry(name, v, day); flash(before == null ? 'First result saved.' : better(def.type)(v, before) ? `New PB: ${pct(gain(def, before, v))} on your previous best.` : 'Result saved. Your PB is unchanged.'); pbsTab(); }
    catch (ex) { err.textContent = nice(ex.message); err.hidden = false; }
  };
  const df = $('#def-form');
  if (df) {
    $('#d-kind').onchange = () => ($('#d-dist-field').hidden = $('#d-kind').value !== 'time');
    df.onsubmit = async (e) => {
      e.preventDefault();
      const err = $('#d-error'), name = $('#d-name').value.trim().replace(/\s+/g, ' '), kind = $('#d-kind').value, dist = parseInt($('#d-dist').value, 10); err.hidden = true;
      if (!name) { err.textContent = 'Please give it a name.'; err.hidden = false; return; }
      if (/[{}\/%]/.test(name)) { err.textContent = 'The name cannot contain { } / or %.'; err.hidden = false; return; }
      if (DEFS.some((d) => d.name.toLowerCase() === name.toLowerCase())) { err.textContent = 'That name is already on the list.'; err.hidden = false; return; }
      try { await db.saveBenchDef({ name, kind, distance_m: kind === 'time' && dist > 0 ? dist : null }); flash(`${name} added. Members can log it now.`); pbsTab(); }
      catch (ex) { err.textContent = nice(ex.message); err.hidden = false; }
    };
    $('.split .rows').onclick = async (e) => { const del = e.target.closest('[data-deldef]'); if (del && armed(del)) { await db.deleteBenchDef(del.closest('.rw').dataset.def); flash('Removed from the list.'); pbsTab(); } };
  }
}

// ---------- Register (coaches and admins, in the app and on the website) ----------
// Pick a day and a class, then tick who turned up. Marks are saved here; once TeamUp is linked
// the bookings come from TeamUp and each mark is also sent to TeamUp.
let REGSEL = null;
async function registerTab() {
  inWeek();
  const g = GEN, from = iso(WEEK), to = iso(addDays(WEEK, 6));
  const tt = await timetable(from, to); if (g !== GEN) return;
  const rows = tt.rows.filter((r) => r.day === DAY), sel = rows.find((r) => r.key === REGSEL);
  if (sel) return registerList(sel, tt, g);
  REGSEL = null;
  const counts = tt.live ? {} : await db.registerCounts(DAY).catch(() => ({})); if (g !== GEN) return;
  const line = (r) => { const c = tt.live ? { booked: r.booked } : counts[r.cls] || { booked: 0, present: 0 };
    return [r.coach, c.booked != null ? `${c.booked} booked` : '', c.present ? `${c.present} present` : ''].filter(Boolean).join(' · '); };
  $('#pane').innerHTML = `${weekNav(tt.rows)}<h3 class="dayhead">${dayLabel(parseDay(DAY), true)}</h3>
    ${tt.live ? '' : '<p class="hint">TeamUp is not linked yet, so these are the preview bookings made in the app.</p>'}
    <div class="rows classlist">${rows.length ? rows.map((r) => `<button type="button" class="rw cl reg" data-reg="${esc(r.key)}"><span class="cltime">${t12(r.start_time)}</span>
      <div class="txt"><b>${esc(r.name)}</b><span>${esc(line(r))}</span></div><span class="chev" aria-hidden="true">›</span></button>`).join('') : '<p class="hint">No classes on this day.</p>'}</div>`;
  wireWeek(registerTab);
  $('.classlist').onclick = (e) => { const b = e.target.closest('[data-reg]'); if (b) { REGSEL = b.dataset.reg; GEN++; registerTab(); } };
}
async function registerList(r, tt, g) {
  // Saved against the website class id for previews, or 'e' + the TeamUp event id when live.
  const ck = r.event ? r.key : r.cls;
  $('#pane').innerHTML = '<p class="hint">Loading the register…</p>';
  let people = [], warn = '';
  try {
    if (r.event) {
      const [live, local] = await Promise.all([db.roster(r.event), db.marks(r.day, ck)]);
      people = live.map((p) => { const key = p.user_id || 'tu:' + p.customer_id; return { ...p, key, status: local[key] ?? p.status }; });
    } else people = (await db.register(r.cls, r.day)).map((p) => ({ ...p, key: p.member_key }));
  } catch (ex) { warn = nice(ex.message); }
  if (g !== GEN) return;
  const draw = () => {
    const booked = people.filter((p) => !p.waitlist), here = booked.filter((p) => p.status === 'present').length;
    $('#pane').innerHTML = `<div class="weeknav"><button class="ib" id="rg-back">‹ Classes</button><b>${esc(r.name)} · ${t12(r.start_time)}</b></div>
      <h3 class="dayhead">${dayLabel(parseDay(r.day), true)}</h3>
      ${warn ? `<p class="error">${esc(warn)}</p>` : `<p class="regsum"><b>${here}</b> of ${booked.length} present${booked.length ? '' : ' · nobody is booked in yet'}</p>`}
      ${booked.some((p) => !p.status) ? '<div class="formrow"><button class="btn ghost sm" id="rg-all">Mark everyone not yet marked as present</button></div>' : ''}
      <div class="rows reglist">${people.map((p) => `<div class="rw person" data-k="${esc(p.key)}">${avatar(p.avatar_url, p.name)}
        <div class="txt"><b>${esc(p.name)}</b>${p.waitlist ? '<span>On the waitlist</span>' : ''}</div>
        <div class="acts seg"><button type="button" data-st="present" aria-pressed="${p.status === 'present'}">Present</button><button type="button" data-st="absent" aria-pressed="${p.status === 'absent'}">Absent</button></div></div>`).join('')}</div>`;
    $('#rg-back').onclick = () => { REGSEL = null; GEN++; registerTab(); };
    $('#rg-all')?.addEventListener('click', async () => { for (const p of people.filter((x) => !x.waitlist && !x.status)) await set(p, 'present'); draw(); });
    $('.reglist').onclick = async (e) => {
      const b = e.target.closest('[data-st]'), rw = e.target.closest('[data-k]'); if (!b || !rw) return;
      const p = people.find((x) => x.key === rw.dataset.k); await set(p, p.status === b.dataset.st ? null : b.dataset.st); draw();
    };
  };
  let teamupWarned = false;
  const set = async (p, status) => {
    try { await db.mark(r.day, ck, p.key, p.name, status); p.status = status; }
    catch (ex) { return flash(nice(ex.message)); }
    if (r.event && p.attendance_id && status) {
      const res = await db.markInTeamup(p.attendance_id, status === 'present');
      if (!res.ok && !teamupWarned) { teamupWarned = true; flash(`Saved here, but TeamUp did not take the mark${res.error ? ` (${res.error})` : ''}.`); }
    }
  };
  draw();
}

// ---------- Account ----------
async function accountTab() {
  $('#pane').innerHTML = `<form class="panel" id="acc-form" novalidate style="max-width:560px">
    <div class="avrow">${avatar(ME.avatar_url, ME.name || ME.email, 'lg')}
      <div><b>Profile photo</b><p class="hint">Helps the coaches put a face to the name on the class register.</p>
      <div class="formrow"><label class="btn ghost sm" for="a-photo">${ME.avatar_url ? 'Change photo' : 'Add a photo'}</label><input type="file" id="a-photo" accept="image/*" hidden>
      ${ME.avatar_url ? '<button class="ib" type="button" id="a-nophoto">Remove</button>' : ''}</div></div></div>
    <div class="field"><label for="a-name">Name shown on the leaderboard</label><input id="a-name" maxlength="80" value="${esc(ME.name || '')}"></div>
    <label class="check"><input type="checkbox" id="a-board" ${ME.board_default ? 'checked' : ''}> Tick "show on the leaderboard" for me by default</label>
    <p class="hint">You still choose each time you log a score. Unticked scores stay private to you.</p>
    <div class="formrow"><button class="btn" type="submit">Save</button></div>
    <h3 class="grp">Membership</h3>
    <p>${ME.teamup_plan ? `${esc(ME.teamup_plan)}${ME.teamup_status ? ` · ${esc(ME.teamup_status)}` : ''}` : LINKED ? 'Not checked yet.' : 'TeamUp is not linked to this site yet, so your membership is not shown here.'}</p>
    ${LINKED ? '<div class="formrow"><button class="btn ghost sm" type="button" id="a-sync">Check my TeamUp membership</button></div>' : ''}
    ${LINKED ? '<div id="a-tuc"></div>' : ''}
    <h3 class="grp">Enjoying Fitness Pacific?</h3>
    <p class="hint">A Google review helps people in Kirkcaldy find the gym. It only takes a minute.</p>
    <div class="formrow"><a class="btn ghost sm" href="${GOOGLE_REVIEW_URL}" target="_blank" rel="noopener">Leave a Google review</a></div>
    <p class="hint">Signed in as ${esc(ME.email)}.</p></form>
    ${ME.demo ? '' : `<form class="panel" id="pw-form" novalidate style="max-width:560px;margin-top:18px">
      <h3 class="grp" style="margin-top:0">Change your password</h3>
      <p class="hint">If someone set up your account with a temporary password, choose your own here.</p>
      <div class="two"><div class="field"><label for="pw-1">New password</label><input id="pw-1" type="password" autocomplete="new-password" minlength="8"></div>
        <div class="field"><label for="pw-2">Type it again</label><input id="pw-2" type="password" autocomplete="new-password" minlength="8"></div></div>
      <div class="formrow"><button class="btn ghost" type="submit">Change password</button></div><p class="error" id="pw-error" hidden role="alert"></p></form>`}
    <div class="panel" style="max-width:560px;margin-top:18px">
      <h3 class="grp" style="margin-top:0">Your data</h3>
      <p class="hint">What we keep and why is in the <a href="${SITE_PAGE('privacy.html')}" target="_blank" rel="noopener">privacy policy</a>; using the members area means you agree to the <a href="${SITE_PAGE('terms.html')}" target="_blank" rel="noopener">terms</a>. To get a copy of your data, email the gym.</p>
      ${ME.demo ? '' : ME.is_admin ? '<p class="hint">You are a website admin, so your account can\'t be deleted here. Another admin takes you off the admin list first.</p>' : `<details class="del"><summary>Delete my account</summary>
        <p>This deletes your login, profile, photo, scores, PBs, bookings made here and, on The Burn, your food log, weigh-ins, body fat tests and activity. It can't be undone. Your membership on TeamUp is separate and isn't affected.</p>
        <div class="field"><label for="del-confirm">Type DELETE to confirm</label><input id="del-confirm" autocomplete="off"></div>
        <div class="formrow"><button class="btn danger" type="button" id="del-go">Delete my account</button></div></details>`}
    </div>`;
  $('#acc-form').onsubmit = async (e) => { e.preventDefault(); try { await db.updateMe($('#a-name').value.trim(), $('#a-board').checked); ME = await db.me(); $('#who').textContent = whoLine(); flash('Saved.'); } catch (ex) { flash(nice(ex.message)); } };
  $('#pw-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#pw-error'), p1 = $('#pw-1').value, p2 = $('#pw-2').value; err.hidden = true;
    if (p1.length < 8) { err.textContent = 'Password must be at least 8 characters.'; err.hidden = false; return; }
    if (p1 !== p2) { err.textContent = "The two passwords don't match."; err.hidden = false; return; }
    try { await auth.updatePassword(p1); e.target.reset(); flash('Password changed. Use the new one next time you sign in, on the website and in the app.'); }
    catch (ex) { err.textContent = /same|different/i.test(ex.message || '') ? 'Choose a password different from your current one.' : nice(ex.message); err.hidden = false; }
  });
  $('#a-photo').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    if (!/^image\//.test(f.type) && !/\.(jpe?g|png|heic|heif|webp)$/i.test(f.name)) return flash('Please choose a photo.');
    flash('Uploading your photo…');
    try { await db.setAvatar(f); ME = await db.me(); flash('Photo saved.'); accountTab(); } catch (ex) { flash(nice(ex.message)); }
  };
  $('#a-nophoto')?.addEventListener('click', async (e) => { if (!armed(e.target)) return; try { await db.removeAvatar(); ME = await db.me(); flash('Photo removed.'); accountTab(); } catch (ex) { flash(nice(ex.message)); } });
  $('#del-go')?.addEventListener('click', async (e) => {
    if ($('#del-confirm').value.trim().toUpperCase() !== 'DELETE') return flash('Type DELETE in the box to confirm.');
    e.target.disabled = true;
    try { await db.deleteMyAccount(); location.href = 'app.html?deleted'; }
    catch (ex) { e.target.disabled = false; flash(nice(ex.message)); }
  });
  // Their own TeamUp sign-in: needed to join or leave waitlists from here.
  if ($('#a-tuc')) db.teamupConnection().then((c) => {
    const box = $('#a-tuc'); if (!box || !c?.ok || !c.configured) return;
    box.innerHTML = `<h3 class="grp">TeamUp account</h3>${c.connected
      ? `<p>Connected${c.email ? ` as <b>${esc(c.email)}</b>` : ''}.</p>
         <div class="formrow"><button class="ib" type="button" id="a-tu-off">Disconnect TeamUp</button></div>`
      : `<p class="hint">Connect your TeamUp account to join waitlists here. You sign in on TeamUp; we never see your password.</p>
         <div class="formrow"><button class="btn ghost sm" type="button" id="a-tu-on">Connect TeamUp</button></div>`}`;
    $('#a-tu-on')?.addEventListener('click', (e) => connectTeamup(e.target));
    $('#a-tu-off')?.addEventListener('click', async (e) => {
      if (!armed(e.target)) return;
      try { await db.teamupDisconnect(); flash('TeamUp disconnected. Your bookings are not affected.'); accountTab(); } catch (ex) { flash(nice(ex.message), true); }
    });
  }).catch(() => {});
  $('#a-sync')?.addEventListener('click', async (e) => { e.target.disabled = true; const r = await db.teamup('sync'); ME = await db.me(); flash(r.message || (r.active ? 'Membership found.' : 'No active membership found for this email.')); accountTab(); });
}

// ---------- People (admins) ----------
async function peopleTab() {
  const [rows, all] = await Promise.all([db.people(), db.tracks()]);
  const sel = all.filter((t) => t.audience === 'selected');
  PENDING = rows.filter((p) => p.status === 'pending').length; drawTabs();
  const order = { pending: 0, active: 1, blocked: 2 };
  rows.sort((a, b) => order[a.status] - order[b.status]);
  $('#pane').innerHTML = `<p class="hint" style="margin-bottom:16px">Everyone who has created an account. Switch people on, make someone a coach, pause an account, and choose who sees the selected-only programmes such as The Burn (you can also pick them on the Programmes tab). Website admins are managed under Website content → Admins.</p>
    <div class="rows">${rows.length ? rows.map((p) => `<div class="rw person ${p.status === 'blocked' ? 'off' : ''} ${p.status === 'pending' ? 'editing' : ''}" data-id="${esc(p.user_id)}">
      <div class="txt"><b>${esc(p.name || p.email)}</b><span>${esc(p.email)}${p.teamup_plan ? ` · TeamUp: ${esc(p.teamup_plan)}` : LINKED && !p.teamup_id ? ' · Not linked to TeamUp' : ''}</span></div>
      <div class="acts">
        ${LINKED ? `<button class="ib" data-tu>${p.teamup_id ? 'TeamUp link' : 'Link to TeamUp'}</button>` : ''}
        <select data-role aria-label="Role"><option value="member" ${p.role === 'member' ? 'selected' : ''}>Member</option><option value="coach" ${p.role === 'coach' ? 'selected' : ''}>Coach</option></select>
        <select data-status aria-label="Status"><option value="pending" ${p.status === 'pending' ? 'selected' : ''}>Waiting</option><option value="active" ${p.status === 'active' ? 'selected' : ''}>Active</option><option value="blocked" ${p.status === 'blocked' ? 'selected' : ''}>Paused</option></select>
        ${sel.map((t) => `<label class="check sm"><input type="checkbox" data-track="${esc(t.id)}" ${p.tracks.includes(t.id) ? 'checked' : ''}> ${esc(t.name)}</label>`).join('')}
        <button class="ib" data-save>Save</button>${p.status === 'pending' ? '<button class="btn sm" data-activate>Switch on</button>' : ''}</div></div>`).join('')
      : '<p class="hint">Nobody has created an account yet. Send people to this page and ask them to choose "Create an account".</p>'}</div>`;
  $('.rows').onclick = async (e) => {
    const tuBtn = e.target.closest('[data-tu]');
    if (tuBtn) return linkTeamup(rows.find((p) => p.user_id === tuBtn.closest('.rw').dataset.id));
    const rw = e.target.closest('.rw'); if (!rw || !e.target.closest('[data-save],[data-activate]')) return;
    const status = e.target.closest('[data-activate]') ? 'active' : $('[data-status]', rw).value;
    try { await db.setPerson(rw.dataset.id, $('[data-role]', rw).value, status, $$('[data-track]:checked', rw).map((c) => c.dataset.track)); flash('Saved.'); peopleTab(); } catch (ex) { flash(nice(ex.message)); }
  };
}

// Link someone to their TeamUp customer by hand: search TeamUp by name or email, pick the right person.
function linkTeamup(p) {
  if (!p) return;
  const who = p.name || p.email;
  const body = burn.sheet('Link to TeamUp', `
    <p class="hint" style="margin-bottom:12px">${p.teamup_id ? `<b>${esc(who)}</b> is linked to TeamUp${p.teamup_plan ? ` (${esc(p.teamup_plan)})` : ''}. Search to change it, or unlink them.` : `Find <b>${esc(who)}</b> in TeamUp. Use this when their email here doesn't match their TeamUp email, or a family shares one email.`}</p>
    <div class="field"><label for="tu-q">Search TeamUp by name or email</label><input id="tu-q" value="${esc(p.name || p.email)}" autocomplete="off"></div>
    <div class="formrow"><button class="btn sm" type="button" id="tu-go">Search</button>${p.teamup_id ? '<button class="btn ghost sm" type="button" id="tu-un">Unlink</button>' : ''}</div>
    <div id="tu-res" style="margin-top:14px"></div>`);
  const res = $('#tu-res', body);
  const search = async () => {
    const q = $('#tu-q', body).value.trim();
    if (q.length < 2) { res.innerHTML = '<p class="hint">Type at least 2 letters.</p>'; return; }
    res.innerHTML = '<p class="hint">Searching TeamUp…</p>';
    try {
      const list = await db.teamupSearch(q);
      res.innerHTML = list.length ? `<div class="rows">${list.map((c) => `<div class="rw"><div class="txt"><b>${esc(c.name)}</b><span>${esc(c.email || 'No email in TeamUp')}</span></div>
          <div class="acts">${String(c.id) === String(p.teamup_id) ? '<span class="pill fixed">Linked</span>' : `<button class="btn sm" type="button" data-link="${esc(c.id)}">Link</button>`}</div></div>`).join('')}</div>`
        : '<p class="hint">Nobody in TeamUp matches that. Try their surname, or the email they use for TeamUp.</p>';
    } catch (ex) { res.innerHTML = `<p class="error">${esc(nice(ex.message))}</p>`; }
  };
  $('#tu-go', body).onclick = search;
  $('#tu-q', body).onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); search(); } };
  res.onclick = async (e) => {
    const b = e.target.closest('[data-link]'); if (!b) return;
    b.disabled = true; b.textContent = 'Linking…';
    try { const r = await db.teamupLink(p.user_id, b.dataset.link); burn.closeSheet(); flash(`${who} is linked to TeamUp${r.plan ? `: ${r.plan}` : ''}.`); peopleTab(); }
    catch (ex) { b.disabled = false; b.textContent = 'Link'; flash(nice(ex.message)); }
  };
  $('#tu-un', body)?.addEventListener('click', async (e) => {
    if (!armed(e.target)) return;
    try { await db.teamupUnlink(p.user_id); burn.closeSheet(); flash(`${who} is no longer linked to TeamUp.`); peopleTab(); } catch (ex) { flash(nice(ex.message)); }
  });
  search();
}

// ---------- Programmes (admins) ----------
// A programme is a stream of sessions: the classes, The Burn, a coaches-only stream. Each has who can
// see it, when sessions go live, and optionally a start date and length in weeks.
// For a selected-only programme such as The Burn, admins tick who is on it.
const AUD = { members: 'Every active member', selected: 'Only the people you pick (The Burn)', coaches: 'Coaches and admins only' };
const REVEAL = { published: 'As soon as it is published', next_day: 'The day after: secret until people have done it' };
const LENGTHS = [4, 6, 8, 10, 12];
let PICKQ = '';
async function programmesTab(editId = null) {
  const [ts, ppl] = await Promise.all([db.tracks(), db.people()]);
  TRACKS = ts;
  const editing = TRACKS.find((t) => t.id === editId) || null, today = TODAY();
  const members = ppl.filter((p) => p.status !== 'blocked').sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
  const onTrack = (t) => ppl.filter((p) => p.tracks.includes(t.id));
  const summary = (t) => [AUD[t.audience].replace(' (The Burn)', ''), t.reveal === 'next_day' ? 'live the next day' : '', blockLine(t, today), t.audience === 'selected' ? `${onTrack(t).length} on it` : ''].filter(Boolean).join(' · ');
  const len = editing?.weeks ?? (editing ? '' : 6);
  $('#pane').innerHTML = `<p class="hint" style="margin-bottom:16px">A programme is a stream of sessions, such as the classes or The Burn. Set who can see each one, when its sessions go live, and for a block like The Burn, its start date, length and who is on it.</p><div class="split">
    <div class="rows">${TRACKS.map((t) => `<div class="rw ${editing?.id === t.id ? 'editing' : ''}" data-id="${esc(t.id)}"><div class="txt"><b>${esc(t.name)}</b><span>${esc(summary(t))}</span></div>
      <div class="acts">${t.audience === 'selected' ? '<button class="ib" data-pick>Who is on it</button>' : ''}<button class="ib" data-edit>Edit</button><button class="ib" data-del>Delete</button></div></div>`).join('') || '<p class="hint">No programmes yet.</p>'}</div>
    <form class="panel" id="t-form" novalidate><h2 style="font-size:21px">${editing ? 'Edit programme' : 'Add a programme'}</h2>
      <div class="field"><label for="t-name">Name</label><input id="t-name" maxlength="60" value="${esc(editing?.name || '')}" placeholder="The Burn: January" required></div>
      <div class="field"><label for="t-aud">Who can see it</label><select id="t-aud">${Object.entries(AUD).map(([k, v]) => `<option value="${k}" ${k === (editing?.audience || 'selected') ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div class="field"><label for="t-rev">Members see each session</label><select id="t-rev">${Object.entries(REVEAL).map(([k, v]) => `<option value="${k}" ${k === (editing?.reveal || 'published') ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <p class="hint">"The day after" is for the class programme: on the day, members can log a score but cannot see the workout. It goes live with its leaderboard the next day.</p></div>
      <div class="two"><div class="field"><label for="t-len">Length</label><select id="t-len"><option value="" ${len === '' || len == null ? 'selected' : ''}>Ongoing</option>${LENGTHS.concat(editing?.weeks && !LENGTHS.includes(editing.weeks) ? [editing.weeks] : []).map((n) => `<option value="${n}" ${+len === n ? 'selected' : ''}>${n} weeks</option>`).join('')}</select></div>
        <div class="field" id="t-start-field"><label for="t-start">Starts on</label><input id="t-start" type="date" value="${esc(editing?.starts_on || iso(addDays(monday(), 7)))}"></div></div>
      <p class="hint" id="t-span"></p>
      <div class="formrow"><button class="btn" type="submit">${editing ? 'Save changes' : 'Add programme'}</button>${editing ? '<button class="btn ghost" type="button" id="t-cancel">Cancel</button>' : ''}</div>
      <p class="error" id="t-error" hidden role="alert"></p></form></div>
    <div id="pick"></div>`;
  const span = () => {
    const n = +$('#t-len').value, st = $('#t-start').value; $('#t-start-field').hidden = !n;
    $('#t-span').textContent = n && /^\d{4}-\d{2}-\d{2}$/.test(st) ? `Runs ${dayLabel(parseDay(st), true)} to ${dayLabel(addDays(parseDay(st), n * 7 - 1), true)}. Members on it see "Week 1 of ${n}" and so on.` : '';
  };
  $('#t-len').onchange = span; $('#t-start').oninput = span; span();
  if (editing) $('#t-cancel').onclick = () => programmesTab();
  $('#t-form').onsubmit = async (e) => {
    e.preventDefault(); const err = $('#t-error'), name = $('#t-name').value.trim(), weeks = +$('#t-len').value || null, st = $('#t-start').value; err.hidden = true;
    if (!name) { err.textContent = 'Please give the programme a name.'; err.hidden = false; return; }
    if (weeks && !/^\d{4}-\d{2}-\d{2}$/.test(st)) { err.textContent = 'Please choose a start date.'; err.hidden = false; return; }
    try {
      await db.saveTrack({ ...(editing ? { id: editing.id } : {}), name, audience: $('#t-aud').value, reveal: $('#t-rev').value, weeks, starts_on: weeks ? st : null });
      flash($('#t-aud').value === 'selected' && !editing ? 'Saved. Now pick who is on it.' : 'Saved.');
      const fresh = (await db.tracks()).find((t) => t.name === name && t.audience === 'selected');
      await programmesTab(); if (!editing && fresh) pickMembers(fresh, true);
    } catch (ex) { err.textContent = nice(ex.message); err.hidden = false; }
  };
  $('.rows').onclick = async (e) => {
    const rw = e.target.closest('.rw'); if (!rw) return;
    try {
      if (e.target.closest('[data-edit]')) return programmesTab(rw.dataset.id);
      if (e.target.closest('[data-pick]')) return pickMembers(TRACKS.find((t) => t.id === rw.dataset.id), true);
      const del = e.target.closest('[data-del]');
      if (del) { if (!del.classList.contains('armed')) flash('Deleting a programme also deletes its sessions and scores.'); if (armed(del)) { await db.deleteTrack(rw.dataset.id); flash('Deleted.'); programmesTab(); } }
    } catch (ex) { flash(nice(ex.message)); }
  };
  // Tick who is on a selected-only programme. Everyone needs an account on this site first.
  function pickMembers(t, scroll) {
    let chosen = new Set(onTrack(t).map((p) => p.user_id));
    const draw = () => {
      const q = PICKQ.trim().toLowerCase(), list = members.filter((p) => !q || `${p.name || ''} ${p.email}`.toLowerCase().includes(q));
      $('#pick').innerHTML = `<section class="panel pick" aria-label="Who is on ${esc(t.name)}">
        <div class="formrow" style="justify-content:space-between"><h2 style="font-size:21px">Who is on ${esc(t.name)}</h2><span class="tag">${chosen.size} picked</span></div>
        <p class="hint">${blockLine(t, today) ? esc(blockLine(t, today)) + '. ' : ''}Only the people ticked here see this programme. They still need an active account (People tab) and their class membership on TeamUp.</p>
        <div class="formrow"><input id="pk-q" type="search" placeholder="Search by name or email" value="${esc(PICKQ)}" style="max-width:320px"><button class="ib" type="button" id="pk-none">Untick everyone</button></div>
        <div class="picklist">${list.map((p) => `<label class="check pickrow ${p.status === 'pending' ? 'off' : ''}"><input type="checkbox" data-u="${esc(p.user_id)}" ${chosen.has(p.user_id) ? 'checked' : ''}>
          <span><b>${esc(p.name || p.email)}</b><small>${esc(p.email)}${p.teamup_plan ? ` · ${esc(p.teamup_plan)}` : ''}${p.status === 'pending' ? ' · waiting to be switched on' : ''}</small></span></label>`).join('') || '<p class="hint">Nobody matches. Members appear here once they have created an account.</p>'}</div>
        <div class="formrow"><button class="btn" type="button" id="pk-save">Save who is on it</button><button class="btn ghost" type="button" id="pk-close">Close</button></div></section>`;
      $('#pk-q').oninput = (e) => { PICKQ = e.target.value; const pos = e.target.selectionStart; draw(); const i = $('#pk-q'); i.focus(); i.setSelectionRange(pos, pos); };
      $('.picklist').onchange = (e) => { const c = e.target.closest('[data-u]'); if (!c) return; c.checked ? chosen.add(c.dataset.u) : chosen.delete(c.dataset.u); $('.pick .tag').textContent = `${chosen.size} picked`; };
      $('#pk-none').onclick = () => { chosen = new Set(); draw(); };
      $('#pk-close').onclick = () => { $('#pick').innerHTML = ''; };
      $('#pk-save').onclick = async (e) => {
        e.target.disabled = true;
        try { await db.setTrackMembers(t.id, [...chosen]); flash(`Saved. ${chosen.size} ${chosen.size === 1 ? 'person is' : 'people are'} on ${t.name}.`); await programmesTab(); }
        catch (ex) { flash(nice(ex.message)); e.target.disabled = false; }
      };
    };
    draw(); if (scroll) $('#pick').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

boot();
