/* ═══════════════════════════════════════════════════════
   Forest House Cafe — script.js
   Vanilla ES6. No libraries.

   Every module guards its own elements, so a section that is
   absent from the markup simply skips instead of throwing and
   taking the rest of the page down with it.
   ═══════════════════════════════════════════════════════ */

'use strict';

/* ── Config ──────────────────────────────────────────── */
const CONFIG = {
  whatsapp: '919999051009',
  autoplayMs: 5000,
  openHour: '12:00',
  closeHour: '22:45',
  staggerMs: 80,
};

/* ── Tiny helpers ────────────────────────────────────── */
const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* Scroll handlers must not run layout work on every frame the browser
   emits. rAF-throttling collapses a burst of scroll events into one
   read per painted frame. */
const onFrame = (fn) => {
  let queued = false;
  return (...args) => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      fn(...args);
    });
  };
};

const debounce = (fn, wait = 150) => {
  let id;
  return (...args) => {
    clearTimeout(id);
    id = setTimeout(() => fn(...args), wait);
  };
};

const prefersReducedMotion = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ───────────────────────────────────────────────────────
   1. Sticky header — frosted glass + shadow once scrolled
   ─────────────────────────────────────────────────────── */
function initHeader() {
  const header = $('.header');
  if (!header) return;

  const update = onFrame(() => {
    header.classList.toggle('is-stuck', window.scrollY > 8);
  });

  addEventListener('scroll', update, { passive: true });
  update();
}

/* ───────────────────────────────────────────────────────
   2. Mobile navigation
   ─────────────────────────────────────────────────────── */
function initMobileNav() {
  const burger = $('#burger');
  const nav = $('#nav');
  if (!burger || !nav) return;

  const setOpen = (open) => {
    nav.classList.toggle('is-open', open);
    burger.setAttribute('aria-expanded', String(open));
  };

  burger.addEventListener('click', () => {
    setOpen(!nav.classList.contains('is-open'));
  });

  /* close on link tap — the panel covers the page on mobile */
  nav.addEventListener('click', (e) => {
    if (e.target.closest('.nav__link')) setOpen(false);
  });

  /* close on Escape, and on resize up to the desktop layout */
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setOpen(false);
  });

  addEventListener('resize', debounce(() => {
    if (innerWidth >= 900) setOpen(false);
  }, 200), { passive: true });
}

/* ───────────────────────────────────────────────────────
   3. Hero slider — fade, autoplay, arrows, dots, hover pause

   Dots are generated from the slide count, so adding a slide to
   the markup is the only change needed. With a single slide there
   is nothing to page through: the controls stay hidden and no
   timer runs.
   ─────────────────────────────────────────────────────── */
function initHeroSlider() {
  const slides = $$('.hero__slide');
  const dotsBox = $('#dots');
  const prevBtn = $('#prev');
  const nextBtn = $('#next');
  const hero = $('.hero');
  if (!slides.length || !dotsBox || !hero) return;

  if (slides.length < 2) {
    [prevBtn, nextBtn, dotsBox].forEach((el) => { if (el) el.hidden = true; });
    return;
  }

  let index = 0;
  let timer = null;

  const dots = slides.map((_, i) => {
    const dot = document.createElement('button');
    dot.className = 'dot' + (i === 0 ? ' is-active' : '');
    dot.type = 'button';
    dot.setAttribute('aria-label', `Go to slide ${i + 1}`);
    dot.addEventListener('click', () => go(i));
    dotsBox.appendChild(dot);
    return dot;
  });

  /* wraps in both directions, so the loop is infinite either way */
  function go(next) {
    index = (next + slides.length) % slides.length;
    slides.forEach((s, i) => s.classList.toggle('is-active', i === index));
    dots.forEach((d, i) => d.classList.toggle('is-active', i === index));
    restart();
  }

  function restart() {
    stop();
    if (prefersReducedMotion()) return;
    timer = setInterval(() => go(index + 1), CONFIG.autoplayMs);
  }

  function stop() {
    clearInterval(timer);
    timer = null;
  }

  nextBtn?.addEventListener('click', () => go(index + 1));
  prevBtn?.addEventListener('click', () => go(index - 1));

  /* pause while the pointer rests on the hero */
  hero.addEventListener('mouseenter', stop);
  hero.addEventListener('mouseleave', restart);

  /* and while the tab is in the background — no point burning frames */
  document.addEventListener('visibilitychange', () => {
    document.hidden ? stop() : restart();
  });

  addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') go(index + 1);
    if (e.key === 'ArrowLeft') go(index - 1);
  });

  restart();
}

