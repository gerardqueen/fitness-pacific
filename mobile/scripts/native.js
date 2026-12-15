// Native-only extras for the app, bundled into www/js/native.js by build.mjs and loaded before the
// members page script. The website never loads this file, so js/food.js only uses the native scanner
// and js/health.js only offers Apple Health when window.FPNative is there.
import { CapacitorBarcodeScanner } from '@capacitor/barcode-scanner';
import { Health } from 'capacitor-health';
import { LocalNotifications } from '@capacitor/local-notifications';

// Local date (the phone's time zone) as YYYY-MM-DD.
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const clamp = (v, max) => Math.max(0, Math.min(max, Math.round(+v || 0)));

window.FPNative = {
  scanBarcode: (options) => CapacitorBarcodeScanner.scanBarcode(options),

  // Local notifications for the evening "you've not logged today" reminder (js/reminder.js).
  notify: {
    allowed: async () => (await LocalNotifications.checkPermissions()).display === 'granted',
    ask: async () => (await LocalNotifications.requestPermissions()).display === 'granted',
    schedule: (list) => LocalNotifications.schedule({ notifications: list.map((n) => ({ ...n, schedule: { at: n.at, allowWhileIdle: true } })) }),
    cancel: (ids) => LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) }),
  },

  health: {
    available: async () => (await Health.isHealthAvailable()).available,
    // Read only: steps, active calories and workouts. Nothing is written to Apple Health.
    request: () => Health.requestHealthPermissions({ permissions: ['READ_STEPS', 'READ_ACTIVE_CALORIES', 'READ_WORKOUTS'] }),

    /** One row per day for the last n days (today included): {day, steps, active_kcal, workouts,
     * workout_min}. Days with nothing at all are left out, so turning access off in Health (which
     * makes iOS return nothing rather than an error) never overwrites real days with zeros. */
    async daily(n = 14) {
      const end = new Date(); end.setHours(0, 0, 0, 0); end.setDate(end.getDate() + 1);
      const start = new Date(end); start.setDate(start.getDate() - n);
      const range = { startDate: start.toISOString(), endDate: end.toISOString(), bucket: 'day' };
      const [steps, active, wk] = await Promise.all([
        Health.queryAggregated({ ...range, dataType: 'steps' }).catch(() => ({ aggregatedData: [] })),
        Health.queryAggregated({ ...range, dataType: 'active-calories' }).catch(() => ({ aggregatedData: [] })),
        Health.queryWorkouts({ startDate: range.startDate, endDate: range.endDate, includeHeartRate: false, includeRoute: false, includeSteps: false }).catch(() => ({ workouts: [] })),
      ]);
      const days = {};
      const at = (when) => (days[ymd(new Date(when))] ||= { steps: 0, active_kcal: 0, workouts: 0, workout_min: 0 });
      for (const s of steps.aggregatedData || []) if (s.value > 0) at(s.startDate).steps += s.value;
      for (const s of active.aggregatedData || []) if (s.value > 0) at(s.startDate).active_kcal += s.value;
      for (const w of wk.workouts || []) { const d = at(w.startDate); d.workouts += 1; d.workout_min += (+w.duration || 0) / 60; }
      return Object.entries(days)
        .filter(([, d]) => d.steps || d.active_kcal || d.workouts)
        .map(([day, d]) => ({ day, steps: clamp(d.steps, 200000), active_kcal: clamp(d.active_kcal, 20000), workouts: clamp(d.workouts, 50), workout_min: clamp(d.workout_min, 1440) }))
        .sort((a, b) => a.day.localeCompare(b.day));
    },
  },
};
