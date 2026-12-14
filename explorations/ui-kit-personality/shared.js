(function () {
  const VALID_THEMES = new Set([
    'default-day',
    'default-night',
    'notebook',
    'bound',
    'night',
    'gold',
    'goldDark',
  ]);

  function applyTheme(themeId) {
    const next = VALID_THEMES.has(themeId) ? themeId : 'default-day';
    document.documentElement.setAttribute('data-theme', next);
    const body = document.body;
    if (body) {
      body.setAttribute('data-theme', next);
    }
  }

  const params = new URLSearchParams(window.location.search);
  const initialTheme = params.get('theme') || 'default-day';
  applyTheme(initialTheme);

  window.addEventListener('message', function (event) {
    if (event && event.data && event.data.type === 'set-theme') {
      applyTheme(event.data.theme);
    }
  });

  function setupSegmentedTabs() {
    document.querySelectorAll('[data-tabs]').forEach(function (tablist) {
      const buttons = Array.from(tablist.querySelectorAll('[role="tab"]'));
      const indicator = tablist.querySelector('[data-tab-indicator]');
      if (!buttons.length) return;

      function positionIndicator(activeIndex, instant) {
        if (!indicator) return;
        const count = buttons.length;
        const pct = (activeIndex / count) * 100;
        const widthPct = 100 / count;

        if (indicator.dataset.mode === 'underline') {
          const trackW = tablist.clientWidth || 358;
          const segW = trackW / count;
          const markerW = Math.min(32, segW);
          const x = (activeIndex + 0.5) * segW - markerW / 2;
          if (instant) indicator.style.transition = 'none';
          indicator.style.width = markerW + 'px';
          indicator.style.transform = 'translateX(' + x + 'px)';
          if (instant) {
            void indicator.offsetWidth;
            indicator.style.transition = '';
          }
        } else {
          if (instant) indicator.style.transition = 'none';
          indicator.style.width = 'calc(' + widthPct + '% - 0px)';
          indicator.style.transform = 'translateX(' + (activeIndex * 100) + '%)';
          if (instant) {
            void indicator.offsetWidth;
            indicator.style.transition = '';
          }
        }
      }

      let currentIdx = Math.max(0, buttons.findIndex(function (b) {
        return b.getAttribute('aria-selected') === 'true';
      }));
      positionIndicator(currentIdx, true);

      buttons.forEach(function (btn, idx) {
        btn.addEventListener('click', function () {
          buttons.forEach(function (b, j) {
            b.setAttribute('aria-selected', j === idx ? 'true' : 'false');
          });
          currentIdx = idx;
          positionIndicator(idx, false);
        });
      });

      window.addEventListener('resize', function () {
        positionIndicator(currentIdx, true);
      });
    });
  }

  function setupFilterChips() {
    document.querySelectorAll('[data-chip]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        const selected = chip.getAttribute('aria-pressed') === 'true';
        chip.setAttribute('aria-pressed', selected ? 'false' : 'true');
      });
    });
  }

  function init() {
    applyTheme(initialTheme);
    setupSegmentedTabs();
    setupFilterChips();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