/* ───────────────────────────────────────────────────────
   4. Active navigation link

   Watches each section the nav points at and marks the one
   currently under the header.
   ─────────────────────────────────────────────────────── */
function initActiveNav() {
  const links = $$('.nav__link');
  if (!links.length) return;

  /* pair each in-page link with the section it targets */
  const pairs = links
    .map((link) => {
      const href = link.getAttribute('href') || '';
      if (!href.startsWith('#') || href === '#') return null;
      const section = document.getElementById(href.slice(1));
      return section ? { link, section } : null;
    })
    .filter(Boolean);

  if (!pairs.length) return;

  const homeLink = links.find((l) => l.getAttribute('href') === '#');

  const setActive = (link) => {
    links.forEach((l) => l.classList.toggle('is-active', l === link));
  };

  const update = onFrame(() => {
    const line = window.scrollY + innerHeight * 0.3;

    /* the last section whose top has passed the marker line wins */
    let current = null;
    pairs.forEach(({ link, section }) => {
      if (section.offsetTop <= line) current = link;
    });

    setActive(current || homeLink || null);
  });

  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', debounce(update, 200), { passive: true });
  update();
}

/* ───────────────────────────────────────────────────────
   5. Scroll reveal — fade-up, staggered, once only
   ─────────────────────────────────────────────────────── */
function initReveal() {
  const items = $$('.reveal');
  if (!items.length) return;

  /* No IntersectionObserver (or motion is unwelcome): show everything
     rather than leaving the page permanently blank. */
  if (!('IntersectionObserver' in window) || prefersReducedMotion()) {
    items.forEach((el) => el.classList.add('is-in'));
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    /* Siblings entering together are staggered by their order in the
       batch, which is what gives the cards their cascade. */
    entries
      .filter((entry) => entry.isIntersecting)
      .forEach((entry, i) => {
        entry.target.style.transitionDelay = `${i * CONFIG.staggerMs}ms`;
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);   // animate once, then forget it
      });
  }, {
    threshold: 0.12,
    rootMargin: '0px 0px -40px',
  });

  items.forEach((el) => observer.observe(el));
}

/* ───────────────────────────────────────────────────────
   6. Menu category filter

   Re-runs the .reveal transition on the surviving cards, so the
   fade-up is reused instead of hand-rolling a second animation.
   ─────────────────────────────────────────────────────── */
function initMenuFilter() {
  const tabs = $('#menuTabs');
  const dishes = $$('.dish');
  if (!tabs || !dishes.length) return;

  tabs.addEventListener('click', (e) => {
    const tab = e.target.closest('.tab');
    if (!tab) return;

    $$('.tab', tabs).forEach((t) => {
      const on = t === tab;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
    });

    const cat = tab.dataset.cat;
    let shown = 0;

    dishes.forEach((dish) => {
      const match = cat === 'all' || dish.dataset.cat === cat;
      dish.hidden = !match;

      if (!match) return;

      /* replay the fade-up: drop .is-in, force a reflow so the browser
         registers the reset, then add it back on a stagger */
      dish.classList.remove('is-in');
      dish.style.transitionDelay = `${shown * CONFIG.staggerMs}ms`;
      void dish.offsetWidth;                       // reflow — do not remove
      dish.classList.add('is-in');
      shown += 1;
    });
  });
}

/* ───────────────────────────────────────────────────────
   7. Gallery lightbox
   ─────────────────────────────────────────────────────── */
