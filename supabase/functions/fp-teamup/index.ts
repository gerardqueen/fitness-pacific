// Fitness Pacific: the link between the members app and TeamUp.
// Supabase Edge Function "fp-teamup" (Verify JWT off at the gateway: the function checks the signed-in
// person itself with auth.getUser, which also works with the new JWT signing keys).
//
// Until the gym adds its TeamUp token this answers { linked: false } and the app shows the
// website timetable with preview bookings. To switch it on, a TeamUp Owner or Admin creates a
// machine-to-machine token (TeamUp → Settings → Integrations → API Integration → Get started →
// Create API integration, then its M2M token) and saves it as the secret FP_TEAMUP_TOKEN
// (Supabase → Edge Functions → Secrets). Never put it in the repo.
//   FP_TEAMUP_TOKEN     the M2M token (opaque, no dots; acts as the business with admin rights)
//   FP_TEAMUP_PROVIDER  optional TeamUp business id (88113), sent as TeamUp-Provider-ID
//   FP_TEAMUP_BASE_URL  optional, defaults to https://goteamup.com
//
// Actions (JSON body { action, ... }):
//   status     → { linked }
//   sync       → finds the member in TeamUp by their confirmed email and stores their membership
//                (shown to coaches when approving; accounts are only ever switched on by a coach or admin)
//   public_timetable → { from, to } no sign-in: the website's schedule (class details only)
//   timetable  → { from, to } live classes with spaces, and whether this member is booked
//   book       → { event_id } registers them for that TeamUp class, or with no membership returns
//                { pay: true, url } so they buy a drop-in on TeamUp's page for that class
//   cancel     → { event_id } unregisters them
//   waitlist / leave_waitlist → { event_id } joins or leaves a full class's waitlist as the member (their
//                own TeamUp sign-in); not connected → { connect: true, url }
//   connect_status / connect_start / disconnect → the member's own TeamUp sign-in ("Connect TeamUp");
//                GET ?code&state is TeamUp sending them back after signing in
//   roster     → coaches: { event_id } who is booked into a class, with any account photo here
//   mark       → coaches: { attendance_id, present } marks attendance in TeamUp (best effort; the
//                register is also saved in fp_attendance either way)
//   search     → admins: { q } TeamUp customers matching a name or email
//   link       → admins: { user_id, customer_id } links a member to that TeamUp customer by hand
//   unlink     → admins: { user_id } removes the link
//   inspect    → admins only: raw samples of what TeamUp returns, to check the field mapping
//
// Checked against live TeamUp (18 Dec 2026): events filter with start_gte/start_lte (local time) and
// expand=instructors; customers search with query= (email= is ignored); attendances and
// customer_memberships filter with event= / customer= (both together work too). Attendances list
// oldest first. POST /events/:id/register takes { customer, customer_membership } (checked with ids that
// do not exist: TeamUp names both fields; without customer_membership it says "Purchase is required"); a member with no live membership is sent to the class's
// TeamUp page to pay for a drop-in. Waitlists: TeamUp refuses join_waitlist / leave_waitlist from a
// staff token ("As a staff member/manager… not allowed") and does not list waitlist places in
// attendances, only events' waiting_count; so members join a waitlist on TeamUp's page for the class. Fields are still read tolerantly; "inspect" shows raw samples.
// Failures come back as readable messages, and nothing is shown as booked unless TeamUp says so.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const TOKEN = (Deno.env.get('FP_TEAMUP_TOKEN') ?? '').trim().replace(/^(Token|Bearer)\s+/i, '');
const PROVIDER = Deno.env.get('FP_TEAMUP_PROVIDER') ?? '';
const BASE = (Deno.env.get('FP_TEAMUP_BASE_URL') ?? 'https://goteamup.com').replace(/\/+$/, '');

