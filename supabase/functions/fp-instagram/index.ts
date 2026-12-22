// Fitness Pacific: the gym's latest Instagram posts and reels for the homepage.
// Supabase Edge Function "fp-instagram" (Verify JWT off at the gateway, like the others: the website
// sends the publishable key, and the admin actions check the signed-in person here).
//
// Uses the Instagram API with Instagram Login (graph.instagram.com). The gym's Instagram must be a
// professional (Business or Creator) account. An admin pastes an access token on admin.html →
// Site details → Instagram feed; it is kept in public.fp_instagram (supabase/013_instagram.sql), which
// the browser can't read. Tokens from the Meta app dashboard last 60 days; this function renews the
// token about once a week whenever the site is visited, so it never runs out while the site is in use.
//
// Actions (JSON body { action, ... }):
//   feed        → public: { username, posts: [{ id, type, image, link, caption, at }] }, at most
//                 12 posts, refreshed from Instagram when the saved copy is over 30 minutes old
//   status      → admins: { connected, username, fetched_at, error, count }
//   connect     → admins: { token } checks the token with Instagram, saves it and loads the posts
//   disconnect  → admins: forgets the token and the posts (the strip disappears from the site)
import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200, cache = false) => new Response(JSON.stringify(body), {
  status, headers: { ...CORS, 'Content-Type': 'application/json', ...(cache ? { 'Cache-Control': 'public, max-age=300' } : {}) },
});

const IG = 'https://graph.instagram.com';
const FB = 'https://graph.facebook.com';
// New Meta apps only offer "Unified login", whose dashboard tokens are Facebook-style (they start "EAA")
// and are read through graph.facebook.com against the gym's Instagram account id. Those are saved as
// "<token>|<instagram id>" so the feed knows where to look. Instagram-login tokens ("IG…") work as before.
const GYM_IG_ID = '17841401511274107'; // @fitnesspacific, as shown in the Meta dashboard
const split = (saved: string) => { const [token, igId] = saved.split('|'); return { token, igId: igId || '' }; };
const isFb = (token: string) => token.startsWith('EAA');
const FRESH_MS = 30 * 60e3;           // re-read the posts at most every 30 minutes
const RENEW_MS = 7 * 864e5;           // renew the token about once a week (it lasts 60 days)
const DAY_MS = 864e5;                 // Instagram only renews tokens at least a day old

async function ig(path: string, token: string, host = IG) {
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 9000);
  try {
    const sep = path.includes('?') ? '&' : '?';
    const res = await fetch(`${host}${path}${sep}access_token=${encodeURIComponent(token)}`, { signal: ctl.signal });
    const data = await res.json().catch(() => null);
    if (!res.ok || data?.error) {
      const msg = data?.error?.message ?? `HTTP ${res.status}`;
      const err = new Error(`Instagram said: ${msg}`); (err as any).expired = data?.error?.code === 190; throw err;
    }
    return data;
  } finally { clearTimeout(timer); }
}