function initLightbox() {
  const grid = $('#galleryGrid');
  const box = $('#lightbox');
  const img = $('#lbImg');
  const closeBtn = $('#lbClose');
  if (!grid || !box || !img) return;

  let lastFocused = null;

  const open = (shot) => {
    const source = shot.dataset.src;
    if (!source) return;

    lastFocused = shot;
    img.src = source;
    img.alt = shot.querySelector('img')?.alt || '';
    box.hidden = false;

    /* zoom-in: start slightly small, settle to full size next frame */
    img.style.transition = 'none';
    img.style.transform = 'scale(.92)';
    img.style.opacity = '0';

    requestAnimationFrame(() => {
      img.style.transition = 'transform .32s cubic-bezier(.4,0,.2,1), opacity .32s ease';
      img.style.transform = 'scale(1)';
      img.style.opacity = '1';
    });

    document.body.style.overflow = 'hidden';   // stop the page scrolling behind
    closeBtn?.focus();
  };

  const close = () => {
    box.hidden = true;
    img.src = '';
    document.body.style.overflow = '';
    lastFocused?.focus();
    lastFocused = null;
  };

  grid.addEventListener('click', (e) => {
    const shot = e.target.closest('.shot');
    if (shot) open(shot);
  });

  closeBtn?.addEventListener('click', close);

  /* click the backdrop — but not the photo itself */
  box.addEventListener('click', (e) => {
    if (e.target === box) close();
  });

  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !box.hidden) close();
  });
}

/* ───────────────────────────────────────────────────────
   8. FAQ accordion — one panel open at a time
   ─────────────────────────────────────────────────────── */
function initAccordion() {
  const acc = $('#acc');
  if (!acc) return;

  acc.addEventListener('click', (e) => {
    const btn = e.target.closest('.acc__q');
    if (!btn) return;

    const item = btn.parentElement;
    const willOpen = !item.classList.contains('is-open');

    /* collapse everything first, then open the one that was clicked */
    $$('.acc__item', acc).forEach((other) => {
      other.classList.remove('is-open');
      $('.acc__q', other)?.setAttribute('aria-expanded', 'false');
    });

    if (willOpen) {
      item.classList.add('is-open');
      btn.setAttribute('aria-expanded', 'true');
    }
  });
}

/* ───────────────────────────────────────────────────────
   9. Reservation form → WhatsApp

   There is no backend on this site, so a submitted form cannot be
   stored or emailed. Instead the booking is handed to WhatsApp with
   every field pre-filled; the cafe replies in the same thread.
   ─────────────────────────────────────────────────────── */

/* Indian mobile numbers are 10 digits and start 6-9. Accepts a leading
   +91 / 91 / 0, which people type out of habit, and strips it. */
