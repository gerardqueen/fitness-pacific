# Fitness Pacific website

Fitness Pacific, Kirkcaldy: a one-page landing site, a staff login for the website content, and a members area
(programming, scores, leaderboards, PBs, The Burn). Plain HTML, CSS and JavaScript: no build step.
GitHub Pages publishes it from `main` through `.github/workflows/deploy.yml`.

This repo used to hold an earlier React/Vite version; that is in the git history if it is ever needed.

| File | What it is |
|---|---|
| `index.html`, `js/site.js` | The public page: timetable, coaches, membership options, programming, enquiry form, social links |
| `admin.html`, `js/admin.js` | Admin login (with "Forgot password?") and editors for everything on the page |
| `app.html`, `js/app.js`, `js/portal.js` | Members portal: programming with each member's own numbers, scores and opt-in leaderboard, PBs, bookings; programming editor for coaches; people and programmes for admins |
| `js/data.js` | Reads and writes Supabase; falls back to demo mode |
| `js/defaults.js` | Starting content, also used if the database can't be reached |
| `supabase/001_site.sql` | Tables, access rules, photo storage and starting content |
| `supabase/functions/fp-enquiry-alert` | Emails each new enquiry to the contact email through Resend |
| `supabase/002_portal.sql` | Members portal: people, programmes, workouts, scores, PBs, bookings and their access rules |
| `supabase/003_benchmarks.sql` | Tracked lifts and tests (coaches manage the list) and each member's dated results |
| `supabase/functions/fp-teamup` | TeamUp link (membership check, bookings). Off until the secret `FP_TEAMUP_TOKEN` is set |

## Try it without a database

Serve the folder (`python3 -m http.server`) and open `index.html?demo`, `admin.html?demo` and
`app.html?demo=member` (or `coach`, or `admin`).
Demo mode needs no login and keeps changes in that browser only.

## Where it runs

