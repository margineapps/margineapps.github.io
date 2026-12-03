// margineapps.com - the only script on the site, and it's optional: with it
// off, every section simply shows and download buttons just download.
// No tracking, no cookies, nothing sent.
(function () {
  const root = document.documentElement;
  root.classList.add('js');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Not on Windows (a phone, a Mac): say so under the download buttons
  const ua = navigator.userAgent;
  if (!/Windows/i.test(ua) || /Windows Phone/i.test(ua)) root.classList.add('not-windows');

  // Frosted header once the page has scrolled
  const onScroll = () => root.classList.toggle('scrolled', window.scrollY > 8);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  // ---------------------------------------------------------------- download

  // The download goes ahead as normal; the app's install steps open on top,
  // so the next move (open the file, get past Windows' warning) is obvious.
  document.addEventListener('click', (e) => {
    const link = e.target.closest('[data-download]');
    if (!link) return;
    const dialog = document.getElementById(`install-${link.dataset.download}`);
    if (!dialog || typeof dialog.showModal !== 'function') return;
    setTimeout(() => { if (!dialog.open) dialog.showModal(); }, 60);
  });

  // Copy the email address (the contact spot in the footer)
  document.addEventListener('click', async (e) => {
    const button = e.target.closest('[data-copy]');
    if (!button) return;
    let done = false;
    try { await navigator.clipboard.writeText(button.dataset.copy); done = true; } catch { /* no clipboard: the address is selectable */ }
    button.textContent = done ? 'Copied' : 'Select it';
    clearTimeout(button._reset);
    button._reset = setTimeout(() => { button.textContent = 'Copy'; }, 2000);
  });

  // A click on the dimmed page around an install window closes it
  for (const dialog of document.querySelectorAll('dialog.install')) {
    dialog.addEventListener('click', (e) => {
      if (e.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!inside) dialog.close();
    });
  }

  // Arriving from a Download button on an app card (apps/<id>#get):
  // start the download here, on the app's own page, as if its big button had
  // been clicked, so the install steps open on top. The #get comes off the
  // address first, so reloading or sharing the page doesn't download again.
  if (location.hash === '#get') {
    history.replaceState(null, '', location.pathname + location.search);
    const start = document.querySelector('#download [data-download]');
    if (start) start.click();
  }

  // On an app's page, a Download button joins the header once the big one
  // has scrolled out of view, so downloading is always one click away.
  const mainDownload = document.getElementById('download');
  if (mainDownload && 'IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => {
      root.classList.toggle('show-cta', !e.isIntersecting && e.boundingClientRect.top < 0);
    }).observe(mainDownload);
  }

  // ---------------------------------------------------------------- video

  // An app's promo video: until it first plays, only its poster and the big
  // play button show (the video's own control bar would cover the poster's
  // words on a phone); once it plays, the button steps aside for the controls
  document.querySelectorAll('.video-frame').forEach((frame) => {
    const video = frame.querySelector('video');
    const play = frame.querySelector('[data-play]');
    if (!video || !play) return;
    video.controls = false;
    play.addEventListener('click', () => { video.play(); });
    video.addEventListener('play', () => { frame.classList.add('played'); video.controls = true; });
  });

  // ---------------------------------------------------------------- players

  // Things that play in turn: the pictures at the top of the home page (when
  // there's more than one) and each app's tour. Each step shows for its own
  // data-ms; the step buttons (dots, or bars that fill with the step's time)
  // pick one; the pause button stops it for good. It keeps playing while the
  // pointer is on it. It waits, keeping its place, while a keyboard user is
  // in its controls, and while it's off screen or the tab is hidden; and it
  // never starts for people who ask their PC for less motion.
  function player(root) {
    const slides = [...root.querySelectorAll('[data-slide]')];
    if (slides.length < 2) return;
    const steps = [...root.querySelectorAll('[data-step]')];
    // The home pictures' taskbar icons change with each picture; a tour's
    // single taskbar stays as it is
    const sets = [...root.querySelectorAll('.tb-set')].filter((_, i, all) => all.length === slides.length);
    const caption = root.querySelector('[data-caption]');
    const pause = root.querySelector('[data-pause]');
    const what = root.dataset.what || 'the pictures';
    const ms = (i) => Number(slides[i].dataset.ms) || 6000;

    let current = 0;
    let left = ms(0);            // time this step still has to run
    let timer = null;
    let started = 0;
    let stopped = calm;          // the visitor's choice (pause button, less motion)
    let keyboard = false;        // keyboard focus inside
    let visible = true;          // on screen

    // Taking a class off and putting it back in one go doesn't restart a CSS
    // animation; reading the layout in between does.
    const restart = (el) => { el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); };

    const show = (next) => {
      // The step that's ending becomes .leaving: it keeps its pieces as they
      // finished while it fades away (styles.css), instead of them snapping
      // back mid-fade
      const prev = current;
      slides.forEach((el, i) => {
        el.classList.toggle('leaving', i === prev && i !== next);
        if (i !== next) el.classList.remove('on');
        el.setAttribute('aria-hidden', i === next ? 'false' : 'true');
      });
      restart(slides[next]);     // replays its entrance, even when it's the same step
      sets.forEach((el, i) => el.classList.toggle('on', i === next));
      steps.forEach((el, i) => {
        el.classList.toggle('done', i < next);
        el.classList.remove('on');
        if (i === next) el.setAttribute('aria-current', 'true'); else el.removeAttribute('aria-current');
      });
      if (steps[next]) restart(steps[next]);   // its bar fills from empty
      if (caption && slides[next].dataset.say) {
        caption.textContent = slides[next].dataset.say;
        if (!calm && caption.animate) caption.animate([{ opacity: 0, translate: '0 4px' }, { opacity: 1, translate: '0 0' }], { duration: 380, easing: 'ease-out' });
      }
      current = next;
      left = ms(next);
    };

    // Runs or waits, keeping the time a step has left when it waits, so the
    // bar picks up where it stopped
    const update = () => {
      const go = !(stopped || keyboard || !visible || document.hidden);
      root.classList.toggle('held', !go);
      root.classList.toggle('paused', stopped);
      if (pause) pause.setAttribute('aria-label', `${stopped ? 'Play' : 'Pause'} ${what}`);
      if (go && !timer) {
        started = performance.now();
        timer = setTimeout(() => { timer = null; show((current + 1) % slides.length); update(); }, left);
      } else if (!go && timer) {
        clearTimeout(timer);
        timer = null;
        left = Math.max(0, left - (performance.now() - started));
      }
    };

    const pick = (i) => { clearTimeout(timer); timer = null; show(i); update(); };

    steps.forEach((el, i) => el.addEventListener('click', () => pick(i)));
    if (pause) pause.addEventListener('click', () => { stopped = !stopped; update(); });
    root.addEventListener('focusin', (e) => { keyboard = e.target.matches(':focus-visible'); update(); });
    root.addEventListener('focusout', () => { keyboard = false; update(); });
    document.addEventListener('visibilitychange', update);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => { visible = e.isIntersecting; update(); }, { threshold: 0.3 }).observe(root);
    }

    if (steps[0]) restart(steps[0]);   // the first bar's fill starts with the clock
    update();
  }

  document.querySelectorAll('[data-player]').forEach(player);

  // ---------------------------------------------------------------- reveal

  // Sections fade up as they come into view
  const items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window) || calm) {
    items.forEach((el) => el.classList.add('in'));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) {
        e.target.classList.add('in');
        io.unobserve(e.target);
      }
    }
  // Starts just before the section reaches the screen, so it's already rising
  // in as it appears: never a blank band that looks like the end of the page
  }, { rootMargin: '0px 0px 12% 0px', threshold: 0 });
  items.forEach((el) => io.observe(el));
})();