// Only what the strip needs, with the caption cut short. Reels and videos show their cover image.
function tidy(items: any[]) {
  return (items ?? []).map((m) => ({
    id: String(m.id),
    type: m.media_type === 'VIDEO' ? 'video' : m.media_type === 'CAROUSEL_ALBUM' ? 'album' : 'image',
    image: m.media_type === 'VIDEO' ? (m.thumbnail_url ?? '') : (m.media_url ?? ''),
    link: /^https:\/\/(www\.)?instagram\.com\//.test(m.permalink ?? '') ? m.permalink : '',
    caption: String(m.caption ?? '').replace(/\s+/g, ' ').trim().slice(0, 160),
    at: m.timestamp ?? null,
  })).filter((m) => /^https:\/\//.test(m.image) && m.link).slice(0, 12);
}

const FIELDS = 'fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp&limit=16';
const loadPosts = async (saved: string) => {
  const { token, igId } = split(saved);
  return tidy((isFb(token) ? await ig(`/${igId}/media?${FIELDS}`, token, FB) : await ig(`/me/media?${FIELDS}`, token)).data);
};

// Works out which Instagram account a Facebook-style token can read, and returns what to save.
async function fbAccount(token: string) {
  const tries: Array<() => Promise<{ id: string; username: string } | null>> = [
    async () => { const me = await ig('/me?fields=id,username', token, FB); return me?.username ? { id: String(me.id), username: me.username } : null; },
    async () => {
      const r = await ig('/me/accounts?fields=instagram_business_account{id,username}', token, FB);
      const a = (r?.data ?? []).map((p: any) => p.instagram_business_account).find((x: any) => x?.id);
      return a ? { id: String(a.id), username: a.username ?? '' } : null;
    },
    async () => { const a = await ig(`/${GYM_IG_ID}?fields=id,username`, token, FB); return a?.id ? { id: String(a.id), username: a.username ?? '' } : null; },
  ];
  let last: Error | null = null;
  for (const t of tries) { try { const a = await t(); if (a) return a; } catch (e) { last = e as Error; } }
  throw last ?? new Error("Instagram said: this token can't read the gym's Instagram account.");
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  let body: any = {}; try { body = await req.json(); } catch { /* empty body */ }
  const action = String(body.action ?? 'feed');
  const db = createClient(Deno.env.get('SUPABASE_URL')!, (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY'))!);
  const row = async () => (await db.from('fp_instagram').select('*').eq('id', 1).maybeSingle()).data ?? { id: 1, posts: [] };
  const put = (patch: Record<string, unknown>) => db.from('fp_instagram').upsert({ id: 1, ...patch });

  if (action === 'feed') {
    const r: any = await row();
    let posts = r.posts ?? [];
    const now = Date.now();
    if (r.token && (!r.fetched_at || now - Date.parse(r.fetched_at) > FRESH_MS)) {
      const patch: Record<string, unknown> = {};
      try {
        // Renew the token first when it's due, so a site in daily use never lets it lapse.
        const last = Date.parse(r.token_refreshed_at ?? r.connected_at ?? '') || 0;
        if (!isFb(split(r.token).token) && now - last > RENEW_MS && now - (Date.parse(r.connected_at ?? '') || 0) > DAY_MS) {
          try {
            const t = await ig('/refresh_access_token?grant_type=ig_refresh_token', r.token);
            if (t?.access_token) { r.token = t.access_token; patch.token = t.access_token; patch.token_refreshed_at = new Date().toISOString(); }
          } catch (e) { if ((e as any).expired) throw e; /* try again next time */ }
        }
        posts = await loadPosts(r.token);
        Object.assign(patch, { posts, fetched_at: new Date().toISOString(), error: null });
      } catch (e) {
        // Keep showing the last good posts; the admin page shows what went wrong.
        Object.assign(patch, { error: String((e as Error).message).slice(0, 300), fetched_at: new Date().toISOString() });
        if ((e as any).expired) posts = [];
      }
      await put(patch);
    }
    return json({ username: r.token ? (r.username ?? '') : '', posts: r.token ? posts : [] }, 200, true);
  }

  // Everything else is for admins only.
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: { user } } = await db.auth.getUser(jwt);
  if (!user) return json({ ok: false, error: 'Please sign in first.' }, 401);
  const { data: adminRow } = await db.from('fp_admins').select('user_id').eq('user_id', user.id).maybeSingle();
  if (!adminRow) return json({ ok: false, error: 'Only admins can change the Instagram feed.' }, 403);

  if (action === 'status') {
    const r: any = await row();
    return json({ ok: true, connected: !!r.token, username: r.username ?? '', fetched_at: r.fetched_at ?? null, error: r.error ?? null, count: (r.posts ?? []).length });
  }
  if (action === 'connect') {
    const token = String(body.token ?? '').trim();
    if (!/^[A-Za-z0-9._-]{20,600}$/.test(token)) return json({ ok: false, error: "That doesn't look like an Instagram access token." });
    try {
      let saved = token, username = '';
      if (isFb(token)) { const a = await fbAccount(token); saved = `${token}|${a.id}`; username = a.username; }
      else { const me = await ig('/me?fields=user_id,username,account_type', token); username = me.username ?? ''; }
      const posts = await loadPosts(saved);
      const at = new Date().toISOString();
      const { error } = await put({ token: saved, username, connected_at: at, token_refreshed_at: at, posts, fetched_at: at, error: null });
      if (error) throw new Error(error.message);
      return json({ ok: true, username, count: posts.length });
    } catch (e) { return json({ ok: false, error: String((e as Error).message) }); }
  }
  if (action === 'disconnect') {
    const { error } = await put({ token: null, username: null, connected_at: null, token_refreshed_at: null, posts: [], fetched_at: null, error: null });
    return json(error ? { ok: false, error: error.message } : { ok: true });
  }
  return json({ ok: false, error: 'Unknown action.' }, 400);
});
