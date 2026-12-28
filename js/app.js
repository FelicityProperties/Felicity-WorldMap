// ═══════════════════════════════════════════════════════
// APP — Main Orchestration, Tab Routing, Init
// ═══════════════════════════════════════════════════════

import { initMap, renderDynLayers, toggleLayer, setCountryClickHandler, getMap } from './map.js';
import { initSidebar, refreshCurrentTab, getCurrentTab } from './sidebar.js';
import { buildTicker } from './ticker.js';
import { showCountryPanel, initPanels } from './panels.js';
import { updateClock } from './utils.js';
import { loadFromAPI } from './data.js';
import { pixSignals, SIGNAL_TYPES, PIX_SIGNALS_AS_OF, signalCopy, signalAge } from './pix-signals.js';
import { initHero, refreshAlertBanner, markNewsUnavailable } from './hero.js';
import { initMacro, updateMacroData } from './macro.js';
import { initBroadcasts } from './broadcasts.js';
import { initDubaiIntel } from './dubai-intel.js';
import { initRegionDrawer } from './regions.js';
import { initFelicityBot } from './felicity-bot.js';
import { initDubaiCompare } from './dubai-compare.js';
import { initInvest, onInvestShown, onInvestHidden } from './invest.js';
import { initHormuz, startHormuzWireRefresh, stopHormuzWireRefresh } from './hormuz.js';
import { startLiveNewsRefresh, stopLiveNewsRefresh } from './news-live.js';
import { startLiveMarketRefresh, stopLiveMarketRefresh, marketsLastLiveAt } from './markets-live.js';
import { startLiveLayersRefresh, stopLiveLayersRefresh } from './live-layers.js';
import { DESK_CALLS, DESK_CALLS_NOTE, HISTORICAL_ANALOGS, PLAYBOOK_NOTE, renderConvictionBadge, extractConviction } from './prompts.js';
import { escapeHtml as safeEscape, safeUrl } from './safe.js';
import { initAnalytics, trackTab } from './analytics.js';
import { initAppShell, requestedTab } from './app-shell.js';
import { initGoogleReviews } from './google-reviews.js';

// ── State ──
let activeTab = 'overview';
let mapInitialized = false;

// ── Boot ──
async function boot() {
  // First-party visit beacon (owner-only analytics); never blocks the page
  // A deep link (?tab=invest) lands on that tab: count it, not a phantom Overview
  initAnalytics(requestedTab() || activeTab);

  // Try loading data from Neon via API (falls back to hardcoded)
  await loadFromAPI();

  // Init clock FIRST — it's in the topbar which is always visible
  const clockEl = document.getElementById('clock');
  if (clockEl) {
    updateClock(clockEl);
    setInterval(() => updateClock(clockEl), 1000);
  }

  // Init ticker
  buildTicker();

  // Init sections that render into their tab panels
  initHero();
  initMacro();
  initBroadcasts();
  initDubaiIntel();
  initDubaiCompare();  // side-by-side registry comparison above the area grid
  initInvest();
  initSignals();
  initHormuz();        // IMF PortWatch daily transit series — one fetch, no polling
  initDesk();
  initFelicityBot();   // floating desk, reachable from every tab
  initDeskCalls();
  initPlaybook();

  // Init panels + modals + region drawer
  initPanels();
  initRegionDrawer();

  // Init monetization features
  initNewsletter();
  initConsultation();
  initPricing();

  // Expose buildTicker globally so sidebar refresh button can update it
  window.__rebuildTicker = buildTicker;

  startPolling();
  bindVisibilityPolling();

  // Nav tab routing
  initTabRouting();

  // Overview card click navigation
  initOverviewCards();

  // Installable-app behaviour: phone tab bar's More sheet, install prompt,
  // service worker, ?tab= deep links (the manifest's shortcuts). After
  // routing, so a deep link's nav click has a listener to land on.
  initAppShell();
  initGoogleReviews();

  // Layer control handlers
  initLayerControls();

  // Sidebar toggle
  initSidebarToggle();

  // A 1.2s interval used to re-render the flights/ships panel forever. It
  // existed to keep pace with markers that were being animated; now that the
  // corridor set is correctly static, it re-rendered identical HTML about
  // 3,000 times an hour for no visible change. Removed.
}

