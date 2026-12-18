// Fitness Pacific: emails Geed each new beta feedback report from the members area.
// Supabase Edge Function "fp-feedback-alert" (Verify JWT off: it takes no input and only ever emails
// reports that are already in the database and not yet emailed, so calling it can't send anything else).
//
// Secrets (Supabase → Edge Functions → Secrets):
//   RESEND_API_KEY   – the Resend key (already set for the enquiry alerts)
//   FP_FEEDBACK_TO   – optional: where reports go; falls back to FP_ALERT_TO
//   FP_ALERT_FROM    – the sender, e.g. "Fitness Pacific website <enquiries@fitnesspacific.co.uk>"
//   FP_SITE_URL      – optional, for the link to the Feedback tab
import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const list = (v?: string | null) => (v ?? '').split(',').map((s) => s.trim()).filter((s) => /^\S+@\S+\.\S+$/.test(s));

function serviceKey(): string {
  const direct = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY');
  if (direct) return direct;
  try {
    const v = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? 'null');
    const flat = Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : [];
    for (const x of flat) {
      const s = typeof x === 'string' ? x : (x as any)?.api_key ?? (x as any)?.key ?? (x as any)?.value;
      if (typeof s === 'string' && s) return s;
    }
  } catch { /* not JSON */ }
  return '';
}

// The Resend key, whatever capitals it was saved with (RESEND_API_KEY, Resend_API_KEY, ...).
const resendKey = () => Object.entries(Deno.env.toObject()).find(([k]) => k.toUpperCase() === 'RESEND_API_KEY')?.[1] ?? '';

const SEVERITY: Record<string, string> = { blocker: 'Stops them using it', annoying: 'Gets in the way', minor: 'Minor' };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const key = resendKey();
  const to = list(Deno.env.get('FP_FEEDBACK_TO') ?? Deno.env.get('FP_ALERT_TO'));
  if (!key || !to.length || !serviceKey()) return json({ ok: false, reason: 'Not set up yet' });
  const from = Deno.env.get('FP_ALERT_FROM') ?? 'Fitness Pacific website <onboarding@resend.dev>';
  const site = (Deno.env.get('FP_SITE_URL') ?? 'https://fitnesspacific.co.uk').replace(/\/+$/, '').replace(/\/(app|admin|index)\.html$/, '');
  const db = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey());

  const since = new Date(Date.now() - 2 * 864e5).toISOString();
  const { data: rows, error } = await db.from('fp_feedback').select('*').is('emailed_at', null).gte('created_at', since).order('created_at').limit(10);
  if (error) return json({ ok: false, error: error.message }, 500);

  let sent = 0;
  for (const f of rows ?? []) {
    // Claim it first, so two calls at once can't both send it.
    const { data: claimed } = await db.from('fp_feedback').update({ emailed_at: new Date().toISOString() }).eq('id', f.id).is('emailed_at', null).select('id');
    if (!claimed?.length) continue;
    const c = f.context ?? {};
    const label = f.kind === 'bug' ? `Bug${f.severity === 'blocker' ? ' (stops them using it)' : ''}` : 'Suggestion';
    const rowsHtml = [
      ['From', `${esc(f.name || f.email)}${f.name ? ` &lt;${esc(f.email)}&gt;` : ''}`],
      ['Type', esc(label)],
      ['Area', esc(f.area)],
      ...(f.kind === 'bug' ? [['How bad', esc(SEVERITY[f.severity] ?? '—')]] : []),
      ['What they said', esc(f.body).replace(/\n/g, '<br>')],
      ['Device', esc([c.device, c.browser, c.mode, c.screen].filter(Boolean).join(' · ') || '—')],
      ['Where', esc([c.tab, c.version].filter(Boolean).join(' · ') || '—')],
      ['Screenshot', f.screenshot ? 'Yes, on the Feedback tab' : 'No'],
    ].map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;color:#666;vertical-align:top;white-space:nowrap">${k}</td><td style="padding:6px 0">${v}</td></tr>`).join('');
    const html = `<div style="font:15px/1.5 Arial,Helvetica,sans-serif;color:#111">
      <p style="margin:0 0 12px"><b>New beta feedback on the Fitness Pacific members area</b></p>
      <table style="border-collapse:collapse">${rowsHtml}</table>
      <p style="margin:16px 0 0"><a href="${esc(site)}/app.html">Open the Feedback tab</a> to set a status or reply.</p></div>`;
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, subject: `FP beta ${f.kind === 'bug' ? 'bug' : 'idea'}: ${f.area}: ${String(f.body).slice(0, 60)}`, html, ...(f.email ? { reply_to: f.email } : {}) }),
    });
    if (res.ok) sent++;
    else await db.from('fp_feedback').update({ emailed_at: null }).eq('id', f.id); // try again next time
  }
  return json({ ok: true, sent });
});