// "Connect TeamUp": members sign in on TeamUp's own page (OAuth 2 with PKCE) so the site can act as them
// where TeamUp allows only the customer (waitlists). Needs a TeamUp API application (TeamUp → Settings →
// Integrations) with this function's address as its redirect URL, and two secrets:
//   FP_TEAMUP_CLIENT_ID      the application's Client ID
//   FP_TEAMUP_CLIENT_SECRET  its Client Secret (kept here on the server only)
// Redirect URL to give TeamUp: https://<project>.supabase.co/functions/v1/fp-teamup
const CLIENT_ID = (Deno.env.get('FP_TEAMUP_CLIENT_ID') ?? '').trim();
const CLIENT_SECRET = (Deno.env.get('FP_TEAMUP_CLIENT_SECRET') ?? '').trim();
const REDIRECT = `${(Deno.env.get('SUPABASE_URL') ?? '').replace(/\/+$/, '')}/functions/v1/fp-teamup`;
const APP_URL = Deno.env.get('FP_APP_URL') ?? 'https://fitnesspacific.co.uk/app.html';
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const randomToken = (n: number) => b64url(crypto.getRandomValues(new Uint8Array(n)));
const pkceChallenge = async (verifier: string) => b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
const jwtClaims = (t: string): any => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch { return {}; } };
const expiryOf = (t: string, expiresIn?: number) => new Date((jwtClaims(t).exp ? jwtClaims(t).exp * 1000 : Date.now() + (expiresIn ?? 7200) * 1000)).toISOString();
async function oauthPost(path: string, body: Record<string, string>, form: boolean) {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' },
    body: form ? new URLSearchParams(body).toString() : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.access_token) { const err: any = new Error(`TeamUp sign-in said ${res.status}`); err.status = res.status; throw err; }
  return data;
}
const redirectTo = (result: string) => new Response(null, { status: 302, headers: { Location: `${APP_URL}?teamup=${result}`, 'Cache-Control': 'no-store' } });

