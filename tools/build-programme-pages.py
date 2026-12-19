"""Builds the-burn.html and transformation.html from the content below.

The words are Quinny's, from his ChatGPT pages (Dec 2026), kept as written. To change a page, edit
its entry here and run:  python3 tools/build-programme-pages.py
"""
import html, pathlib, urllib.parse

ROOT = pathlib.Path(__file__).resolve().parent.parent
PHONE = '07841 230460'

PAGES = {
  'the-burn.html': dict(
    title='The Burn | Fitness Pacific Kirkcaldy',
    desc='Lost your fitness routine? Get back into training with structure, support and accountability. Build confidence, improve your fitness and develop habits that last beyond the six weeks.',
    interest='The Burn',
    eyebrow='6-week coached programme · Kirkcaldy',
    h1='The Burn', h1b='6 weeks to get yourself back on track.',
    lede='Lost your fitness routine? Get back into training with structure, support and accountability. Build confidence, improve your fitness and develop habits that last beyond the six weeks.',
    img='img/the-burn.jpg', alt='Fitness Pacific members training together with weight plates',
    facts=[('6 weeks', 'Structured training'), ('Weekly', 'Personal training'), ('All levels', 'Coached support')],
    who_eyebrow="Who it's for", who_h='Ready to get back on track?',
    who_intro='The Burn is for people who want to make a change but need a solid plan and someone in their corner. You don’t have to be fit to start.',
    who=['You’ve lost your training routine and want to rebuild it.', 'You want to improve fitness and work towards body composition goals.',
         'You prefer clear guidance instead of guessing what to do.', 'You value support and accountability, not quick fixes.'],
    prog=[('Coached group classes', 'Full access to Fitness Pacific classes, with a weekly training structure that fits your starting point.'),
          ('Weekly personal training', 'A one-to-one session to build confidence, work on technique and support your progress.'),
          ('Extra strength workouts', 'Structured sessions you can follow independently through the FP App.'),
          ('Personalised nutrition guidance', 'Practical support to help you fuel your training and build sustainable eating habits.'),
          ('Progress assessments', 'Body composition assessments and progress reviews to help you see the changes you’re making.'),
          ('FP App & accountability', 'Track your workouts, build consistency and get support throughout the programme.')],
    quote=('The biggest achievement for me is having the confidence and motivation to keep going.', 'Christine Sinclair', 'Recent Burn participant'),
    journey=[('Week 1', 'Set your starting point', 'Meet your coach, agree your goals and build a training routine that works for you.'),
             ('Weeks 2–5', 'Build consistency', 'Train regularly, use your weekly PT session and check in on your progress.'),
             ('Week 6', 'Review & move forward', 'Review what you’ve achieved and plan how to continue your fitness journey.')],
    card_name='The Burn',
    card=['Weekly personal training', 'Coached classes and extra strength sessions', 'Nutrition guidance and progress reviews'],
    faq=[('Do I need to be fit before I start?', 'No. We can adapt sessions to your current fitness and experience.'),
         ('Can I fit training around work or family?', 'Our group classes run across the week. We’ll discuss your schedule and help you establish a routine that works.'),
         ('Is The Burn a crash diet?', 'No. The aim is consistent training and sustainable habits, with nutrition guidance to support you.'),
         ('What happens at the initial chat?', 'We’ll discuss your goals, training experience, availability and what the programme involves. You can decide afterwards whether it’s the right fit.'),
         ('Do I need to be a Fitness Pacific member?', 'Contact us to discuss your starting point and the most suitable option for you.')],
  ),
  'transformation.html': dict(
    title='12-Week Transformation | Fitness Pacific Kirkcaldy',
    desc='Ready to make a proper commitment to your fitness? We’ll help you get stronger, improve your conditioning and establish a routine you can keep going long after week twelve.',
    interest='12-Week Transformation',
    eyebrow='12-week coached programme · Kirkcaldy',
    h1='12-Week Transformation', h1b='Build strength. Improve fitness. Make it last.',
    lede='Ready to make a proper commitment to your fitness? We’ll help you get stronger, improve your conditioning and establish a routine you can keep going long after week twelve.',
    img='img/transformation.jpg', alt='Fitness Pacific member deadlifting a barbell in the gym',
    facts=[('12 weeks', 'Structured progression'), ('Weekly', 'Accountability check-ins'), ('10 spaces', 'Next intake')],
    who_eyebrow="Who it's for", who_h='Commit to a stronger, fitter you.',
    who_intro='A guided programme for people who want more than simply turning up to the gym. We’ll help you define your goals, build a routine and measure your progress.',
    who=['You want to build strength and improve conditioning.', 'You want a structured, progressive approach to training.',
         'You benefit from regular support and accountability.', 'You’re ready to commit to twelve weeks of consistent effort.'],
    prog=[('Full class access', 'Train in our coached group strength and conditioning sessions.'),
          ('Structured progression', 'A training approach built around your goals, current ability and consistent progress.'),
          ('Weekly check-ins', 'Regular short check-ins to review your training and keep your next steps clear.'),
          ('Personalised nutrition guidance', 'Practical support for habits that help fuel training and recovery.'),
          ('Progress assessments', 'Strength and body composition assessments to help measure progress.'),
          ('FP App access', 'Track your workouts, training achievements and progress throughout.')],
    quote=None,
    journey=[('Weeks 1–4', 'Build your foundation', 'Agree your goals, establish a routine and develop confidence in the gym.'),
             ('Weeks 5–8', 'Build momentum', 'Progress your training and review your consistency, strength and conditioning.'),
             ('Weeks 9–12', 'Measure your progress', 'Finish strong, reassess your progress and plan for the next stage.')],
    card_name='12-Week Transformation',
    card=['Starts 18 January 2027', 'Intake limited to 10 participants', 'Meet Quinny before deciding if you want to join'],
    faq=[('Who is the programme for?', 'Anyone ready to commit to a structured training and coaching programme. We’ll discuss suitability with you before you start.'),
         ('Do I need previous gym experience?', 'No. Sessions can be adapted to your starting point.'),
         ('How will progress be measured?', 'We’ll use strength and body composition assessments alongside your training records and regular check-ins.'),
         ('What if I am already an FP member?', 'Get in touch to discuss the options available to existing members.'),
         ('What happens at the initial chat?', 'We’ll discuss your goals, training experience, availability and what the programme involves. You can decide afterwards whether it’s the right fit.')],
  ),
}

