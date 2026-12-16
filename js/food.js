// Food lookups for The Burn's food log: Open Food Facts (free, open database of packaged food,
// strong on UK supermarket products) by barcode or by name, and a barcode scanner.
// In the iPhone app the scanner is the native camera scanner (@capacitor/barcode-scanner);
// on the website it uses the browser's own barcode reader where there is one (Chrome, Edge,
// Android), and otherwise the member types the number under the barcode.

const OFF = 'https://world.openfoodfacts.org';
const FIELDS = 'code,product_name,product_name_en,generic_name,brands,nutriments,serving_quantity,serving_size,quantity';
const n1 = (v) => (v == null || v === '' || !Number.isFinite(+v) ? null : Math.round(+v * 10) / 10);

/** Turns an Open Food Facts product into what the food log needs: values per 100 g. */
export function fromOff(p) {
  if (!p) return null;
  const nu = p.nutriments || {};
  let kcal = n1(nu['energy-kcal_100g']);
  if (kcal == null && nu.energy_100g != null) kcal = n1(+nu.energy_100g / 4.184); // kJ only
  if (kcal == null && nu['energy-kj_100g'] != null) kcal = n1(+nu['energy-kj_100g'] / 4.184);
  const name = String(p.product_name_en || p.product_name || p.generic_name || '').trim();
  if (!name || kcal == null) return null;
  const serving = n1(p.serving_quantity);
  return {
    name: name.slice(0, 120),
    brand: String(p.brands || '').split(',')[0].trim().slice(0, 80) || null,
    barcode: /^\d{6,14}$/.test(String(p.code || '')) ? String(p.code) : null,
    per100: { kcal, protein: n1(nu.proteins_100g) ?? 0, carbs: n1(nu.carbohydrates_100g) ?? 0, fat: n1(nu.fat_100g) ?? 0 },
    serving_g: serving && serving > 0 && serving < 2000 ? serving : null,
    serving_label: p.serving_size || null,
  };
}

async function getJson(url) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { Accept: 'application/json' } });
    if (r.status === 404) return null;
    if (r.status === 429) throw new Error('The food database is busy. Please try again in a minute.');
    if (!r.ok) throw new Error('The food database did not answer. Please try again.');
    return await r.json();
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('The food database took too long to answer. Check your signal and try again.');
    if (e instanceof TypeError) throw new Error('Could not reach the food database. Check your signal and try again.');
    throw e;
  } finally { clearTimeout(t); }
}

/** Looks a barcode up. Returns null when Open Food Facts doesn't have it (or has no calories for it). */
export async function byBarcode(code) {
  code = String(code || '').replace(/\D/g, '');
  if (!/^\d{6,14}$/.test(code)) throw new Error('That doesn\'t look like a barcode number.');
  const j = await getJson(`${OFF}/api/v2/product/${code}.json?fields=${FIELDS}`);
  if (!j || j.status === 0 || !j.product) return null;
  return fromOff({ code, ...j.product });
}

/** Searches by name, UK products first. */
export async function search(q) {
  q = String(q || '').trim(); if (q.length < 2) return [];
  const params = new URLSearchParams({ search_terms: q, search_simple: '1', action: 'process', json: '1', page_size: '30', fields: FIELDS, sort_by: 'unique_scans_n' });
  const uk = new URLSearchParams(params); uk.set('tagtype_0', 'countries'); uk.set('tag_contains_0', 'contains'); uk.set('tag_0', 'united-kingdom');
  let j = await getJson(`${OFF}/cgi/search.pl?${uk}`);
  let out = (j?.products || []).map(fromOff).filter(Boolean);
  if (out.length < 5) { j = await getJson(`${OFF}/cgi/search.pl?${params}`); const more = (j?.products || []).map(fromOff).filter(Boolean); out = out.concat(more.filter((m) => !out.some((o) => o.barcode && o.barcode === m.barcode))); }
  return out.slice(0, 30);
}

