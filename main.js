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

function setUpReadingProgress(hero) {
  const root = document.documentElement;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const scrollDepth = hero?.classList.contains('scene-desk') ? .45 : 1;
  let frame = 0;
  let targetX = 0;
  let targetY = 0;
  let x = 0;
  let y = 0;

  function ease(value, target) {
    return Math.abs(value - target) < .005 ? target : value + (target - value) * .19;
  }

  function paint() {
    frame = 0;
    if (motion.matches) {
      root.style.removeProperty('--reading-progress');
      for (const property of ['--far-shift', '--near-shift', '--far-x', '--far-y', '--near-x', '--near-y']) {
        hero?.style.removeProperty(property);
      }
      x = y = targetX = targetY = 0;
      return;
    }

    const scrollTop = Math.max(0, window.scrollY);
    const distance = root.scrollHeight - window.innerHeight;
    const progress = distance > 0 ? Math.min(1, scrollTop / distance) : 0;
    root.style.setProperty('--reading-progress', progress.toFixed(4));

    if (hero) {
      const offset = Math.min(0, hero.getBoundingClientRect().top);
      const travel = Math.min(46, -offset * .16) * scrollDepth;
      hero.style.setProperty('--far-shift', travel.toFixed(1) + 'px');
      hero.style.setProperty('--near-shift', (-travel * .54).toFixed(1) + 'px');
      x = ease(x, targetX);
      y = ease(y, targetY);
      hero.style.setProperty('--far-x', (-3 * x).toFixed(2) + 'px');
      hero.style.setProperty('--far-y', (-2 * y).toFixed(2) + 'px');
      hero.style.setProperty('--near-x', (14 * x).toFixed(2) + 'px');
      hero.style.setProperty('--near-y', (9 * y).toFixed(2) + 'px');
      if (x !== targetX || y !== targetY) schedulePaint();
    }
  }

  function schedulePaint() {
    if (!frame) frame = window.requestAnimationFrame(paint);
  }

  function center() {
    targetX = targetY = 0;
    schedulePaint();
  }

  hero?.addEventListener('pointermove', (event) => {
    if (motion.matches || !finePointer.matches || event.pointerType === 'touch') return;
    const bounds = hero.getBoundingClientRect();
    targetX = Math.max(-1, Math.min(1, 2 * (event.clientX - bounds.left) / bounds.width - 1));
    targetY = Math.max(-1, Math.min(1, 2 * (event.clientY - bounds.top) / bounds.height - 1));
    schedulePaint();
  }, { passive: true });
  hero?.addEventListener('pointerleave', center);
  hero?.addEventListener('pointercancel', center);
  finePointer.addEventListener('change', center);
  window.addEventListener('scroll', schedulePaint, { passive: true });
  window.addEventListener('resize', schedulePaint);
  window.addEventListener('load', schedulePaint, { once: true });
  motion.addEventListener('change', schedulePaint);
  schedulePaint();
}

function setUpLens(scene) {
  const optics = scene.querySelector('[data-optics]');
  const control = scene.querySelector('.lens-control');
  const positions = [[.58, .47], [.73, .34], [.40, .61]];
  let positionIndex = 0;
  let x = positions[0][0];
  let y = positions[0][1];
  let targetX = x;
  let targetY = y;
  let frame = 0;
  let visible = true;
  let dragPointer = null;
  let interacted = false;

  function draw() {
    optics.style.setProperty('--x', (x * 100).toFixed(2) + '%');
    optics.style.setProperty('--y', (y * 100).toFixed(2) + '%');
  }

  function animate() {
    frame = 0;
    if (!visible) return;

    const dx = targetX - x;
    const dy = targetY - y;
    if (Math.abs(dx) + Math.abs(dy) < .0015) {
      x = targetX;
      y = targetY;
    } else {
      const ease = interacted ? .19 : .055;
      x += dx * ease;
      y += dy * ease;
      frame = window.requestAnimationFrame(animate);
    }
    draw();
  }

  function moveTo(nextX, nextY) {
    targetX = Math.min(.93, Math.max(.07, nextX));
    targetY = Math.min(.93, Math.max(.07, nextY));

    if (motion.matches) {
      window.cancelAnimationFrame(frame);
      frame = 0;
      x = targetX;
      y = targetY;
      draw();
    } else if (visible && !frame) {
      frame = window.requestAnimationFrame(animate);
    }
  }

  function followPointer(event) {
    interacted = true;
    const bounds = optics.getBoundingClientRect();
    moveTo((event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height);
  }

  optics.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary) return;
    if (event.pointerType !== 'mouse') {
      dragPointer = event.pointerId;
      optics.setPointerCapture(event.pointerId);
    }
    followPointer(event);
  });
  optics.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse' || event.pointerId === dragPointer) followPointer(event);
  });
  for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    optics.addEventListener(eventName, (event) => {
      if (event.pointerId === dragPointer) dragPointer = null;
    });
  }

  control.hidden = false;
  control.addEventListener('click', () => {
    interacted = true;
    positionIndex = (positionIndex + 1) % positions.length;
    moveTo(...positions[positionIndex]);
  });

  const directions = { ArrowLeft: [-.07, 0], ArrowRight: [.07, 0], ArrowUp: [0, -.07], ArrowDown: [0, .07] };
  control.addEventListener('keydown', (event) => {
    if (!Object.hasOwn(directions, event.key)) return;
    event.preventDefault();
    interacted = true;
    const [dx, dy] = directions[event.key];
    moveTo(targetX + dx, targetY + dy);
  });

  window.setTimeout(() => {
    if (!interacted && visible && !motion.matches) moveTo(.64, .42);
  }, 850);

  motion.addEventListener('change', () => moveTo(targetX, targetY));

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      } else {
        moveTo(targetX, targetY);
      }
    });
    observer.observe(optics);
  }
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

const scene = document.querySelector('[data-scene]');
const method = document.querySelector('[data-method]');
const copy = document.querySelector('[data-copy]');

setUpReadingProgress(document.querySelector('[data-landscape]'));
if (scene) setUpLens(scene);
if (method) setUpMethod(method);
if (copy) setUpCopy(copy);