// ── Polling, paused while the tab is hidden ──
//
// Markets (60s), news (3min) and the macro cards (60s) used to poll forever,
// including in a background tab: roughly 200 upstream calls an hour from a
// tab nobody is looking at, spending the free-tier quotas that serve real
// visitors. They now stop when the page is hidden and refresh immediately on
// return, so coming back shows fresh data rather than a stale value and a
// wait. `startPolling` stops first, so it can never leave a timer orphaned.
let macroTimer = null;

// The topbar badge reports the state of the market feed, not a mood: LIVE
// after a successful fetch, STALE with the last real time once a refresh
// fails, NO FEED when nothing has ever landed. It never pulses over a
// number that was not fetched.
function setFeedBadge(ok) {
  const el = document.querySelector('.live-badge');
  if (!el) return;
  const lastAt = marketsLastLiveAt();
  el.classList.remove('live-badge--stale', 'live-badge--offline');
  if (ok) {
    el.innerHTML = '<span class="live-badge__dot"></span>LIVE';
    el.title = 'Market feed fetched successfully';
  } else if (lastAt) {
    const t = new Date(lastAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    el.classList.add('live-badge--stale');
    el.textContent = `STALE · ${t}`;
    el.title = `Latest market refresh failed — showing the last real prices from ${t}`;
  } else {
    el.classList.add('live-badge--offline');
    el.textContent = 'NO FEED';
    el.title = 'No market prices have been fetched yet';
  }
}

function startPolling() {
  stopPolling();

  startLiveMarketRefresh(ok => {
    setFeedBadge(ok);
    buildTicker();
    if (getCurrentTab() === 'markets') refreshCurrentTab();
  });

  startLiveNewsRefresh(ok => {
    if (!ok) { markNewsUnavailable(); return; }
    if (getCurrentTab() === 'news') refreshCurrentTab();
    refreshAlertBanner();
  });

  // Aircraft (OpenSky) and conflict-event locations (GDELT 2.0) for the World Map.
  // Redraw the layers whether the fetch succeeded or not: on failure the
  // status counts and sidebar header change to say so.
  startLiveLayersRefresh(layer => {
    if (mapInitialized) renderDynLayers();
    if (layer === 'flights' && getCurrentTab() === 'flights') refreshCurrentTab();
  });

  // Hormuz live wire (oil + headlines); renders itself into the tab
  startHormuzWireRefresh();

  updateMacroData();
  macroTimer = setInterval(updateMacroData, 60000);
}

function stopPolling() {
  stopLiveMarketRefresh();
  stopLiveNewsRefresh();
  stopLiveLayersRefresh();
  stopHormuzWireRefresh();
  if (macroTimer) { clearInterval(macroTimer); macroTimer = null; }
}

// Bound inside boot(), not at module scope: a module that touches `document`
// on import cannot be loaded outside a browser.
function bindVisibilityPolling() {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopPolling();
    else startPolling();
  });
}

// ── Tab Routing ──
function initTabRouting() {
  const navBtns = document.querySelectorAll('.nav-btn[data-tab]');

  navBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const tabId = btn.dataset.tab;
      if (tabId === activeTab) return;
      switchTab(tabId);
    });
  });
}

