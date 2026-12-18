// Beta feedback: members send one bug or one suggestion at a time from the Feedback button at the top;
// admins track them on the Feedback tab (status, reply, screenshot, CSV), and members see the status
// and any reply under "Your reports". Device, browser, Home Screen or not, and the tab they were on are
// added automatically, so nobody has to describe their phone.
import * as db from './portal.js';
import { sheet, closeSheet } from './burn.js';
import { NATIVE, STANDALONE } from './config.js';

// Bump with each release testers should be able to tell apart.
export const VERSION = 'beta 18 Dec 2026';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SEV = [['blocker', 'Stops me using it'], ['annoying', 'Gets in the way'], ['minor', 'Minor']];
const SEV_ADMIN = { blocker: 'Stops them using it', annoying: 'Gets in the way', minor: 'Minor' };
const STATUS = db.FEEDBACK_STATUS;
const OPEN = ['new', 'looking', 'planned'];
const when = (t) => {
  const m = Math.round((Date.now() - Date.parse(t)) / 60000);
  return m < 2 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

let H = null; // flash, nice, armed, tabs() → [[key, label]], tab() → current key
export function init(helpers) { H = helpers; }

function context() {
  const ua = navigator.userAgent;
  const device = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad'
    : /Android/.test(ua) ? `Android${(ua.match(/Android [\d.]+/) || [''])[0].replace('Android', '')}` : /Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Other';
  const ios = (ua.match(/OS (\d+)_(\d+)/) || []).slice(1).join('.');
  const browser = /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /EdgA?\//.test(ua) ? 'Edge' : /FxiOS|Firefox/.test(ua) ? 'Firefox'
    : /CriOS|Chrome/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Other';
  const label = Object.fromEntries(H.tabs())[H.tab()] || H.tab();
  return {
    device: ios && /iPhone|iPad/.test(device) ? `${device} (iOS ${ios})` : device, browser,
    mode: NATIVE ? 'App' : STANDALONE ? 'Home Screen' : 'Browser',
    screen: `${innerWidth}×${innerHeight}`, tab: label, version: VERSION,
  };
}

// ---------- Members: send a report ----------
export async function open() {
  const areas = [...H.tabs().filter(([k]) => !['account', 'feedback'].includes(k)).map(([, l]) => l), 'Signing in or my account', 'Something else'];
  const here = Object.fromEntries(H.tabs())[H.tab()];
  let kind = 'bug', sev = '';
  const body = sheet('Beta feedback', `
    <p class="hint" style="margin-bottom:14px">Thanks for testing. <b>One bug or one idea per report</b>, so each can be sorted on its own. Send as many as you like, however small.</p>
    <div class="seg" role="tablist" id="fb-kind"><button type="button" role="tab" data-k="bug" class="active">Bug</button><button type="button" role="tab" data-k="idea">Idea</button></div>
    <div class="field" style="margin-top:14px"><label for="fb-area">Which part?</label><select id="fb-area">${areas.map((a) => `<option ${a === here ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></div>
    <div class="field" id="fb-sev-box"><span class="lab">How bad is it?</span><div class="chips" id="fb-sev">${SEV.map(([k, l]) => `<button type="button" class="chip" data-s="${k}">${l}</button>`).join('')}</div></div>
    <div class="field"><label for="fb-body" id="fb-body-l">What happened, and what did you expect?</label>
      <textarea id="fb-body" rows="5" maxlength="4000" placeholder="e.g. I logged my score for Tuesday's workout but it didn't show on the leaderboard"></textarea></div>
    <div class="field" id="fb-shot-box"><label for="fb-shot">Screenshot <span class="opt">optional</span></label><input id="fb-shot" type="file" accept="image/*">
      <p class="hint">iPhone: side button and volume up together. Android: power and volume down.</p></div>
    <p class="error" id="fb-err" hidden role="alert"></p>
    <div class="formrow"><button class="btn" type="button" id="fb-send">Send</button></div>
    <h3 class="grp">Your reports</h3><div id="fb-mine"><p class="hint">Loading…</p></div>`);
  const setKind = (k) => {
    kind = k;
    $$('[data-k]', body).forEach((b) => b.classList.toggle('active', b.dataset.k === k));
    $('#fb-sev-box', body).hidden = k !== 'bug';
    $('#fb-body-l', body).textContent = k === 'bug' ? 'What happened, and what did you expect?' : 'What would make it better?';
    $('#fb-body', body).placeholder = k === 'bug' ? "e.g. I logged my score for Tuesday's workout but it didn't show on the leaderboard" : 'e.g. Show my last three scores for a workout we repeat';
  };
  $('#fb-kind', body).onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) setKind(b.dataset.k); };
  $('#fb-sev', body).onclick = (e) => { const b = e.target.closest('[data-s]'); if (!b) return; sev = b.dataset.s; $('#fb-err', body).hidden = true; $$('[data-s]', body).forEach((x) => x.classList.toggle('on', x === b)); };
  $('#fb-send', body).onclick = async (e) => {
    const err = $('#fb-err', body), text = $('#fb-body', body).value.trim(), file = $('#fb-shot', body).files[0];
    const fail = (m) => { err.textContent = m; err.hidden = false; };
    err.hidden = true;
    if (kind === 'bug' && !sev) return fail('Pick how bad it is.');
    if (text.length < 3) return fail(kind === 'bug' ? 'Tell us what happened.' : 'Tell us your idea.');
    if (file && !/^image\//.test(file.type) && !/\.(jpe?g|png|heic|heif|webp)$/i.test(file.name)) return fail('The screenshot needs to be a picture.');
    e.target.disabled = true; e.target.textContent = file ? 'Sending (uploading screenshot)…' : 'Sending…';
    try {
      await db.sendFeedback({ kind, area: $('#fb-area', body).value, severity: sev, body: text, file, context: context() });
      closeSheet(); H.flash(kind === 'bug' ? 'Thanks, your bug report has been sent.' : 'Thanks, your idea has been sent.');
    } catch (ex) { fail(H.nice(ex.message)); e.target.disabled = false; e.target.textContent = 'Send'; }
  };
  try {
    const mine = await db.myFeedback();
    $('#fb-mine', body).innerHTML = mine.length ? `<div class="fb-mine">${mine.map((f) => `<div class="fb-item">
        <div class="fb-top"><span class="pill ${f.status}">${esc(STATUS[f.status])}</span><span>${f.kind === 'bug' ? 'Bug' : 'Idea'} · ${esc(f.area)} · ${when(f.created_at)}</span></div>
        <p>${esc(f.body)}</p>${f.reply ? `<p class="fb-reply"><b>Reply:</b> ${esc(f.reply)}</p>` : ''}</div>`).join('')}</div>`
      : '<p class="hint">Nothing yet. What you send shows here, with what we\'re doing about it.</p>';
  } catch { $('#fb-mine', body).innerHTML = '<p class="hint">Your earlier reports couldn\'t be loaded just now.</p>'; }
}

// ---------- Admins: the Feedback tab ----------
let FILTER = 'open';
export async function adminTab() {
  const pane = $('#pane');
  const rows = await db.allFeedback();
  const show = rows.filter((f) => FILTER === 'all' || (FILTER === 'open' ? OPEN.includes(f.status) : FILTER === 'blockers' ? f.kind === 'bug' && f.severity === 'blocker' && OPEN.includes(f.status) : f.kind === FILTER));
  const count = (fn) => rows.filter(fn).length;
  const filters = [['open', `Open (${count((f) => OPEN.includes(f.status))})`], ['blockers', `Stopping people (${count((f) => f.kind === 'bug' && f.severity === 'blocker' && OPEN.includes(f.status))})`],
    ['bug', `Bugs (${count((f) => f.kind === 'bug')})`], ['idea', `Ideas (${count((f) => f.kind === 'idea')})`], ['all', `All (${rows.length})`]];
  pane.innerHTML = `<p class="hint" style="margin-bottom:14px">Bugs and ideas from the Feedback button in the members area. Set a status and add a reply: the member sees both under "Your reports". Each new report is also emailed to Geed.</p>
    <div class="formrow" style="justify-content:space-between;margin-bottom:14px"><div class="chips" id="fb-filter">${filters.map(([k, l]) => `<button type="button" class="chip ${k === FILTER ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
      <button class="btn ghost sm" type="button" id="fb-csv" ${rows.length ? '' : 'disabled'}>Download CSV</button></div>
    <div class="rows">${show.length ? show.map((f) => {
      const c = f.context || {};
      return `<div class="rw fb-row ${f.kind === 'bug' && f.severity === 'blocker' && OPEN.includes(f.status) ? 'hot' : ''}" data-id="${esc(f.id)}">
        <div class="txt">
          <div class="fb-top"><span class="pill ${f.kind}">${f.kind === 'bug' ? 'Bug' : 'Idea'}</span>${f.kind === 'bug' && f.severity ? `<span class="pill sev-${f.severity}">${esc(SEV_ADMIN[f.severity])}</span>` : ''}<b>${esc(f.area)}</b></div>
          <p class="fb-body">${esc(f.body)}</p>
          <span>${esc(f.name || f.email)} · ${when(f.created_at)} · ${esc([c.device, c.browser, c.mode, c.screen].filter(Boolean).join(', '))}${c.tab ? ` · on ${esc(c.tab)}` : ''}${c.version ? ` · ${esc(c.version)}` : ''}</span>
          ${f.screenshot ? `<button class="linkish" type="button" data-shot="${esc(f.screenshot)}">View screenshot</button>` : ''}
        </div>
        <div class="fb-triage">
          <select data-status aria-label="Status">${Object.entries(STATUS).map(([k, l]) => `<option value="${k}" ${k === f.status ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <textarea data-reply rows="2" maxlength="2000" placeholder="Reply to ${esc((f.name || 'them').split(' ')[0])} (optional)">${esc(f.reply || '')}</textarea>
          <div class="formrow"><button class="btn sm" type="button" data-save>Save</button><button class="ib" type="button" data-del aria-label="Delete report">Delete</button></div>
        </div></div>`;
    }).join('') : `<p class="hint">${rows.length ? 'Nothing here with this filter.' : 'No feedback yet. Members send it from the Feedback button at the top of the members area.'}</p>`}</div>`;
  $('#fb-filter').onclick = (e) => { const b = e.target.closest('[data-f]'); if (b) { FILTER = b.dataset.f; adminTab(); } };
  $('#fb-csv').onclick = () => csv(rows);
  pane.onclick = async (e) => {
    const shot = e.target.closest('[data-shot]');
    if (shot) { const w = window.open('', '_blank'); const url = await db.feedbackShot(shot.dataset.shot); if (url && w) w.location = url; else { w?.close(); H.flash(url ? 'Allow pop-ups to see the screenshot.' : 'The screenshot could not be opened.'); } return; }
    const rw = e.target.closest('.fb-row'); if (!rw) return;
    const f = rows.find((x) => x.id === rw.dataset.id);
    try {
      if (e.target.closest('[data-save]')) { await db.setFeedback(f.id, $('[data-status]', rw).value, $('[data-reply]', rw).value.trim()); H.flash('Saved. The member sees it under "Your reports".'); return adminTab(); }
      const del = e.target.closest('[data-del]');
      if (del && H.armed(del)) { await db.deleteFeedback(f); H.flash('Deleted.'); return adminTab(); }
    } catch (ex) { H.flash(H.nice(ex.message)); }
  };
}
export const newCount = async () => (await db.allFeedback()).filter((f) => f.status === 'new').length;

function csv(rows) {
  const cols = [['created_at', 'Sent'], ['name', 'Name'], ['email', 'Email'], ['kind', 'Type'], ['area', 'Area'], ['severity', 'How bad'], ['body', 'What they said'],
    ['status', 'Status'], ['reply', 'Reply'], ['device', 'Device'], ['browser', 'Browser'], ['mode', 'Opened from'], ['screen', 'Screen'], ['tab', 'Tab'], ['version', 'Version'], ['screenshot', 'Screenshot']];
  const cell = (v) => { const s = String(v ?? ''); return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s; };
  const lines = [cols.map(([, l]) => l).join(','), ...rows.map((f) => cols.map(([k]) => cell(
    k === 'created_at' ? new Date(f.created_at).toLocaleString('en-GB') : k === 'status' ? STATUS[f.status] : k === 'severity' ? SEV_ADMIN[f.severity] || ''
      : k === 'kind' ? (f.kind === 'bug' ? 'Bug' : 'Idea') : k === 'screenshot' ? (f.screenshot ? 'Yes' : '') : k in (f.context || {}) && !(k in f) ? f.context[k] : f[k])).join(','))];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv' }));
  a.download = `fitness-pacific-feedback-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
