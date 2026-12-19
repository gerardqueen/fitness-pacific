// The Burn and 12-Week Transformation pages (the-burn.html, transformation.html).
// One renderer for the website, the admin preview and the static build (tools/build-programme-pages.mjs).
// PAGE_DEFAULTS is Quinny's original wording; what he saves in Admin → Programme pages is kept in
// fp_content under the key "page:<slug>" and replaces it on the live page.

export const PAGE_DEFAULTS = {
  "the-burn": {
    "title": "The Burn | Fitness Pacific Kirkcaldy",
    "desc": "Lost your fitness routine? Get back into training with structure, support and accountability. Build confidence, improve your fitness and develop habits that last beyond the six weeks.",
    "interest": "The Burn",
    "eyebrow": "6-week coached programme · Kirkcaldy",
    "h1": "The Burn",
    "h1b": "6 weeks to get yourself back on track.",
    "lede": "Lost your fitness routine? Get back into training with structure, support and accountability. Build confidence, improve your fitness and develop habits that last beyond the six weeks.",
    "img": "img/the-burn.jpg",
    "alt": "Fitness Pacific members training together with weight plates",
    "location": "Fitness Pacific · Southerton Business Park, Kirkcaldy",
    "facts": [
      {
        "v": "6 weeks",
        "l": "Structured training"
      },
      {
        "v": "Weekly",
        "l": "Personal training"
      },
      {
        "v": "All levels",
        "l": "Coached support"
      }
    ],
    "who_eyebrow": "Who it's for",
    "who_h": "Ready to get back on track?",
    "who_intro": "The Burn is for people who want to make a change but need a solid plan and someone in their corner. You don’t have to be fit to start.",
    "who": [
      "You’ve lost your training routine and want to rebuild it.",
      "You want to improve fitness and work towards body composition goals.",
      "You prefer clear guidance instead of guessing what to do.",
      "You value support and accountability, not quick fixes."
    ],
    "prog_h": "Everything you need to get moving.",
    "prog_intro": "No guesswork. Just a clear plan, supportive coaching and a community that wants to see you do well.",
    "prog": [
      {
        "t": "Coached group classes",
        "d": "Full access to Fitness Pacific classes, with a weekly training structure that fits your starting point."
      },
      {
        "t": "Weekly personal training",
        "d": "A one-to-one session to build confidence, work on technique and support your progress."
      },
      {
        "t": "Extra strength workouts",
        "d": "Structured sessions you can follow independently through the FP App."
      },
      {
        "t": "Personalised nutrition guidance",
        "d": "Practical support to help you fuel your training and build sustainable eating habits."
      },
      {
        "t": "Progress assessments",
        "d": "Body composition assessments and progress reviews to help you see the changes you’re making."
      },
      {
        "t": "FP App & accountability",
        "d": "Track your workouts, build consistency and get support throughout the programme."
      }
    ],
    "quote": {
      "q": "The biggest achievement for me is having the confidence and motivation to keep going.",
      "name": "Christine Sinclair",
      "role": "Recent Burn participant"
    },
    "journey_h": "One week at a time.",
    "journey": [
      {
        "w": "Week 1",
        "t": "Set your starting point",
        "d": "Meet your coach, agree your goals and build a training routine that works for you."
      },
      {
        "w": "Weeks 2–5",
        "t": "Build consistency",
        "d": "Train regularly, use your weekly PT session and check in on your progress."
      },
      {
        "w": "Week 6",
        "t": "Review & move forward",
        "d": "Review what you’ve achieved and plan how to continue your fitness journey."
      }
    ],
    "start_h": "Take the first step.",
    "start_text": "Come in for a chat with Quinny. We’ll get to know you, find out what you want to achieve and talk through whether the programme is right for you. No pressure and no commitment to join.",
    "phone": "07841 230460",
    "card_name": "The Burn",
    "card_text": "Register your interest in the next intake. We’ll get in touch to discuss your goals and arrange a chat before confirming your place.",
    "card": [
      "Weekly personal training",
      "Coached classes and extra strength sessions",
      "Nutrition guidance and progress reviews"
    ],
    "card_note": "Signing up opens our enquiry form. Mention The Burn in your message. No payment or commitment is required at this stage.",
    "faq_h": "Still have a question?",
    "faq": [
      {
        "q": "Do I need to be fit before I start?",
        "a": "No. We can adapt sessions to your current fitness and experience."
      },
      {
        "q": "Can I fit training around work or family?",
        "a": "Our group classes run across the week. We’ll discuss your schedule and help you establish a routine that works."
      },
      {
        "q": "Is The Burn a crash diet?",
        "a": "No. The aim is consistent training and sustainable habits, with nutrition guidance to support you."
      },
      {
        "q": "What happens at the initial chat?",
        "a": "We’ll discuss your goals, training experience, availability and what the programme involves. You can decide afterwards whether it’s the right fit."
      },
      {
        "q": "Do I need to be a Fitness Pacific member?",
        "a": "Contact us to discuss your starting point and the most suitable option for you."
      }
    ]
  },
  "transformation": {
    "title": "12-Week Transformation | Fitness Pacific Kirkcaldy",
    "desc": "Ready to make a proper commitment to your fitness? We’ll help you get stronger, improve your conditioning and establish a routine you can keep going long after week twelve.",
    "interest": "12-Week Transformation",
    "eyebrow": "12-week coached programme · Kirkcaldy",
    "h1": "12-Week Transformation",
    "h1b": "Build strength. Improve fitness. Make it last.",
    "lede": "Ready to make a proper commitment to your fitness? We’ll help you get stronger, improve your conditioning and establish a routine you can keep going long after week twelve.",
    "img": "img/transformation.jpg",
    "alt": "Fitness Pacific member deadlifting a barbell in the gym",
    "location": "Fitness Pacific · Southerton Business Park, Kirkcaldy",
    "facts": [
      {
        "v": "12 weeks",
        "l": "Structured progression"
      },
      {
        "v": "Weekly",
        "l": "Accountability check-ins"
      },
      {
        "v": "10 spaces",
        "l": "Next intake"
      }
    ],
    "who_eyebrow": "Who it's for",
    "who_h": "Commit to a stronger, fitter you.",
    "who_intro": "A guided programme for people who want more than simply turning up to the gym. We’ll help you define your goals, build a routine and measure your progress.",
    "who": [
      "You want to build strength and improve conditioning.",
      "You want a structured, progressive approach to training.",
      "You benefit from regular support and accountability.",
      "You’re ready to commit to twelve weeks of consistent effort."
    ],
    "prog_h": "Everything you need to get moving.",
    "prog_intro": "No guesswork. Just a clear plan, supportive coaching and a community that wants to see you do well.",
    "prog": [
      {
        "t": "Full class access",
        "d": "Train in our coached group strength and conditioning sessions."
      },
      {
        "t": "Structured progression",
        "d": "A training approach built around your goals, current ability and consistent progress."
      },
      {
        "t": "Weekly check-ins",
        "d": "Regular short check-ins to review your training and keep your next steps clear."
      },
      {
        "t": "Personalised nutrition guidance",
        "d": "Practical support for habits that help fuel training and recovery."
      },
      {
        "t": "Progress assessments",
        "d": "Strength and body composition assessments to help measure progress."
      },
      {
        "t": "FP App access",
        "d": "Track your workouts, training achievements and progress throughout."
      }
    ],
    "quote": {
      "q": "",
      "name": "",
      "role": ""
    },
    "journey_h": "One week at a time.",
    "journey": [
      {
        "w": "Weeks 1–4",
        "t": "Build your foundation",
        "d": "Agree your goals, establish a routine and develop confidence in the gym."
      },
      {
        "w": "Weeks 5–8",
        "t": "Build momentum",
        "d": "Progress your training and review your consistency, strength and conditioning."
      },
      {
        "w": "Weeks 9–12",
        "t": "Measure your progress",
        "d": "Finish strong, reassess your progress and plan for the next stage."
      }
    ],
    "start_h": "Take the first step.",
    "start_text": "Come in for a chat with Quinny. We’ll get to know you, find out what you want to achieve and talk through whether the programme is right for you. No pressure and no commitment to join.",
    "phone": "07841 230460",
    "card_name": "12-Week Transformation",
    "card_text": "Register your interest in the next intake. We’ll get in touch to discuss your goals and arrange a chat before confirming your place.",
    "card": [
      "Starts 18 January 2027",
      "Intake limited to 10 participants",
      "Meet Quinny before deciding if you want to join"
    ],
    "card_note": "Signing up opens our enquiry form. Mention 12-Week Transformation in your message. No payment or commitment is required at this stage.",
    "faq_h": "Still have a question?",
    "faq": [
      {
        "q": "Who is the programme for?",
        "a": "Anyone ready to commit to a structured training and coaching programme. We’ll discuss suitability with you before you start."
      },
      {
        "q": "Do I need previous gym experience?",
        "a": "No. Sessions can be adapted to your starting point."
      },
      {
        "q": "How will progress be measured?",
        "a": "We’ll use strength and body composition assessments alongside your training records and regular check-ins."
      },
      {
        "q": "What if I am already an FP member?",
        "a": "Get in touch to discuss the options available to existing members."
      },
      {
        "q": "What happens at the initial chat?",
        "a": "We’ll discuss your goals, training experience, availability and what the programme involves. You can decide afterwards whether it’s the right fit."
      }
    ]
  }
};