GitHub Pages serves the files: https://gerardqueen.github.io/fitness-pacific/. The database, sign-in,
photos and functions are the Supabase project **fitness-pacific** (London, free plan, in "gerardqueen's
Org"; its address and publishable key are in `js/config.js`). It shares nothing with any other site.
All four `supabase/*.sql` files have been run there (9 Dec 2026), and the Site URL and redirect URLs
(`app.html`, `admin.html`) are set.

Functions: `fp-enquiry-alert` and `fp-teamup` are deployed with "Verify JWT with legacy secret" **off**
(the browser sends the publishable key, which is not a JWT; `fp-teamup` checks the signed-in person
itself). Secrets set: `FP_ALERT_TO`, `FP_SITE_URL`. Still to add: `RESEND_API_KEY` (and `FP_TEAMUP_TOKEN`
when the gym makes one).

**Sign-up emails need custom SMTP.** Supabase's built-in sender only delivers to members of the
Supabase organisation (so Gerard's confirmation works) and only a couple an hour. Members and Quentin
won't get confirmation or reset emails until Authentication → Emails → SMTP Settings has a provider
(Resend with a verified domain, or Brevo with a verified sender address). Until then an admin can
add someone by hand: Authentication → Users → Add user → Create new user, with "Auto confirm user".

Free plan note: Supabase pauses a free project after a week with no use at all. A gym using it daily
won't hit that, but over a long quiet spell it would need restoring from the dashboard.

## Go live (done for fitness-pacific; kept for rebuilding elsewhere)

1. **GitHub Pages:** push this folder to a repo and turn Pages on for the `main` branch.
2. **Database:** in Supabase → SQL Editor, run `supabase/001_site.sql`. At the bottom of that
   file, put your email in the "First admin" line and run it.
3. **Email:** deploy `supabase/functions/fp-enquiry-alert` and set the secret `FP_ALERT_TO`
   (plus `RESEND_API_KEY` if the project doesn't have it yet). Enquiries go to the contact
   email set under Site details. Until a sending domain is verified in Resend, they arrive at
   `FP_ALERT_TO` instead, flagged for forwarding.
4. **Supabase → Authentication → URL Configuration:** add the site's address (ending
   `/admin.html` and `/app.html`) to the redirect URLs, so confirmation and password-reset links come back
   to the admin page.
5. Open `admin.html`, create your account with the email from step 2, and you are in.

## Admins

The first admins are set in `supabase/001_site.sql`: gerard.queen583@gmail.com and quintan_s@hotmail.com.
Each creates their own account with that email on `admin.html` or `app.html` and is an admin as soon
as the email is confirmed.

Admins → "Add an admin": enter their email, and they create their own account with it.
Anyone who forgets their password uses "Forgot password?" on the login and gets a reset link.

## Classes: secret until the next day

The **Classes** programme is set to "The day after" on the Programmes tab. On the day a session is
done, members cannot see it: the workout is on the board in the gym. They get a "Today's workout"
box on the Training tab where they log their score (and choose whether it goes on the leaderboard).
The next day the session and its leaderboard go live, so Tuesday's workout shows on Wednesday.
Coaches and admins always see everything, with a "Members see it …" tag. Dates are UK dates.

This is enforced by the database, not just hidden on screen: `fp_revealed`, `fp_can_score` and
`fp_board_today` in `supabase/002_portal.sql`.

## The Burn

**The Burn** is a programme that only the people an admin picks can see. On the Programmes tab:
- **Edit** sets its length (Ongoing, 4, 6, 8, 10 or 12 weeks) and start date. Members on it see
  "Week 2 of 6" and so on above its sessions.
- **Who is on it** lists everyone with an account, with search: tick the people on this round and
  save. Their class membership stays on TeamUp as normal.
- For a new round, either change the dates and tick the new people, or add a new programme (for
  example "The Burn: January") so the old round's sessions and scores stay where they are.

Coaches write Burn sessions on the Programming tab like any other, choosing The Burn as the programme.

## The Burn: nutrition

Programmes with **nutrition** switched on (The Burn) give their members a **Nutrition** tab, and give
coaches and admins a **The Burn** tab on the website. Nobody else sees any of it: the database only
returns targets, meal plans and food logs to the member themselves (while they are on The Burn and
active) and to staff. See `supabase/005_burn_nutrition.sql`.

- **Targets:** calories, protein, carbs and fat are all **daily** targets, set by the coach from a given
  week (`supabase/007_daily_kcal.sql`; the old weekly figure is kept in step for older app builds).
- **Members:** calories left today, this week's average a day and a bar per day,
  today's protein/carbs/fat against their targets, their coach's plan
  for the day (log a planned meal in one tap), and a food log by meal. Add food by searching Open Food
  Facts, by barcode (native camera scanner in the app; the browser's own reader on Chrome/Android, or
  typing the number), from recent foods, or with quick add.
- **Coaches:** every Burn client in green, amber or red for the week (calories: their average per logged
  day against the daily target; protein; days logged; Burn sessions
  with a score), worst first. Tap a client to set targets from a
  date, see each day's food, and write their meal plan, with copy tools (week to next week, a day to the
  rest of the week, a week to another client). Admins set where green and amber stop.
- Food lookups go straight from the browser or app to Open Food Facts (`js/food.js`); the app's scanner
  is `@capacitor/barcode-scanner`, bundled by `mobile/scripts/native.js`.

## Team workouts, staying signed in, and the website as an app

- **Team workouts** (`supabase/011_team_scores.sql`): tick **Team workout** on a tracked workout and the
  score box asks **Worked with** (plain text, "Jenny and Mark"; nobody is tagged). Every score can also
  have a short **Comment**. Both show under the name on the leaderboard. Each person logs their own score.
- **Staying signed in** (`js/data.js`): you stay signed in for 30 days from your last visit; every visit
  (opening the site or app, or coming back to it) restarts the 30 days. On iPhone, Safari itself clears a
  website's sign-in after 7 days unused unless it's added to the Home Screen, so the members page shows a
  one-off tip to add it.
- **The website as an app**: `app.webmanifest` and the Apple meta tags let members add the members page to
  their Home Screen (iPhone: Share → Add to Home Screen; Android Chrome: Install app). Opened from there
  it gets the app layout (`STANDALONE` in `js/config.js`).
- **Barcode scanning on the website**: browsers with a built-in barcode reader use it (Chrome, Edge and
  Samsung Internet on Android). Safari on iPhone (and every iPhone browser) and Firefox get the same
  reader in WebAssembly (`barcode-detector` on jsDelivr), loaded the first time someone scans.
- What only the App Store app can do: Apple Health, and the evening reminder (local notifications).

## The Burn: favourites, saved meals and weigh-ins

- **Logging food in few taps** (`supabase/008_saved_foods.sql`): the add sheet opens on **Saved**
  (favourite foods and saved meals, one tap adds them) or **Recent** (one tap adds the same amount as last
  time). ☆ next to any logged food makes it a favourite; **Save as a meal** under a meal keeps the lot
  ("My breakfast"), which then shows as a one-tap button under that meal. An empty meal offers **Same as
  yesterday** when the day before had one.
- **Weigh-ins and caliper tests** (`supabase/009_body_comp.sql`): members log their weight on the
  Nutrition tab (one a day, kg, with stone shown); coaches can add weigh-ins too. Coaches and admins only
  add the **caliper test at the start and end** of each Burn block, choosing the method each time:
  Jackson-Pollock 3 sites, Jackson-Pollock 7 sites or Durnin-Womersley 4 sites. Only that method's sites
  are asked for. The database works out body fat % (body density from the method's equation, then Siri),
  and with the weight, fat and lean kg. The dashboard card shows weight change and body fat start → end.

- **Water** (`supabase/010_water.sql`): eight glasses to tap on the Nutrition tab; coaches see the count
  next to each day's food.
- **Evening reminder** (iPhone app, `js/reminder.js`): the member picks a time or Off at the bottom of the
  Nutrition tab. The app keeps a reminder booked for each of the next 7 evenings and cancels today's once
  today has food logged, so it only nudges people who haven't logged. Food logged on the website doesn't
  cancel it until the app is next opened.

## The Burn: Apple Health

In the iPhone app, Burn members can connect **Apple Health** on their Nutrition tab (read only: steps,
active calories, workouts). The app then reads the last 14 days each time it opens or comes back to the
front (at most every 10 minutes) and saves one row a day to `fp_activity`, with the same access rules as
the food log (`supabase/006_activity.sql`). Members see today's steps against their target and a bar per
day; on the website they see what their phone last synced.

Coaches can set an optional **steps a day** target with the other targets. The Burn dashboard gets a
**Steps** colour: the average over the week's finished days that synced (today doesn't count until it's
over) against the target; admins set where green and amber stop. Someone who hasn't connected Health
just shows "Health not connected", which doesn't change their colour.

Code: `js/health.js` (when to sync), `mobile/scripts/native.js` (the `capacitor-health` plugin). The
app ID has the HealthKit capability, `mobile/ios/App/App/App.entitlements` turns it on in the build,
and `Info.plist` has the two Health permission texts. Android (Health Connect) is not set up.

## Demo content

`supabase/demo_seed.sql` adds sample classes and Burn sessions for the weeks of 7 and 14 December 2026
(fixed ids starting `f0000000-`), sets The Burn to a 6 week block from 7 December, and fills the
member account **burn.demo@example.com** with Burn targets (including a step target), a meal plan, food logs, steps,
scores and PBs, for
showing the gym round. The bottom of the file has the two lines that remove all of it before launch.

## Members portal

Everyone signs in at `app.html`. New accounts wait until an admin switches them on (People
tab), or until TeamUp confirms an active membership once the link is on. Roles: member, coach
(writes programming), admin (also People, Programmes and the website content).

A session marked **Tracked** lets members record a score. Each member chooses, per score,
whether it goes on the leaderboard; unshared scores are visible only to them.

**TeamUp:** a TeamUp Owner or Admin creates a machine-to-machine token (Settings →
Integrations → API Integration → Get started → Create API integration, then its M2M token)
and saves it as the Supabase secret
`FP_TEAMUP_TOKEN` (the M2M token from the bottom of the integration page, copied with its copy icon).
Linked on 18 Dec 2026 (Geed is a TeamUp admin; token never expires, full Read/Write). Checked live:
the timetable (classes, coaches, booked/capacity) and the customer, attendance and membership lookups.
Not yet tested with a real member: matching them by email, booking/cancelling, and whether TeamUp
holds 3-a-week members to 3 sessions when the booking comes through the site.

Booking (fixed 18 Dec): a member's TeamUp bookings list oldest first (regulars have 900 to 3,300),
so the app reads the newest two pages; before, it read the oldest 400 and never saw a new booking,
which looked like "nothing happens". Book shows "Booking…", ticks the class straight away, and the
message is a toast at the bottom of the screen. `POST /events/:id/register {customer, customer_membership}`:
without `customer_membership` TeamUp answers "Purchase is required" even for Unlimited members, so
the app sends each of the member's live memberships in turn (checked with ids that do not exist). With no live membership, or if TeamUp refuses (no
classes left), the member gets a "Book as a drop-in" sheet that opens TeamUp's page for that class,
where TeamUp takes the £8 with the card it holds.

