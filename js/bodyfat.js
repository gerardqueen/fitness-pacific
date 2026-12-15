// Body fat % from caliper skinfolds, the same sums as public.fp_body_fat in supabase/009_body_comp.sql
// (the database's figure is the one saved; this one is the live preview while the coach types).
// Body density from the method's equation, then Siri (1956): % fat = 495 / density - 450.

export const METHODS = [
  ['jp3', '3 sites', 'Jackson-Pollock'],
  ['jp7', '7 sites', 'Jackson-Pollock'],
  ['dw4', '4 sites', 'Durnin-Womersley'],
];
export const SITE_LABEL = {
  chest: 'Chest', midaxillary: 'Midaxillary', triceps: 'Triceps', subscapular: 'Subscapular',
  abdomen: 'Abdomen', suprailiac: 'Suprailiac', thigh: 'Thigh', biceps: 'Biceps',
};
export function sitesFor(protocol, sex) {
  if (protocol === 'jp3') return sex === 'male' ? ['chest', 'abdomen', 'thigh'] : ['triceps', 'suprailiac', 'thigh'];
  if (protocol === 'jp7') return ['chest', 'midaxillary', 'triceps', 'subscapular', 'abdomen', 'suprailiac', 'thigh'];
  return ['biceps', 'triceps', 'subscapular', 'suprailiac'];
}
// Durnin & Womersley (1974): density = c - m x log10(sum of 4), by sex and age band (from 16, 17, 20, 30, 40, 50).
const DW = {
  male: [[16, 1.1533, 0.0643], [17, 1.1620, 0.0630], [20, 1.1631, 0.0632], [30, 1.1422, 0.0544], [40, 1.1620, 0.0700], [50, 1.1715, 0.0779]],
  female: [[16, 1.1369, 0.0598], [17, 1.1549, 0.0678], [20, 1.1599, 0.0717], [30, 1.1423, 0.0632], [40, 1.1333, 0.0612], [50, 1.1339, 0.0645]],
};
/** Body fat % to one decimal, or null while a site is missing. */
export function bodyFat(protocol, sex, age, sites) {
  const need = sitesFor(protocol, sex), vals = need.map((k) => +sites?.[k]);
  if (!(age >= 16 && age <= 90) || vals.some((v) => !(v > 0 && v <= 100))) return null;
  const s = vals.reduce((a, b) => a + b, 0);
  let bd;
  if (protocol === 'jp7') bd = sex === 'male' ? 1.112 - 0.00043499 * s + 0.00000055 * s * s - 0.00028826 * age : 1.097 - 0.00046971 * s + 0.00000056 * s * s - 0.00012828 * age;
  else if (protocol === 'jp3') bd = sex === 'male' ? 1.10938 - 0.0008267 * s + 0.0000016 * s * s - 0.0002574 * age : 1.0994921 - 0.0009929 * s + 0.0000023 * s * s - 0.0001392 * age;
  else { const [, c, m] = DW[sex].filter(([a]) => a <= Math.max(age, 16)).pop(); bd = c - m * Math.log10(s); }
  return Math.round((495 / bd - 450) * 10) / 10;
}
export const kg = (v) => `${(Math.round(v * 10) / 10).toFixed(1)} kg`;
/** 82.4 → "12st 13lb", for anyone who thinks in stone. */
export function stone(v) { const lb = Math.round(v / 0.45359237); return `${Math.floor(lb / 14)}st ${lb % 14}lb`; }
