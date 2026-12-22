// Data for the member and coach portal (app.html): who you are, programmes, workouts, scores,
// the leaderboard, personal bests, bookings and (for admins) people. Demo mode keeps it all in
// this browser so every screen can be tried without an account.
import { DEMO, client, must, uid, demoRead, demoWrite, compress, staySignedIn } from './data.js';

export { DEMO };
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const monday = (d = new Date()) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export { iso };

// ---------- Demo content ----------
const DEMO_ROLE = () => { const r = new URLSearchParams(location.search).get('demo'); return ['member', 'coach', 'admin'].includes(r) ? r : 'admin'; };
function demo() {
  const s = demoRead();
  if (!s.portal || s.portal.v !== 3) {
    const m = monday(), d = (n) => iso(addDays(m, n));
    const tracks = [
      { id: 't1', name: 'Classes', audience: 'members', reveal: 'next_day', starts_on: null, weeks: null, sort: 1 },
      { id: 't2', name: 'The Burn', audience: 'selected', reveal: 'published', starts_on: d(-7), weeks: 6, sort: 2 },
      { id: 't3', name: 'Coaches only', audience: 'coaches', reveal: 'published', starts_on: null, weeks: null, sort: 3 },
    ];
    const w = (id, track_id, day, title, body, tracked, score_type, published = true) => ({ id, track_id, day, title, body, tracked, score_type, published, team: ['c1', 'c5'].includes(id) });
    const workouts = [
      w('c0', 't1', d(0), 'Monday grind', 'A. Back squat 5 x 5 @ {75% Back Squat}\nB. For time, 3 rounds: 500m row, 15 kettlebell swings, 12 burpees', true, 'time'),
      w('c1', 't1', d(1), 'Partner pain', 'In pairs, AMRAP 20: 20 cal row, 20 wall balls, 20 box jumps. One works, one rests. Score is total rounds and reps.', true, 'rounds_reps'),
      w('c2', 't1', d(2), 'Hump day', 'A. Deadlift 4 x 6 @ {70% Deadlift}\nB. EMOM 16: 12 cal ski, 10 dumbbell thrusters, 8 toes-to-bar, rest. Score is total reps.', true, 'reps'),
      w('c3', 't1', d(3), 'Thursday sweat', 'For time: 1000m row, 50 air squats, 40 sit-ups, 30 push-ups, 20 burpees, 1000m row', true, 'time'),
      w('c4', 't1', d(4), 'Friday finisher', 'A. Bench press 5 x 5 @ {72.5% Bench Press}\nB. 4 rounds: 400m run, 15 kettlebell swings, 10 dumbbell snatches', true, 'time'),
      w('c5', 't1', d(5), 'Saturday team WOD', 'Teams of three, 40 minutes: as many calories as you can on row, ski and bike, swapping every minute.', true, 'reps'),
      w('c6', 't1', d(7), 'Next week draft', 'A. Front squat 5 x 3 @ {80% Front Squat}', true, 'time', false),
      w('b0', 't2', d(0), 'Burn week 2 · Day 1', 'Full body strength and burn\nA. Goblet squat 4 x 12\nB. 3 rounds: 12 dumbbell rows, 10 push-ups, 30s plank\nC. 10 minutes: 1 minute bike hard, 1 minute easy. Score is total calories.', true, 'reps'),
      w('b1', 't2', d(1), 'Burn week 2 · Day 2', 'Conditioning\n30 minutes, as many rounds as you can: row 500m, 20 walking lunges, 15 sit-ups. Keep moving.', true, 'rounds_reps'),
      w('b3', 't2', d(3), 'Burn week 2 · Day 3', 'Lower body\nA. Romanian deadlift 4 x 10\nB. 4 x 400m run @ {85% 1k Run}, rest 90 seconds', false, 'time'),
      w('b4', 't2', d(4), 'Burn week 2 · Day 4', 'Finisher\nFor time: 100 cal row, with 10 burpees every 3 minutes', true, 'time'),
    ];
    const others = ['Callum B.', 'Eilidh S.', 'Ross M.', 'Isla K.', 'Hamish P.', 'Morven R.'];
    const scores = [];
    const base = { c0: 760, c1: 7012, c2: 180, c3: 1150, c4: 820, c5: 210, b0: 160, b1: 6010, b4: 640 };
    for (const x of workouts.filter((x) => x.tracked && x.published && base[x.id] && x.day <= iso(new Date())))
      others.forEach((name, i) => { if (x.track_id === 't2' && i > 2) return; scores.push({ id: `s-${x.id}-${i}`, workout_id: x.id, user: 'u' + i, name, value: x.score_type === 'time' ? base[x.id] + i * 37 : x.score_type === 'rounds_reps' ? base[x.id] - i * 1003 : base[x.id] - i * 9, rx: i % 3 !== 2, public: i !== 4, fives: (i * 5) % 7, fived: false }); });
    // Team workouts: who they worked with, and a comment here and there.
    const pairs = { c1: ['Eilidh S.', 'Callum B.', 'Isla K.', 'Ross M.', 'Morven R.', 'Hamish P.'], c5: ['Eilidh and Ross', 'Callum and Isla', 'Callum and Isla', 'Eilidh and Ross', 'Morven and Jamie', 'Hamish and Morven'] };
    for (const x of scores) { const i = +x.user.slice(1); if (pairs[x.workout_id]) x.partners = pairs[x.workout_id][i]; if (x.workout_id === 'c1' && i === 0) x.note = 'Callum carried the wall balls'; }
    s.portal = {
      v: 3, me: { name: 'Jamie R.', board_default: true }, tracks, workouts,
      notes: { c1: 'Push the pace on the row. Scale box jumps to step-ups for anyone with sore knees.' },
      scores,
      defs: [['Back Squat', 'lift'], ['Front Squat', 'lift'], ['Deadlift', 'lift'], ['Bench Press', 'lift'], ['Strict Press', 'lift'], ['Power Clean', 'lift'],
        ['2k Row', 'time', 2000], ['500m Row', 'time', 500], ['1k Ski', 'time', 1000], ['1k Run', 'time', 1000], ['5k Run', 'time', 5000], ['Max Push-ups', 'reps'], ['Max Pull-ups', 'reps']]
        .map(([name, kind, distance_m = null], i) => ({ id: 'b' + i, name, kind, distance_m, sort: i + 1 })),
      log: [['Back Squat', 80, -160], ['Back Squat', 87.5, -110], ['Back Squat', 92.5, -62], ['Back Squat', 97.5, -20], ['Deadlift', 120, -150], ['Deadlift', 135, -35],
        ['Bench Press', 60, -120], ['Bench Press', 67.5, -28], ['Strict Press', 42.5, -40], ['2k Row', 495, -140], ['2k Row', 482, -75], ['2k Row', 471, -14], ['1k Run', 262, -9], ['Max Push-ups', 32, -50], ['Max Push-ups', 41, -6]]
        .map(([name, value, ago], i) => ({ id: 'l' + i, name, value, day: iso(addDays(new Date(), ago)) })),
      bookings: [],
      people: [
        { user_id: 'me', email: 'you@example.com', name: 'Jamie R. (you, in this demo)', role: 'member', status: 'active', teamup_plan: 'Unlimited Membership', tracks: ['t2'] },
        { user_id: 'p1', email: 'new.member@example.com', name: 'New Member', role: 'member', status: 'pending', teamup_plan: null, tracks: [] },
        { user_id: 'p2', email: 'coach@example.com', name: 'Sample Coach', role: 'coach', status: 'active', teamup_plan: null, tracks: [] },
        ...others.map((name, i) => ({ user_id: 'u' + i, email: name.toLowerCase().replace(/[^a-z]/g, '') + '@example.com', name, role: 'member', status: 'active', teamup_plan: ['Unlimited Membership', 'Three A Week Membership', 'Two A Week Membership'][i % 3], tracks: i < 3 ? ['t2'] : [] })),
      ],
    };
    demoWrite(s);
  }
  return s;
}
const dsave = (s) => demoWrite(s);