export const PAGE_NAMES = { 'the-burn': 'The Burn', transformation: '12-Week Transformation' };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const has = (s) => String(s ?? '').trim() !== '';
// Photos: the site's own images, or ones uploaded in the admin (Supabase storage).
const safeImg = (u) => (/^(img\/[\w.-]+|https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/[\w./-]+)$/i.test(u || '') ? u : '');

/** Saved content merged over the defaults, so a field Quinny never touched keeps its original text. */
export function pageContent(slug, saved) {
  const d = PAGE_DEFAULTS[slug], s = saved && typeof saved === 'object' ? saved : {};
  const out = { ...d };
  for (const k of Object.keys(d)) if (k in s && s[k] !== null && s[k] !== undefined) out[k] = s[k];
  out.quote = { ...d.quote, ...(s.quote || {}) };
  return out;
}

/** The page between the header and the footer. */
export function renderMain(slug, p) {
  const enquire = `index.html?interest=${encodeURIComponent(p.interest)}#enquire`;
  const chat = `index.html?interest=${encodeURIComponent(p.interest)}&chat=1#enquire`;
  const list = (a) => (Array.isArray(a) ? a : []).filter((x) => (typeof x === 'string' ? has(x) : x && Object.values(x).some(has)));
  const img = safeImg(p.img);
  const tel = 'tel:' + String(p.phone || '').replace(/[^\d+]/g, '');
  const ticks = (a) => list(a).map((x) => `<li>${esc(x)}</li>`).join('');
  const quote = has(p.quote?.q) ? `
  <section class="band pp-quote-band">
    <div class="wrap"><figure class="pp-quote"><blockquote>“${esc(p.quote.q)}”</blockquote>${has(p.quote.name) ? `<figcaption><b>${esc(p.quote.name)}</b>${has(p.quote.role) ? ` · ${esc(p.quote.role)}` : ''}</figcaption>` : ''}</figure></div>
  </section>` : '';
  return `
  <section class="hero pp-hero">
    <div class="wrap hero-in">
      <div>
        <p class="eyebrow">${esc(p.eyebrow)}</p>
        <h1>${esc(p.h1)}${has(p.h1b) ? `<span>${esc(p.h1b)}</span>` : ''}</h1>
        <p class="lead">${esc(p.lede)}</p>
        <div class="cta"><a class="btn" href="${enquire}">Sign up to the next one</a><a class="btn ghost" href="${chat}">Arrange a chat</a></div>
        <p class="pp-note"><a href="#included">What's included</a>${has(p.location) ? ` · ${esc(p.location)}` : ''}</p>
        <div class="facts">${list(p.facts).map((f) => `<div><b>${esc(f.v)}</b><span>${esc(f.l)}</span></div>`).join('')}</div>
      </div>
      ${img ? `<div class="hero-art photo pp-photo"><img src="${esc(img)}" alt="${esc(p.alt)}" width="960" height="1280"></div>` : ''}
    </div>
  </section>

  <section class="band chalk">
    <div class="wrap pp-two">
      <div><p class="eyebrow">${esc(p.who_eyebrow)}</p><h2>${esc(p.who_h)}</h2><p class="lead">${esc(p.who_intro)}</p></div>
      <ul class="pp-ticks">${ticks(p.who)}</ul>
    </div>
  </section>

  <section class="band" id="included">
    <div class="wrap">
      <div class="sec-head"><div><p class="eyebrow">Your programme</p><h2>${esc(p.prog_h)}</h2>${has(p.prog_intro) ? `<p class="lead">${esc(p.prog_intro)}</p>` : ''}</div></div>
      <div class="pp-grid">${list(p.prog).map((c, i) => `<article><span class="pp-num">${String(i + 1).padStart(2, '0')}</span><h3>${esc(c.t)}</h3><p>${esc(c.d)}</p></article>`).join('')}</div>
    </div>
  </section>
${quote}
  <section class="band alt">
    <div class="wrap">
      <div class="sec-head"><div><p class="eyebrow">Your training journey</p><h2>${esc(p.journey_h)}</h2></div></div>
      <ol class="pp-journey" style="--n:${Math.max(1, Math.min(4, list(p.journey).length))}">${list(p.journey).map((j) => `<li><span class="pp-step">${esc(j.w)}</span><h3>${esc(j.t)}</h3><p>${esc(j.d)}</p></li>`).join('')}</ol>
    </div>
  </section>

  <section class="band">
    <div class="wrap pp-two pp-start">
      <div>
        <p class="eyebrow">Ready to get started?</p><h2>${esc(p.start_h)}</h2>
        <p class="lead">${esc(p.start_text)}</p>
        ${has(p.phone) ? `<p class="pp-phone">Questions? Speak to Quinny on <a href="${esc(tel)}">${esc(p.phone)}</a>.</p>` : ''}
      </div>
      <div class="panel pp-card">
        <p class="eyebrow">${esc(p.card_name)}</p>
        <h3>Sign up to the next one</h3>
        <p>${esc(p.card_text)}</p>
        <ul class="pp-ticks">${ticks(p.card)}</ul>
        <div class="cta"><a class="btn" href="${enquire}">Sign up to the next one</a><a class="btn ghost" href="${chat}">Arrange a chat</a></div>
        ${has(p.card_note) ? `<p class="hint">${esc(p.card_note)}</p>` : ''}
      </div>
    </div>
  </section>

  <section class="band alt">
    <div class="wrap pp-two">
      <div><p class="eyebrow">Frequently asked questions</p><h2>${esc(p.faq_h)}</h2></div>
      <div class="pp-faq">${list(p.faq).map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</div>
    </div>
  </section>
`;
}

// On the live page: swap in what Quinny saved in the admin, if anything.
if (typeof document !== 'undefined' && document.body?.dataset.page) {
  const slug = document.body.dataset.page;
  import('./data.js').then(async ({ loadPage }) => {
    const saved = await loadPage(slug);
    if (!saved) return;
    const p = pageContent(slug, saved);
    document.getElementById('main').innerHTML = renderMain(slug, p);
    if (has(p.title)) document.title = p.title;
    if (has(p.desc)) document.querySelector('meta[name=description]')?.setAttribute('content', p.desc);
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }).catch(() => {});
}