function normalisePhone(raw) {
  const digits = String(raw).replace(/\D/g, '');
  const local = digits.replace(/^(?:91|0)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(local) ? local : null;
}

function validate(data) {
  const phone = normalisePhone(data.phone);

  if (!data.name?.trim()) {
    return { error: 'Please tell us your name.', field: 'bName' };
  }
  if (!phone) {
    return {
      error: 'Enter a valid 10-digit Indian mobile number (starting 6, 7, 8 or 9).',
      field: 'bPhone',
    };
  }
  if (!data.date) {
    return { error: 'Please pick a date.', field: 'bDate' };
  }
  if (!data.time) {
    return { error: 'Please pick a time.', field: 'bTime' };
  }

  /* compare against local midnight — a plain new Date(str) parses as UTC
     and would reject today's date for anyone east of Greenwich */
  const picked = new Date(`${data.date}T${data.time}`);
  if (Number.isNaN(picked.getTime())) {
    return { error: 'That date or time is not valid.', field: 'bDate' };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const pickedDay = new Date(`${data.date}T00:00`);

  if (pickedDay < today) {
    return { error: 'That date has already passed — please pick today or later.', field: 'bDate' };
  }
  if (picked.getTime() < Date.now()) {
    return { error: 'That time has already passed today. Pick a later slot.', field: 'bTime' };
  }
  if (data.time < CONFIG.openHour || data.time > CONFIG.closeHour) {
    return {
      error: `We're open 12:00 PM – 10:45 PM. Please choose a time in that window.`,
      field: 'bTime',
    };
  }

  return { ok: true, phone };
}

function buildWhatsAppMessage(data, phone) {
  const when = new Date(`${data.date}T00:00`).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return [
    'Hi Forest House Cafe, I would like to book a table.',
    '',
    `Name: ${data.name.trim()}`,
    `Phone: ${phone}`,
    `Date: ${when}`,
    `Time: ${data.time}`,
    `Guests: ${data.guests}`,
    `Seating: ${data.seating}`,
    data.note?.trim() ? `Special request: ${data.note.trim()}` : null,
  ]
    .filter(Boolean)
    .join('\n');
}

function initBooking() {
  const form = $('#bookForm');
  const errorBox = $('#formError');
  const dateInput = $('#bDate');
  if (!form) return;

  /* today is the earliest bookable day, and the default */
  if (dateInput) {
    const today = new Date();
    const iso = new Date(today.getTime() - today.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
    dateInput.min = iso;
    if (!dateInput.value) dateInput.value = iso;
  }

  const clearErrors = () => {
    if (errorBox) errorBox.hidden = true;
    $$('[aria-invalid]', form).forEach((el) => el.removeAttribute('aria-invalid'));
  };

  const showError = ({ error, field }) => {
    if (errorBox) {
      errorBox.textContent = error;
      errorBox.hidden = false;
    }
    const el = field ? $(`#${field}`, form) : null;
    if (el) {
      el.setAttribute('aria-invalid', 'true');
      el.focus();
    }
  };

  /* clear the warning as soon as the guest starts fixing it */
  form.addEventListener('input', clearErrors);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    clearErrors();

    const data = Object.fromEntries(new FormData(form));
    const result = validate(data);

    if (!result.ok) {
      showError(result);
      return;
    }

    const text = encodeURIComponent(buildWhatsAppMessage(data, result.phone));
    const url = `https://wa.me/${CONFIG.whatsapp}?text=${text}`;

    /* Confirm on the button itself, then hand off. The delay is short
       enough that the browser still ties window.open to this click. */
    const submitBtn = $('.form__submit', form);
    if (submitBtn) {
      const label = submitBtn.textContent;
      submitBtn.classList.add('is-sent');
      submitBtn.textContent = '✓ Opening WhatsApp…';

      setTimeout(() => {
        submitBtn.classList.remove('is-sent');
        submitBtn.textContent = label;
      }, 2600);
    }

    /* Popup blockers kill window.open when it is not obviously tied to a
       click. If that happens, fall back to navigating this tab. */
    const win = window.open(url, '_blank', 'noopener');
    if (!win) window.location.href = url;
  });
}

/* ───────────────────────────────────────────────────────
   10. Footer year
   ─────────────────────────────────────────────────────── */
function initYear() {
  const el = $('#year');
  if (el) el.textContent = String(new Date().getFullYear());
}

/* ───────────────────────────────────────────────────────
   Boot

   Each module is isolated: if one throws, the others still run.
   ─────────────────────────────────────────────────────── */
/* ═══════════════════════════════════════════════════════
   ANIMATION LAYER

   Motion and micro-interactions. Any element these modules need
   that is not in index.html gets built here at runtime — the
   markup is never edited.
   ═══════════════════════════════════════════════════════ */

/* The logo mark, reused by the loader. Same paths as the header SVG. */
const MARK_SVG = `
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <path d="M24 6 8 20v20h32V20L24 6Z" class="house"/>
    <path d="M24 6 8 20h32L24 6Z" class="roof"/>
    <circle cx="13" cy="14" r="7" class="leaf"/>
    <circle cx="35" cy="14" r="7" class="leaf"/>
    <circle cx="24" cy="8" r="7" class="leaf"/>
  </svg>`;

/* ───────────────────────────────────────────────────────
   A. Tagging — runs synchronously, before the first paint

   Adds `.js` to <html> (which is what un-hides the animated
   elements — see the no-JS safety net in the CSS) and assigns each
   section its reveal direction. Anything here must be cheap: it is
   on the critical path.
   ─────────────────────────────────────────────────────── */
(function tagForMotion() {
  const root = document.documentElement;
  root.classList.add('js');

  if (prefersReducedMotion()) return;

  /* Alternating directions read as composed rather than mechanical:
     the photo enters from one side, the copy from the other. */
  const plan = [
    ['.about__photo',   'reveal reveal--left'],
    ['.about__copy',    'reveal reveal--right'],
    ['.feature',        'reveal reveal--zoom'],
    ['.strip__item',    'reveal'],
    ['.ecard',          'reveal reveal--zoom'],
    ['.contact__copy',  'reveal reveal--left'],
    ['.contact__map',   'reveal reveal--right'],
    ['.footer__grid > *', 'reveal'],
  ];

  plan.forEach(([selector, classes]) => {
    $$(selector).forEach((el) => el.classList.add(...classes.split(' ')));
  });
})();

/* ───────────────────────────────────────────────────────
   B. Page loader

   Progress is real, not theatre: it tracks how many of the page's
   images have actually finished decoding. A fake timer that hits
   100% before the hero photo has loaded is worse than no loader —
   it hands the user a blank hero.
   ─────────────────────────────────────────────────────── */
function initLoader() {
  if (prefersReducedMotion()) return;

  const loader = document.createElement('div');
  loader.className = 'fh-loader';
  loader.setAttribute('role', 'status');
  loader.setAttribute('aria-label', 'Loading');
  loader.innerHTML = `
    <div class="fh-loader__mark">${MARK_SVG}</div>
    <div class="fh-loader__word">Forest House</div>
    <div class="fh-loader__track"><div class="fh-loader__bar"></div></div>
    <div class="fh-loader__pct">0%</div>`;

  document.body.append(loader);
  document.body.classList.add('is-loading');

  const bar = $('.fh-loader__bar', loader);
  const pct = $('.fh-loader__pct', loader);

  /* What we actually wait for — and, just as importantly, what we don't:

     · The hero is a CSS background, not an <img>, so it is invisible to
       document.images. We dig its URL out of the computed style, because
       reaching 100% before the hero has decoded defeats the whole point.
     · Lazy images are skipped. They only start loading once they scroll
       into view, so waiting on them would hang the loader until timeout. */
  const urls = [];

  const slide = $('.hero__slide.is-active') || $('.hero__slide');
  if (slide) {
    const bg = getComputedStyle(slide).backgroundImage;
    const found = bg.match(/url\(["']?(.+?)["']?\)/);
    if (found) urls.push(found[1]);
  }

  $$('img').forEach((img) => {
    if (img.loading === 'lazy') return;
    const src = img.currentSrc || img.src;
    if (src) urls.push(src);
  });

  const total = urls.length || 1;
  let done = 0;
  let shown = 0;
  let finished = false;

  const paint = (value) => {
    shown = value;
    bar.style.transform = `scaleX(${value / 100})`;
    pct.textContent = `${Math.round(value)}%`;
  };

  const tick = () => {
    const target = (done / total) * 100;
    if (shown < target) paint(Math.min(target, shown + 2));
  };

  const step = () => {
    done += 1;
    tick();
    if (done >= total) finish();
  };

  function finish() {
    if (finished) return;
    finished = true;
    paint(100);

    setTimeout(() => {
      loader.classList.add('is-done');
      document.body.classList.remove('is-loading');
      /* let the hero's entrance start only once the curtain is lifting */
      $('.hero')?.classList.add('is-ready');
      setTimeout(() => loader.remove(), 800);
    }, 350);
  }

  /* A cached image resolves on the spot; a 404 resolves too. Either way
     the counter moves — a broken file must never hang the page. */
  urls.forEach((src) => {
    const probe = new Image();
    probe.addEventListener('load', step, { once: true });
    probe.addEventListener('error', step, { once: true });
    probe.src = src;
  });

  /* creep forward while we wait, so it never looks frozen */
  const creep = setInterval(() => {
    if (finished) return clearInterval(creep);
    if (shown < 90) paint(shown + 0.6);
  }, 90);

  /* Hard ceiling — a slow network must not trap the visitor behind a
     curtain. Three seconds, then we show the page regardless. */
  setTimeout(finish, 3000);
  addEventListener('load', finish, { once: true });
}

/* ───────────────────────────────────────────────────────
   C. Hero — entrance + mouse parallax
   ─────────────────────────────────────────────────────── */
function initHeroMotion() {
  const hero = $('.hero');
  if (!hero) return;

  /* The loader fires the entrance itself, timed to the curtain lifting —
     otherwise the headline would animate in behind it and be over before
     anyone saw it. Only take charge when there is no loader. */
  if (prefersReducedMotion()) {
    hero.classList.add('is-ready');
    return;
  }
  if (!$('.fh-loader')) {
    requestAnimationFrame(() => setTimeout(() => hero.classList.add('is-ready'), 120));
  }

  /* Parallax is pointer-only; on touch there is nothing to track. */
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  let px = 0;
  let py = 0;
  let queued = false;

  const write = () => {
    queued = false;
    hero.style.setProperty('--px', px.toFixed(3));
    hero.style.setProperty('--py', py.toFixed(3));
  };

  hero.addEventListener('mousemove', (e) => {
    const rect = hero.getBoundingClientRect();
    /* normalise to -0.5 … 0.5 around the centre */
    px = (e.clientX - rect.left) / rect.width - 0.5;
    py = (e.clientY - rect.top) / rect.height - 0.5;

    if (!queued) {
      queued = true;
      requestAnimationFrame(write);
    }
  }, { passive: true });

  hero.addEventListener('mouseleave', () => {
    px = 0;
    py = 0;
    write();
  });
}

/* ───────────────────────────────────────────────────────
   D. Floating leaves

   Nine leaves, pure CSS keyframes once placed. No JS runs per
   frame — the compositor owns them.
   ─────────────────────────────────────────────────────── */
function initLeaves() {
  const hero = $('.hero');
  if (!hero || prefersReducedMotion()) return;
  if (!matchMedia('(min-width: 640px)').matches) return;   // too busy on a phone

  const layer = document.createElement('div');
  layer.className = 'fh-leaves';
  layer.setAttribute('aria-hidden', 'true');

  const LEAF = `<svg viewBox="0 0 24 24"><path d="M12 21c0-5 3-8 8-9-1 6-4 9-8 9Zm0 0c0-5-3-8-8-9 1 6 4 9 8 9Z"/></svg>`;

  for (let i = 0; i < 9; i += 1) {
    const leaf = document.createElement('span');
    leaf.className = 'fh-leaf';
    leaf.innerHTML = LEAF;

    const size = 14 + Math.random() * 16;
    leaf.style.left = `${Math.random() * 100}%`;
    leaf.style.width = `${size}px`;
    leaf.style.height = `${size}px`;
    leaf.style.opacity = `${0.25 + Math.random() * 0.4}`;
    leaf.style.setProperty('--drift', `${-70 + Math.random() * 140}px`);
    leaf.style.animationDuration = `${14 + Math.random() * 14}s`;
    leaf.style.animationDelay = `${-Math.random() * 20}s`;   // negative: mid-flight on arrival

    layer.append(leaf);
  }

  hero.append(layer);
}

/* ───────────────────────────────────────────────────────
   E. Buttons — ripple + magnetic pull
   ─────────────────────────────────────────────────────── */
function initButtons() {
  const buttons = $$('.btn');
  if (!buttons.length) return;

  /* Ripple: one span per click, removed when its animation ends. */
  buttons.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      if (prefersReducedMotion()) return;

      const rect = btn.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height);
      const ripple = document.createElement('span');

      ripple.className = 'btn__ripple';
      ripple.style.width = `${size}px`;
      ripple.style.height = `${size}px`;
      ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
      ripple.style.top = `${e.clientY - rect.top - size / 2}px`;

      btn.append(ripple);
      ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
    });
  });

  /* Magnetic: the button leans toward the cursor. Pointer-only, and
     capped at 6px — past that it stops feeling premium and starts
     feeling broken, because the click target drifts from the label. */
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  if (prefersReducedMotion()) return;

  const PULL = 6;

  buttons.forEach((btn) => {
    let queued = false;
    let dx = 0;
    let dy = 0;

    const write = () => {
      queued = false;
      btn.style.transform = `translate3d(${dx}px, ${dy - 2}px, 0)`;
    };

    btn.addEventListener('mousemove', (e) => {
      const rect = btn.getBoundingClientRect();
      dx = ((e.clientX - rect.left) / rect.width - 0.5) * PULL * 2;
      dy = ((e.clientY - rect.top) / rect.height - 0.5) * PULL * 2;

      if (!queued) {
        queued = true;
        requestAnimationFrame(write);
      }
    }, { passive: true });

    /* hand control back to the CSS hover rule */
    btn.addEventListener('mouseleave', () => {
      btn.style.transform = '';
    });
  });
}