// ---------- Who you are ----------
let ME = null;
/** null when signed out. Creates the profile on first sign-in. */
export async function me(name) {
  if (DEMO) { const p = demo().portal.me, role = DEMO_ROLE(); return (ME = { user_id: 'me', email: 'demo', name: p.name, role, status: 'active', board_default: p.board_default, is_admin: role === 'admin', avatar_url: p.avatar_url || null, demo: true }); }
  const c = await client();
  const session = await staySignedIn(c, (await c.auth.getSession()).data.session);
  if (!session) return (ME = null);
  const rows = must(await c.rpc('fp_me', { p_name: name || null }));
  return (ME = rows[0] ? { ...rows[0] } : null);
}
export async function updateMe(name, boardDefault) {
  if (DEMO) { const s = demo(); Object.assign(s.portal.me, { name, board_default: boardDefault }); return dsave(s); }
  const c = await client(); must(await c.rpc('fp_update_me', { p_name: name, p_board_default: boardDefault }));
}
const staff = () => ME && (ME.role === 'admin' || ME.role === 'coach');

// ---------- Profile photo ----------
// One photo per person, in fp-photos/avatars/<their id>/. A new photo replaces the old one.
export async function setAvatar(file) {
  if (DEMO) { const s = demo(); s.portal.me.avatar_url = (await compress(file, 320, 0.8)).dataUrl(); return dsave(s); }
  const c = await client(), folder = `avatars/${ME.user_id}`, path = `${folder}/${uid()}.jpg`;
  const { blob } = await compress(file, 512, 0.82);
  must(await c.storage.from('fp-photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }));
  must(await c.rpc('fp_set_avatar', { p_url: c.storage.from('fp-photos').getPublicUrl(path).data.publicUrl }));
  await clearAvatars(c, folder, path);
}
export async function removeAvatar() {
  if (DEMO) { const s = demo(); s.portal.me.avatar_url = null; return dsave(s); }
  const c = await client();
  must(await c.rpc('fp_set_avatar', { p_url: null }));
  await clearAvatars(c, `avatars/${ME.user_id}`, null);
}
// ---------- Privacy: Burn health-data consent, and deleting your own account ----------
// supabase/012_privacy.sql. Until it has been run, consent isn't asked for (so nothing breaks).
const missingFn = (e) => /fp_(my_|give_)?health_consent|fp_health_consents|fp_delete_my_account|schema cache|does not exist/i.test(e?.message || '');
/** When you agreed to The Burn storing your health data (null = not yet). */
export async function healthConsent() {
  if (DEMO) return demo().portal.me.health_consent_at ?? 'demo';
  const c = await client(), r = await c.rpc('fp_my_health_consent');
  if (r.error) { if (missingFn(r.error)) return 'not-required'; throw new Error(r.error.message); }
  return r.data || null;
}
export async function giveHealthConsent() {
  if (DEMO) { const s = demo(); s.portal.me.health_consent_at = new Date().toISOString(); return dsave(s); }
  const c = await client(); must(await c.rpc('fp_give_health_consent'));
}
/** Staff: {user_id: agreed_at} for everyone, so the Burn tab can show who hasn't agreed yet. */
export async function healthConsents() {
  if (DEMO) return {};
  const c = await client(), r = await c.rpc('fp_health_consents');
  if (r.error) { if (missingFn(r.error)) return null; throw new Error(r.error.message); }
  return Object.fromEntries((r.data || []).map((x) => [x.user_id, x.health_consent_at]));
}
/** Deletes your login and everything tied to it. Website admins are refused (another admin removes them). */
export async function deleteMyAccount() {
  if (DEMO) throw new Error('Not in demo mode.');
  const c = await client();
  await clearAvatars(c, `avatars/${ME.user_id}`, null).catch(() => {});
  must(await c.rpc('fp_delete_my_account'));
  await c.auth.signOut().catch(() => {});
}

async function clearAvatars(c, folder, keep) {
  const { data } = await c.storage.from('fp-photos').list(folder);
  const old = (data || []).map((f) => `${folder}/${f.name}`).filter((p) => p !== keep);
  if (old.length) await c.storage.from('fp-photos').remove(old);
}

// ---------- Register (coaches) ----------
const DEMO_NAMES = ['Callum Brown', 'Eilidh Stewart', 'Ross Martin', 'Isla Kerr', 'Hamish Paterson', 'Morven Reid', 'Fraser Grant'];
const demoPeople = (key) => DEMO_NAMES.slice(0, 3 + (key.length + key.charCodeAt(key.length - 1)) % 5);
/** Booked counts per website class on one day: {class_id: {booked, present}}. */
export async function registerCounts(day) {
  if (DEMO) { const s = demo(), att = s.portal.att || {}; return Object.fromEntries(s.classes.map((c) => { const k = c.id; const ppl = demoPeople(k); return [k, { booked: ppl.length, present: ppl.filter((n) => att[`${day}|${k}|${n}`] === 'present').length }]; })); }
  const c = await client();
  return Object.fromEntries(must(await c.rpc('fp_register_counts', { p_day: day })).map((r) => [r.class_id, r]));
}
/** Who is booked into a website class (preview bookings), with any marks. */
export async function register(classId, day) {
  if (DEMO) { const att = demo().portal.att || {}; return demoPeople(classId).map((n) => ({ member_key: n, name: n, avatar_url: null, status: att[`${day}|${classId}|${n}`] || null })); }
  const c = await client(); return must(await c.rpc('fp_register', { p_class: classId, p_day: day }));
}
/** Marks already made for one class: {member_key: status}. */
export async function marks(day, classKey) {
  if (DEMO) { const att = demo().portal.att || {}, pre = `${day}|${classKey}|`; return Object.fromEntries(Object.entries(att).filter(([k]) => k.startsWith(pre)).map(([k, v]) => [k.slice(pre.length), v])); }
  const c = await client();
  return Object.fromEntries(must(await c.from('fp_attendance').select('member_key,status').eq('day', day).eq('class_key', classKey)).map((r) => [r.member_key, r.status]));
}
/** status: 'present', 'absent', or null to clear the mark. */
export async function mark(day, classKey, memberKey, name, status) {
  if (DEMO) { const s = demo(); s.portal.att = s.portal.att || {}; const k = `${day}|${classKey}|${memberKey}`; if (status) s.portal.att[k] = status; else delete s.portal.att[k]; return dsave(s); }
  const c = await client();
  if (!status) return must(await c.from('fp_attendance').delete().eq('day', day).eq('class_key', classKey).eq('member_key', memberKey));
  must(await c.from('fp_attendance').upsert({ day, class_key: classKey, member_key: memberKey, member_name: name, status, marked_by: ME.user_id, marked_at: new Date().toISOString() }, { onConflict: 'day,class_key,member_key' }));
}
/** Live register from TeamUp for one class. */
export async function roster(eventId) { const r = await teamup('roster', { event_id: eventId }); if (!r.ok) throw new Error(r.error || 'TeamUp did not send the register.'); return r.people || []; }
export const markInTeamup = (attendanceId, present) => teamup('mark', { attendance_id: attendanceId, present });

// ---------- Programmes and workouts ----------
// A UK date, YYYY-MM-DD: the day the gym is on, wherever the phone is.
export const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
/** Whether members can see a session yet. "next_day" programmes keep each session secret on its own day. */
export const revealed = (track, day, showNow = false) => showNow || !track || track.reveal !== 'next_day' || day < todayIso();
const demoOnTrack = (p, t) => t.audience === 'members' || (t.audience === 'selected' && (p.people.find((x) => x.user_id === 'me')?.tracks || []).includes(t.id));
export async function tracks() {
  if (DEMO) { const p = demo().portal; return p.tracks.filter((t) => staff() || demoOnTrack(p, t)).sort((a, b) => a.sort - b.sort); }
  const c = await client(); return must(await c.from('fp_tracks').select('*').order('sort'));
}
export async function saveTrack(t) {
  const { id, ...rest } = t;
  if (DEMO) { const s = demo(), a = s.portal.tracks; if (id) Object.assign(a.find((x) => x.id === id), rest); else a.push({ id: uid(), sort: a.length + 1, ...rest }); return dsave(s); }
  const c = await client();
  if (id) return must(await c.from('fp_tracks').update(rest).eq('id', id));
  const top = must(await c.from('fp_tracks').select('sort').order('sort', { ascending: false }).limit(1));
  must(await c.from('fp_tracks').insert({ ...rest, sort: (top[0]?.sort || 0) + 1 }));
}
export async function deleteTrack(id) {
  if (DEMO) { const s = demo(); s.portal.tracks = s.portal.tracks.filter((x) => x.id !== id); s.portal.workouts = s.portal.workouts.filter((x) => x.track_id !== id); return dsave(s); }
  const c = await client(); must(await c.from('fp_tracks').delete().eq('id', id));
}
/** Workouts between two dates. Staff also get drafts and coach notes. */
export async function workouts(from, to) {
  if (DEMO) {
    const p = demo().portal, ts = await tracks(), vis = new Set(ts.map((t) => t.id)), tk = (id) => ts.find((t) => t.id === id);
    return p.workouts.filter((w) => w.day >= from && w.day <= to && vis.has(w.track_id) && (staff() || (w.published && revealed(tk(w.track_id), w.day, w.show_now))))
      .map((w) => ({ ...w, notes: staff() ? p.notes[w.id] || '' : undefined })).sort((a, b) => a.day.localeCompare(b.day));
  }
  const c = await client();
  const rows = must(await c.from('fp_workouts').select('*').gte('day', from).lte('day', to).order('day').order('created_at'));
  if (staff() && rows.length) {
    const notes = must(await c.from('fp_workout_notes').select('*').in('workout_id', rows.map((r) => r.id)));
    const by = Object.fromEntries(notes.map((n) => [n.workout_id, n.notes]));
    rows.forEach((r) => (r.notes = by[r.id] || ''));
  }
  return rows;
}
/** Today's secret sessions for a member: enough to log a score from the board, nothing more. */
export async function boardToday() {
  const today = todayIso();
  if (DEMO) {
    const p = demo().portal, ts = p.tracks.filter((t) => demoOnTrack(p, t)), tk = (id) => ts.find((t) => t.id === id);
    const n = {};
    return p.workouts.filter((w) => w.day === today && w.published && tk(w.track_id) && !revealed(tk(w.track_id), w.day, w.show_now))
      .map((w) => ({ id: w.id, track_id: w.track_id, day: w.day, tracked: w.tracked, score_type: w.score_type, team: !!w.team, part: (n[w.track_id] = (n[w.track_id] || 0) + 1) }));
  }
  const c = await client(); return must(await c.rpc('fp_board_today'));
}
/** Admins: who is on a selected-only programme, such as this round of The Burn. */
export async function setTrackMembers(trackId, userIds) {
  if (DEMO) { const s = demo(); for (const p of s.portal.people) { const on = userIds.includes(p.user_id), has = p.tracks.includes(trackId); if (on && !has) p.tracks.push(trackId); if (!on && has) p.tracks = p.tracks.filter((t) => t !== trackId); } return dsave(s); }
  const c = await client(); must(await c.rpc('fp_set_track_members', { p_track: trackId, p_users: userIds }));
}
export async function saveWorkout(w) {
  const { id, notes, ...rest } = w;
  if (DEMO) {
    const s = demo(), a = s.portal.workouts; let wid = id;
    if (id) Object.assign(a.find((x) => x.id === id), rest); else { wid = uid(); a.push({ id: wid, ...rest }); }
    s.portal.notes[wid] = notes || ''; return dsave(s);
  }
  const c = await client(); let wid = id;
  if (id) must(await withoutNewColumns(rest, ['team', 'show_now'], (r) => c.from('fp_workouts').update(r).eq('id', id)));
  else wid = must(await withoutNewColumns({ ...rest, created_by: ME.user_id }, ['team', 'show_now'], (r) => c.from('fp_workouts').insert(r).select('id')))[0].id;
  must(await c.from('fp_workout_notes').upsert({ workout_id: wid, notes: notes || '' }));
}
export async function deleteWorkout(id) {
  if (DEMO) { const s = demo(); s.portal.workouts = s.portal.workouts.filter((x) => x.id !== id); s.portal.scores = s.portal.scores.filter((x) => x.workout_id !== id); return dsave(s); }
  const c = await client(); must(await c.from('fp_workouts').delete().eq('id', id));
}

// If the database hasn't had a newer update yet (supabase/011_team_scores.sql adds fp_scores.partners and
// fp_workouts.team), save without those columns rather than failing. Remove once 011 is everywhere.
async function withoutNewColumns(row, cols, send) {
  const r = await send(row);
  if (r.error && cols.some((k) => new RegExp(`'?${k}'?`).test(r.error.message || '')) && /column|schema cache/i.test(r.error.message || '')) {
    const slim = { ...row }; for (const k of cols) delete slim[k]; return send(slim);
  }
  return r;
}

// ---------- Scores and the leaderboard ----------
/** Rows for one workout: every public score, plus your own even when it is private. */
export async function leaderboard(workoutId) {
  if (DEMO) { const p = demo().portal, w = p.workouts.find((x) => x.id === workoutId), open = staff() || revealed(p.tracks.find((t) => t.id === w?.track_id), w?.day, w?.show_now);
    return lbDemo(p, workoutId, open); }
  const c = await client();
  return must(await c.rpc('fp_leaderboard', { p_workout: workoutId })).map((r) => ({ ...r, value: Number(r.value) }));
}
function lbDemo(p, workoutId, open) {
  return p.scores.filter((s) => s.workout_id === workoutId && (s.public || s.user === 'me') && (open || s.user === 'me'))
    .map((s) => ({ score_id: s.id, name: s.user === 'me' ? p.me.name : s.name, value: s.value, rx: s.rx, note: s.note || null, partners: s.partners || null, is_public: s.public, is_me: s.user === 'me', fives: s.fives + (s.fived ? 1 : 0), i_fived: !!s.fived }));
}
export async function saveScore({ workout_id, value, rx, note, partners, isPublic }) {
  note = note || null; partners = partners || null;
  if (DEMO) {
    const s = demo(), a = s.portal.scores, mine = a.find((x) => x.workout_id === workout_id && x.user === 'me');
    if (mine) Object.assign(mine, { value, rx, note, partners, public: isPublic }); else a.push({ id: uid(), workout_id, user: 'me', value, rx, note, partners, public: isPublic, fives: 0, fived: false });
    return dsave(s);
  }
  const c = await client(), row = { workout_id, user_id: ME.user_id, value, rx, note, partners, public: isPublic };
  must(await withoutNewColumns(row, ['partners'], (r) => c.from('fp_scores').upsert(r, { onConflict: 'workout_id,user_id' })));
}
export async function deleteScore(scoreId) {
  if (DEMO) { const s = demo(); s.portal.scores = s.portal.scores.filter((x) => x.id !== scoreId); return dsave(s); }
  const c = await client(); must(await c.from('fp_scores').delete().eq('id', scoreId));
}
export async function toggleFive(scoreId) {
  if (DEMO) { const s = demo(), x = s.portal.scores.find((r) => r.id === scoreId); if (x && x.user !== 'me') x.fived = !x.fived; return dsave(s); }
  const c = await client(); must(await c.rpc('fp_toggle_five', { p_score: scoreId }));
}

// ---------- Tracked lifts and tests, and each member's results ----------
/** What the gym tracks: {id, name, kind: lift|time|reps, distance_m}. Coaches manage the list. */
export async function benchDefs() {
  if (DEMO) return demo().portal.defs.slice().sort((a, b) => a.sort - b.sort);
  const c = await client(); return must(await c.from('fp_benchmark_defs').select('*').order('sort').order('created_at'));
}
export async function saveBenchDef({ id, ...rest }) {
  if (DEMO) { const s = demo(), a = s.portal.defs; if (id) Object.assign(a.find((x) => x.id === id), rest); else a.push({ id: uid(), sort: Math.max(0, ...a.map((x) => x.sort)) + 1, ...rest }); return dsave(s); }
  const c = await client();
  if (id) return must(await c.from('fp_benchmark_defs').update(rest).eq('id', id));
  const top = must(await c.from('fp_benchmark_defs').select('sort').order('sort', { ascending: false }).limit(1));
  must(await c.from('fp_benchmark_defs').insert({ ...rest, sort: (top[0]?.sort || 0) + 1 }));
}
export async function deleteBenchDef(id) {
  if (DEMO) { const s = demo(); s.portal.defs = s.portal.defs.filter((x) => x.id !== id); return dsave(s); }
  const c = await client(); must(await c.from('fp_benchmark_defs').delete().eq('id', id));
}
/** Every result the signed-in member has logged, oldest first. */
export async function benchLog() {
  if (DEMO) return demo().portal.log.slice().sort((a, b) => a.day.localeCompare(b.day));
  const c = await client();
  return must(await c.from('fp_benchmark_log').select('id,name,value,day').eq('user_id', ME.user_id).order('day').order('created_at')).map((r) => ({ ...r, value: Number(r.value) }));
}
export async function addBenchEntry(name, value, day) {
  if (DEMO) { const s = demo(); s.portal.log.push({ id: uid(), name, value, day }); return dsave(s); }
  const c = await client(); must(await c.from('fp_benchmark_log').insert({ user_id: ME.user_id, name, value, day }));
}
export async function deleteBenchEntry(id) {
  if (DEMO) { const s = demo(); s.portal.log = s.portal.log.filter((x) => x.id !== id); return dsave(s); }
  const c = await client(); must(await c.from('fp_benchmark_log').delete().eq('id', id));
}

// ---------- Timetable and bookings ----------
export async function classes() {
  if (DEMO) return demoRead().classes.slice().sort((a, b) => a.day - b.day || a.start_time.localeCompare(b.start_time));
  const c = await client(); return must(await c.from('fp_classes').select('*').order('day').order('start_time'));
}
export async function myBookings(from) {
  if (DEMO) return demo().portal.bookings.filter((b) => b.day >= from);
  const c = await client(); return must(await c.from('fp_bookings').select('*').eq('user_id', ME.user_id).gte('day', from));
}
/** TeamUp link: asks the server function. {linked:false} until the gym's TeamUp token is added. */
// Demo with &teamup added to the address pretends TeamUp is linked, with made-up spaces, so the
// live booking screens can be seen before the gym's token exists.
const DEMO_TU = DEMO && new URLSearchParams(location.search).has('teamup');
function demoTeamup(action, p) {
  const s = demo(); s.portal.tu = s.portal.tu || [];
  if (action === 'status') return { linked: true };
  if (action === 'sync') return { linked: true, ok: true, active: true, message: 'Membership found: Unlimited monthly membership (demo).' };
  if (action === 'timetable') {
    const events = [];
    for (let d = new Date(p.from + 'T12:00:00'); iso(d) <= p.to; d.setDate(d.getDate() + 1)) {
      const k = iso(d), wd = ((d.getDay() + 6) % 7) + 1;
      for (const c of s.classes.filter((x) => x.day === wd)) {
        const id = `${c.id}-${k}`, cap = /HYROX/i.test(c.name) ? 18 : 16, base = (c.start_time.charCodeAt(1) * 7 + d.getDate() * 3) % (cap + 1);
        const mine = s.portal.tu.includes(id);
        events.push({ id, day: k, time: c.start_time, name: c.name, coach: c.coach, capacity: cap, booked: Math.min(cap, base + (mine ? 1 : 0)), mine, waitlisted: (s.portal.wl || []).includes(id), waiting: cap === Math.min(cap, base) ? 2 : 0, url: 'https://goteamup.com/p/88113-fitness-pacific/c/schedule' });
      }
    }
    return { linked: true, ok: true, matched: true, events };
  }
  if (action === 'roster') return { ok: true, people: demoPeople(p.event_id).map((n, i) => ({ attendance_id: 'a' + i, customer_id: 'c' + i, user_id: null, name: n, avatar_url: null, status: null, waitlist: false })) };
  if (action === 'mark') return { ok: true };
  if (action === 'search') return { ok: true, customers: ['Jamie Ryan', 'Jamie Reid', 'Jamie-Lee Ross'].filter((n) => n.toLowerCase().includes(String(p.q).toLowerCase().split(' ')[0])).map((name, i) => ({ id: 'c' + (i + 10), name, email: name.toLowerCase().replace(/[^a-z]/g, '') + '@example.com' })) };
  if (action === 'link' || action === 'unlink') { const x = s.portal.people.find((q) => q.user_id === p.user_id); if (x) Object.assign(x, action === 'link' ? { teamup_id: p.customer_id, teamup_plan: 'Three A Week Membership', teamup_status: 'active' } : { teamup_id: null, teamup_plan: null, teamup_status: 'not matched' }); dsave(s); return { ok: true, plan: action === 'link' ? 'Three A Week Membership' : null }; }
  if (action === 'book') {
    // Demo: the member is on two a week, so a third booking shows the drop-in step.
    if (s.portal.tu.length >= 2) return { ok: false, pay: true, url: 'https://goteamup.com/p/88113-fitness-pacific/c/schedule', error: 'TeamUp says your membership has no classes left this week.' };
    s.portal.tu.push(p.event_id); dsave(s); return { ok: true, booked: true };
  }
  if (action === 'cancel') { s.portal.tu = s.portal.tu.filter((x) => x !== p.event_id); dsave(s); return { ok: true }; }
  if (action === 'connect_status') return { ok: true, configured: true, connected: !!s.portal.tuc, email: s.portal.tuc ? 'you@example.com' : null };
  if (action === 'connect_start') { s.portal.tuc = true; dsave(s); return { ok: true, url: location.pathname + location.search.replace(/&?teamup=\w+/, '') + '&teamup=connected' }; }
  if (action === 'disconnect') { s.portal.tuc = false; s.portal.wl = []; dsave(s); return { ok: true }; }
  if (action === 'waitlist' || action === 'leave_waitlist') {
    if (!s.portal.tuc) return { ok: false, connect: true, configured: true, url: 'https://goteamup.com/p/88113-fitness-pacific/c/schedule' };
    s.portal.wl = (s.portal.wl || []).filter((x) => x !== p.event_id); if (action === 'waitlist') s.portal.wl.push(p.event_id);
    dsave(s); return { ok: true, waitlist: action === 'waitlist' };
  }
  return { ok: false, error: 'Unknown action.' };
}
export async function teamup(action, payload = {}) {
  if (DEMO_TU) return demoTeamup(action, payload);
  if (DEMO) return { linked: false };
  try {
    const c = await client();
    // Never leave a button waiting forever: give up after 25 seconds with a clear message.
    const call = c.functions.invoke('fp-teamup', { body: { action, ...payload } });
    const late = new Promise((res) => setTimeout(() => res({ data: null, error: { message: 'TeamUp is taking too long. Check the TeamUp app before trying again.' } }), 25000));
    const { data, error } = await Promise.race([call, late]);
    if (error) return { linked: false, error: error.message };
    return data || { linked: false };
  } catch (e) { return { linked: false, error: e.message }; }
}
/** Preview booking, used until TeamUp is linked. It is saved here and holds no place. */
export async function book(classId, day) {
  if (DEMO) { const s = demo(); s.portal.bookings.push({ id: uid(), class_id: classId, day, status: 'preview' }); return dsave(s); }
  const c = await client(); must(await c.from('fp_bookings').insert({ user_id: ME.user_id, class_id: classId, day }));
}
export async function cancelBooking(id) {
  if (DEMO) { const s = demo(); s.portal.bookings = s.portal.bookings.filter((x) => x.id !== id); return dsave(s); }
  const c = await client(); must(await c.from('fp_bookings').delete().eq('id', id));
}
/** Live classes from TeamUp between two dates, with spaces and whether this member is booked. */
export const liveTimetable = (from, to) => teamup('timetable', { from, to });
/** Books a TeamUp class. Returns { booked, waitlist } or, with no membership, { pay: true, url, error }
 *  so the member can buy a drop-in on TeamUp's page for that class with the card TeamUp holds. */
export async function bookEvent(eventId) {
  const r = await teamup('book', { event_id: eventId });
  if (r.pay) return { pay: true, url: r.url, error: r.error };
  if (!r.ok) throw new Error(r.error || 'TeamUp did not accept the booking.');
  return { booked: true, waitlist: !!r.waitlist };
}
/** Joins (join = true) or leaves a full class's waitlist as the member, using their own TeamUp sign-in.
 *  Returns { waitlist }, or { connect: true, configured, url } when they have not connected TeamUp, or
 *  { external: true, url, error } when TeamUp refused and they can do it on TeamUp's page instead. */
export async function waitlistEvent(eventId, join = true) {
  const r = await teamup(join ? 'waitlist' : 'leave_waitlist', { event_id: eventId });
  if (r.ok) return { waitlist: !!r.waitlist };
  if (r.connect) return { connect: true, configured: r.configured !== false, url: r.url || '', error: r.error || '' };
  if (r.external) return { external: true, url: r.url || '', error: r.error || '' };
  throw new Error(r.error || 'TeamUp did not respond.');
}
/** The member's own TeamUp sign-in ("Connect TeamUp"). */
export const teamupConnection = () => teamup('connect_status');
export async function teamupConnect() { const r = await teamup('connect_start'); if (!r.ok || !r.url) throw new Error(r.error || 'Could not start the TeamUp sign-in.'); return r.url; }
export async function teamupDisconnect() { const r = await teamup('disconnect'); if (!r.ok) throw new Error(r.error || 'Could not disconnect.'); }
export async function cancelEvent(eventId) { const r = await teamup('cancel', { event_id: eventId }); if (!r.ok) throw new Error(r.error || 'TeamUp did not cancel the booking.'); }

// Admins: link a member to their TeamUp customer by hand (different or shared email).
export async function teamupSearch(q) { const r = await teamup('search', { q }); if (!r.ok) throw new Error(r.error || 'TeamUp search did not work.'); return r.customers || []; }
export async function teamupLink(userId, customerId) { const r = await teamup('link', { user_id: userId, customer_id: customerId }); if (!r.ok) throw new Error(r.error || 'TeamUp did not link them.'); return r; }
export async function teamupUnlink(userId) { const r = await teamup('unlink', { user_id: userId }); if (!r.ok) throw new Error(r.error || 'Could not unlink them.'); }

// ---------- Admin: people ----------
export async function people() {
  if (DEMO) return demo().portal.people.map((p) => ({ ...p }));
  const c = await client();
  const [rows, access] = await Promise.all([
    c.from('fp_profiles').select('*').order('created_at', { ascending: false }).then(must),
    c.from('fp_track_access').select('*').then(must),
  ]);
  return rows.map((r) => ({ ...r, tracks: access.filter((a) => a.user_id === r.user_id).map((a) => a.track_id) }));
}
export async function setPerson(userId, role, status, trackIds) {
  if (DEMO) { const s = demo(); Object.assign(s.portal.people.find((p) => p.user_id === userId), { role, status, tracks: trackIds }); return dsave(s); }
  const c = await client(); must(await c.rpc('fp_set_person', { p_user: userId, p_role: role, p_status: status, p_tracks: trackIds }));
}

// ---------- Nutrition for The Burn ----------
// Only members on a programme with nutrition switched on (The Burn) get any of this; the
// database enforces it (supabase/005_burn_nutrition.sql). Coaches and admins see everyone.
const num = (v) => (v == null ? null : Number(v));
const foodRow = (r) => ({ ...r, grams: num(r.grams), kcal: num(r.kcal), protein: num(r.protein), carbs: num(r.carbs), fat: num(r.fat) });
const MEALS = ['breakfast', 'lunch', 'dinner', 'snacks'];
function demoFood() {
  const s = demo();
  if (!s.food || s.food.v !== 5) {
    const t2 = s.portal.tracks.find((t) => t.id === 't2'); if (t2) t2.nutrition = true;
    const today = new Date(), d = (n) => iso(addDays(today, n));
    const clients = ['me', 'u0', 'u1', 'u2'];
    const wk = iso(addDays(monday(), -14));
    const targets = [
      { id: 'tg1', user_id: 'me', starts_on: wk, kcal: 1800, kcal_week: 12600, protein: 150, carbs: 170, fat: 60, steps: 10000, note: 'Weeks 1 to 3. Hit protein first, and keep the weekend inside the week.' },
      { id: 'tg2', user_id: 'u0', starts_on: wk, kcal: 2300, kcal_week: 16100, protein: 180, carbs: 240, fat: 70, steps: 8000, note: '' },
      { id: 'tg3', user_id: 'u1', starts_on: wk, kcal: 1650, kcal_week: 11550, protein: 130, carbs: 160, fat: 55, steps: 10000, note: '' },
      { id: 'tg4', user_id: 'u2', starts_on: wk, kcal: 2000, kcal_week: 14000, protein: 160, carbs: 200, fat: 65, steps: null, note: '' },
    ];
    const foods = [['Porridge oats with milk', 'breakfast', 60, 380, 16, 58, 9], ['Greek yoghurt', 'breakfast', 170, 160, 17, 6, 8], ['Chicken wrap', 'lunch', null, 520, 38, 52, 16],
      ['Tuna salad', 'lunch', null, 410, 36, 18, 20], ['Salmon, rice and greens', 'dinner', null, 640, 42, 62, 22], ['Chilli con carne', 'dinner', null, 590, 40, 55, 21],
      ['Protein bar', 'snacks', 60, 210, 20, 22, 7], ['Banana', 'snacks', 120, 107, 1.3, 27, 0.4]];
    const log = [];
    // Each sample client logs a different amount, so the dashboard shows green, amber and red.
    const pattern = { me: [1, 1, 1, 1, 1, 1, 1], u0: [1, 1, 0, 1, 1, 1, 1], u1: [1, 0, 0, 1, 0, 1, 0], u2: [1, 1, 1, 1, 1, 1, 0] };
    const scale = { me: 0.97, u0: 1.18, u1: 0.8, u2: 1.02 };
    for (const u of clients) for (let back = 7; back >= 0; back--) {
      if (back > 0 && !pattern[u][7 - back]) continue;
      const day = d(-back), pick = back === 0 ? foods.slice(0, 3) : foods.filter((_, i) => (i + back) % 2 === 0 || i === 4);
      for (const [name, meal, grams, kcal, protein, carbs, fat] of pick) {
        const k = scale[u] * (back === 0 ? 1 : 1.1);
        log.push({ id: uid(), user_id: u, day, meal, name, brand: null, barcode: null, grams, kcal: Math.round(kcal * k), protein: Math.round(protein * k), carbs: Math.round(carbs * k), fat: Math.round(fat * k), per100: null, plan_id: null, created_at: new Date().toISOString() });
      }
    }
    const plan = (day, meal, title, details, kcal, protein, carbs, fat, sort) => ({ id: uid(), user_id: 'me', day, meal, title, details, kcal, protein, carbs, fat, sort });
    const plans = [];
    for (const n of [0, 1]) plans.push(
      plan(d(n), 'breakfast', 'Overnight oats with berries', '50g oats, 150ml semi-skimmed milk, 100g Greek yoghurt, handful of berries', 420, 30, 55, 9, 1),
      plan(d(n), 'lunch', 'Chicken and rice bowl', '150g chicken breast, 125g cooked rice, peppers, sweet chilli', 520, 45, 60, 10, 2),
      plan(d(n), 'dinner', 'Lean beef chilli', '150g 5% beef mince, kidney beans, chopped tomatoes, 100g rice', 610, 48, 62, 16, 3),
      plan(d(n), 'snacks', 'Protein shake and an apple', '', 220, 26, 24, 3, 4));
    // Steps as if synced from Apple Health: the last 8 days, today only partly done.
    const activity = [], stepBase = { me: 10400, u0: 9100, u1: 5600, u2: 7800 };
    for (const u of clients) for (let back = 8; back >= 0; back--) {
      const wobble = [1.08, 0.9, 1.22, 0.78, 1.02, 1.35, 0.66, 1.1, 0.4][8 - back];
      activity.push({ user_id: u, day: d(-back), steps: Math.round(stepBase[u] * wobble), active_kcal: Math.round(stepBase[u] * wobble * 0.05), workouts: back % 2 && back ? 1 : 0, workout_min: back % 2 && back ? 50 : 0, source: 'apple_health', updated_at: new Date().toISOString() });
    }
    // Weigh-ins from the start of the block, and the start caliper tests.
    const weighins = [], startKg = { me: 92.4, u0: 84.0, u1: 71.6, u2: 78.2 };
    for (const u of clients) for (const [i, back] of [8, 5, 1].entries()) weighins.push({ id: uid(), user_id: u, day: d(-back), weight_kg: Math.round((startKg[u] - i * (u === 'u1' ? 0.1 : 0.6)) * 10) / 10 });
    const block = iso(addDays(monday(), -7));
    const skinfolds = [
      { id: uid(), user_id: 'me', stage: 'start', block_start: block, tested_on: block, protocol: 'jp7', sex: 'male', age: 34, weight_kg: 92.4, sites: { chest: 14, midaxillary: 18, triceps: 13, subscapular: 19, abdomen: 28, suprailiac: 21, thigh: 16 }, body_fat: 19.1, note: null },
      { id: uid(), user_id: 'u0', stage: 'start', block_start: block, tested_on: block, protocol: 'jp3', sex: 'male', age: 29, weight_kg: 84.0, sites: { chest: 10, abdomen: 20, thigh: 13 }, body_fat: 12.9, note: null },
      { id: uid(), user_id: 'u1', stage: 'start', block_start: block, tested_on: block, protocol: 'dw4', sex: 'female', age: 41, weight_kg: 71.6, sites: { biceps: 9, triceps: 19, subscapular: 16, suprailiac: 17 }, body_fat: 33.4, note: null },
    ];
    s.food = { v: 5, targets, log, plans, activity, weighins, skinfolds, config: { kcal_green: 10, kcal_amber: 20, protein_green: 90, protein_amber: 75, days_green: 6, days_amber: 4, sessions_green: 100, sessions_amber: 75, steps_green: 100, steps_amber: 75 } };
    demoWrite(s);
  }
  return s;
}
/** Whether the signed-in person gets the Nutrition tab: a member on a programme with nutrition
 * switched on. Members only ever get the programmes they are on, so their list is enough. Coaches and
 * admins get the Burn dashboard instead. */
export async function hasNutrition(tracksList) {
  if (staff()) return false;
  if (DEMO) { demoFood(); const p = demo().portal; return p.tracks.some((t) => t.nutrition && demoOnTrack(p, t)); }
  return (tracksList || []).some((t) => t.nutrition);
}
export async function targets(userId = ME.user_id) {
  const me = DEMO ? (userId === ME.user_id ? 'me' : userId) : userId;
  if (DEMO) return demoFood().food.targets.filter((t) => t.user_id === me).sort((a, b) => b.starts_on.localeCompare(a.starts_on));
  const c = await client();
  return must(await c.from('fp_targets').select('*').eq('user_id', userId).order('starts_on', { ascending: false }));
}
export const targetOn = (list, day) => list.find((t) => t.starts_on <= day) || null;
export async function saveTarget(row) {
  if (row.kcal != null) row = { ...row, kcal_week: row.kcal * 7 }; // the database's trigger does this too
  if (DEMO) { const s = demoFood(), a = s.food.targets, same = a.find((t) => t.user_id === row.user_id && t.starts_on === row.starts_on); if (same) Object.assign(same, row); else a.push({ id: uid(), ...row }); return dsave(s); }
  const c = await client(); must(await c.from('fp_targets').upsert(row, { onConflict: 'user_id,starts_on' }));
}
export async function deleteTarget(id) {
  if (DEMO) { const s = demoFood(); s.food.targets = s.food.targets.filter((t) => t.id !== id); return dsave(s); }
  const c = await client(); must(await c.from('fp_targets').delete().eq('id', id));
}
export async function foodLog(userId, from, to) {
  if (DEMO) { const u = userId === ME.user_id ? 'me' : userId; return demoFood().food.log.filter((f) => f.user_id === u && f.day >= from && f.day <= to); }
  const c = await client();
  return must(await c.from('fp_food_log').select('*').eq('user_id', userId).gte('day', from).lte('day', to).order('created_at')).map(foodRow);
}
export async function addFood(row) {
  if (DEMO) { const s = demoFood(); s.food.log.push({ id: uid(), user_id: 'me', created_at: new Date().toISOString(), brand: null, barcode: null, grams: null, per100: null, plan_id: null, ...row }); return dsave(s); }
  const c = await client(); must(await c.from('fp_food_log').insert({ ...row, user_id: ME.user_id }));
}
export async function updateFood(id, patch) {
  if (DEMO) { const s = demoFood(), f = s.food.log.find((x) => x.id === id); if (f) Object.assign(f, patch); return dsave(s); }
  const c = await client(); must(await c.from('fp_food_log').update(patch).eq('id', id));
}
export async function deleteFood(id) {
  if (DEMO) { const s = demoFood(); s.food.log = s.food.log.filter((x) => x.id !== id); return dsave(s); }
  const c = await client(); must(await c.from('fp_food_log').delete().eq('id', id));
}
/** Several foods at once (a saved meal, or a meal copied from yesterday). */
export async function addFoods(rows) {
  if (!rows.length) return;
  if (DEMO) { const s = demoFood(), at = new Date().toISOString(); for (const row of rows) s.food.log.push({ id: uid(), user_id: 'me', created_at: at, brand: null, barcode: null, grams: null, per100: null, plan_id: null, ...row }); return dsave(s); }
  const c = await client(); must(await c.from('fp_food_log').insert(rows.map((row) => ({ ...row, user_id: ME.user_id }))));
}

// ---------- Favourite foods and saved meals (supabase/008_saved_foods.sql) ----------
// One row each; `items` holds the foods as they go into the food log.
const FOOD_KEYS = ['name', 'brand', 'barcode', 'grams', 'kcal', 'protein', 'carbs', 'fat', 'per100'];
/** A logged food reduced to what is needed to log it again. */
export const foodItem = (f) => Object.fromEntries(FOOD_KEYS.map((k) => [k, f[k] ?? null]).map(([k, v]) => [k, ['kcal', 'protein', 'carbs', 'fat'].includes(k) ? +v || 0 : v]));
export const sameFood = (a, b) => (a.barcode || '') === (b.barcode || '') && a.name.trim().toLowerCase() === b.name.trim().toLowerCase();
export async function savedFoods() {
  if (DEMO) return (demoFood().food.saved || []).slice().sort((a, b) => (b.last_used || b.created_at).localeCompare(a.last_used || a.created_at));
  const c = await client();
  return must(await c.from('fp_saved_foods').select('*').eq('user_id', ME.user_id).order('last_used', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }));
}
export async function saveFavourite(f) {
  const row = { kind: 'food', name: f.name.slice(0, 120), meal: null, items: [foodItem(f)] };
  if (DEMO) { const s = demoFood(); (s.food.saved ||= []).push({ id: uid(), created_at: new Date().toISOString(), last_used: null, ...row }); return dsave(s); }
  const c = await client(); must(await c.from('fp_saved_foods').insert({ ...row, user_id: ME.user_id }));
}
export async function saveMeal(name, meal, foods) {
  const row = { kind: 'meal', name: name.slice(0, 120), meal, items: foods.slice(0, 30).map(foodItem) };
  if (DEMO) { const s = demoFood(); (s.food.saved ||= []).push({ id: uid(), created_at: new Date().toISOString(), last_used: null, ...row }); return dsave(s); }
  const c = await client(); must(await c.from('fp_saved_foods').insert({ ...row, user_id: ME.user_id }));
}
export async function deleteSaved(id) {
  if (DEMO) { const s = demoFood(); s.food.saved = (s.food.saved || []).filter((x) => x.id !== id); return dsave(s); }
  const c = await client(); must(await c.from('fp_saved_foods').delete().eq('id', id));
}
/** Logs a favourite or saved meal into a day and meal, and moves it to the top of the list. */
export async function useSaved(saved, day, meal) {
  await addFoods(saved.items.map((f) => ({ ...foodItem(f), day, meal })));
  const at = new Date().toISOString();
  if (DEMO) { const s = demoFood(), x = (s.food.saved || []).find((y) => y.id === saved.id); if (x) x.last_used = at; return dsave(s); }
  const c = await client(); await c.from('fp_saved_foods').update({ last_used: at }).eq('id', saved.id);
}

/** The member's own recent foods, newest first, one of each, for quick re-logging. */
export async function recentFoods(limit = 25) {
  const from = iso(addDays(new Date(), -60)), rows = await foodLog(ME.user_id, from, iso(addDays(new Date(), 1)));
  const seen = new Set(), out = [];
  for (const r of rows.slice().reverse()) { const k = (r.barcode || '') + '|' + r.name.toLowerCase(); if (seen.has(k)) continue; seen.add(k); out.push(r); if (out.length >= limit) break; }
  return out;
}
export async function mealPlans(userId, from, to) {
  if (DEMO) { const u = userId === ME.user_id ? 'me' : userId; return demoFood().food.plans.filter((p) => p.user_id === u && p.day >= from && p.day <= to).sort((a, b) => a.day.localeCompare(b.day) || MEALS.indexOf(a.meal) - MEALS.indexOf(b.meal) || a.sort - b.sort); }
  const c = await client();
  return must(await c.from('fp_meal_plans').select('*').eq('user_id', userId).gte('day', from).lte('day', to).order('day').order('sort'))
    .map((r) => ({ ...r, kcal: num(r.kcal), protein: num(r.protein), carbs: num(r.carbs), fat: num(r.fat) }))
    .sort((a, b) => a.day.localeCompare(b.day) || MEALS.indexOf(a.meal) - MEALS.indexOf(b.meal) || a.sort - b.sort);
}
export async function saveMealPlan(row) {
  if (DEMO) { const s = demoFood(), a = s.food.plans; if (row.id) Object.assign(a.find((p) => p.id === row.id) || {}, row); else a.push({ id: uid(), sort: Date.now(), ...row }); return dsave(s); }
  const c = await client(); const { id, ...rest } = row;
  must(await (id ? c.from('fp_meal_plans').update(rest).eq('id', id) : c.from('fp_meal_plans').insert({ sort: Math.floor(Date.now() / 1000), ...rest })));
}
export async function deleteMealPlan(id) {
  if (DEMO) { const s = demoFood(); s.food.plans = s.food.plans.filter((p) => p.id !== id); return dsave(s); }
  const c = await client(); must(await c.from('fp_meal_plans').delete().eq('id', id));
}
/** Copies meal-plan items onto other dates or another client. pairs: [{from: day, to: day}]. */
export async function copyMealPlans(fromUser, toUser, pairs, replace = false) {
  const days = pairs.map((p) => p.from).sort(), src = await mealPlans(fromUser, days[0], days[days.length - 1]);
  const rows = [];
  for (const { from, to } of pairs) for (const p of src.filter((x) => x.day === from))
    rows.push({ user_id: toUser, day: to, meal: p.meal, title: p.title, details: p.details, kcal: p.kcal, protein: p.protein, carbs: p.carbs, fat: p.fat, sort: p.sort });
  const targetsDays = pairs.map((p) => p.to);
  if (DEMO) {
    const s = demoFood();
    if (replace) s.food.plans = s.food.plans.filter((p) => !(p.user_id === toUser && targetsDays.includes(p.day)));
    s.food.plans.push(...rows.map((r) => ({ id: uid(), ...r }))); dsave(s); return rows.length;
  }
  const c = await client();
  if (replace) must(await c.from('fp_meal_plans').delete().eq('user_id', toUser).in('day', targetsDays));
  if (rows.length) must(await c.from('fp_meal_plans').insert(rows));
  return rows.length;
}
/** Coaches: one row per Burn client with their targets and how the week (Monday to Sunday) went. */
export async function burnSummary(from, to) {
  if (DEMO) {
    const s = demoFood(), p = s.portal, f = s.food;
    const nut = p.tracks.filter((t) => t.nutrition).map((t) => t.id);
    return p.people.filter((x) => x.status === 'active' && x.tracks.some((t) => nut.includes(t))).map((x) => {
      const t = targetOn(f.targets.filter((g) => g.user_id === x.user_id).sort((a, b) => b.starts_on.localeCompare(a.starts_on)), from);
      const logs = f.log.filter((l) => l.user_id === x.user_id && l.day >= from && l.day <= to);
      const byDay = {}; for (const l of logs) { const d = (byDay[l.day] ||= { kcal: 0, protein: 0, carbs: 0, fat: 0 }); for (const k of ['kcal', 'protein', 'carbs', 'fat']) d[k] += l[k]; }
      const dd = Object.values(byDay), avg = (k) => (dd.length ? Math.round(dd.reduce((a, b) => a + b[k], 0) / dd.length) : null);
      const ws = p.workouts.filter((w) => nut.includes(w.track_id) && w.tracked && w.published && w.day >= from && w.day <= to);
      const done = ws.filter((w) => p.scores.some((sc) => sc.workout_id === w.id && sc.user === (x.user_id === 'me' ? 'me' : x.user_id))).length;
      const last = f.log.filter((l) => l.user_id === x.user_id).map((l) => l.day).sort().pop() || null;
      return { user_id: x.user_id, name: x.name.replace(' (you, in this demo)', ''), email: x.email, avatar_url: null, programmes: 'The Burn',
        kcal_week: t?.kcal_week ?? null, kcal_target: t?.kcal ?? null, protein_target: t?.protein ?? null, carbs_target: t?.carbs ?? null, fat_target: t?.fat ?? null,
        week_kcal: dd.reduce((a, b) => a + b.kcal, 0), days_logged: dd.length, avg_kcal: avg('kcal'), avg_protein: avg('protein'), avg_carbs: avg('carbs'), avg_fat: avg('fat'),
        sessions_set: ws.length, sessions_done: x.user_id === 'u1' ? 0 : done || (x.user_id === 'me' ? 0 : Math.min(ws.length, 2)), last_logged: last,
        ...demoSteps(f.activity || [], x.user_id, from, to, t), ...demoBody(f, x.user_id, to) };
    });
  }
  const c = await client();
  return must(await c.rpc('fp_burn_summary', { p_from: from, p_to: to })).map((r) => ({ ...r, week_kcal: num(r.week_kcal), avg_kcal: num(r.avg_kcal), avg_protein: num(r.avg_protein), avg_carbs: num(r.avg_carbs), avg_fat: num(r.avg_fat), avg_steps: num(r.avg_steps), avg_active_kcal: num(r.avg_active_kcal) }));
}
// Weight and body fat for the demo dashboard, as fp_burn_summary works them out.
function demoBody(f, user, to) {
  const block = iso(addDays(monday(), -7)), w = (f.weighins || []).filter((x) => x.user_id === user && x.day <= to).sort((a, b) => a.day.localeCompare(b.day));
  const fromBlock = w.filter((x) => x.day >= block), sf = (f.skinfolds || []).filter((x) => x.user_id === user);
  return { block_start: block, block_weeks: 6, weight_start: fromBlock[0]?.weight_kg ?? null, weight_now: w.at(-1)?.weight_kg ?? null,
    bf_start: sf.find((x) => x.stage === 'start')?.body_fat ?? null, bf_end: sf.find((x) => x.stage === 'end')?.body_fat ?? null };
}
// Steps for the demo dashboard: finished days only (today isn't over), as the database does.
function demoSteps(activity, user, from, to, t) {
  const today = iso(new Date()), rows = activity.filter((a) => a.user_id === user && a.day >= from && a.day <= to && a.day < today);
  const avg = (k) => (rows.length ? Math.round(rows.reduce((a, b) => a + b[k], 0) / rows.length) : null);
  return { steps_target: t?.steps ?? null, avg_steps: avg('steps'), avg_active_kcal: avg('active_kcal'), days_synced: rows.length,
    last_synced: activity.filter((a) => a.user_id === user).map((a) => a.day).sort().pop() || null };
}

// ---------- Activity from Apple Health (The Burn) ----------
// The iPhone app reads steps, active calories and workouts from Apple Health with the member's
// permission and saves one row a day (supabase/006_activity.sql). Same access rules as the food log.
const actRow = (r) => ({ ...r, steps: +r.steps || 0, active_kcal: num(r.active_kcal) || 0, workouts: +r.workouts || 0, workout_min: +r.workout_min || 0 });
export async function activity(userId, from, to) {
  if (DEMO) { const u = userId === ME.user_id ? 'me' : userId; return (demoFood().food.activity || []).filter((a) => a.user_id === u && a.day >= from && a.day <= to).sort((a, b) => a.day.localeCompare(b.day)); }
  const c = await client();
  return must(await c.from('fp_activity').select('*').eq('user_id', userId).gte('day', from).lte('day', to).order('day')).map(actRow);
}
/** Saves the member's own days (from Apple Health), replacing what was there for those days. */
export async function saveActivity(days) {
  if (!days.length) return;
  const stamp = new Date().toISOString();
  if (DEMO) {
    const s = demoFood(), a = (s.food.activity ||= []);
    for (const d of days) { const ex = a.find((x) => x.user_id === 'me' && x.day === d.day); if (ex) Object.assign(ex, d, { updated_at: stamp }); else a.push({ user_id: 'me', source: 'apple_health', ...d, updated_at: stamp }); }
    return dsave(s);
  }
  const c = await client();
  must(await c.from('fp_activity').upsert(days.map((d) => ({ ...d, user_id: ME.user_id, source: 'apple_health', updated_at: stamp })), { onConflict: 'user_id,day' }));
}
/** Removes everything the member has synced from Apple Health. */
export async function deleteMyActivity() {
  if (DEMO) { const s = demoFood(); s.food.activity = (s.food.activity || []).filter((a) => a.user_id !== 'me'); return dsave(s); }
  const c = await client(); must(await c.from('fp_activity').delete().eq('user_id', ME.user_id));
}

// ---------- Weigh-ins and caliper tests (supabase/009_body_comp.sql) ----------
// Weigh-ins: the member or a coach, one a day. Caliper tests: coaches only, start and end of a block;
// the database works out body fat % (js/bodyfat.js does the same sum for the preview and demo).
const wRow = (r) => ({ ...r, weight_kg: num(r.weight_kg) });
const sfRow = (r) => ({ ...r, weight_kg: num(r.weight_kg), body_fat: num(r.body_fat) });
const dUser = (userId) => (userId === ME.user_id ? 'me' : userId);
export async function weighins(userId, from, to) {
  if (DEMO) return (demoFood().food.weighins || []).filter((w) => w.user_id === dUser(userId) && w.day >= from && w.day <= to).sort((a, b) => a.day.localeCompare(b.day));
  const c = await client();
  return must(await c.from('fp_weighins').select('*').eq('user_id', userId).gte('day', from).lte('day', to).order('day')).map(wRow);
}
export async function saveWeighin(userId, day, weightKg) {
  if (DEMO) { const s = demoFood(), a = (s.food.weighins ||= []), u = dUser(userId), ex = a.find((w) => w.user_id === u && w.day === day); if (ex) ex.weight_kg = weightKg; else a.push({ id: uid(), user_id: u, day, weight_kg: weightKg }); return dsave(s); }
  const c = await client(); must(await c.from('fp_weighins').upsert({ user_id: userId, day, weight_kg: weightKg }, { onConflict: 'user_id,day' }));
}
export async function deleteWeighin(id) {
  if (DEMO) { const s = demoFood(); s.food.weighins = (s.food.weighins || []).filter((w) => w.id !== id); return dsave(s); }
  const c = await client(); must(await c.from('fp_weighins').delete().eq('id', id));
}
export async function skinfolds(userId) {
  if (DEMO) return (demoFood().food.skinfolds || []).filter((x) => x.user_id === dUser(userId)).sort((a, b) => b.block_start.localeCompare(a.block_start));
  const c = await client();
  return must(await c.from('fp_skinfolds').select('*').eq('user_id', userId).order('block_start', { ascending: false })).map(sfRow);
}
/** Adds or replaces the start or end test of a block; returns it with body_fat worked out. */
export async function saveSkinfold(row) {
  if (DEMO) {
    const { bodyFat } = await import('./bodyfat.js');
    const s = demoFood(), a = (s.food.skinfolds ||= []), u = dUser(row.user_id), bf = bodyFat(row.protocol, row.sex, row.age, row.sites);
    if (bf == null) throw new Error('Fill in every skinfold for this method, in mm.');
    const ex = a.find((x) => x.user_id === u && x.block_start === row.block_start && x.stage === row.stage), out = { ...row, user_id: u, body_fat: bf };
    if (ex) Object.assign(ex, out); else a.push({ id: uid(), ...out }); dsave(s); return out;
  }
  const c = await client();
  return sfRow(must(await c.from('fp_skinfolds').upsert(row, { onConflict: 'user_id,block_start,stage' }).select().single()));
}
export async function deleteSkinfold(id) {
  if (DEMO) { const s = demoFood(); s.food.skinfolds = (s.food.skinfolds || []).filter((x) => x.id !== id); return dsave(s); }
  const c = await client(); must(await c.from('fp_skinfolds').delete().eq('id', id));
}

// ---------- Water (supabase/010_water.sql): glasses a day ----------
export async function water(userId, from, to) {
  if (DEMO) return (demoFood().food.water || []).filter((w) => w.user_id === dUser(userId) && w.day >= from && w.day <= to);
  const c = await client();
  return must(await c.from('fp_water').select('day, glasses').eq('user_id', userId).gte('day', from).lte('day', to));
}
export async function setWater(day, glasses) {
  if (DEMO) { const s = demoFood(), a = (s.food.water ||= []), ex = a.find((w) => w.user_id === 'me' && w.day === day); if (ex) ex.glasses = glasses; else a.push({ user_id: 'me', day, glasses }); return dsave(s); }
  const c = await client(); must(await c.from('fp_water').upsert({ user_id: ME.user_id, day, glasses, updated_at: new Date().toISOString() }, { onConflict: 'user_id,day' }));
}

export async function burnConfig() {
  if (DEMO) return { ...demoFood().food.config };
  const c = await client(); return must(await c.from('fp_burn_config').select('*').eq('id', 1).maybeSingle()) || {};
}
export async function saveBurnConfig(cfg) {
  if (DEMO) { const s = demoFood(); Object.assign(s.food.config, cfg); return dsave(s); }
  const c = await client(); must(await c.from('fp_burn_config').update({ ...cfg, updated_at: new Date().toISOString() }).eq('id', 1));
}

// ---------- Beta feedback ----------
// supabase/014_feedback.sql. Members send one bug or one suggestion at a time, with an optional
// screenshot in the private fp-feedback bucket; admins set a status and can reply.
export const FEEDBACK_STATUS = { new: 'New', looking: 'Looking at it', answered: 'Answered', planned: 'Planned', fixed: 'Fixed', wontfix: "Won't do" };
function demoFeedback() {
  const s = demo();
  if (!s.feedback) {
    s.feedback = [
      { id: 'f1', user_id: 'u1', name: 'Eilidh S.', email: 'eilidhs@example.com', kind: 'bug', area: 'Leaderboard', severity: 'annoying', body: 'My partner\'s name got cut off on the leaderboard on my phone.', context: { device: 'iPhone', browser: 'Safari', mode: 'Home Screen', tab: 'Training', screen: '390×844' }, status: 'answered', reply: 'Thanks, looking at it this week.', thread: [{ from: 'gym', body: 'Thanks, looking at it this week.', at: new Date(Date.now() - 864e5).toISOString() }], created_at: new Date(Date.now() - 2 * 864e5).toISOString(), updated_at: new Date(Date.now() - 864e5).toISOString() },
      { id: 'f2', user_id: 'u3', name: 'Isla K.', email: 'islak@example.com', kind: 'idea', area: 'PBs', severity: null, body: 'Could PBs show a little graph of how they\'ve gone up?', context: { device: 'Android', browser: 'Chrome', mode: 'Browser', tab: 'PBs', screen: '412×915' }, status: 'new', reply: null, created_at: new Date(Date.now() - 3 * 36e5).toISOString() },
    ];
    dsave(s);
  }
  return s;
}
export async function sendFeedback({ kind, area, severity, body, file, context }) {
  if (DEMO) {
    const s = demoFeedback();
    s.feedback.unshift({ id: uid(), user_id: 'me', name: s.portal.me.name, email: 'you@example.com', kind, area, severity: kind === 'bug' ? severity : null, body, context, status: 'new', reply: null, created_at: new Date().toISOString(), screenshot: file ? 'demo' : null });
    return dsave(s);
  }
  const c = await client();
  let screenshot = null;
  if (file) {
    const { blob } = await compress(file, 1600, 0.8);
    const path = `${ME.user_id}/${uid()}.jpg`;
    must(await c.storage.from('fp-feedback').upload(path, blob, { contentType: 'image/jpeg' }));
    screenshot = path;
  }
  must(await c.from('fp_feedback').insert({ kind, area, severity: kind === 'bug' ? severity : null, body, screenshot, context }));
  c.functions.invoke('fp-feedback-alert', { body: {} }).catch(() => {}); // emails Geed; never holds the member up
}
export async function myFeedback() {
  if (DEMO) return demoFeedback().feedback.filter((f) => f.user_id === 'me');
  const c = await client();
  return must(await c.from('fp_feedback').select('id,kind,area,severity,body,status,reply,thread,created_at,updated_at').eq('user_id', ME.user_id).order('created_at', { ascending: false }).limit(30));
}
export async function allFeedback() {
  if (DEMO) return demoFeedback().feedback.map((f) => ({ ...f }));
  const c = await client();
  return must(await c.from('fp_feedback').select('*').order('created_at', { ascending: false }).limit(500));
}
export async function setFeedback(id, status, reply) {
  // A reply is added to the report's thread (the database keeps the earlier ones), and a report that was
  // New or Looking at it becomes Answered. An empty reply box just changes the status.
  if (DEMO) {
    const s = demoFeedback(), f = s.feedback.find((x) => x.id === id), at = new Date().toISOString();
    if (reply && reply !== f.reply) { f.thread = [...(f.thread || []), { from: 'gym', body: reply, at }]; f.reply = reply; if (['new', 'looking'].includes(status)) status = 'answered'; }
    Object.assign(f, { status, updated_at: at }); return dsave(s);
  }
  const c = await client();
  must(await c.from('fp_feedback').update(reply ? { status, reply } : { status }).eq('id', id));
}
export async function deleteFeedback(row) {
  if (DEMO) { const s = demoFeedback(); s.feedback = s.feedback.filter((f) => f.id !== row.id); return dsave(s); }
  const c = await client();
  if (row.screenshot) await c.storage.from('fp-feedback').remove([row.screenshot]).catch(() => {});
  must(await c.from('fp_feedback').delete().eq('id', row.id));
}
/** A link to a report's screenshot that works for 10 minutes (the bucket is private). */
export async function feedbackShot(path) {
  if (DEMO || !path) return '';
  const c = await client();
  const { data } = await c.storage.from('fp-feedback').createSignedUrl(path, 600);
  return data?.signedUrl || '';
}
