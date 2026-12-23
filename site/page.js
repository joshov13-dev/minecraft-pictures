/* Scroll -> camera stop, the hotbar, and the 3D island (scene.js), which loads after the first paint.
   Everything here is extra: without it the page is complete. `?stop=3` freezes a stop, `?nogl` = no 3D. */
const root = document.documentElement, canvas = document.getElementById('stage');
const flags = new URLSearchParams(location.search);
const frozen = flags.has('stop') ? Number(flags.get('stop')) : null;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const stops = [...document.querySelectorAll('[data-stop]')].map((el) => ({ el, n: Number(el.dataset.stop) }));
const bar = document.querySelector('.hotbar'), track = bar.querySelector('ul');
const slots = [...bar.querySelectorAll('a')].filter((a) => a.hash).map((a) => ({ a, target: document.getElementById(decodeURIComponent(a.hash.slice(1))) }));
const packs = document.getElementById('packs'), cards = packs ? [...packs.querySelectorAll('li')] : [];
let stage = null, picked = null, current = null, here = 0, queued = false;

/* ---------- hotbar ---------- */
const label = document.createElement('div');
label.className = 'item-name';
label.setAttribute('aria-hidden', 'true');
if (!document.body.classList.contains('terms')) bar.after(label);
let hide = 0;
const keys = matchMedia('(hover: hover) and (pointer: fine)').matches;
function say(a) {
  const n = slots.findIndex((s) => s.a === a) + 1;
  label.textContent = nameOf(a);
  if (keys && n && n < 10) label.insertAdjacentHTML('afterbegin', `<b>${n}</b>`); /* the number key for this slot */
  label.classList.add('on');
  clearTimeout(hide);
  hide = setTimeout(() => label.classList.remove('on'), 1800);
}
const nameOf = (a) => a.querySelector('img[alt]:not([alt=""])')?.alt ?? a.textContent.trim();
for (const a of bar.querySelectorAll('a')) {
  a.removeAttribute('title');
  a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') say(a); });
  a.addEventListener('focus', () => { if (a.matches(':focus-visible')) say(a); });
}
function select(slot) {
  if (slot === current) return;
  current?.a.removeAttribute('aria-current');
  current = slot;
  for (const card of cards) card.classList.toggle('picked', card === slot?.target);
  if (!slot) return;
  slot.a.setAttribute('aria-current', 'location');
  say(slot.a);
  const box = slot.a.getBoundingClientRect(), view = track.getBoundingClientRect();
  track.scrollTo({ left: track.scrollLeft + box.left + box.width / 2 - view.left - view.width / 2, behavior: calm.matches ? 'auto' : 'smooth' });
}
const cardsFit = () => packs.querySelector('.panel').offsetHeight < innerHeight;
function pick(card) {
  picked = card;
  update();
}
for (const card of cards) {
  card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') pick(card); });
  card.addEventListener('focusin', () => pick(card));
}
/* all six modpacks fit on one screen: go to the whole panel and light up the card, not to a card at the top edge */
track.addEventListener('click', (e) => {
  const slot = slots.find((s) => s.a === e.target.closest('a'));
  if (!slot || !cards.includes(slot.target) || !cardsFit() || e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  history.pushState(null, '', slot.a.hash);
  slot.target.tabIndex = -1;
  slot.target.focus({ preventScroll: true });
  pick(slot.target);
  packs.scrollIntoView();
});
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || !/^[1-9]$/.test(e.key) || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
  slots[e.key - 1]?.a.click();
});