// TeamUp's docs have shown both "Bearer" and "Token" for M2M tokens: use Bearer, and if TeamUp refuses
// it, try Token once and remember whichever worked.
let SCHEME = 'Bearer';
// init.as: a member's own TeamUp access token (from "Connect TeamUp"); the call is then made as that
// customer, which TeamUp needs for waitlists. Without it the call uses the gym's business token.
async function tu(path: string, init: { method?: string; body?: unknown; as?: string } = {}, retried = false): Promise<any> {
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 9000);
  try {
    const res = await fetch(`${BASE}${path}`, {
      method: init.method ?? 'GET', signal: ctl.signal,
      headers: {
        Accept: 'application/json', 'Content-Type': 'application/json',
        ...(init.as
          ? { Authorization: `Bearer ${init.as}`, 'TeamUp-Request-Mode': 'customer', 'TeamUp-Provider-ID': PROVIDER || '88113' }
          : { Authorization: `${SCHEME} ${TOKEN}`, 'TeamUp-Request-Mode': 'provider', ...(PROVIDER ? { 'TeamUp-Provider-ID': PROVIDER } : {}) }),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
    const text = await res.text(); let data: any = null; try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
    if (res.status === 401 && !retried && !init.as) { const was = SCHEME; SCHEME = SCHEME === 'Bearer' ? 'Token' : 'Bearer'; try { return await tu(path, init, true); } catch (e) { SCHEME = was; throw e; } }
    if (!res.ok) {
      // TeamUp errors look like { type, code, message, field_errors: { customer: ['…'] } }; message is often empty.
      const fe = data?.field_errors && typeof data.field_errors === 'object' ? Object.values(data.field_errors).flat().join(' ') : '';
      const why = first(data?.detail, data?.message, Array.isArray(data?.non_field_errors) ? data.non_field_errors.join(' ') : '', fe, typeof data?.error === 'string' ? data.error : '') ?? '';
      const err: any = new Error(`TeamUp said ${res.status}${why ? `: ${why}` : ''}`); err.status = res.status; err.why = String(why); throw err;
    }
    return data;
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new Error('TeamUp did not respond in time.');
    throw e;
  } finally { clearTimeout(timer); }
}
const results = (d: any): any[] => (Array.isArray(d) ? d : d?.results ?? d?.data ?? []);
// TeamUp's public pages.
const SHOP = 'https://goteamup.com/p/88113-fitness-pacific/';
// A class on TeamUp's schedule, opened on its booking window ("View registration options"), where a
// member without a membership can pay £8 for a Single Session with the card TeamUp holds.
const classUrl = (e: any) => { const s = startOf(e); return e?.id && s ? `${SHOP}c/schedule?date=${londonDay(s)}&e=${encodeURIComponent(String(e.id))}` : ''; };
// A member's attendances come oldest first (regulars have thousands), and filters on the class date are
// ignored, so read the newest two pages: that covers anything booked for the coming fortnight.
async function recentAttendances(cid: string) {
  const c = encodeURIComponent(cid), head = await tu(`/api/v2/attendances?customer=${c}&page_size=1`);
  const last = Math.max(1, Math.ceil(Number(head?.count ?? 0) / 100));
  const want = last > 1 ? [last - 1, last] : [1];
  const got = await Promise.all(want.map((p) => tu(`/api/v2/attendances?customer=${c}&page_size=100&page=${p}`).then(results)));
  return got.flat();
}
// Follow "next" links for a few pages. TeamUp may return absolute URLs; keep the path only.
async function pages(path: string, max = 5) {
  const out: any[] = []; let url: string | null = path;
  for (let i = 0; i < max && url; i++) {
    const d = await tu(url); out.push(...results(d));
    url = typeof d?.next === 'string' && d.next ? d.next.replace(/^https?:\/\/[^/]+/, '') : null;
  }
  return out;
}

// Field pickers: TeamUp's reference does not list response fields, so accept the likely names.
const first = (...v: any[]) => v.find((x) => x !== undefined && x !== null && x !== '');
const idOf = (v: any) => (v && typeof v === 'object' ? v.id : v);
const num = (v: any) => (v === undefined || v === null || v === '' || isNaN(Number(v)) ? null : Number(v));
const norm = (e: unknown) => String(e ?? '').trim().toLowerCase();
const startOf = (e: any) => first(e.starts_at, e.start_time, e.start, e.starts, e.start_datetime, e.start_date_time);
const nameOf = (e: any) => String(first(e.name, e.title, e.offering_type?.name, e.offering?.name, e.offering_type_name, 'Class'));
const personName = (p: any) => (typeof p === 'object' && p ? String(first(p.name, p.full_name, p.display_name, [p.first_name, p.last_name].filter(Boolean).join(' ')) ?? '') : '');
const coachOf = (e: any) => {
  const list = first(e.instructors, e.staff, e.instructor ? [e.instructor] : null);
  const names = (Array.isArray(list) ? list : []).map(personName).filter(Boolean);
  return names.length ? names.join(', ') : String(first(e.instructor_names, e.instructor_name, '') ?? '');
};
const capOf = (e: any) => num(first(e.max_occupancy, e.capacity, e.max_attendees, e.max_capacity, e.spots, e.max_registrations));
// TeamUp: attending_count is how many are booked; occupancy is the class size (same as max_occupancy).
const bookedOf = (e: any) => num(first(e.attending_count, e.attendance_count, e.registered_count, e.num_registered, e.attendees_count, e.registrations_count, e.registration_count));
const cancelledOf = (e: any) => !!(e.is_cancelled || e.cancelled || e.is_canceled || /cancel/i.test(String(e.status ?? '')));
// The clock time and date of an ISO timestamp in the gym's time zone.
const londonTime = (ts: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ts));
const londonDay = (ts: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date(ts));
const isDay = (s: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(s ?? ''));
// A booking that still holds a place. TeamUp marks a cancelled one "not_registered" (checked 18 Dec 2026).
const isBooked = (st: unknown) => { const s = String(st ?? ''); return !!s && !/^not_|unregist|cancel|no.?show|removed|declin|refund|wait/i.test(s); };
const isRef = (s: unknown) => /^[A-Za-z0-9_-]{1,40}$/.test(String(s ?? ''));

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  // TeamUp sends the member back here after they sign in on TeamUp's page ("Connect TeamUp").
  if (req.method === 'GET') {
    const q = new URL(req.url).searchParams, code = q.get('code') ?? '', state = q.get('state') ?? '';
    if (!code || !state || q.get('error')) return redirectTo(q.get('error') === 'access_denied' ? 'cancelled' : 'failed');
    const sdb = createClient(Deno.env.get('SUPABASE_URL')!, (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY'))!);
    try {
      // One use only, and only for 15 minutes.
      const { data: st } = await sdb.from('fp_teamup_oauth').delete().eq('state', state).select('user_id, verifier, created_at').maybeSingle();
      if (!st || Date.now() - new Date(st.created_at).getTime() > 15 * 60e3) return redirectTo('expired');
      const tok = await oauthPost('/api/v2/auth/oauth/token', {
        grant_type: 'authorization_code', client_id: CLIENT_ID, ...(CLIENT_SECRET ? { client_secret: CLIENT_SECRET } : {}),
        code, redirect_uri: REDIRECT, code_verifier: st.verifier,
      }, true);
      // Which TeamUp customer signed in: as a customer, the customers list holds their own record (and family).
      const claims = jwtClaims(tok.access_token);
      let cust: any = null;
      try {
        const mine = results(await tu('/api/v2/customers?page_size=10', { as: tok.access_token }));
        cust = mine.find((c: any) => norm(c.email) && norm(c.email) === norm(claims.email)) ?? mine[0] ?? null;
      } catch { /* keep the connection; the customer id is looked up again when needed */ }
      const customerId = cust?.id != null ? String(cust.id) : null;
      await sdb.from('fp_teamup_links').upsert({
        user_id: st.user_id, customer_id: customerId, teamup_email: String(cust?.email ?? claims.email ?? '') || null,
        access_token: tok.access_token, access_expires_at: expiryOf(tok.access_token, tok.expires_in),
        refresh_token: tok.refresh_token, connected_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      });
      // Their own sign-in says who they are in TeamUp: link the account to it unless someone else has it.
      if (customerId) {
        const { data: taken } = await sdb.from('fp_profiles').select('user_id').eq('teamup_id', customerId).neq('user_id', st.user_id).maybeSingle();
        if (!taken) await sdb.from('fp_profiles').update({ teamup_id: customerId }).eq('user_id', st.user_id);
      }
      await sdb.from('fp_teamup_oauth').delete().lt('created_at', new Date(Date.now() - 15 * 60e3).toISOString());
      return redirectTo('connected');
    } catch { return redirectTo('failed'); }
  }
  let body: any = {}; try { body = await req.json(); } catch { /* empty body */ }
  const action = String(body.action ?? 'status');
  if (action === 'status') return json({ linked: !!TOKEN });

  // The public website's schedule: this week's classes straight from TeamUp. No sign-in needed, so it
  // carries class details only (name, time, coach, spaces), never who is booked.
  if (action === 'public_timetable') {
    if (!TOKEN) return json({ ok: false, error: 'TeamUp is not linked yet.' });
    const from = String(body.from ?? ''), to = String(body.to ?? '');
    if (!isDay(from) || !isDay(to) || to < from || (Date.parse(to) - Date.parse(from)) / 864e5 > 14) return json({ ok: false, error: 'Missing dates.' });
    try {
      const raw = await pages(`/api/v2/events?start_gte=${from}T00:00&start_lte=${to}T23:59&sort=start&status=active&expand=instructors&page_size=100`, 3);
      const events = raw.filter((e) => { const s = startOf(e); if (!s || cancelledOf(e) || e.is_appointment) return false; const d = londonDay(s); return d >= from && d <= to; })
        .map((e) => { const s = startOf(e), cap = capOf(e), bk = bookedOf(e);
          return { day: londonDay(s), time: londonTime(s), end: e.ends_at ? londonTime(e.ends_at) : null, name: nameOf(e), coach: coachOf(e), capacity: cap, spaces: cap != null && bk != null ? Math.max(0, cap - bk) : null, waiting: num(e.waiting_count), url: classUrl(e) }; })
        .sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));
      return new Response(JSON.stringify({ ok: true, events }), { headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' } });
    } catch (e) { return json({ ok: false, error: (e as Error).message }); }
  }

  const db = createClient(Deno.env.get('SUPABASE_URL')!, (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY'))!);
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: { user } } = await db.auth.getUser(jwt);
  if (!user?.email || !user.email_confirmed_at) return json({ ok: false, error: 'Please sign in first.' }, 401);
  if (!TOKEN) return json({ linked: false, ok: false, error: 'TeamUp is not linked yet.' });

  try {
    const { data: profile } = await db.from('fp_profiles').select('*').eq('user_id', user.id).maybeSingle();
    if (!profile) return json({ ok: false, error: 'Open the app once so your profile is created.' });
    const { data: adminRow } = await db.from('fp_admins').select('user_id').eq('user_id', user.id).maybeSingle();
    const isAdmin = !!adminRow, active = isAdmin || profile.status === 'active';

    // Find this person in TeamUp by the email they proved they own. A shared family email
    // matches more than one customer; those are linked by hand, never guessed.
    const findCustomer = async (): Promise<string | null> => {
      if (profile.teamup_id) return String(profile.teamup_id);
      const found = results(await tu(`/api/v2/customers?query=${encodeURIComponent(user.email!)}&page_size=25`)).filter((c: any) => norm(c.email) === norm(user.email));
      if (found.length !== 1) return null;
      await db.from('fp_profiles').update({ teamup_id: String(found[0].id) }).eq('user_id', user.id);
      return String(found[0].id);
    };
    const memberships = async (cid: string) => {
      try { return results(await tu(`/api/v2/customer_memberships?customer=${encodeURIComponent(cid)}`)).filter((m: any) => m.customer == null || String(idOf(m.customer)) === cid); }
      catch { return results(await tu(`/api/v2/customers/${encodeURIComponent(cid)}/memberships`)); }
    };

    // The membership to show for a TeamUp customer: their live one, or failing that their latest.
    const isLive = (m: any) => (m.is_active === true || m.active === true || /^(active|current|ongoing)$/i.test(String(m.status ?? ''))) && !m.active_hold;
    const planFor = async (cid: string) => {
      const ms = await memberships(cid);
      const live = ms.filter(isLive), plan = live[0] ?? ms[0];
      const planName = plan ? String(first(plan.membership?.name, plan.membership_name, plan.name, plan.title, 'Membership')) : null;
      return { has: live.length > 0, planName, status: live.length ? 'active' : ms.length ? (norm(plan?.status) || 'not active') : 'no membership' };
    };

    // Admins: link a member to their TeamUp customer by hand, for a different or shared email.
    if (action === 'search' || action === 'link' || action === 'unlink') {
      if (!isAdmin) return json({ ok: false, error: 'Admins only.' }, 403);
      if (action === 'search') {
        const q = String(body.q ?? '').trim().slice(0, 80);
        if (q.length < 2) return json({ ok: true, customers: [] });
        const found = results(await tu(`/api/v2/customers?query=${encodeURIComponent(q)}&page_size=15`));
        return json({ ok: true, customers: found.map((c: any) => ({ id: String(c.id), name: personName(c) || 'Customer', email: String(c.email ?? '') })) });
      }
      const uid = String(body.user_id ?? '');
      if (!/^[0-9a-f-]{36}$/i.test(uid)) return json({ ok: false, error: 'Missing member.' });
      if (action === 'unlink') {
        const { error } = await db.from('fp_profiles').update({ teamup_id: null, teamup_plan: null, teamup_status: 'not matched', teamup_checked_at: new Date().toISOString() }).eq('user_id', uid);
        return json(error ? { ok: false, error: error.message } : { ok: true });
      }
      const cid = String(body.customer_id ?? '');
      if (!isRef(cid)) return json({ ok: false, error: 'Missing TeamUp customer.' });
      const { data: taken } = await db.from('fp_profiles').select('user_id, name, email').eq('teamup_id', cid).neq('user_id', uid).maybeSingle();
      if (taken) return json({ ok: false, error: `That TeamUp customer is already linked to ${taken.name || taken.email}. Unlink them first.` });
      const cust = await tu(`/api/v2/customers/${encodeURIComponent(cid)}`); // checks it exists
      const p = await planFor(cid);
      const { error } = await db.from('fp_profiles').update({ teamup_id: cid, teamup_plan: p.planName, teamup_status: p.status, teamup_checked_at: new Date().toISOString() }).eq('user_id', uid);
      if (error) return json({ ok: false, error: error.message });
      return json({ ok: true, name: personName(cust), plan: p.planName, active: p.has });
    }

    // ---- "Connect TeamUp": the member's own TeamUp sign-in ----
    // A fresh access token for this member, renewing it when it is within two minutes of expiring.
    // TeamUp replaces the refresh token on every renewal, so only one renewal may win: the update only
    // lands if the refresh token is still the one we read, otherwise the winner's token is used.
    const memberToken = async (uid: string): Promise<{ token: string; customerId: string | null } | null> => {
      const { data: link } = await db.from('fp_teamup_links').select('*').eq('user_id', uid).maybeSingle();
      if (!link) return null;
      if (link.access_token && new Date(link.access_expires_at).getTime() - Date.now() > 120e3) return { token: link.access_token, customerId: link.customer_id };
      try {
        const t = await oauthPost('/api/v2/auth/refresh_access_token', { refresh_token: link.refresh_token }, false);
        const { data: won } = await db.from('fp_teamup_links').update({
          access_token: t.access_token, access_expires_at: expiryOf(t.access_token, t.expires_in),
          refresh_token: t.refresh_token ?? link.refresh_token, updated_at: new Date().toISOString(),
        }).eq('user_id', uid).eq('refresh_token', link.refresh_token).select('access_token').maybeSingle();
        if (won) return { token: t.access_token, customerId: link.customer_id };
        const { data: again } = await db.from('fp_teamup_links').select('access_token, customer_id').eq('user_id', uid).maybeSingle();
        return again?.access_token ? { token: again.access_token, customerId: again.customer_id } : null;
      } catch (e) {
        // TeamUp no longer accepts it (signed out, password changed, access removed): they connect again.
        if ((e as any).status === 400 || (e as any).status === 401) await db.from('fp_teamup_links').delete().eq('user_id', uid).eq('refresh_token', link.refresh_token);
        return null;
      }
    };
    if (action === 'connect_status') {
      const { data: link } = await db.from('fp_teamup_links').select('teamup_email, connected_at').eq('user_id', user.id).maybeSingle();
      return json({ ok: true, configured: !!CLIENT_ID, connected: !!link, email: link?.teamup_email ?? null, since: link?.connected_at ?? null });
    }
    if (action === 'connect_start') {
      if (!CLIENT_ID) return json({ ok: false, error: 'Connecting TeamUp accounts is not switched on yet.' });
      const state = randomToken(32), verifier = randomToken(64);
      const { error } = await db.from('fp_teamup_oauth').insert({ state, user_id: user.id, verifier });
      if (error) return json({ ok: false, error: 'Could not start the TeamUp sign-in. Try again.' });
      const u = new URL(`${BASE}/api/v2/auth/oauth/authorize`);
      for (const [k, v] of Object.entries({ client_id: CLIENT_ID, redirect_uri: REDIRECT, response_type: 'code', scope: 'read_write', state, code_challenge: await pkceChallenge(verifier), code_challenge_method: 'S256', login_hint: user.email! })) u.searchParams.set(k, v);
      return json({ ok: true, url: u.toString() });
    }
    if (action === 'disconnect') {
      await db.from('fp_teamup_links').delete().eq('user_id', user.id);
      await db.from('fp_teamup_waitlist').delete().eq('user_id', user.id);
      return json({ ok: true });
    }

    if (action === 'sync') {
      const cid = await findCustomer();
      if (!cid) {
        await db.from('fp_profiles').update({ teamup_status: 'not matched', teamup_checked_at: new Date().toISOString() }).eq('user_id', user.id);
        return json({ linked: true, ok: true, active, message: 'We could not match this email to one TeamUp customer. Use the same email as your TeamUp account, or ask the gym to link you.' });
      }
      const { has, planName, status } = await planFor(cid);
      await db.from('fp_profiles').update({
        teamup_plan: planName, teamup_status: status,
        teamup_checked_at: new Date().toISOString(), // switching an account on is always done by a coach or admin, never automatically
      }).eq('user_id', user.id);
      return json({ linked: true, ok: true, active, message: has ? `Membership found: ${planName}.` : 'No active TeamUp membership was found for this email.' });
    }

    if (!active) return json({ ok: false, error: 'Your account is not switched on yet.' });

    if (action === 'timetable') {
      const from = String(body.from ?? ''), to = String(body.to ?? '');
      if (!isDay(from) || !isDay(to) || to < from) return json({ ok: false, error: 'Missing dates.' });
      if ((Date.parse(to) - Date.parse(from)) / 864e5 > 14) return json({ ok: false, error: 'Ask for two weeks at most.' });
      const q = `start_gte=${from}T00:00&start_lte=${to}T23:59&sort=start&status=active&expand=instructors&page_size=100`;
      const raw = await pages(`/api/v2/events?${q}`);
      const events = raw.filter((e) => { const s = startOf(e); if (!s || cancelledOf(e)) return false; const d = londonDay(s); return d >= from && d <= to; });
      const cid = await findCustomer();
      const mine = new Set<string>(), waiting = new Set<string>();
      if (cid) {
        const att = await recentAttendances(cid).catch(() => []);
        for (const a of att) {
          if (a.customer != null && String(idOf(a.customer)) !== cid) continue;
          const ev = String(idOf(first(a.event, a.event_id)) ?? ''), st = String(a.status ?? '');
          if (/wait/i.test(st)) waiting.add(ev);
          else if (isBooked(st)) mine.add(ev);
        }
      }
      // Waitlists joined through the site (TeamUp's business API does not list them). A row goes once
      // the class has passed, or when nobody is waiting any more (they got a place or left on TeamUp).
      const { data: wl } = await db.from('fp_teamup_waitlist').select('event_id, event_day').eq('user_id', user.id);
      const byId = new Map(events.map((e) => [String(e.id), e]));
      const today = londonDay(new Date().toISOString());
      for (const w of wl ?? []) {
        const e = byId.get(String(w.event_id));
        const stale = (w.event_day && w.event_day < today) || (e && (mine.has(String(e.id)) || num(e.waiting_count) === 0));
        if (stale) await db.from('fp_teamup_waitlist').delete().eq('user_id', user.id).eq('event_id', w.event_id);
        else if (e) waiting.add(String(e.id));
      }
      return json({
        linked: true, ok: true, matched: !!cid,
        events: events.map((e) => {
          const s = startOf(e), id = String(e.id);
          return { id, day: londonDay(s), time: londonTime(s), name: nameOf(e), coach: coachOf(e), capacity: capOf(e), booked: bookedOf(e), waiting: num(e.waiting_count), mine: mine.has(id), waitlisted: waiting.has(id), url: classUrl(e) };
        }).sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time)),
      });
    }

    if (action === 'book' || action === 'cancel') {
      const ev = String(body.event_id ?? '');
      if (!isRef(ev)) return json({ ok: false, error: 'Missing class.' });
      const cid = await findCustomer();
      if (!cid) return json({ ok: false, error: 'Your account is not matched to TeamUp yet. Check your membership on the Account tab first.' });
      const customer = /^\d+$/.test(cid) ? Number(cid) : cid;
      if (action === 'cancel') {
        await tu(`/api/v2/events/${ev}/unregister`, { method: 'POST', body: { customer } });
        return json({ ok: true, booked: false });
      }
      // No live membership: send them to TeamUp's own page for this class, where they buy a drop-in
      // with the card TeamUp already holds, the same as booking in the TeamUp app.
      const payInstead = async (why: string) => {
        let url = SHOP; try { url = classUrl(await tu(`/api/v2/events/${ev}`)) || SHOP; } catch { /* use the shop */ }
        return json({ ok: false, pay: true, url, error: why });
      };
      // TeamUp only books against a membership it is told about: without customer_membership it answers
      // "Purchase is required", even for someone on Unlimited. Try each of their live memberships in turn.
      const live = (await memberships(cid).catch(() => [])).filter(isLive);
      if (!live.length) return payInstead('You have no live membership in TeamUp, so this class is a drop-in.');
      let refused = '';
      for (const m of live) {
        try {
          const r = await tu(`/api/v2/events/${ev}/register`, { method: 'POST', body: { customer, customer_membership: Number(m.id) || m.id } });
          return json({ ok: true, booked: true, waitlist: /wait/i.test(String(r?.status ?? '')) });
        } catch (e) {
          const st = (e as any).status;
          // 400 / 402 / 403: TeamUp refused with this membership (does not cover the class, no classes left…).
          if (st !== 400 && st !== 402 && st !== 403) throw e;
          refused = String((e as any).why || '');
        }
      }
      return payInstead(/purchase/i.test(refused) || !refused ? 'Your membership does not cover this class, so it is a drop-in.' : refused);
    }

    // Waitlists. TeamUp lets only the customer join or leave one (a business token gets "As a staff
    // member/manager… not allowed"), so this uses the member's own TeamUp sign-in. Not connected: the app
    // offers "Connect TeamUp", or joining on TeamUp's page for the class. Never registers them instead,
    // so a full class is never over-filled.
    if (action === 'waitlist' || action === 'leave_waitlist') {
      const ev = String(body.event_id ?? ''), join = action === 'waitlist';
      if (!isRef(ev)) return json({ ok: false, error: 'Missing class.' });
      let event: any = null; try { event = await tu(`/api/v2/events/${ev}`); } catch { /* still try */ }
      const url = classUrl(event) || `${SHOP}c/schedule`;
      const me = await memberToken(user.id);
      if (!me) return json({ ok: false, connect: true, configured: !!CLIENT_ID, url });
      try {
        await tu(`/api/v2/events/${ev}/${join ? 'join_waitlist' : 'leave_waitlist'}`, { method: 'POST', body: me.customerId ? { customer: /^\d+$/.test(me.customerId) ? Number(me.customerId) : me.customerId } : {}, as: me.token });
      } catch (e) {
        const st = (e as any).status, why = String((e as any).why || '');
        if (st === 401) { await db.from('fp_teamup_links').delete().eq('user_id', user.id); return json({ ok: false, connect: true, configured: !!CLIENT_ID, url, error: 'Your TeamUp connection has expired. Connect again.' }); }
        if (!join && /not.*(on|in).*wait|no.*wait/i.test(why)) { await db.from('fp_teamup_waitlist').delete().eq('user_id', user.id).eq('event_id', ev); return json({ ok: true, waitlist: false }); }
        if (st && st >= 400 && st < 500) return json({ ok: false, external: true, url, error: why || 'TeamUp did not accept that.' });
        throw e;
      }
      if (join) await db.from('fp_teamup_waitlist').upsert({ user_id: user.id, event_id: ev, event_day: startOf(event ?? {}) ? londonDay(startOf(event)) : null });
      else await db.from('fp_teamup_waitlist').delete().eq('user_id', user.id).eq('event_id', ev);
      return json({ ok: true, waitlist: join });
    }

    const isCoach = isAdmin || (profile.role === 'coach' && profile.status === 'active');
    if (action === 'roster') {
      if (!isCoach) return json({ ok: false, error: 'Coaches only.' }, 403);
      const ev = String(body.event_id ?? '');
      if (!isRef(ev)) return json({ ok: false, error: 'Missing class.' });
      const att = (await pages(`/api/v2/attendances?event=${encodeURIComponent(ev)}&page_size=100`, 3))
        .filter((a: any) => (a.event == null && a.event_id == null) || String(idOf(first(a.event, a.event_id))) === ev)
        .filter((a: any) => isBooked(a.status) || /wait/i.test(String(a.status ?? '')) || /no.?show/i.test(String(a.status ?? '')));
      // Names may come inline or only as a customer id; look up the ones that are missing.
      const people = await Promise.all(att.map(async (a: any) => {
        const cust = a.customer, cid = String(idOf(first(cust, a.customer_id)) ?? '');
        let name = personName(cust), email = typeof cust === 'object' && cust ? String(cust.email ?? '') : '';
        if (!name && cid) { try { const c = await tu(`/api/v2/customers/${encodeURIComponent(cid)}`); name = personName(c); email = String(c?.email ?? ''); } catch { /* keep going */ } }
        const st = String(a.status ?? '');
        return { attendance_id: String(a.id ?? ''), customer_id: cid, name: name || 'Member', email, waitlist: /wait/i.test(st),
          status: /attend|present|check/i.test(st) ? 'present' : /no.?show|absent/i.test(st) ? 'absent' : null };
      }));
      const ids = people.map((p) => p.customer_id).filter(Boolean);
      const { data: here } = ids.length ? await db.from('fp_profiles').select('user_id, teamup_id, name, avatar_url').in('teamup_id', ids) : { data: [] };
      const byTu = new Map((here ?? []).map((r: any) => [String(r.teamup_id), r]));
      return json({ ok: true, people: people.map((p) => { const h: any = byTu.get(p.customer_id); return { ...p, user_id: h?.user_id ?? null, avatar_url: h?.avatar_url ?? null, name: h?.name || p.name }; })
        .sort((a, b) => Number(a.waitlist) - Number(b.waitlist) || a.name.localeCompare(b.name)) });
    }
    if (action === 'mark') {
      if (!isCoach) return json({ ok: false, error: 'Coaches only.' }, 403);
      const id = String(body.attendance_id ?? '');
      if (!isRef(id)) return json({ ok: false, error: 'Missing booking.' });
      await tu(`/api/v2/attendances/${id}`, { method: 'PATCH', body: { status: body.present ? 'attended' : 'noshow' } });
      return json({ ok: true });
    }

    if (action === 'inspect') {
      if (!isAdmin) return json({ ok: false, error: 'Admins only.' }, 403);
      const cut = (v: unknown) => JSON.stringify(v ?? null).slice(0, 2500);
      const today = new Date().toISOString().slice(0, 10);
      const out: Record<string, string> = {};
      const tryIt = async (k: string, f: () => Promise<unknown>) => { try { out[k] = cut(await f()); } catch (e) { out[k] = 'ERROR ' + (e as Error).message; } };
      let cid: string | null = null;
      await tryIt('customer', async () => { cid = await findCustomer(); return cid; });
      await tryIt('event', async () => results(await tu(`/api/v2/events?start_gte=${today}T00:00&sort=start&status=active&expand=instructors&page_size=2`))[0]);
      if (cid) {
        await tryIt('attendance', async () => results(await tu(`/api/v2/attendances?customer=${cid}&page_size=2`))[0]);
        await tryIt('membership', async () => (await memberships(cid!))[0]);
      }
      await tryIt('event_attendance', async () => { const e = results(await tu(`/api/v2/events?start_gte=${today}T00:00&sort=start&status=active&page_size=1`))[0]; return e ? results(await tu(`/api/v2/attendances?event=${e.id}&page_size=2`))[0] : null; });
      return json({ ok: true, inspect: out });
    }
    return json({ ok: false, error: 'Unknown action.' }, 400);
  } catch (e) {
    return json({ linked: true, ok: false, error: (e as Error).message || 'TeamUp did not respond.' });
  }
});
