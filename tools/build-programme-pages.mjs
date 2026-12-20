// Builds the-burn.html and transformation.html from js/programme.js (PAGE_DEFAULTS + renderMain), so the
// pages work without JavaScript and search engines see the full text. Quinny's admin edits load on top.
// Run after changing PAGE_DEFAULTS or the page layout:  node tools/build-programme-pages.mjs
import { writeFileSync } from 'node:fs';
import { PAGE_DEFAULTS, renderMain } from '../js/programme.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
for (const [slug, p] of Object.entries(PAGE_DEFAULTS)) {
  const file = `${slug}.html`;
  const nav = [['index.html', 'Home'], ['the-burn.html', 'The Burn'], ['transformation.html', 'Transformation'], ['index.html#schedule', 'Schedule']]
    .map(([h, l]) => `<a href="${h}"${h === file ? ' aria-current="page"' : ''}>${l}</a>`).join('');
  const chat = `index.html?interest=${encodeURIComponent(p.interest)}&chat=1#enquire`;
  writeFileSync(file, `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.desc)}">
<meta name="theme-color" content="#0a0a0a">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(p.desc)}">
<meta property="og:image" content="https://fitnesspacific.co.uk/${esc(p.img)}">
<meta property="og:type" content="website">
<meta property="og:url" content="https://fitnesspacific.co.uk/${slug}">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="https://fitnesspacific.co.uk/${slug}">
<script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org', '@type': 'Service', name: p.h1, serviceType: 'Coached fitness programme',
  description: p.desc, url: `https://fitnesspacific.co.uk/${slug}`, image: `https://fitnesspacific.co.uk/${p.img}`,
  areaServed: { '@type': 'City', name: 'Kirkcaldy' },
  provider: { '@type': 'ExerciseGym', '@id': 'https://fitnesspacific.co.uk/#gym', name: 'Fitness Pacific', url: 'https://fitnesspacific.co.uk/' },
})}</script>
<link rel="icon" href="img/icon.png">
<link rel="apple-touch-icon" href="img/icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Barlow:wght@400;500;600;700&family=Barlow+Condensed:wght@500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="css/style.css">
</head>
<body class="pp" data-page="${slug}">
<!-- Built by tools/build-programme-pages.mjs. The wording is edited in Admin → Programme pages. -->
<a class="skip" href="#main">Skip to content</a>
<header class="head" id="top">
  <div class="wrap head-in">
    <a class="brand" href="index.html" aria-label="Fitness Pacific, home"><img src="img/logo.png" alt="" width="28" height="46"><span>Fitness Pacific<small>Kirkcaldy</small></span></a>
    <button class="menu-btn" type="button" id="menu-btn" aria-expanded="false" aria-controls="nav">Menu</button>
    <nav class="nav" id="nav" aria-label="Pages">
      ${nav}
      <a class="btn sm ghost" href="${chat}">Arrange a chat</a>
    </nav>
    <a class="btn sm members-login" href="app.html">Members login</a>
  </div>
</header>

<main id="main">${renderMain(slug, p)}</main>

<footer class="foot">
  <div class="wrap foot-in">
    <a class="brand" href="index.html"><img src="img/logo.png" alt="" width="25" height="40"><span>Fitness Pacific<small>Kirkcaldy</small></span></a>
    <p class="foot-links"><span class="pp-addr">Unit 2, Southerton Business Park, Myregormie Place, Kirkcaldy KY1 3NA</span><a href="index.html">Main website</a><a href="https://search.google.com/local/writereview?placeid=ChIJNabC5Wm1h0gRmEnyUnmWEFs" target="_blank" rel="noopener">Review us on Google</a><a href="privacy.html">Privacy</a><a href="terms.html">Terms</a><a class="quiet" href="app.html">Members login</a></p>
  </div>
</footer>
<script>
  const b = document.getElementById('menu-btn'), n = document.getElementById('nav');
  b.addEventListener('click', () => b.setAttribute('aria-expanded', n.classList.toggle('open')));
  n.addEventListener('click', (ev) => { if (ev.target.closest('a')) { n.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); } });
</script>
<script type="module" src="js/programme.js"></script>
</body>
</html>
`);
  console.log('wrote', file);
}
