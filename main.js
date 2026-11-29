'use strict';

// File viewers display a directory listing, so open the page file directly offline.
if (location.protocol === 'file:') {
  for (const link of document.querySelectorAll('a[href]')) {
    const href = link.getAttribute('href');
    if (href.startsWith('#')) continue;
    const target = new URL(href, document.baseURI);
    if (target.protocol === 'file:' && target.pathname.endsWith('/')) {
      target.pathname += 'index.html';
      link.href = target.href;
    }
  }
} else if (location.pathname.endsWith('/index.html')) {
  const canonical = new URL(location.href);
  canonical.pathname = canonical.pathname.slice(0, -'index.html'.length);
  history.replaceState(history.state, '', canonical.href);
}

const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

function setUpReadingProgress() {
  // Browsers with scroll timelines draw the small header line without a scroll handler.
  if (CSS.supports('animation-timeline: scroll()')) return;
  const bar = document.querySelector('.reading-progress');
  let frame = 0;

  function update() {
    frame = 0;
    const distance = document.documentElement.scrollHeight - window.innerHeight;
    const amount = distance > 0 ? Math.min(1, Math.max(0, window.scrollY / distance)) : 0;
    bar.style.transform = 'scaleX(' + amount.toFixed(4) + ')';
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  function sync() {
    if (document.hidden || document.documentElement.hasAttribute('data-still')) {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame);
      frame = 0;
    } else {
      window.addEventListener('scroll', schedule, { passive: true });
      window.addEventListener('resize', schedule);
      schedule();
    }
  }

  window.addEventListener('pageshow', sync);
  document.addEventListener('visibilitychange', sync);
  document.addEventListener('scenerychange', sync);
  sync();
}

