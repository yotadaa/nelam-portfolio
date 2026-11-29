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
  const glow = hero.querySelector('[data-light-glow]');
  const toggle = hero.querySelector('[data-motion-control]');
  const optics = hero.querySelector('[data-optics]');
  const lens = optics?.querySelector('.lens-ring');
  const lensButton = hero.querySelector('.lens-control');
  const fernWidth = optics ? Number(front.getAttribute('width')) : 0;
  const fernHeight = optics ? Number(front.getAttribute('height')) : 0;
  const magnification = 1.25;
  const desk = hero.classList.contains('scene-desk');
  const foliage = Boolean(front && (front.classList.contains('scene-canopy') || front.classList.contains('scene-botanical')));
  const stops = [[.58, .47], [.73, .34], [.40, .61]];
  let stop = 0;
  let [targetFocusX, targetFocusY] = stops[0];
  let pointer = null;
  let drag = null;
  let size = null;
  let frame = 0;
  let lastTime = 0;
  let visible = true;
  let running = false;
  let paused = false;

  const cur = {
    bx: 0, by: 0,
    fx: 0, fy: 0, fr: 0, fs: 1,
    gx: 0, gy: 0,
    lx: targetFocusX, ly: targetFocusY
  };

  function restorePreference() {
    try { paused = localStorage.getItem('nelam-scenery') === 'still'; } catch {}
  }
  restorePreference();

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const damp = (value, target, speed, dt) => value + (target - value) * (1 - Math.exp(-speed * dt));

  function setTransform(element, value) {
    if (element && element.style.transform !== value) element.style.transform = value;
  }

  function measure() {
    const box = hero.getBoundingClientRect();
    const plate = optics?.getBoundingClientRect();
    size = { left: box.left, top: box.top + window.scrollY, width: box.width, height: box.height };
    if (plate) {
      size.plate = { left: plate.left, top: plate.top + window.scrollY, width: plate.width, height: plate.height };
      size.radius = lens.offsetWidth / 2;
      const scale = .92 * Math.min(plate.width / fernWidth, plate.height / fernHeight);
      size.lensWidth = fernWidth * scale * magnification;
      size.lensHeight = fernHeight * scale * magnification;
      lens.style.backgroundSize = size.lensWidth.toFixed(2) + 'px ' + size.lensHeight.toFixed(2) + 'px';
      optics.classList.add('lens-ready');
    }
  }

  function paint(now) {
    frame = 0;
    if (document.hidden || !visible) return;
    if (!size) measure();

    const dt = lastTime ? Math.min((now - lastTime) / 1000, .05) : .016;
    lastTime = now;
    const t = now * .001;
    const isFine = fine.matches;
    const still = paused || motion.matches;
    const hasIdle = running && isFine && (foliage || Boolean(optics));
    const y = window.scrollY;

    // Normalized pointer coordinates (-1..1) on fine pointers only; touch stays calm.
    const hasPointer = running && pointer && isFine && !pointer.touch;
    const px = hasPointer ? clamp((pointer.x - size.left) / size.width * 2 - 1, -1, 1) : 0;
    const py = hasPointer ? clamp((pointer.y + y - size.top) / size.height * 2 - 1, -1, 1) : 0;

    // Restrained scroll parallax; minimal on grounded desk scenes.
    const maxTravel = desk ? 9 : (optics ? 20 : 22);
    const travel = running && isFine ? clamp((y - size.top) * .09, 0, maxTravel) : 0;

    // Compute per-layer targets with distinct depth factors and organic idle sway.
    let tbx = 0, tby = 0, tfx = 0, tfy = 0, tfr = 0, tfs = 1, tgx = 0, tgy = 0;

    if (running && isFine) {
      tbx = px * (desk ? -3.5 : -5);
      tby = travel + py * (desk ? -1.5 : -3);

      if (foliage) {
        const swayX = Math.sin(t * .42) * 3.8 + Math.sin(t * .93 + 1.1) * 1.4;
        const swayY = Math.cos(t * .36 + .5) * 2.6 + Math.sin(t * .78) * 1.0;
        const swayRot = Math.sin(t * .38 + .7) * 1.3 + Math.cos(t * .84) * .42;
        const swayScale = 1 + Math.sin(t * .29) * .011;
        tfx = px * 13 + swayX;
        tfy = py * 7 - travel * .42 + swayY;
        tfr = swayRot + px * 1.1;
        tfs = swayScale;
      } else if (optics) {
        // Translation-only breathing on the specimen so lens magnification stays exact.
        const driftX = Math.sin(t * .39) * 2.4 + Math.cos(t * .82) * .8;
        const driftY = Math.cos(t * .33 + .6) * 1.8;
        tfx = px * 9 + driftX;
        tfy = py * 5.5 - travel * .36 + driftY;
      } else if (desk) {
        // Desk objects stay grounded with a quiet perspective shift only.
        tfx = px * 3;
        tfy = py * 1.5 - travel * .14;
      }

      if (glow) {
        const glowIdleX = hasIdle ? Math.sin(t * .28) * 14 : 0;
        const glowIdleY = hasIdle ? Math.cos(t * .24 + .8) * 10 : 0;
        tgx = hasPointer ? clamp((px - .48) * size.width * .18, -145, 95) : glowIdleX;
        tgy = hasPointer ? clamp((py + .48) * size.height * .18, -75, 110) : glowIdleY;
      }
    }

    if (lens && pointer?.lens) {
      const plate = size.plate;
      targetFocusX = clamp((pointer.x - plate.left) / plate.width, .07, .93);
      targetFocusY = clamp((pointer.y + y - plate.top) / plate.height, .07, .93);
    }

    // Ease toward targets with layered physical inertia, or snap cleanly when still.
    if (still) {
      cur.bx = cur.by = cur.fx = cur.fy = cur.fr = cur.gx = cur.gy = 0;
      cur.fs = 1;
      cur.lx = targetFocusX;
      cur.ly = targetFocusY;
    } else {
      cur.bx = damp(cur.bx, tbx, 4.4, dt);
      cur.by = damp(cur.by, tby, 4.4, dt);
      cur.fx = damp(cur.fx, tfx, foliage ? 3.5 : 4.8, dt);
      cur.fy = damp(cur.fy, tfy, foliage ? 3.5 : 4.8, dt);
      cur.fr = damp(cur.fr, tfr, 3.2, dt);
      cur.fs = damp(cur.fs, tfs, 3.2, dt);
      cur.gx = damp(cur.gx, tgx, 2.1, dt);
      cur.gy = damp(cur.gy, tgy, 2.1, dt);
      cur.lx = damp(cur.lx, targetFocusX, 11, dt);
      cur.ly = damp(cur.ly, targetFocusY, 11, dt);
    }

    setTransform(back, 'translate3d(' + cur.bx.toFixed(2) + 'px, ' + cur.by.toFixed(2) + 'px, 0)');
    if (front) {
      const frontTransform = foliage
        ? 'translate3d(' + cur.fx.toFixed(2) + 'px, ' + cur.fy.toFixed(2) + 'px, 0) rotate(' + cur.fr.toFixed(3) + 'deg) scale(' + cur.fs.toFixed(4) + ')'
        : 'translate3d(' + cur.fx.toFixed(2) + 'px, ' + cur.fy.toFixed(2) + 'px, 0)';
      setTransform(front, frontTransform);
    }
    if (glow) {
      setTransform(glow, 'translate3d(' + cur.gx.toFixed(2) + 'px, ' + cur.gy.toFixed(2) + 'px, 0)');
    }

    if (lens) {
      const plate = size.plate;
      const cx = cur.lx * plate.width;
      const cy = cur.ly * plate.height;
      setTransform(lens, 'translate3d(' + (cx - size.radius).toFixed(2) + 'px, ' + (cy - size.radius).toFixed(2) + 'px, 0)');
      // Sample the point directly beneath the center of the lens.
      const bx = size.radius - size.lensWidth / 2 - (cx - plate.width / 2 - cur.fx) * magnification;
      const by = size.radius - size.lensHeight / 2 - (cy - plate.height / 2 - cur.fy) * magnification;
      const position = bx.toFixed(2) + 'px ' + by.toFixed(2) + 'px';
      if (lens.style.backgroundPosition !== position) lens.style.backgroundPosition = position;
    }

    // Keep animating only while idle motion is active or eased layers have not yet settled.
    const settled =
      Math.abs(cur.bx - tbx) < .03 && Math.abs(cur.by - tby) < .03 &&
      Math.abs(cur.fx - tfx) < .03 && Math.abs(cur.fy - tfy) < .03 &&
      Math.abs(cur.fr - tfr) < .01 && Math.abs(cur.fs - tfs) < .0004 &&
      Math.abs(cur.gx - tgx) < .06 && Math.abs(cur.gy - tgy) < .06 &&
      Math.abs(cur.lx - targetFocusX) < .0005 && Math.abs(cur.ly - targetFocusY) < .0005;

    if (!still && (hasIdle || !settled)) {
      frame = requestAnimationFrame(paint);
    } else {
      lastTime = 0;
    }
  }

  function schedule() {
    if (!frame && visible && !document.hidden) {
      lastTime = 0;
      frame = requestAnimationFrame(paint);
    }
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
        lastTime = 0;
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
  fine.addEventListener('change', () => {
    clearPointer();
    sync();
  });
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
      [targetFocusX, targetFocusY] = stops[stop];
      schedule();
    });
    const steps = { ArrowLeft: [-.07, 0], ArrowRight: [.07, 0], ArrowUp: [0, -.07], ArrowDown: [0, .07] };
    lensButton.addEventListener('keydown', (event) => {
      if (!Object.hasOwn(steps, event.key)) return;
      event.preventDefault();
      pointer = null;
      const [dx, dy] = steps[event.key];
      targetFocusX = clamp(targetFocusX + dx, .07, .93);
      targetFocusY = clamp(targetFocusY + dy, .07, .93);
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
      status.textContent = 'Email address copied.';
    } catch {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(address);
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = 'Email address selected. Use your device’s copy command.';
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
