// Fitness Pacific website: settings.
// This site gets its own Supabase project (fitness-pacific), separate from every other site.
// Until its address and publishable key go in below, the whole site runs in demo mode: the public
// page shows the built-in content and the members area is a demo that saves nothing.
// The publishable key is meant to be public: the database rules in supabase/001_site.sql and
// 002_portal.sql decide what the public and each signed-in person can read and write.
export const SUPABASE_URL = '';
export const SUPABASE_ANON_KEY = '';

// Demo mode: add ?demo to the address (or blank the URL above) and nothing touches the
// database. The admin page opens without a login and changes stay in that browser only.
// Emailed links (confirm sign-up, reset password) can't open inside the app, so they land on
// the members page on the website.
export const WEB_APP_URL = 'https://gerardqueen.github.io/fitness-pacific/app.html';

// App mode: inside the iPhone or Android app, or add ?app to the members page on the website to
// see it. Everyone, coaches and admins included, gets the member view there; programming and
// admin tools stay on the website.
export const NATIVE = !!(typeof window !== 'undefined' && window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
export const APP = NATIVE || new URLSearchParams(location.search).has('app');

export const DEMO = !SUPABASE_URL || new URLSearchParams(location.search).has('demo');
