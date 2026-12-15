// The evening reminder for members on The Burn, in the iPhone app only (window.FPNative.notify comes
// from mobile/scripts/native.js). The member picks a time or Off on the Nutrition tab. The app keeps
// one reminder booked for each of the next 7 evenings; whenever it opens and today already has food
// logged, today's is cancelled, so it only nudges people who haven't logged. (Food logged on the
// website instead of the app doesn't cancel it until the app is next opened.)
const KEY = 'fp.remind';
const IDS = [7101, 7102, 7103, 7104, 7105, 7106, 7107];
export const TIMES = ['18:00', '19:00', '19:30', '20:00', '20:30', '21:00'];
export const canRemind = () => !!window.FPNative?.notify;
export function remindAt() { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } }
function setAt(v) { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch { /* private mode */ } }

/** Rebooks the next 7 evenings. loggedToday: whether today already has food in it. */
export async function refresh(loggedToday) {
  if (!canRemind()) return;
  const n = window.FPNative.notify, at = remindAt();
  await n.cancel(IDS).catch(() => {});
  if (!at || !(await n.allowed().catch(() => false))) return;
  const [h, m] = at.split(':').map(Number), now = new Date(), list = [];
  for (let i = 0; i < 7; i++) {
    const when = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, h, m);
    if (i === 0 && (loggedToday || when <= now)) continue;
    list.push({ id: IDS[i], title: 'Fitness Pacific', body: "You've not logged any food today. Saved meals and Same as yesterday make it a few taps.", at: when });
  }
  if (list.length) await n.schedule(list).catch(() => {});
}

/** Turns it on at a time (asking iOS for permission the first time) or off (''). Returns false if iOS said no. */
export async function set(at, loggedToday) {
  if (at && !(await window.FPNative.notify.ask().catch(() => false))) { setAt(''); await refresh(loggedToday); return false; }
  setAt(at); await refresh(loggedToday); return true;
}