/** Values for a portion in grams, from values per 100 g. */
export const portion = (per100, grams) => {
  const f = (+grams || 0) / 100, r = (v) => Math.round((+v || 0) * f * 10) / 10;
  return { kcal: Math.round((+per100.kcal || 0) * f), protein: r(per100.protein), carbs: r(per100.carbs), fat: r(per100.fat) };
};

// ---------- Barcode scanner ----------
// window.FPNative is added by the app build only (mobile/scripts/native.js); websites never have it.
const native = () => window.Capacitor?.isNativePlatform?.() && window.FPNative?.scanBarcode ? window.FPNative : null;
/** Whether this device can scan with the camera: the app always can, and so can any browser with a camera. */
export const canScan = () => !!native() || !!navigator.mediaDevices?.getUserMedia;

// Browsers with a built-in barcode reader (Chrome on Android) use it. Safari on iPhone and iPad has none,
// so they get the same reader in WebAssembly (barcode-detector, built on ZXing), loaded only when someone
// first scans. Its decoder file (~1 MB) comes from the same CDN, pinned to this version.
const PONYFILL = 'https://cdn.jsdelivr.net/npm/barcode-detector@3.2.6/ponyfill/+esm';
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'];
let detectorP = null;
function detector() {
  return (detectorP ||= (async () => {
    if ('BarcodeDetector' in window) {
      const have = await window.BarcodeDetector.getSupportedFormats?.().catch(() => []) || [];
      if (have.includes('ean_13')) return new window.BarcodeDetector({ formats: FORMATS.filter((f) => have.includes(f)) });
    }
    const { BarcodeDetector } = await import(PONYFILL);
    return new BarcodeDetector({ formats: FORMATS });
  })().catch((e) => { detectorP = null; throw e; }));
}

/**
 * Opens the camera and resolves with the barcode number, or '' if the person cancels.
 * Throws if there is no scanner on this device (the caller then asks them to type it).
 */
export async function scan() {
  const n = native();
  if (n) {
    try {
      // hint 17 = any format; cameraDirection 1 = back; scanOrientation 3 = follow the phone.
      const r = await n.scanBarcode({ hint: 17, scanInstructions: 'Point the camera at the barcode', scanButton: false, scanText: ' ', cameraDirection: 1, scanOrientation: 3 });
      return String(r?.ScanResult || '').trim();
    } catch (e) {
      if (/cancel/i.test(e?.message || '')) return '';
      if (/permission|denied|not authori/i.test(e?.message || '')) throw new Error('The app needs camera access to scan. Turn it on in Settings → Fitness Pacific → Camera.');
      throw e;
    }
  }
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('no-scanner');
  return webScan();
}

async function webScan() {
  const reader = detector(); // starts loading while the camera opens
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
    .catch(() => { throw new Error('Camera access was blocked. Allow the camera for this site, or type the barcode number.'); });
  const box = document.createElement('div');
  box.className = 'scanbox';
  box.innerHTML = '<div class="scanwin"><video playsinline muted autoplay></video><span class="scanline"></span></div><p>Point the camera at the barcode</p><button type="button" class="btn ghost">Cancel</button>';
  document.body.append(box);
  const video = box.querySelector('video'); video.srcObject = stream; await video.play().catch(() => {});
  return new Promise((resolve) => {
    let done = false;
    const stop = (v) => { if (done) return; done = true; stream.getTracks().forEach((t) => t.stop()); box.remove(); resolve(v); };
    box.querySelector('button').onclick = () => stop('');
    let det = null;
    reader.then((d) => { det = d; }).catch(() => { if (done) return; box.querySelector('p').textContent = "The scanner couldn't load. Check your signal, or cancel and type the number."; });
    const tick = async () => {
      if (done) return;
      if (!det || video.readyState < 2) return setTimeout(tick, 200);
      try { const codes = await det.detect(video); const c = codes.find((x) => /^\d{6,14}$/.test(x.rawValue)); if (c) return stop(c.rawValue); } catch { /* frame not ready */ }
      setTimeout(tick, 180);
    };
    tick();
  });
}
