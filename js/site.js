// Public landing page: draws the timetable, coaches, memberships and programming from the
// database (or the built-in content), and sends the enquiry form.
import { loadSite, sendEnquiry, loadInstagram, loadLiveWeek, loadPage } from './data.js';
import { DAYS } from './defaults.js';
import { PAGE_DEFAULTS, pageContent } from './programme.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const t12 = (t) => { const [h, m] = String(t).split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')}${h >= 12 ? 'pm' : 'am'}`; };
const initials = (n) => n.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '');
const CACHE = 'fp-site-cache-v1';

let SITE = null, LIVE = null; // LIVE: the next seven days from TeamUp, by weekday 1-7
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const wdOf = (isoDay) => { const d = new Date(isoDay + 'T12:00:00').getDay(); return d === 0 ? 7 : d; };
const TEAMUP_HOME = 'https://goteamup.com/p/88113-fitness-pacific/';
const isTeamup = (u) => /^https:\/\/([a-z0-9-]+\.)*goteamup\.com\//i.test(u || '');
let DAY = (() => { const d = new Date().getDay(); return d === 0 ? 7 : d; })();

function draw(site) {
  SITE = site;
  const s = site.settings;
  $$('[data-s]').forEach((el) => { const v = s[el.dataset.s]; el.textContent = v || ''; el.hidden = !v; });
  $$('[data-s-href]').forEach((el) => { const u = safeUrl(s[el.dataset.sHref]); el.hidden = !u; if (u) el.href = u; });
  $$('[data-teamup]').forEach((el) => { const u = safeUrl(s.teamup); el.hidden = !u; if (u) el.href = u; });
  // "Free class": the free-class card's TeamUp link, so changing it in the admin changes this too.
  const free = site.memberships.find((m) => /free/i.test(m.name) && safeUrl(m.link));
  const fc = $('#free-class'); if (fc && free) fc.href = free.link;
  const art = $('#hero-art'), hero = safeUrl(s.hero_image) || (/^data:image\//.test(s.hero_image || '') ? s.hero_image : '');
  art.classList.toggle('photo', !!hero);
  art.innerHTML = hero ? `<img src="${esc(hero)}" alt="Training at Fitness Pacific">` : `<img src="img/logo-full.png" alt="Fitness Pacific logo" width="360" height="420">`;

  // At a glance
  const coachCount = site.coaches.length, classCount = LIVE ? Object.values(LIVE).flat().length : site.classes.length;
  $('#facts').innerHTML = [
    classCount ? [classCount, 'sessions a week'] : null,
    coachCount ? [coachCount, 'coaches on the floor'] : null,
    ['Free', 'first class'],
  ].filter(Boolean).map(([b, t]) => `<li><b>${esc(b)}</b><span>${esc(t)}</span></li>`).join('');

  drawWeek(); drawCoaches(); drawPlans(); drawStories(); drawProgramming(); drawContact();
}

function drawWeek() {
  const has7 = LIVE ? LIVE[7]?.length : SITE.classes.some((c) => c.day === 7);
  // Live: the next seven days in date order, starting today. Saved timetable: Monday to Sunday.
  const used = LIVE ? Object.keys(LIVE.dates).map(Number).sort((a, b) => LIVE.dates[a].localeCompare(LIVE.dates[b]))
    : [1, 2, 3, 4, 5, 6, 7].filter((d) => d <= 6 || has7);
  if (!used.includes(DAY)) DAY = 1;
  $('#daytabs').innerHTML = used.map((d) => `<button type="button" data-day="${d}" aria-pressed="${d === DAY}">${DAYS[d - 1].slice(0, 3)}</button>`).join('');
  $('#week').style.setProperty('--cols', used.length);
  $('#week').innerHTML = used.map((d) => {
    if (LIVE) {
      const rows = LIVE[d] || [], date = LIVE.dates[d];
      const when = date ? new Date(date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
      return `<div class="day ${d === DAY ? 'sel' : ''}"><h3>${DAYS[d - 1]}${when ? ` <small>${esc(when)}</small>` : ''}</h3>${rows.length ? rows.map((c) => {
        const href = isTeamup(c.url) ? c.url : TEAMUP_HOME;
        // How full it is, from TeamUp: "6 / 14" with a bar; amber when 3 or fewer left, red when full.
        const cap = c.capacity, bk = cap != null && c.spaces != null ? Math.max(0, cap - c.spaces) : null;
        const meter = cap && bk != null ? `<span class="cap ${c.spaces === 0 ? 'full' : c.spaces <= 3 ? 'low' : ''}"><span class="cap-n"><b>${bk}</b> / ${cap}</span><span class="cap-bar" aria-hidden="true"><i style="width:${Math.round((bk / cap) * 100)}%"></i></span><span class="cap-l">${c.spaces === 0 ? (c.waiting ? `Full · ${c.waiting} waiting` : 'Full') : `${c.spaces} left`}</span></span>`
          : c.spaces === 0 ? `<span class="cap full"><span class="cap-l">${c.waiting ? `Full · ${c.waiting} waiting` : 'Full'}</span></span>`
          : c.spaces != null && c.spaces <= 3 ? `<span class="cap low"><span class="cap-l">${c.spaces} left</span></span>` : '';
        return `<a class="slot live" href="${esc(href)}" target="_blank" rel="noopener" aria-label="Book ${esc(c.name)} at ${t12(c.time)} on TeamUp${bk != null && cap ? `, ${bk} of ${cap} places taken` : ''}">
          <span class="t">${t12(c.time)}</span><span class="n">${esc(c.name)}</span><span class="c">${esc(c.coach || '')}</span>${meter}</a>`;
      }).join('') : '<p class="rest">No classes</p>'}</div>`;
    }
    const rows = SITE.classes.filter((c) => c.day === d);
    return `<div class="day ${d === DAY ? 'sel' : ''}"><h3>${DAYS[d - 1]}</h3>${rows.length ? rows.map((c) => `<div class="slot">
      <span class="t">${t12(c.start_time)}</span><span class="n">${esc(c.name)}${c.note ? ` <em>${esc(c.note)}</em>` : ''}</span><span class="c">${esc(c.coach || '')}</span></div>`).join('')
      : '<p class="rest">Rest day</p>'}</div>`;
  }).join('');
  const live = $('#live-note'); if (live) live.hidden = !LIVE;
}
// The next seven days from TeamUp: each weekday tab shows its next date, so changes made in
// TeamUp (a new class, a cover coach, a cancelled session) show here within a few minutes.
async function loadLive() {
  const today = new Date(), end = new Date(today); end.setDate(end.getDate() + 6);
  const events = await loadLiveWeek(iso(today), iso(end));
  if (!events) return;
  const by = { dates: {} };
  for (let i = 0; i < 7; i++) { const d = new Date(today); d.setDate(d.getDate() + i); by.dates[wdOf(iso(d))] = iso(d); }
  for (const e of events) (by[wdOf(e.day)] ||= []).push(e);
  LIVE = by;
  if (SITE) draw(SITE);
}
$('#daytabs').addEventListener('click', (e) => { const b = e.target.closest('[data-day]'); if (!b) return; DAY = +b.dataset.day; drawWeek(); });

function drawCoaches() {
  $('#coaches').hidden = !SITE.coaches.length;
  $('#coach-grid').innerHTML = SITE.coaches.map((c) => {
    // What each coach takes, worked out from the timetable so it never goes stale.
    const takes = [...new Set(SITE.classes.filter((k) => (k.coach || '').split(',').map((x) => x.trim().toLowerCase()).includes(c.name.trim().toLowerCase())).map((k) => k.name.replace(/^Fitness Pacific\s+/i, '')))];
    const photo = safeUrl(c.photo_url) || (/^data:image\//.test(c.photo_url || '') ? c.photo_url : '');
    return `<article class="coach">
      <div class="ph">${photo ? `<img src="${esc(photo)}" alt="${esc(c.name)}" loading="lazy">` : `<span aria-hidden="true">${esc(initials(c.name))}</span>`}</div>
      <h3>${esc(c.name)}</h3>${c.role ? `<p class="role">${esc(c.role)}</p>` : ''}
      ${c.blurb ? `<p class="blurb">${esc(c.blurb)}</p>` : ''}
      ${takes.length ? `<p class="takes">Coaches ${esc(takes.join(', '))}</p>` : ''}</article>`;
  }).join('');
}

function drawPlans() {
  $('#membership').hidden = !SITE.memberships.length;
  $('#plans').innerHTML = SITE.memberships.map((m) => {
    const link = /^#[a-z-]+$/.test(m.link || '') ? m.link : safeUrl(m.link), ext = /^https/.test(link) && !/^https:\/\/(www\.)?fitnesspacific\.co\.uk\//i.test(link);
    const label = m.button || (link === '#enquire' ? 'Ask us' : 'Join');
    return `<article class="plan ${m.highlight ? 'hl' : ''}">
    ${m.highlight ? '<span class="tag">Most popular</span>' : ''}<h3>${esc(m.name)}</h3>
    <p class="price"><b>${esc(m.price)}</b>${m.period ? ` <span>${esc(m.period)}</span>` : ''}</p>
    ${m.description ? `<p>${esc(m.description)}</p>` : ''}
    ${link ? `<a class="btn ${m.highlight ? '' : 'ghost'} sm plan-btn" href="${esc(link)}"${ext ? ' target="_blank" rel="noopener"' : ''}>${esc(label)}</a>` : ''}</article>`;
  }).join('');
  // Arriving from The Burn or Transformation page (index.html?interest=…#enquire) picks that option,
  // and "Arrange a chat" (&chat=1) starts the message for them.
  const q = new URLSearchParams(location.search), asked = (q.get('interest') || '').slice(0, 60);
  // One free-class option: the "First class free" membership if there is one, otherwise a generic one.
  const names = SITE.memberships.map((m) => m.name), hasFree = names.some((x) => /free|trial|taster/i.test(x));
  const opts = ['Joining: not sure which option yet', ...names, '12-Week Transformation', ...(hasFree ? [] : ['A free trial or taster class']), 'Something else'];
  if (asked && !opts.includes(asked)) opts.splice(1, 0, asked);
  const cur = $('#e-interest').value || (asked && !drawPlans.done ? asked : '');
  $('#e-interest').innerHTML = [...new Set(opts)].map((o) => `<option>${esc(o)}</option>`).join('');
  if (cur) $('#e-interest').value = cur;
  if (asked && q.get('chat') && !drawPlans.done && !$('#e-message').value) $('#e-message').value = `I'd like to arrange a chat about ${asked}.`;
  drawPlans.done = true;
}