e = html.escape

def page(name, p):
    enquire = f"index.html?interest={urllib.parse.quote(p['interest'])}#enquire"
    chat = f"index.html?interest={urllib.parse.quote(p['interest'])}&chat=1#enquire"
    nav = ''.join(f'<a href="{href}"{" aria-current=\"page\"" if href == name else ""}>{label}</a>'
                  for href, label in [('index.html', 'Home'), ('the-burn.html', 'The Burn'), ('transformation.html', 'Transformation'), ('index.html#schedule', 'Schedule')])
    facts = ''.join(f'<div><b>{e(v)}</b><span>{e(l)}</span></div>' for v, l in p['facts'])
    who = ''.join(f'<li>{e(x)}</li>' for x in p['who'])
    prog = ''.join(f'<article><span class="pp-num">{i + 1:02d}</span><h3>{e(t)}</h3><p>{e(d)}</p></article>' for i, (t, d) in enumerate(p['prog']))
    quote = ''
    if p['quote']:
        q, who_q, role = p['quote']
        quote = f'''
  <section class="band pp-quote-band">
    <div class="wrap"><figure class="pp-quote"><blockquote>“{e(q)}”</blockquote><figcaption><b>{e(who_q)}</b> · {e(role)}</figcaption></figure></div>
  </section>'''
    journey = ''.join(f'<li><span class="pp-step">{e(w)}</span><h3>{e(t)}</h3><p>{e(d)}</p></li>' for w, t, d in p['journey'])
    card = ''.join(f'<li>{e(x)}</li>' for x in p['card'])
    faq = ''.join(f'<details><summary>{e(q)}</summary><p>{e(a)}</p></details>' for q, a in p['faq'])
    tel = 'tel:' + PHONE.replace(' ', '')
    return f'''<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(p['title'])}</title>
<meta name="description" content="{e(p['desc'])}">
<meta name="theme-color" content="#0a0a0a">
<meta property="og:title" content="{e(p['title'])}">
<meta property="og:description" content="{e(p['desc'])}">
<meta property="og:image" content="https://fitnesspacific.co.uk/{p['img']}">
<link rel="icon" href="img/icon.png">
<link rel="apple-touch-icon" href="img/icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Barlow:wght@400;500;600;700&family=Barlow+Condensed:wght@500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="css/style.css">
</head>
<body class="pp">
<!-- Built by tools/build-programme-pages.py: edit the content there, not here. -->
<a class="skip" href="#main">Skip to content</a>
<header class="head" id="top">
  <div class="wrap head-in">
    <a class="brand" href="index.html" aria-label="Fitness Pacific, home"><img src="img/logo.png" alt="" width="28" height="46"><span>Fitness Pacific<small>Kirkcaldy</small></span></a>
    <button class="menu-btn" type="button" id="menu-btn" aria-expanded="false" aria-controls="nav">Menu</button>
    <nav class="nav" id="nav" aria-label="Pages">
      {nav}
      <a class="btn sm ghost" href="{chat}">Arrange a chat</a>
    </nav>
    <a class="btn sm members-login" href="app.html">Members login</a>
  </div>
</header>

<main id="main">
  <section class="hero pp-hero">
    <div class="wrap hero-in">
      <div>
        <p class="eyebrow">{e(p['eyebrow'])}</p>
        <h1>{e(p['h1'])}<span>{e(p['h1b'])}</span></h1>
        <p class="lead">{e(p['lede'])}</p>
        <div class="cta"><a class="btn" href="{enquire}">Sign up to the next one</a><a class="btn ghost" href="{chat}">Arrange a chat</a></div>
        <p class="pp-note"><a href="#included">What's included</a> · Fitness Pacific · Southerton Business Park, Kirkcaldy</p>
        <div class="facts">{facts}</div>
      </div>
      <div class="hero-art photo pp-photo"><img src="{p['img']}" alt="{e(p['alt'])}" width="960" height="1280"></div>
    </div>
  </section>

  <section class="band chalk">
    <div class="wrap pp-two">
      <div><p class="eyebrow">{e(p['who_eyebrow'])}</p><h2>{e(p['who_h'])}</h2><p class="lead">{e(p['who_intro'])}</p></div>
      <ul class="pp-ticks">{who}</ul>
    </div>
  </section>

  <section class="band" id="included">
    <div class="wrap">
      <div class="sec-head"><div><p class="eyebrow">Your programme</p><h2>Everything you need to get moving.</h2>
        <p class="lead">No guesswork. Just a clear plan, supportive coaching and a community that wants to see you do well.</p></div></div>
      <div class="pp-grid">{prog}</div>
    </div>
  </section>
{quote}
  <section class="band alt">
    <div class="wrap">
      <div class="sec-head"><div><p class="eyebrow">Your training journey</p><h2>One week at a time.</h2></div></div>
      <ol class="pp-journey">{journey}</ol>
    </div>
  </section>

  <section class="band">
    <div class="wrap pp-two pp-start">
      <div>
        <p class="eyebrow">Ready to get started?</p><h2>Take the first step.</h2>
        <p class="lead">Come in for a chat with Quinny. We’ll get to know you, find out what you want to achieve and talk through whether the programme is right for you. No pressure and no commitment to join.</p>
        <p class="pp-phone">Questions? Speak to Quinny on <a href="{tel}">{PHONE}</a>.</p>
      </div>
      <div class="panel pp-card">
        <p class="eyebrow">{e(p['card_name'])}</p>
        <h3>Sign up to the next one</h3>
        <p>Register your interest in the next intake. We’ll get in touch to discuss your goals and arrange a chat before confirming your place.</p>
        <ul class="pp-ticks">{card}</ul>
        <div class="cta"><a class="btn" href="{enquire}">Sign up to the next one</a><a class="btn ghost" href="{chat}">Arrange a chat</a></div>
        <p class="hint">Signing up opens our enquiry form. Mention {e(p['card_name'])} in your message. No payment or commitment is required at this stage.</p>
      </div>
    </div>
  </section>

  <section class="band alt">
    <div class="wrap pp-two">
      <div><p class="eyebrow">Frequently asked questions</p><h2>Still have a question?</h2></div>
      <div class="pp-faq">{faq}</div>
    </div>
  </section>
</main>

<footer class="foot">
  <div class="wrap foot-in">
    <a class="brand" href="index.html"><img src="img/logo.png" alt="" width="25" height="40"><span>Fitness Pacific<small>Kirkcaldy</small></span></a>
    <p class="foot-links"><span class="pp-addr">Unit 2, Southerton Business Park, Myregormie Place, Kirkcaldy KY1 3NA</span><a href="index.html">Main website</a><a href="privacy.html">Privacy</a><a href="terms.html">Terms</a><a class="quiet" href="app.html">Members login</a></p>
  </div>
</footer>
<script>
  const b = document.getElementById('menu-btn'), n = document.getElementById('nav');
  b.addEventListener('click', () => b.setAttribute('aria-expanded', n.classList.toggle('open')));
  n.addEventListener('click', (ev) => {{ if (ev.target.closest('a')) {{ n.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); }} }});
</script>
</body>
</html>
'''

for name, p in PAGES.items():
    (ROOT / name).write_text(page(name, p), encoding='utf-8')
    print('wrote', name)