function switchTab(tabId) {
  // An unknown id used to clear is-active from every panel and then find no
  // panel to set, leaving the whole content area blank. Bail before touching
  // anything so a stale link cannot white-screen the app.
  const targetPanel = document.getElementById('tab-' + tabId);
  if (!targetPanel) return;

  const prevTab = activeTab;
  activeTab = tabId;
  trackTab(tabId);

  // Leaving Invest must not strand a fullscreen market view's body lock
  if (prevTab === 'invest' && tabId !== 'invest') onInvestHidden();

  // Update nav buttons
  const navBtns = document.querySelectorAll('.nav-btn[data-tab]');
  navBtns.forEach(b => b.classList.toggle('active', b.dataset.tab === tabId));

  // Update tab panels
  const panels = document.querySelectorAll('.tab-panel');
  panels.forEach(p => p.classList.remove('is-active'));

  targetPanel.classList.add('is-active');

  // Mount the ticker tape the first time the Invest tab is actually visible
  if (tabId === 'invest') onInvestShown();

  // Lazy-init the map on first visit to World Map tab
  if (tabId === 'worldmap' && !mapInitialized) {
    initMapTab();
  }

  // Invalidate map size when switching to map tab
  if (tabId === 'worldmap' && mapInitialized) {
    const map = getMap();
    if (map) {
      setTimeout(() => map.invalidateSize(), 50);
    }
  }
}

// ── Lazy Map Init ──
function initMapTab() {
  mapInitialized = true;

  // Init map
  initMap();

  // Init sidebar
  initSidebar();

  // Connect country click from map to panel
  setCountryClickHandler((name, score, region) => {
    showCountryPanel(name, score, region);
  });

  // Render dynamic map layers after brief delay for tiles to load
  setTimeout(() => renderDynLayers(), 600);

  // Invalidate map size after everything is laid out
  const map = getMap();
  if (map) {
    setTimeout(() => map.invalidateSize(), 100);
  }
}

// ── Overview Cards — Navigate to tabs ──
function initOverviewCards() {
  // Overview cards and footer links both route by data-goto
  document.querySelectorAll('[data-goto]').forEach(card => {
    card.addEventListener('click', () => {
      const target = card.dataset.goto;
      if (target) switchTab(target);
    });
  });

  // Footer links that scroll to a section on the current tab
  document.querySelectorAll('[data-scroll]').forEach(btn => {
    btn.addEventListener('click', () => {
      const el = document.getElementById(btn.dataset.scroll);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });
}

// ── Layer Controls ──
function initLayerControls() {
  document.querySelectorAll('.layer-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const layer = btn.dataset.layer;
      toggleLayer(layer, btn);
    });
  });
}

// ── Sidebar Toggle ──
function initSidebarToggle() {
  const toggleBtn = document.getElementById('sidebar-toggle');
  const sidebar = document.querySelector('.sidebar');

  if (toggleBtn && sidebar) {
    toggleBtn.addEventListener('click', () => {
      sidebar.classList.toggle('is-open');
    });
  }
}

// ── Signals Section — real Felicity Price Index signals from registered DLD evidence ──
let signalFilter = 'all';