function drawProgramming() {
  const of = (k) => SITE.programming.filter((p) => p.kind === k);
  $('#pillars').innerHTML = of('pillar').map((p) => `<article><span class="num">${esc(p.label || '')}</span><h3>${esc(p.title)}</h3><p>${esc(p.body)}</p></article>`).join('');
  $('#rhythm').innerHTML = of('week').map((p) => `<li><b>${esc(p.label || '')}</b><div><h4>${esc(p.title)}</h4><p>${esc(p.body)}</p></div></li>`).join('');
  $('#principles').innerHTML = of('principle').map((p) => `<div><h4>${esc(p.title)}</h4><p>${esc(p.body)}</p></div>`).join('');
  $('#rhythm').closest('div').hidden = !of('week').length;
  $('#principles').closest('div').hidden = !of('principle').length;
  $('#programming').hidden = !SITE.programming.length && !SITE.settings.programming_intro;
}

function drawContact() {
  const s = SITE.settings, tel = (s.phone || '').replace(/[^\d+]/g, '');
  $('#contact').innerHTML = [
    s.contact_email ? ['Email', `<a href="mailto:${esc(s.contact_email)}">${esc(s.contact_email)}</a>`] : null,
    s.phone ? ['Phone', `<a href="tel:${esc(tel)}">${esc(s.phone)}</a>`] : null,
    s.location ? ['Find us', esc(s.location)] : null,
  ].filter(Boolean).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  $('#socials').innerHTML = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['teamup', 'TeamUp']]
    .filter(([k]) => safeUrl(s[k])).map(([k, l]) => `<a class="btn ghost sm" href="${esc(s[k])}" target="_blank" rel="noopener">${l}</a>`).join('');
}