function setUpScenery(hero) {
  const root = document.documentElement;
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const back = hero.querySelector('.scene-backdrop');
  const front = hero.querySelector('.scene-subject, .fern-img');
  const toggle = hero.querySelector('[data-motion-control]');
  const optics = hero.querySelector('[data-optics]');
  const lens = optics?.querySelector('.lens-ring');
  const lensButton = hero.querySelector('.lens-control');
  const fernWidth = optics ? Number(front.getAttribute('width')) : 0;
  const fernHeight = optics ? Number(front.getAttribute('height')) : 0;
  const magnification = 1.25;
  const desk = hero.classList.contains('scene-desk');
  const stops = [[.58, .47], [.73, .34], [.40, .61]];
  let stop = 0;
  let [focusX, focusY] = stops[0];
  let pointer = null;
  let drag = null;
  let size = null;
  let frame = 0;
  let visible = true;
  let running = false;
  let paused = false;
  function restorePreference() {
    try { paused = localStorage.getItem('nelam-scenery') === 'still'; } catch {}
  }
  restorePreference();

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function translate(element, x, y) {
    const value = 'translate(' + Math.round(x) + 'px, ' + Math.round(y) + 'px)';
    if (element.style.transform !== value) element.style.transform = value;
  }

  function paint() {
    frame = 0;
    if (document.hidden || !visible) return;
    // Read geometry once per layout change. Scroll and pointer events only queue this frame.
    if (!size) {
      const box = hero.getBoundingClientRect();
      const plate = optics?.getBoundingClientRect();
      size = { left: box.left, top: box.top + window.scrollY, width: box.width, height: box.height };
      if (plate) {
        size.plate = { left: plate.left, top: plate.top + window.scrollY, width: plate.width, height: plate.height };
        size.radius = lens.offsetWidth / 2;
        const scale = .92 * Math.min(plate.width / fernWidth, plate.height / fernHeight);
        size.lensWidth = fernWidth * scale * magnification;
        size.lensHeight = fernHeight * scale * magnification;
        lens.style.backgroundSize = size.lensWidth + 'px ' + size.lensHeight + 'px';
        optics.classList.add('lens-ready');
      }
    }
    const y = window.scrollY;
    const travel = running ? clamp((y - size.top) * .10, 0, desk ? 11 : 25) : 0;
    const px = running && pointer && fine.matches && !pointer.touch
      ? clamp((pointer.x - size.left) / size.width * 2 - 1, -1, 1) : 0;
    const py = running && pointer && fine.matches && !pointer.touch
      ? clamp((pointer.y + y - size.top) / size.height * 2 - 1, -1, 1) : 0;
    const frontX = Math.round(px * 9);
    const frontY = Math.round(py * 5 - travel * .48);
    translate(back, 0, travel);
    translate(front, frontX, frontY);

    if (lens) {
      const plate = size.plate;
      if (pointer?.lens) {
        focusX = clamp((pointer.x - plate.left) / plate.width, .07, .93);
        focusY = clamp((pointer.y + y - plate.top) / plate.height, .07, .93);
      }
      const cx = focusX * plate.width;
      const cy = focusY * plate.height;
      translate(lens, cx - size.radius, cy - size.radius);
      // Sample the point directly beneath the center of the lens.
      const bx = size.radius - size.lensWidth / 2 - (cx - plate.width / 2 - frontX) * magnification;
      const by = size.radius - size.lensHeight / 2 - (cy - plate.height / 2 - frontY) * magnification;
      const position = Math.round(bx) + 'px ' + Math.round(by) + 'px';
      if (lens.style.backgroundPosition !== position) lens.style.backgroundPosition = position;
    }
  }

  function schedule() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(paint);
  }

  function resize() {
    size = null;
    schedule();
  }

  function onPointer(event) {
    const touch = event.pointerType === 'touch';
    if (touch ? event.pointerId !== drag : !fine.matches) return;
    pointer = { x: event.clientX, y: event.clientY, touch, lens: optics?.contains(event.target) };
    schedule();
  }

  function clearPointer() {
    pointer = null;
    drag = null;
    schedule();
  }

  function sync() {
    const still = paused || motion.matches;
    root.toggleAttribute('data-still', still);
    toggle.hidden = motion.matches;
    toggle.textContent = paused ? 'Enable scenery motion' : 'Pause scenery motion';
    const active = visible && !document.hidden && !still;
    if (running !== active) {
      running = active;
      if (active) {
        window.addEventListener('scroll', schedule, { passive: true });
        hero.addEventListener('pointermove', onPointer, { passive: true });
        hero.addEventListener('pointerleave', clearPointer);
      } else {
        window.removeEventListener('scroll', schedule);
        hero.removeEventListener('pointermove', onPointer);
        hero.removeEventListener('pointerleave', clearPointer);
        pointer = null;
        drag = null;
        cancelAnimationFrame(frame);
        frame = 0;
      }
    }
    schedule();
  }

  function preferenceChanged() {
    sync();
    document.dispatchEvent(new Event('scenerychange'));
  }

  toggle.addEventListener('click', () => {
    paused = !paused;
    try { localStorage.setItem('nelam-scenery', paused ? 'still' : 'live'); } catch {}
    preferenceChanged();
  });
  motion.addEventListener('change', preferenceChanged);
  fine.addEventListener('change', clearPointer);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pageshow', () => {
    restorePreference();
    size = null;
    preferenceChanged();
  });
  window.addEventListener('storage', (event) => {
    if (event.key === null || event.key === 'nelam-scenery') {
      restorePreference();
      preferenceChanged();
    }
  });
  window.addEventListener('resize', resize);
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(resize);
    ro.observe(hero);
    ro.observe(document.querySelector('.site-header'));
    if (optics) ro.observe(optics);
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }).observe(hero);
  }

  if (optics) {
    optics.addEventListener('pointerdown', (event) => {
      if (!running || !event.isPrimary) return;
      if (event.pointerType === 'touch') {
        drag = event.pointerId;
        optics.setPointerCapture(drag);
      }
      onPointer(event);
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      optics.addEventListener(name, (event) => {
        if (event.pointerId === drag) clearPointer();
      });
    }
    lensButton.hidden = false;
    lensButton.addEventListener('click', () => {
      pointer = null;
      stop = (stop + 1) % stops.length;
      [focusX, focusY] = stops[stop];
      schedule();
    });
    const steps = { ArrowLeft: [-.07, 0], ArrowRight: [.07, 0], ArrowUp: [0, -.07], ArrowDown: [0, .07] };
    lensButton.addEventListener('keydown', (event) => {
      if (!Object.hasOwn(steps, event.key)) return;
      event.preventDefault();
      pointer = null;
      const [dx, dy] = steps[event.key];
      focusX = clamp(focusX + dx, .07, .93);
      focusY = clamp(focusY + dy, .07, .93);
      schedule();
    });
  }
  sync();
}

function setUpMethod(method) {
  const tube = method.querySelector('.tube-stage');
  const steps = [...method.querySelectorAll('[data-step]')];

  for (const [index, step] of steps.entries()) {
    step.open = index === 0;
    step.addEventListener('toggle', () => {
      if (step.open) {
        for (const other of steps) {
          if (other !== step && other.open) other.open = false;
        }
      }
      const active = steps.find((item) => item.open);
      tube.dataset.state = active?.dataset.step ?? '1';
    });
  }
}

function setUpCopy(button) {
  if (!navigator.clipboard?.writeText) return;

  const address = document.querySelector('[data-address]');
  const status = document.querySelector('.copy-status');
  button.hidden = false;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(address.textContent.trim());
      status.textContent = 'Example address copied.';
    } catch {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(address);
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = 'Example address selected. Use your device’s copy command.';
    }
  });
}

const hero = document.querySelector('[data-landscape]');
const method = document.querySelector('[data-method]');
const copy = document.querySelector('[data-copy]');

if (hero) setUpScenery(hero);
setUpReadingProgress();
if (method) setUpMethod(method);
if (copy) setUpCopy(copy);
