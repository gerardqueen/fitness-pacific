// Starting content for the site. The same content is loaded into the database by
// supabase/001_site.sql (generated with tools/seed.mjs), and the public page falls back to
// it if the database can't be reached. After launch, everything here is edited on admin.html.
//
// Sources: timetable, coaches and membership prices are from Fitness Pacific's public TeamUp page
// (weeks of 7 and 14 Dec 2026). Contact details are from their Facebook page; The Burn from their
// Instagram and Facebook posts. Coach roles and blurbs, and the programming text, are a first
// draft for the gym to check and reword.

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const SETTINGS = {
  name: 'Fitness Pacific',
  hero_eyebrow: 'Conditioning gym · Kirkcaldy',
  hero_headline: "You don't need to get fit before joining a gym",
  hero_text: 'Coached group fitness and conditioning for men and women at every level. Full of fun and hard work, with coaches on the floor every session and a community that wants to see you do well. Your first class is free.',
  hero_image: '',
  schedule_note: 'Special events such as the FP Games, sim days, park workouts and workshops are added on TeamUp through the year. Check TeamUp for dates and spaces.',
  membership_note: 'Memberships are bought and managed through TeamUp, and your first class is free. Not sure which one fits? Send us an enquiry.',
  programming_heading: 'Classes, The Burn and Open Gym',
  programming_intro: 'Every class follows the Fitness Pacific programme: conditioning-led sessions, coached start to finish and scaled for every level. The workout is on the board when you walk in, and it goes live in the app the next day with the leaderboard, so nobody knows what is coming until they turn up. The Burn runs alongside the classes for anyone who wants a block of extra support.',
  contact_email: 'fitnesspacific@hotmail.co.uk',
  phone: '07841 230460',
  location: 'Unit 2, Southerton Business Park, Myregormie Place, Mitchelston Industrial Estate, Kirkcaldy KY1 3NA',
  instagram: 'https://www.instagram.com/fitnesspacific/',
  facebook: 'https://www.facebook.com/fitnesspacific',
  teamup: 'https://goteamup.com/p/88113-fitness-pacific/',
};

const FC = 'Fitness & Conditioning';
const cls = (day, start_time, name, coach, note = '', duration = 60) => ({ day, start_time, duration, name, coach, note });
const weekday = (day, early, late) => [
  cls(day, '06:00', FC, early), cls(day, '07:00', FC, 'Quinny Sanft'), cls(day, '09:30', FC, 'Quinny Sanft'),
  cls(day, '10:30', 'Open Gym', 'Quinny Sanft', '', 90), cls(day, '12:00', FC, 'Quinny Sanft'),
  ...late,
];
export const CLASSES = [
  ...weekday(1, 'Quinny Sanft, Julie Sanft', [cls(1, '17:00', FC, 'Quinny Sanft'), cls(1, '18:00', FC, 'Quinny Sanft, Stevie Gilchrist')]),
  ...weekday(2, 'Quinny Sanft, Julie Sanft', [cls(2, '17:00', FC, 'Quinny Sanft'), cls(2, '18:00', FC, 'Quinny Sanft, Stuart Cameron')]),
  ...weekday(3, 'Quinny Sanft, Julie Sanft', [cls(3, '17:00', FC, 'Quinny Sanft'), cls(3, '18:00', FC, 'Quinny Sanft, Shannan Brown')]),
  ...weekday(4, 'Quinny Sanft, Julie Sanft', [cls(4, '17:00', FC, 'Quinny Sanft'), cls(4, '18:00', FC, 'Quinny Sanft, Stuart Cameron')]),
  ...weekday(5, 'Quinny Sanft', [cls(5, '17:00', FC, 'Quinny Sanft, Stevie Gilchrist')]),
  cls(6, '08:00', FC, 'Quinny Sanft'),
].map((c, i) => ({ id: `class-${i + 1}`, ...c }));