// ---------- Instagram strip ----------
// The gym's latest posts and reels, rolling slowly sideways. It stops while someone hovers, focuses or
// touches it (so it can be swiped), and doesn't move at all for people who've asked for less motion.
// "Coached programmes": a card for each programme page, using the same wording, photo and facts as the
// page itself (including anything Quinny has changed in Admin → Programme pages).
async function drawProgrammes() {
  const box = $('#prog-cards'); if (!box) return;
  const slugs = Object.keys(PAGE_DEFAULTS);
  const saved = await Promise.all(slugs.map((s) => loadPage(s).catch(() => null)));
  box.innerHTML = slugs.map((slug, i) => {
    const p = pageContent(slug, saved[i]);
    const img = /^(img\/[\w.-]+|https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/[\w./-]+)$/i.test(p.img || '') ? p.img : '';
    const facts = (p.facts || []).filter((f) => f && (f.v || f.l)).slice(0, 3);
    const enquire = `index.html?interest=${encodeURIComponent(p.interest)}#enquire`;
    return `<article class="prog-card">${img ? `<img src="${esc(img)}" alt="${esc(p.alt || '')}" loading="lazy">` : ''}
      <div class="prog-in"><p class="eyebrow">${esc(p.eyebrow.replace(/\s*·\s*Kirkcaldy$/i, ''))}</p><h3>${esc(p.h1)}</h3>${p.h1b ? `<p class="prog-sub">${esc(p.h1b)}</p>` : ''}
        ${facts.length ? `<ul class="prog-facts">${facts.map((f) => `<li><b>${esc(f.v)}</b> ${esc(f.l)}</li>`).join('')}</ul>` : ''}
        <div class="prog-cta"><a class="btn sm" href="${slug}.html">Find out more</a><a class="btn sm ghost" href="${enquire}">Sign up to the next one</a></div></div></article>`;
  }).join('');
}

