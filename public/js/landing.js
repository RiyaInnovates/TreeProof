(function initLanding() {
  const STORAGE_KEY = 'tp_sapling_intro_seen';
  const statusEl = document.getElementById('landing-metrics-status');
  const introEl = document.getElementById('sapling-intro');
  const skipBtn = document.getElementById('btn-skip-intro');

  let dismissed = false;
  let autoCloseTimer = null;

  function removeIntroOverlay() {
    if (!introEl) return;
    introEl.classList.add('is-closing');
    setTimeout(() => {
      if (introEl && introEl.parentNode) {
        introEl.remove();
      }
    }, 680);
  }

  function finishIntro() {
    if (dismissed) return;
    dismissed = true;
    if (autoCloseTimer) {
      clearTimeout(autoCloseTimer);
      autoCloseTimer = null;
    }
    try {
      sessionStorage.setItem(STORAGE_KEY, '1');
    } catch (_) {
      // Ignore storage restrictions
    }
    removeIntroOverlay();
  }

  function setupIntro() {
    if (!introEl) return;

    let alreadySeen = false;
    try {
      alreadySeen = sessionStorage.getItem(STORAGE_KEY) === '1';
    } catch (_) {
      alreadySeen = false;
    }

    const prefersReducedMotion =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (alreadySeen) {
      introEl.remove();
      return;
    }

    if (skipBtn) {
      skipBtn.addEventListener('click', finishIntro);
    }

    const totalDurationMs = prefersReducedMotion ? 800 : 2400;
    autoCloseTimer = setTimeout(finishIntro, totalDurationMs);
  }

  function initFallingLeaves() {
    const container = document.getElementById('falling-leaves-bg');
    if (!container) return;

    const prefersReducedMotion =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const leafShapes = [
      '<svg viewBox="0 0 32 32"><path d="M16 3 C25 8 27 19 16 29 C5 19 7 8 16 3 Z" fill="currentColor"/><path d="M16 5 L16 28" stroke="rgba(255,255,255,0.35)" stroke-width="1.3" fill="none"/></svg>',
      '<svg viewBox="0 0 32 32"><path d="M16 2 C22 10 28 15 24 22 C21 27 17 27 16 25 C15 27 11 27 8 22 C4 15 10 10 16 2 Z" fill="currentColor"/><path d="M16 6 L16 29" stroke="rgba(255,255,255,0.32)" stroke-width="1.3" fill="none"/></svg>',
      '<svg viewBox="0 0 32 32"><ellipse cx="16" cy="16" rx="10" ry="13" fill="currentColor"/><path d="M16 4 L16 28" stroke="rgba(255,255,255,0.3)" stroke-width="1.3" fill="none"/></svg>',
      '<svg viewBox="0 0 32 32"><path d="M16 27 C15 17 9 10 3 11 C5 18 10 22 16 27 Z" fill="currentColor"/><path d="M16 24 C18 14 23 8 29 9 C27 16 22 20 16 24 Z" fill="currentColor" opacity="0.88"/></svg>'
    ];

    const leafColors = [
      '#27ae60',
      '#1e8449',
      '#52b788',
      '#74c69d',
      '#8ab149',
      '#b58938'
    ];

    const leafCount = 16;
    const fragment = document.createDocumentFragment();

    for (let i = 0; i < leafCount; i++) {
      const leaf = document.createElement('div');
      leaf.className = 'falling-leaf';

      const xPos = ((i * 6.3 + (i % 3) * 4) % 96) + 2;
      const size = 16 + ((i * 7) % 13);
      const fallDuration = 9.5 + ((i * 1.7) % 6.5);
      const fallDelay = -((i * 1.35) % 10);
      const swayDuration = 2.8 + ((i * 0.6) % 2.2);
      const swayDelay = -((i * 0.7) % 3);
      const opacity = (0.48 + ((i % 4) * 0.1)).toFixed(2);
      const color = leafColors[i % leafColors.length];
      const shape = leafShapes[i % leafShapes.length];

      leaf.style.setProperty('--leaf-x', `${xPos}%`);
      leaf.style.setProperty('--leaf-size', `${size}px`);
      leaf.style.setProperty('--fall-duration', `${fallDuration.toFixed(1)}s`);
      leaf.style.setProperty('--fall-delay', `${fallDelay.toFixed(2)}s`);
      leaf.style.setProperty('--sway-duration', `${swayDuration.toFixed(1)}s`);
      leaf.style.setProperty('--sway-delay', `${swayDelay.toFixed(2)}s`);
      leaf.style.setProperty('--leaf-opacity', opacity);
      leaf.style.color = color;
      leaf.innerHTML = shape;

      fragment.appendChild(leaf);
    }

    container.appendChild(fragment);
  }

  async function loadSnapshot() {
    try {
      const data = await TreeProofAPI.getDashboard();
      const { kpis } = data;

      document.getElementById('snap-total').textContent = kpis.totalTrees;
      document.getElementById('snap-alive').textContent = kpis.aliveCount;
      document.getElementById('snap-overdue').textContent = kpis.overdueCount;
      document.getElementById('snap-survival').textContent = `${kpis.survivalRate}%`;
    } catch (err) {
      if (statusEl) {
        statusEl.innerHTML = `<div class="alert alert-error">Could not load live summary: ${TreeProofAPI.escapeHtml(err.message)}</div>`;
      }
    }
  }

  setupIntro();
  initFallingLeaves();
  loadSnapshot();
})();