/* ───────────────────────────────────────────────────────
   F. Gallery captions

   Built from each photo's existing alt text — no new copy invented,
   and no markup edited.
   ─────────────────────────────────────────────────────── */
function initShotCaptions() {
  $$('.shot').forEach((shot) => {
    const alt = $('img', shot)?.alt?.trim();
    if (!alt || $('.shot__cap', shot)) return;

    const cap = document.createElement('span');
    cap.className = 'shot__cap';
    cap.textContent = alt;
    cap.setAttribute('aria-hidden', 'true');   // the alt already says this to screen readers
    shot.append(cap);
  });
}

/* ───────────────────────────────────────────────────────
   G. Scroll progress bar
   ─────────────────────────────────────────────────────── */
function initProgress() {
  const bar = document.createElement('div');
  bar.className = 'fh-progress';
  bar.setAttribute('aria-hidden', 'true');
  document.body.append(bar);

  const update = onFrame(() => {
    const max = document.documentElement.scrollHeight - innerHeight;
    const ratio = max > 0 ? Math.min(window.scrollY / max, 1) : 0;
    bar.style.transform = `scaleX(${ratio})`;
  });

  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', debounce(update, 200), { passive: true });
  update();
}

/* ───────────────────────────────────────────────────────
   H. Back to top
   ─────────────────────────────────────────────────────── */
