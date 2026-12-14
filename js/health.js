// Apple Health for members on The Burn, in the iPhone app only. window.FPNative.health comes from
// mobile/scripts/native.js, which the website never loads, so on the web canHealth() is false and
// members just see what their phone has already synced.
// The member switches it on once (iOS then asks which data to share). After that the app reads the
// last 14 days each time it opens or comes back to the front, at most every 10 minutes, and saves
// one row a day: steps, active calories, workouts and workout minutes. Nothing is written to Health.
import * as db from './portal.js';

const KEY = 'fp.health';
const GAP = 10 * 60e3;
let last = 0, running = null;

export const canHealth = () => !!window.FPNative?.health;
export function isOn() { try { return localStorage.getItem(KEY) === 'on'; } catch { return false; } }
function setOn(v) { try { if (v) localStorage.setItem(KEY, 'on'); else localStorage.removeItem(KEY); } catch { /* private mode */ } }
export const lastSync = () => last;

/** Asks iOS for permission and syncs straight away. iOS only asks once: after that the choice is
 * changed in Settings → Health → Data Access & Devices → Fitness Pacific. */
export async function connect() {
  const h = window.FPNative.health;
  if (!(await h.available())) throw new Error("Apple Health isn't available on this device.");
  await h.request();
  setOn(true); last = 0;
  return sync(true);
}

/** Stops syncing from this phone. Optionally removes what was already sent. */
export async function disconnect(removeSynced) {
  setOn(false);
  if (removeSynced) await db.deleteMyActivity();
}

/** Reads the last 14 days from Health and saves them. Returns the number of days saved, or null if
 * it didn't run (not in the app, not switched on, or synced in the last 10 minutes). */
export async function sync(force = false) {
  if (!canHealth() || !isOn()) return null;
  if (running) return running;
  if (!force && Date.now() - last < GAP) return null;
  running = (async () => {
    try {
      const days = await window.FPNative.health.daily(14);
      await db.saveActivity(days);
      last = Date.now();
      return days.length;
    } finally { running = null; }
  })();
  return running;
}