function initSignals() {
  const grid = document.getElementById('signals-grid');
  if (!grid || !pixSignals.length) return;

  const section = document.getElementById('section-signals');
  if (section && !document.getElementById('signal-filters')) {
    const counts = t => t === 'all' ? pixSignals.length : pixSignals.filter(s => s.type === t).length;
    const btn = (val, label) =>
      `<button class="signal-filter-btn${val === 'all' ? ' active' : ''}" data-value="${val}">${label} <span class="signal-filter-btn__n">${counts(val)}</span></button>`;

    grid.insertAdjacentHTML('beforebegin', `
      <div class="signal-filters" id="signal-filters">
        <div class="signal-filter-group">
          ${btn('all', 'All')}
          ${Object.entries(SIGNAL_TYPES).map(([k, v]) => btn(k, v.label)).join('')}
        </div>
        <div class="signal-source">
          Felicity Price Index signal feed · DLD register · detected through ${PIX_SIGNALS_AS_OF}
        </div>
      </div>
    `);

    document.getElementById('signal-filters').addEventListener('click', e => {
      const b = e.target.closest('.signal-filter-btn');
      if (!b) return;
      b.closest('.signal-filter-group').querySelectorAll('.signal-filter-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      signalFilter = b.dataset.value;
      renderSignalCards(grid);
    });
  }

  renderSignalCards(grid);
}

function renderSignalCards(grid) {
  const list = signalFilter === 'all'
    ? pixSignals
    : pixSignals.filter(s => s.type === signalFilter);

  if (!list.length) {
    grid.innerHTML = '<div class="signal-empty">No signals of this type in the current window</div>';
    return;
  }

  grid.innerHTML = list.map((s, i) => {
    const meta = SIGNAL_TYPES[s.type];
    const copy = signalCopy(s);
    const arrow = s.direction === 1 ? '\u25B2' : s.direction === -1 ? '\u25BC' : '\u25CF';
    return `
      <div class="signal-list-card signal-list-card--${escapeHtml(meta.tone)}" style="animation-delay:${i * 40}ms">
        <div class="signal-list-card__header">
          <div class="signal-list-card__trigger">${escapeHtml(s.entity)}</div>
          <span class="signal-list-card__time">${signalAge(s.detectedOn)}</span>
        </div>
        <div class="signal-list-card__chain">${escapeHtml(copy.headline)}</div>
        <div class="signal-list-card__areas">
          <span class="signal-area-tag">${escapeHtml(s.area || 'Dubai')}</span>
        </div>
        <div class="signal-list-card__footer">
          <span class="signal-list-card__sector">${meta.label}</span>
          <span class="signal-list-card__sentiment signal-list-card__sentiment--${meta.tone}">${arrow} registered</span>
        </div>
        <div class="signal-list-card__magnitude">${escapeHtml(copy.detail)}</div>
        <div class="signal-evidence">
          <span class="signal-evidence__badge">DLD</span>
          <span>Detected ${escapeHtml(s.detectedOn)}</span>
        </div>
      </div>
    `;
  }).join('');
}

const escapeHtml = safeEscape;

// ── Ask Felicity ──
function initDesk() {
  const input = document.getElementById('desk-input');
  const btn = document.getElementById('desk-btn');
  const responseEl = document.getElementById('desk-response');
  const convictionEl = document.getElementById('desk-conviction');
  const textEl = document.getElementById('desk-text');
  const suggestionsEl = document.getElementById('desk-suggestions');

  if (!input || !btn) return;

  async function askDesk(question) {
    if (!question.trim()) return;
    btn.disabled = true;
    btn.textContent = 'Thinking...';
    responseEl.style.display = 'block';
    convictionEl.innerHTML = '';
    textEl.textContent = 'Analyzing macro conditions and Dubai RE implications...';

    try {
      const res = await fetch('/api/desk/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question })
      });
      const data = await res.json();
      const conviction = data.conviction || extractConviction(data.response || '');
      if (conviction) convictionEl.innerHTML = renderConvictionBadge(conviction);
      textEl.textContent = data.response || 'No response generated.';
    } catch (e) {
      textEl.textContent = 'Error connecting to the Desk. Check API configuration.';
    }

    btn.disabled = false;
    btn.textContent = 'Ask →';
  }

  btn.addEventListener('click', () => askDesk(input.value));
  input.addEventListener('keydown', e => { if (e.key === 'Enter') askDesk(input.value); });

  if (suggestionsEl) {
    suggestionsEl.addEventListener('click', e => {
      const s = e.target.closest('.desk-ask__suggestion');
      if (!s) return;
      input.value = s.dataset.q;
      askDesk(s.dataset.q);
    });
  }
}