function initBackToTop() {
  const btn = document.createElement('button');
  btn.className = 'fh-top';
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Back to top');
  btn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg>`;
  document.body.append(btn);

  const update = onFrame(() => {
    btn.classList.toggle('is-on', window.scrollY > 500);
  });

  addEventListener('scroll', update, { passive: true });

  btn.addEventListener('click', () => {
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  });

  update();
}

/* ───────────────────────────────────────────────────────
   I. Custom cursor

   The dot tracks the pointer with zero lag — a cursor that trails
   behind the real one feels broken, not luxurious. Only the ring
   eases, and only that.
   ─────────────────────────────────────────────────────── */
function initCursor() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  if (prefersReducedMotion()) return;

  const dot = document.createElement('div');
  const ring = document.createElement('div');
  dot.className = 'fh-cursor';
  ring.className = 'fh-ring';
  dot.setAttribute('aria-hidden', 'true');
  ring.setAttribute('aria-hidden', 'true');
  document.body.append(dot, ring);
  document.documentElement.classList.add('has-cursor');

  let mx = 0;
  let my = 0;   // true pointer
  let rx = 0;
  let ry = 0;   // eased ring
  let seen = false;

  addEventListener('mousemove', (e) => {
    mx = e.clientX;
    my = e.clientY;

    if (!seen) {
      seen = true;
      rx = mx;
      ry = my;
      dot.classList.add('is-on');
      ring.classList.add('is-on');
    }
  }, { passive: true });

  /* one rAF loop drives both — no per-event layout work */
  const loop = () => {
    dot.style.transform = `translate3d(${mx}px, ${my}px, 0)`;

    rx += (mx - rx) * 0.16;
    ry += (my - ry) * 0.16;
    ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;

    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  /* delegated, so it also covers the buttons injected above */
  const HOT = 'a, button, .shot, input, select, textarea, .tab, .dot';

  addEventListener('mouseover', (e) => {
    if (e.target.closest(HOT)) {
      ring.classList.add('is-hot');
      dot.classList.add('is-hot');
    }
  }, { passive: true });

  addEventListener('mouseout', (e) => {
    if (e.target.closest(HOT)) {
      ring.classList.remove('is-hot');
      dot.classList.remove('is-hot');
    }
  }, { passive: true });

  /* the pointer left the window entirely */
  document.addEventListener('mouseleave', () => {
    dot.classList.remove('is-on');
    ring.classList.remove('is-on');
  });
  document.addEventListener('mouseenter', () => {
    dot.classList.add('is-on');
    ring.classList.add('is-on');
  });
}

/* ───────────────────────────────────────────────────────
   Boot

   Each module is isolated: if one throws, the others still run.
   ─────────────────────────────────────────────────────── */
function init() {
  const modules = [
    ['header', initHeader],
    ['mobile nav', initMobileNav],
    ['hero slider', initHeroSlider],
    ['active nav', initActiveNav],
    ['scroll reveal', initReveal],
    ['menu filter', initMenuFilter],
    ['lightbox', initLightbox],
    ['accordion', initAccordion],
    ['booking form', initBooking],
    ['footer year', initYear],

    /* animation layer */
    ['loader', initLoader],
    ['hero motion', initHeroMotion],
    ['floating leaves', initLeaves],
    ['buttons', initButtons],
    ['gallery captions', initShotCaptions],
    ['scroll progress', initProgress],
    ['back to top', initBackToTop],
    ['custom cursor', initCursor],
  ];

  modules.forEach(([name, fn]) => {
    try {
      fn();
    } catch (err) {
      console.error(`[Forest House Cafe] "${name}" failed to start:`, err);
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