**Drop-in:** each TeamUp class already offers a £8 "Single Session" under "View registration
options". The drop-in sheet, the homepage classes and the Drop in card all open TeamUp's schedule on
that class (`/c/schedule?date=…&e=<event id>`), so TeamUp takes the £8 with the card it holds.

**Website schedule:** the homepage schedule comes live from TeamUp (`fp-teamup` action
`public_timetable`, no sign-in, class details only): the next seven days, with dates, coaches and
"x left" when nearly full, and each class links to its TeamUp page. If TeamUp cannot be reached,
the saved timetable shows instead. Membership cards have buttons (SQL `015_membership_links.sql`)
that go to TeamUp's buy pages; the hero's orange "Free class" button uses the free-class card's link.

**Preview for coaches:** the Programming tab shows a live phone-sized view of the session as a
member will see it, with your PBs, a sample member's, or none. On the Training tab, "See this
day as a member" does the same for a whole day.

**PB history:** coaches add or remove tracked lifts and tests on the PBs tab. Members log dated
results; the best is their PB, and each one shows the improvement since their first result.

**Day view and booking:** Training shows one day at a time: the programme switch (it starts on
the first programme; others such as The Burn show only when chosen), that day's programming, then
that day's classes with Book buttons. On the web, the Book tab is a week calendar. On a phone
there is no separate Book tab, because the day view already carries the classes.