// "What members say": hidden until the gym publishes at least one testimonial in the admin.
function drawStories() {
  const list = SITE.testimonials || [], sec = $('#stories');
  if (!sec) return;
  sec.hidden = !list.length;
  $('#story-grid').innerHTML = list.map((t) => {
    const initials = esc(t.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join(''));
    return `<figure class="story">
      ${t.result ? `<p class="story-result">${esc(t.result)}</p>` : ''}
      <blockquote>${esc(t.quote)}</blockquote>
      <figcaption>${safeUrl(t.photo_url) ? `<img src="${esc(t.photo_url)}" alt="" loading="lazy">` : `<span class="story-av" aria-hidden="true">${initials}</span>`}
        <span><b>${esc(t.name)}</b>${t.label ? `<small>${esc(t.label)}</small>` : ''}</span></figcaption></figure>`;
  }).join('');
}

async function drawInstagram() {
  const { username, posts } = await loadInstagram();
  const sec = $('#insta');
  if (posts.length < 3) { sec.hidden = true; return; }
  const follow = $('#insta-follow'), link = safeUrl(SITE?.settings.instagram) || (username ? `https://www.instagram.com/${encodeURIComponent(username)}/` : '');
  follow.hidden = !link; if (link) { follow.href = link; follow.textContent = username ? `Follow @${username}` : 'Follow us'; }
  const tile = (p, copy) => `<li${copy ? ' aria-hidden="true"' : ''}><a href="${esc(p.link)}" target="_blank" rel="noopener"${copy ? ' tabindex="-1"' : ''}>
    <img src="${esc(p.image)}" alt="${esc(p.caption || 'Instagram post')}" loading="lazy" referrerpolicy="no-referrer" onerror="this.closest('li').remove()">
    ${p.type === 'video' ? '<span class="badge" aria-label="Reel">▶</span>' : p.type === 'album' ? '<span class="badge" aria-label="Several photos">❐</span>' : ''}</a></li>`;
  // Two copies side by side make the loop seamless; the second copy is hidden from screen readers.
  $('#insta-track').innerHTML = posts.map((p) => tile(p, false)).join('') + posts.map((p) => tile(p, true)).join('');
  $('#insta-track').style.setProperty('--secs', `${posts.length * 6}s`);
  sec.hidden = false;
}
const strip = $('#insta-strip');
['pointerdown', 'focusin'].forEach((ev) => strip.addEventListener(ev, () => { clearTimeout(strip.t); strip.classList.add('held'); }));
['pointerup', 'pointercancel', 'focusout'].forEach((ev) => strip.addEventListener(ev, () => { clearTimeout(strip.t); strip.t = setTimeout(() => strip.classList.remove('held'), 3000); }));