// ── Active Calls ──
function initDeskCalls() {
  const grid = document.getElementById('desk-calls-grid');
  if (!grid) return;

  // The subtitle states what is registry and what is opinion
  const sub = grid.closest('section')?.querySelector('.section__header p');
  if (sub) sub.textContent = DESK_CALLS_NOTE;

  grid.innerHTML = DESK_CALLS.map(c => {
    const callClass = c.call.toLowerCase();
    const dots = Array.from({length: 5}, (_, i) =>
      `<span class="conviction-dot ${i < c.conviction ? 'conviction-dot--active' : ''}"></span>`
    ).join('');

    return `
      <div class="desk-call-card">
        <div class="desk-call-card__header">
          <div class="desk-call-card__area">${c.area}</div>
          <span class="desk-call-card__call desk-call-card__call--${callClass}">${c.call}</span>
        </div>
        <div class="desk-call-card__conviction">
          <div class="conviction-dots">${dots}</div>
          <span class="desk-call-card__conviction-label">${c.conviction}/5</span>
        </div>
        <div class="desk-call-card__thesis">${c.thesis}</div>
        <div class="desk-call-card__risk"><span class="desk-call-card__risk-label">Risk:</span> ${c.risk}</div>
        <div class="desk-call-card__badges">
          <span class="desk-call-card__badge">${c.horizon}</span>
          <span class="desk-call-card__badge">${c.segment}</span>
        </div>
      </div>
    `;
  }).join('');
}

// ── Historical Playbook ──
function initPlaybook() {
  const el = document.getElementById('desk-playbook');
  if (!el) return;

  const sub = el.closest('section')?.querySelector('.section__header p');
  if (sub) sub.textContent = PLAYBOOK_NOTE;

  el.innerHTML = HISTORICAL_ANALOGS.map(a => `
    <div class="desk-playbook__item">
      <div class="desk-playbook__event">${a.event}</div>
      <div class="desk-playbook__impact">${a.impact}</div>
      <div class="desk-playbook__lesson">${a.lesson}</div>
    </div>
  `).join('');
}

// ── Newsletter Signup ──
function initNewsletter() {
  const form = document.getElementById('newsletter-form');
  if (!form) return;
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const emailInput = document.getElementById('newsletter-email');
    const btn = form.querySelector('button');
    const email = emailInput.value.trim();
    if (!email) return;

    const prevError = document.getElementById('newsletter-error');
    if (prevError) prevError.style.display = 'none';

    btn.textContent = 'Subscribing...';
    btn.disabled = true;

    try {
      const res = await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const data = await res.json();
      if (data.success) {
        const box = document.getElementById('newsletter-success');
        // The subscription can succeed while the welcome email bounces — say
        // which happened rather than implying an email is on its way.
        if (data.message) box.textContent = data.message;
        form.style.display = 'none';
        box.style.display = 'block';
      } else {
        showError(data.error || 'Something went wrong — please try again.');
      }
    } catch {
      showError('Could not reach the server — please try again.');
    }

    function showError(msg) {
      let el = document.getElementById('newsletter-error');
      if (!el) {
        el = document.createElement('div');
        el.id = 'newsletter-error';
        el.className = 'newsletter-box__error';
        form.parentNode.insertBefore(el, form.nextSibling);
      }
      el.textContent = msg;      // textContent: server text is never markup
      el.style.display = 'block';
      btn.textContent = 'Subscribe';
      btn.disabled = false;
    }
  });
}