// Names are from TeamUp's instructor list. Roles, blurbs and photos are for the gym to add.
export const COACHES = [
  ['Quinny Sanft', 'Head coach'], ['Julie Sanft', 'Coach'], ['Stuart Cameron', 'Coach'], ['Stevie Gilchrist', 'Coach'],
  ['Shannan Brown', 'Coach'], ['Laura MacArthur', 'Coach'], ['Jamie Ryan', 'Coach'],
].map(([name, role], i) => ({ id: `coach-${i + 1}`, name, role, blurb: '', photo_url: '', published: true, sort: i + 1 }));

export const MEMBERSHIPS = [
  { name: 'First class free', price: '£0', period: '', description: 'Come and try a class before you join. Book it on TeamUp.', highlight: false, button: 'Book your free class', link: 'https://goteamup.com/p/88113-fitness-pacific/memberships/108119/buy/' },
  { name: 'Unlimited', price: '£80', period: 'per month', description: 'As many classes as you like, every week of the month.', highlight: true, button: 'Join', link: 'https://goteamup.com/p/88113-fitness-pacific/memberships/plans/140716/buy/' },
  { name: 'Three a week', price: '£70', period: 'per month', description: 'Up to three classes each week.', highlight: false, button: 'Join', link: 'https://goteamup.com/p/88113-fitness-pacific/memberships/plans/140717/buy/' },
  { name: 'Two a week', price: '£50', period: 'per month', description: 'Two classes each week.', highlight: false, button: 'Join', link: 'https://goteamup.com/p/88113-fitness-pacific/memberships/plans/140718/buy/' },
  { name: 'Drop in', price: '£8', period: 'per class', description: 'One class, no membership needed. Pick a class on TeamUp and choose Single Session.', highlight: false, button: 'Book a drop-in', link: 'https://goteamup.com/p/88113-fitness-pacific/c/schedule' },
  { name: 'The Burn', price: 'Ask us', period: '', description: 'A coached block, usually six weeks: four workouts and one PT session a week, personalised calories and macros, a meal plan, body fat measurements at the start and finish, and app access. Book a free consultation.', highlight: false, button: 'Find out more', link: 'https://fitnesspacific.co.uk/the-burn.html' },
].map((m, i) => ({ id: `mem-${i + 1}`, ...m, published: true, sort: i + 1 }));

// kind: pillar = the main cards, week = the "how it works" steps, principle = why it works.
const prog = (kind, label, title, body) => ({ kind, label, title, body });
export const PROGRAMMING = [
  prog('pillar', '01', 'Fitness & Conditioning', 'Hour-long group classes through the week, built mainly around conditioning with strength work mixed in. Every workout has options, so a first-timer and a regular can train side by side and both get the right session.'),
  prog('pillar', '02', 'The Burn', 'A block, usually six weeks, for people who want to lose body fat and get fitter with extra support: four workouts a week in the app, a weekly PT session, calories, macros and a meal plan, and measurements at the start and finish.'),
  prog('pillar', '03', 'Open Gym', 'Weekday mornings from 10:30 to 12:00. Train on your own, catch up on a missed session or work on a skill, with a coach in the building.'),
  prog('week', '1', 'On the board', 'The workout is written up in the gym. You find out what it is when you turn up, not the night before.'),
  prog('week', '2', 'Log your score', 'After class, open the app and log your score for the day. You choose whether it goes on the leaderboard.'),
  prog('week', '3', 'Live the next day', 'The workout and its leaderboard appear in the app the following day, so Tuesday\'s session goes live on Wednesday.'),
  prog('principle', '', 'Every level welcome', 'You are not expected to know what you are doing on day one. That is what the coaches are for.'),
  prog('principle', '', 'Never on your own', 'You train alongside other people, with coaching all the way through the session.'),
  prog('principle', '', 'Stronger, fitter, more confident', 'Turn up, do the work and track your PBs in the app. You will do things you did not think you could.'),
].map((p, i) => ({ id: `prog-${i + 1}`, ...p, sort: i + 1 }));

// Testimonials start empty: the homepage section stays hidden until the gym publishes one.
export const TESTIMONIALS = [];
export const DEFAULTS = { settings: SETTINGS, classes: CLASSES, coaches: COACHES, memberships: MEMBERSHIPS, programming: PROGRAMMING, testimonials: TESTIMONIALS };