// ---------- Enquiry form ----------
$('#enq-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, err = $('#e-error'), ok = $('#e-ok'), btn = $('#e-submit');
  err.hidden = true;
  const d = Object.fromEntries(new FormData(f));
  if (d.company) { ok.textContent = 'Thanks. Your enquiry has been sent.'; ok.hidden = false; return; } // bots fill the hidden field
  const fail = (m, el) => { err.textContent = m; err.hidden = false; el?.focus(); };
  if (!d.name.trim()) return fail('Please add your name.', $('#e-name'));
  if (!/^\S+@\S+\.\S+$/.test(d.email.trim())) return fail('Please add an email address we can reply to.', $('#e-email'));
  btn.disabled = true; btn.textContent = 'Sending…';
  try {
    await sendEnquiry({ name: d.name.trim(), email: d.email.trim(), phone: d.phone.trim() || null, interest: d.interest || null, message: d.message.trim() || null, page: location.pathname.slice(0, 200) });
    f.reset();
    ok.innerHTML = `<strong>Thanks, ${esc(d.name.trim().split(' ')[0])}. Your enquiry has been sent.</strong> We will reply to ${esc(d.email.trim())} as soon as we can.`;
    ok.hidden = false;
  } catch {
    const mail = SITE?.settings.contact_email;
    err.innerHTML = `Sorry, that did not send. Please try again${mail ? `, or email us at <a href="mailto:${esc(mail)}">${esc(mail)}</a>` : ''}.`;
    err.hidden = false;
  } finally { btn.disabled = false; btn.textContent = 'Send enquiry'; }
});

// ---------- Menu ----------
const menuBtn = $('#menu-btn'), nav = $('#nav');
menuBtn.addEventListener('click', () => { const open = nav.classList.toggle('open'); menuBtn.setAttribute('aria-expanded', open); });
nav.addEventListener('click', (e) => { if (e.target.closest('a')) { nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); } });

// ---------- Start ----------
// Draw straight away from the last copy this browser saw, then refresh from the database.
// A first-time visitor waits for the live content, so they never see something an admin removed.
try { const c = JSON.parse(localStorage.getItem(CACHE)); if (c?.settings && Array.isArray(c.classes)) draw(c); } catch {}
loadSite().then((site) => {
  draw(site);
  if (site.source === 'live') { try { localStorage.setItem(CACHE, JSON.stringify(site)); } catch {} }
  drawInstagram();
});
loadLive();
drawProgrammes();