## The members app (iPhone, Android later)

`mobile/` wraps the members page (`app.html`) with Capacitor, so the app and the website share one
codebase. `npm run build` in `mobile/` bundles `js/app.js` (with supabase-js from npm) into `www/`.

In the app (or `app.html?app` on the website) everyone, coaches and admins included, gets the
member view: Training, PBs and Account, with a bottom tab bar. Drafts, coach notes,
coaches-only programmes, the programming editor and admin tools stay on the website.
Emailed links (confirm sign-up, reset password) open the members page on the website.

**TestFlight via Codemagic** (`codemagic.yaml`, workflow `fitnesspacific-ios`, started by hand):
1. App Store Connect → Apps → + → New App: name Fitness Pacific, bundle ID `com.fitnesspacific.app`
   (register it first under Certificates, Identifiers & Profiles → Identifiers if it is not listed).
2. Codemagic → add this repository as a new app, and add an environment variable group
   `app_store_connect` with the same three App Store Connect API key values as No Rule Nutrition.
3. Start the `fitnesspacific-ios` workflow. The build appears in TestFlight once Apple has processed it.

**TeamUp:** with the secret `FP_TEAMUP_TOKEN` set, a new member's account is matched to TeamUp by
email and switched on automatically if their membership is active; classes, spaces and their
bookings come live from TeamUp, and booking goes straight into it. Untested until the gym's token
exists: an admin can call the function's `inspect` action to see what TeamUp returns.
Demo: `app.html?demo=member&app&teamup` shows the app with TeamUp simulated.

## Class register and profile photos

- Coaches and admins get a **Register** tab, in the app and on the website. Pick a day and a class, see who is booked in (with their photo) and mark each person Present or Absent. "Mark everyone not yet marked as present" does the lot in one tap.
- Before TeamUp is linked the list comes from the preview bookings made in the app. Once TeamUp is linked it comes live from TeamUp (`fp-teamup` action `roster`), and each mark is also sent to TeamUp (`mark`, best effort: untested until there is a token). Marks are always saved in `fp_attendance`.
- In the app a coach sees the member view plus the Register only. Programming, people, programmes and website content stay on the website login.
- Everyone can add a profile photo on the Account tab. It is shrunk to 512px and stored in `fp-photos/avatars/<user id>/`; a new photo replaces the old one.
- Database: run `supabase/004_register_avatars.sql` (done on fitness-pacific).