/* ---------- scroll -> stop ---------- */
let marks = [];
function measure() {
  const end = root.scrollHeight - innerHeight;
  const fit = (y) => Math.min(end, Math.max(0, y));
  marks = stops.flatMap(({ el, n }) => {
    const box = el.getBoundingClientRect(), top = box.top + scrollY, flat = !root.classList.contains('gl-on'), tall = !flat && box.height > innerHeight * 1.05;
    const at = fit(flat ? top - 24 : tall ? top : top + box.height / 2 - innerHeight / 2); /* flat: where a link to it lands (scroll-padding) */
    const mark = { el, n, at, frame: stage ? frame(el, at) : null };
    return tall ? [mark, { ...mark, at: fit(top + box.height - innerHeight) }] : [mark]; /* a tall stop lasts from its top to its bottom */
  });
}
/* where the free part of the screen is when this stop has arrived, as the scene wants it: centre in -1..1 and a zoom */
function frame(el, at) {
  const w = canvas.clientWidth, h = canvas.clientHeight, floor = innerHeight - bar.offsetHeight;
  const things = el.querySelectorAll('.panel, h1, .say, .last, .lead');
  let best = { x0: 0, x1: w, y0: 0, y1: floor }, fill = 1.08;
  if (things.length) {
    let l = w, r = 0, t = h, b = 0;
    for (const thing of things) {
      const box = thing.getBoundingClientRect(), top = box.top + scrollY - at;
      l = Math.min(l, box.left); r = Math.max(r, box.right); t = Math.min(t, top); b = Math.max(b, top + box.height);
    }
    const free = [{ x0: 0, x1: w, y0: 0, y1: t }, { x0: 0, x1: w, y0: b, y1: floor }];
    if (Math.abs(l + r - w) > 40) free.push({ x0: 0, x1: l, y0: 0, y1: floor }, { x0: r, x1: w, y0: 0, y1: floor }); /* words in the middle: never beside them */
    const h1 = el.querySelector('h1'), words = el.querySelector('.say');
    if (h1 && words) { /* first screen: between the logo and the line under it */
      const a = h1.getBoundingClientRect().bottom + scrollY - at, z = words.getBoundingClientRect().top + scrollY - at;
      if (z > a) free.push({ x0: 0, x1: w, y0: a, y1: z, fill: 1.62 }); /* it may reach behind both */
    }
    const size = (q) => Math.min(q.x1 - q.x0, (q.y1 - q.y0) * (q.fill ?? 1));
    best = free.reduce((p, q) => (size(q) > size(p) ? q : p));
    fill = best.fill ?? fill;
  }
  const cx = (best.x0 + best.x1) / 2, cy = (best.y0 + best.y1) / 2;
  /* zoom 1 = the subject is a ball over 88% of the short side */
  const zoom = Math.min(best.x1 - best.x0, (best.y1 - best.y0) * fill) / (.88 * Math.min(w, h * 1.05));
  return { x: cx / w * 2 - 1, y: 1 - cy / h * 2, zoom: Math.min(1.2, Math.max(.4, zoom)) };
}
const hold = (t) => { const k = Math.min(1, Math.max(0, (t - .22) / .56)); return k * k * (3 - 2 * k); };
function update() {
  queued = false;
  if (!marks.length) return;
  const y = scrollY;
  let i = 0;
  while (i < marks.length - 2 && y >= marks[i + 1].at) i++;
  const a = marks[i], b = marks[i + 1], t = hold((y - a.at) / Math.max(1, b.at - a.at));
  let near = t < .5 ? a : b;
  const same = marks.filter((m) => m.at === near.at); /* flat licence page: two panels side by side */
  if (same.length > 1) near = same.find((m) => `#${m.el.id}` === location.hash) ?? same[0];
  if (stage && frozen === null) {
    stage.setStop(a.n + (b.n - a.n) * t);
    const mix = (k) => a.frame[k] + (b.frame[k] - a.frame[k]) * t;
    stage.setFrame({ x: mix('x'), y: mix('y'), zoom: mix('zoom') });
  }
  here = near.n;
  if (near.el === packs) {
    if (!cardsFit()) {
      const mid = innerHeight * .45, off = (c) => { const q = c.getBoundingClientRect(); return Math.abs(q.top + q.height / 2 - mid); };
      picked = cards.reduce((p, c) => (off(c) < off(p) ? c : p));
    }
    select(slots.find((s) => s.target === (picked ?? cards[0])));
  } else {
    if (cards.length && !cards.some((c) => c.contains(document.activeElement))) picked = null;
    select(slots.find((s) => s.target === near.el) ?? null);
  }
}
const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
addEventListener('scroll', queue, { passive: true });
function relayout() { stage?.resize(); measure(); queue(); }
addEventListener('resize', relayout);
addEventListener('hashchange', queue);
new ResizeObserver(() => { measure(); queue(); }).observe(document.body);
if (cards.length && location.hash) picked = cards.find((c) => `#${c.id}` === location.hash) ?? null;
measure();
if (frozen !== null) goTo(frozen);
update();
function goTo(n) {
  const mark = marks.reduce((p, q) => (Math.abs(q.n - n) < Math.abs(p.n - n) ? q : p));
  scrollTo({ top: mark.at, behavior: 'instant' });
}

/* ---------- the island ---------- */
async function island() {
  const url = root.dataset.scene;
  if (!url || flags.has('nogl') || calm.matches || navigator.connection?.saveData) return;
  const scene = await import(new URL(url, document.baseURI));
  if (!scene.supported()) return;
  const made = await scene.createStage(canvas, { scene: canvas.dataset.scene ?? 'home', still: false });
  /* the panels move aside now: keep the project the visitor is reading on the screen */
  update();
  const reading = frozen ?? here;
  root.classList.add('gl-on');
  stage = made;
  hint();
  relayout();
  if (reading) goTo(reading);
  if (frozen !== null) {
    const mark = marks.reduce((p, q) => (Math.abs(q.n - frozen) < Math.abs(p.n - frozen) ? q : p));
    stage.setFrame(mark.frame);
    stage.debug(frozen);
  }
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') stage?.setPointer(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); }, { passive: true });
  document.addEventListener('click', (e) => {
    if (stage && !e.target.closest('a, button, .panel, .intro, .last, .hotbar, h1, p, .terms footer')) stage.hit(e.clientX, e.clientY);
  });
  document.addEventListener('visibilitychange', () => stage?.setPaused(document.hidden));
  calm.addEventListener('change', () => {
    if (!calm.matches || !stage) return;
    stage.dispose();
    stage = null;
    root.classList.remove('gl-on');
    document.querySelector('.splash')?.remove();
    relayout();
  });
}
/* the yellow words on the game's title screen, in lime, and they are true: blocks break */
function hint() {
  const logo = document.querySelector('.home h1');
  if (!logo) return;
  const splash = document.createElement('span');
  splash.className = 'splash';
  splash.textContent = matchMedia('(pointer: coarse)').matches ? 'Tap a block!' : 'Click a block!';
  splash.setAttribute('aria-hidden', 'true');
  logo.append(splash);
}
const later = window.requestIdleCallback ?? ((f) => setTimeout(f, 200));
const start = () => later(() => island().catch(() => { stage = null; root.classList.remove('gl-on'); }), { timeout: 1500 });
if (document.readyState === 'complete') start(); else addEventListener('load', start);