// ── Consultation Modal ──
function initConsultation() {
  const overlay = document.getElementById('consult-overlay');
  const closeBtn = document.getElementById('consult-close');
  const form = document.getElementById('consult-form');
  const areaLabel = document.getElementById('consult-area');
  const areaInput = document.getElementById('consult-area-input');
  const successEl = document.getElementById('consult-success');

  if (!overlay || !form) return;

  function openModal(areaName) {
    if (areaLabel) areaLabel.textContent = areaName || '';
    if (areaInput) areaInput.value = areaName || '';
    form.style.display = '';
    if (successEl) successEl.style.display = 'none';
    overlay.classList.add('is-open');
  }

  function closeModal() {
    overlay.classList.remove('is-open');
  }

  // Listen for clicks on "Book a Call" buttons (delegated)
  document.addEventListener('click', e => {
    const btn = e.target.closest('.dubai-card__consult');
    if (btn) {
      openModal(btn.dataset.area);
    }
  });

  // Close handlers
  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  overlay.addEventListener('click', e => {
    if (e.target === overlay) closeModal();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && overlay.classList.contains('is-open')) closeModal();
  });

  function showConsultError(msg) {
    let el = document.getElementById('consult-error');
    if (!el) {
      el = document.createElement('div');
      el.id = 'consult-error';
      el.className = 'consult-form__error';
      form.appendChild(el);
    }
    el.textContent = msg;          // textContent: server text is never markup
    el.style.display = 'block';
    const b = form.querySelector('.consult-form__submit');
    if (b) { b.disabled = false; b.textContent = 'Request Consultation'; }
  }

  // Form submit
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const prevErr = document.getElementById('consult-error');
    if (prevErr) prevErr.style.display = 'none';
    const submitBtn = form.querySelector('.consult-form__submit');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Submitting...';
    }

    const payload = {
      name: document.getElementById('consult-name').value,
      email: document.getElementById('consult-email').value,
      phone: document.getElementById('consult-phone').value,
      budget: document.getElementById('consult-budget').value,
      area: areaInput ? areaInput.value : '',
      message: document.getElementById('consult-message').value,
      website: (document.getElementById('consult-website') || {}).value || ''
    };

    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      // The endpoint now reports whether the lead actually reached the desk.
      // Showing "we'll contact you within 24 hours" for a request that never
      // arrived is the one outcome worse than an error message.
      if (data && data.success === false) {
        showConsultError(data.error || 'We could not submit your request. Please message us on WhatsApp at +971 56 352 0611.');
        return;
      }
    } catch (err) {
      showConsultError('We could not reach the server. Please message us on WhatsApp at +971 56 352 0611.');
      return;
    }

    form.style.display = 'none';
    if (successEl) successEl.style.display = 'block';

    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Request Consultation';
    }
  });
}

// ── Init on DOM Ready ──
// ── Pricing / Stripe Checkout ──
function initPricing() {
  document.querySelectorAll('.pricing-card__btn[data-plan]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const plan = btn.dataset.plan;
      btn.textContent = 'Connecting...';
      btn.disabled = true;

      try {
        const res = await fetch('/api/stripe/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ plan })
        });
        const data = await res.json();

        if (data.url) {
          window.location.href = data.url;
        } else if (data.setup) {
          btn.textContent = 'Coming Soon';
          setTimeout(() => {
            btn.textContent = plan === 'pro' ? 'Subscribe — $49/mo' : 'Subscribe — $299/mo';
            btn.disabled = false;
          }, 2000);
        } else {
          btn.textContent = data.error || 'Error';
          setTimeout(() => {
            btn.textContent = plan === 'pro' ? 'Subscribe — $49/mo' : 'Subscribe — $299/mo';
            btn.disabled = false;
          }, 2000);
        }
      } catch (e) {
        btn.textContent = 'Error — try again';
        btn.disabled = false;
      }
    });
  });

  // Check URL params for subscription success/cancel
  const params = new URLSearchParams(window.location.search);
  if (params.get('subscription') === 'success') {
    const plan = params.get('plan') || 'pro';
    localStorage.setItem('fi_subscription', plan);
    window.history.replaceState({}, '', window.location.pathname);
    if (window.__openModal) {
      window.__openModal('Subscription Active!', `Welcome to Felicity Intelligence ${plan.charAt(0).toUpperCase() + plan.slice(1)}. All features are now unlocked.`);
    }
  } else if (params.get('subscription') === 'cancelled') {
    // Stripe sends an abandoned checkout back to /?subscription=cancelled.
    // Only the success branch cleaned the URL, so this parameter lingered in
    // history and the address bar kept autocompleting to it. Nothing was
    // charged — strip it and show the normal page.
    window.history.replaceState({}, '', window.location.pathname);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