## Privacy, terms and consent

- `privacy.html`: the full privacy policy (what's collected, lawful bases, who handles it, how long it's kept,
  rights, complaints). `terms.html`: terms of use, including the health note for The Burn. Both are linked from the
  site footer, the sign-in screen and the Account tab.
- **Burn consent:** food, weight, body fat and Apple Health activity are health data, so a Burn member agrees once
  on the Nutrition tab before anything is kept (`fp_profiles.health_consent_at`). Coaches see "hasn't agreed to the
  health data terms yet" on that person's Burn card.
- **Delete my account** (Account tab → Your data): deletes the login and, through `on delete cascade`, everything
  tied to it; the photo is removed from storage first. Website admins can't delete themselves here.
- All of this needs `supabase/012_privacy.sql`. Until it has been run, consent isn't asked for and nothing breaks.

## Beta feedback

Members tap **Feedback** (orange, top right of the members area) to send one bug or one idea at a time:
bug or idea, which part (the tab they're on is picked for them), how bad (bugs only), what happened, and an
optional screenshot. Their device, iOS/Android version, browser, Home Screen or browser, screen size, tab and
`VERSION` (top of `js/feedback.js`; bump it per release) are added automatically. Under "Your reports" they
see the status and any reply.

Admins get a **Feedback** tab (website only, with a count of new reports): filter by open, stopping people,
bugs, ideas or all; set the status (New, Looking at it, Planned, Fixed, Won't do) and a reply; view the
screenshot; delete; and download everything as CSV. Each new report is emailed to Geed by `fp-feedback-alert`
(to `FP_FEEDBACK_TO`, or `FP_ALERT_TO` if that isn't set), with reply-to set to the member.

Database: `supabase/014_feedback.sql` (who sent it is taken from their account, members only see their own,
only admins can change status or reply). Screenshots go in the private `fp-feedback` bucket; admins see them
through 10-minute links.

## Instagram strip on the homepage

The homepage shows the gym's latest Instagram posts and reels as a slowly rolling strip ("Life at the gym",
between Programming and the enquiry form). It stays hidden until Instagram is connected and there are at
least 3 posts. It pauses on hover, focus or tap, and doesn't move for visitors who've asked for less motion.

- **Function:** `supabase/functions/fp-instagram` (Verify JWT off, like the others). Table: `supabase/013_instagram.sql`.
  The token lives in `fp_instagram`, which the browser can't read. Posts are re-read from Instagram at most
  every 30 minutes, and the token (60 days) is renewed about once a week while the site is being visited.
- **Connecting:** the gym's Instagram must be a Business or Creator account. Make a Meta app at
  developers.facebook.com (type Business, add the Instagram product → "API setup with Instagram business
  login"), add the gym's Instagram under "Generate access tokens" (in development mode it has to accept the
  tester invite in Instagram first), click **Generate token** while signed in as the gym, and paste the token
  on admin.html → Site details → **Instagram feed**.
- **Status (18 Dec 2026):** Meta app "Fitness Pacific website" (id 1206308825673025) is made under Geed's business
  portfolio, with `instagram_business_basic` added and @fitnesspacific invited as an Instagram Tester (pending).
  Still to do, in person with Quinny: accept the tester invite (instagram.com/accounts/manage_access → Tester
  invites), then Use cases → Customize → API setup with Unified login → step 2 **Add account**, sign in as the gym,
  copy the token and paste it on the admin page. New apps only get the Unified-login route, so check the token
  works with `graph.instagram.com` the first time; if not, `fp-instagram` needs switching to the Facebook Graph host.
- If the site goes unvisited for 60 days the token runs out: the admin panel then shows the error, and a new
  token is pasted the same way.

## Going live (website only, no app store)

The plan is to launch on the website: members add the members page to their Home Screen. The iPhone app
stays in TestFlight for later (Apple Health, the evening reminder).

Status on 18 Dec 2026: the domain is bought (Cloudflare), DNS is in, the site is live at
https://fitnesspacific.co.uk with HTTPS enforced, Resend has verified the domain, Supabase's Site URL and
redirect URLs use the new address, and the dummy workouts are cleared. Apple Health is switched off
(`ACTIVITY = false` in `js/config.js`) because it only works in the iPhone app.

1. ~~Buy the domain~~ Done: `fitnesspacific.co.uk` on Cloudflare (Gerard's account).
2. ~~Email DNS (Resend)~~ Done: verified 18 Dec.
3. ~~Point the site at the domain~~ Done: A records + `www` CNAME on Cloudflare (DNS only, not proxied),
   GitHub Pages custom domain `fitnesspacific.co.uk`, Enforce HTTPS on, `WEB_APP_URL` updated.
4. ~~Supabase auth emails~~ Done 18 Dec: custom SMTP through Resend (`smtp.resend.com`, port 465, user `resend`,
   sender `noreply@fitnesspacific.co.uk`, "Fitness Pacific"), the five branded templates from
   `supabase/email-templates/` are in, "Confirm email" is on, and a test reset email was delivered.
5. **Website enquiry alerts:** `FP_ALERT_FROM` is set. Still to add: the secret `RESEND_API_KEY` (a Resend
   key with sending access), pasted by Gerard in Supabase → Edge Functions → Secrets.
6. **Demo content:** the demo workouts are deleted. `burn.demo@example.com` stays for showing The Burn;
   delete it in Authentication → Users when it's no longer needed.
7. **Privacy (needed before real members):** `supabase/012_privacy.sql` is run on live (Burn health-data consent and
   "Delete my account"; the demo Burn member stays as it is). Then:
   - **Register with the ICO** when The Burn starts (January) and pay the data protection fee (tier 1, £52 a year, £47 by direct debit):
     https://ico.org.uk/fee. The Burn stores health data, so the gym needs to be registered.
   - **Check the details in `privacy.html` and `terms.html` with Quinny:** the business name as registered
     (the page says "Fitness Pacific"), the contact email and phone, and the minimum age (written as 16).
   - **Once a year:** delete enquiries older than 12 months (Website content → Enquiries) and accounts of people
     who left more than 12 months ago and haven't signed in (People tab). The privacy policy promises this.
   - Add the website's privacy policy link to TeamUp (Documents → Policies) so members see both.
8. **Show members how to add it to their Home Screen:** iPhone: Safari → Share → Add to Home Screen.
   Android: Chrome → ⋮ → Add to Home screen / Install app. (Members also get a one-off tip on their phone.)

**Feedback replies (016_feedback_thread.sql):** each reply an admin saves is added to the report's
thread with its time (earlier replies are kept), and a New or Looking-at-it report becomes
Answered, which takes it off the Open list. It stays under "Answered and closed" and All.

**Waitlist and Connect TeamUp (18 Dec):** TeamUp lets only the customer join or leave a waitlist
(checked live: our business token gets "As a staff member/manager… not allowed"), so members connect
their own TeamUp account once ("Connect TeamUp" on the Account tab, or from the waitlist sheet). They
sign in on TeamUp's own page (OAuth 2 with PKCE); the site never sees their TeamUp password. The
function keeps their tokens in `fp_teamup_links` (RLS on, no policies: server only), renews the 2-hour
access token with the refresh token (TeamUp replaces it on every use; only one renewal can win), and
calls `join_waitlist` / `leave_waitlist` as them (`TeamUp-Request-Mode: customer`). Waitlists joined
here are kept in `fp_teamup_waitlist` to show "On the waitlist", because TeamUp's business API does not
list waitlist places; a row goes when the class passes, they get a place, or nobody is waiting. Full
classes show "Full · N waiting". Not connected (or not switched on yet): the sheet offers joining on
TeamUp's page for the class. A full class is never booked over its limit.

To switch it on (SQL `017_teamup_connect.sql` already run):
1. TeamUp → Settings → Integrations → API Integration → create an API application ("Customer"
   access, Read/Write) for the members area:
   - Domain / website: `https://fitnesspacific.co.uk`
   - OAuth return (redirect) URL: `https://zjjxomvzaotduyoavkxn.supabase.co/functions/v1/fp-teamup`
2. Supabase → Edge Functions → Secrets: add `FP_TEAMUP_CLIENT_ID` and `FP_TEAMUP_CLIENT_SECRET` from
   that application (paste them in yourself; never in chat, email or the repo).
3. The Account tab then shows "TeamUp account · Connect TeamUp". Test: connect, join a full class's
   waitlist, check it in TeamUp, leave it.

**Class counts (18 Dec):** every TeamUp class shows how full it is, "6 / 14" with a bar, in the members
area (list and week view) and on the homepage schedule: green, amber at 3 or fewer left, red when full
with how many are waiting. The homepage needs `capacity` in `public_timetable` (in the repo's function;
until it is deployed the homepage shows only "x left" when nearly full and "Full").

**Testimonials (19 Dec, SQL `018_testimonials.sql`):** "What members say" on the homepage, between
Membership and Programming. Added in Admin → Testimonials: name as shown, what they did (e.g. "The
Burn · 6 weeks"), their words, an optional result to highlight ("Down 8kg") and an optional photo.
New ones are hidden until "Show on the website" is ticked, and the whole section stays hidden until at
least one is published. Only add people who have agreed to be on the site.

**The Burn and 12-Week Transformation pages (19 Dec):** `the-burn.html` and `transformation.html`,
rebuilt from Quinny's ChatGPT pages (behind a ChatGPT sign-in) with his words and photos, in the site's
style. Edited in **Admin → Programme pages**: every heading and paragraph, the photo, and the lists
(facts, bullet points, programme cards, quote, journey stages, sign-up bullets, FAQs) with add, remove
and reorder. Saved in `fp_content` as `page:the-burn` / `page:transformation` and loaded over the
built-in text by `js/programme.js`; "Put back the original wording" deletes the saved copy. The
original wording and the layout live in `js/programme.js`; `node tools/build-programme-pages.mjs`
rebuilds the static HTML from it (so the pages work without JavaScript and search engines see the
text). "Sign up" and "Arrange a chat" go to the homepage enquiry form with the programme picked
(`index.html?interest=…`; `&chat=1` starts the message).

**Homepage "Coached programmes" (19 Dec):** a photo card each for The Burn and the 12-Week
Transformation, under Membership, with the title, tagline, first three facts and photo taken from the
programme page (so Quinny's edits in Admin → Programme pages show here too), plus "Find out more" and
"Sign up to the next one". The menu has one "Programmes" link to it; the footer links both pages.

**Search (SEO) and Google reviews (20 Dec):** homepage title/description aimed at "gym / fitness
classes Kirkcaldy, Fife", canonical URLs, social-share tags, and `ExerciseGym` business details
(JSON-LD: address, phone, map pin, Instagram/Facebook/TeamUp) on the homepage, with `Service` details
on the programme pages. `robots.txt` keeps the members area and admin out of Google; `sitemap.xml`
lists the public pages (update `lastmod` when pages change a lot). Google listing: place ID
ChIJNabC5Wm1h0gRmEnyUnmWEFs; review link `GOOGLE_REVIEW_URL` in js/config.js, used in the footers
("Review us on Google") and the members-area Account tab ("Leave a Google review"). Still to do by the
gym: Google Search Console (verify the domain, submit the sitemap) and Google Business Profile
(website link, photos, hours, reply to reviews).

**Show members now (22 Dec, SQL 019):** on a programme set to "live the next day", the session editor has a
"Show members now" box. Ticked, that one session (and its leaderboard) is visible to members straight
away instead of the next day. Stored as `fp_workouts.show_now`; the server rules use `fp_w_open()`.

**Instagram, 22 Dec:** Quinny registered as a Meta developer and was given "Manage app" on the Meta app
(through the Geed business portfolio, basic access only). @fitnesspacific accepted the tester invite. A
Facebook Login for Business configuration ("Instagram API (Unified login)", from Meta's template) was
created in step 1 so tokens can be generated. Unified-login tokens are Facebook-style ("EAA…"), so
`fp-instagram` now reads those through graph.facebook.com against the gym's Instagram id
(17841401511274107), saved as `token|id`; they aren't renewed with ig_refresh_token. Instagram-login
tokens ("IG…") still work the old way.
