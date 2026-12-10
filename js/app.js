import { CATEGORIES, DISHES } from './recipes.js';

const STORAGE_KEY = 'bhaider_henshel_saved_v1';

// Bengali numeral conversion
const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
function toBn(val) {
  return String(val).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}

function padBn(num) {
  return toBn(String(num).padStart(2, '0'));
}

// App State
const state = {
  activeCategory: 'all',
  heroDeck: [...DISHES],
  heroIndex: 0,
  isTransitioning: false,
  catalogFilter: 'all',
  catalogQuery: '',
  savedIds: loadSaved(),
  modalDishId: null,
  checkedIngredients: new Set(),
  completedSteps: new Set(),
  timerRemaining: 0,
  timerInterval: null,
  timerLabel: '',
};

function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return new Set(parsed);
    }
  } catch (_) {}
  // Seed 2 starter favorites so the red badge immediately mirrors the reference!
  return new Set(['01', '17']);
}

function persistSaved() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...state.savedIds]));
  } catch (_) {}
}

// DOM References
const dom = {
  root: document.documentElement,
  heroCard: document.getElementById('heroCard'),
  bgBase: document.getElementById('bgBase'),
  bgWipe: document.getElementById('bgWipe'),
  heroNavLinks: document.getElementById('heroNavLinks'),
  slideCounter: document.getElementById('slideCounter'),
  heroWord: document.getElementById('heroWord'),
  heroDishImg: document.getElementById('heroDishImg'),
  heroTimeChip: document.getElementById('heroTimeChip'),
  heroDiffChip: document.getElementById('heroDiffChip'),
  heroPitch: document.getElementById('heroPitch'),
  heroDishSubtitle: document.getElementById('heroDishSubtitle'),
  prevBtn: document.getElementById('prevBtn'),
  nextBtn: document.getElementById('nextBtn'),
  cookNowBtn: document.getElementById('cookNowBtn'),
  mascotBtn: document.getElementById('mascotBtn'),
  savedBadge: document.getElementById('savedBadge'),
  openSearchBtn: document.getElementById('openSearchBtn'),
  openSavedBtn: document.getElementById('openSavedBtn'),
  scrollCatalogBtn: document.getElementById('scrollCatalogBtn'),
  catalogSection: document.getElementById('catalogSection'),
  catalogFilters: document.getElementById('catalogFilters'),
  catalogSearchInput: document.getElementById('catalogSearchInput'),
  catalogShowingCount: document.getElementById('catalogShowingCount'),
  catalogGrid: document.getElementById('catalogGrid'),
  // Modals
  recipeModal: document.getElementById('recipeModal'),
  closeRecipeModal: document.getElementById('closeRecipeModal'),
  modalHeroBanner: document.getElementById('modalHeroBanner'),
  modalBgWord: document.getElementById('modalBgWord'),
  modalDishImg: document.getElementById('modalDishImg'),
  modalLoadHeroBtn: document.getElementById('modalLoadHeroBtn'),
  modalSaveBtn: document.getElementById('modalSaveBtn'),
  modalVibeBadge: document.getElementById('modalVibeBadge'),
  modalTimeTag: document.getElementById('modalTimeTag'),
  modalDiffTag: document.getElementById('modalDiffTag'),
  modalDishTitle: document.getElementById('modalDishTitle'),
  modalDishPitch: document.getElementById('modalDishPitch'),
  cookProgressText: document.getElementById('cookProgressText'),
  cookProgressFill: document.getElementById('cookProgressFill'),
  modalIngredients: document.getElementById('modalIngredients'),
  modalBroHack: document.getElementById('modalBroHack'),
  modalSteps: document.getElementById('modalSteps'),
  modalPrevDish: document.getElementById('modalPrevDish'),
  modalNextDish: document.getElementById('modalNextDish'),
  searchModal: document.getElementById('searchModal'),
  overlaySearchInput: document.getElementById('overlaySearchInput'),
  overlaySearchResults: document.getElementById('overlaySearchResults'),
  closeSearchModal: document.getElementById('closeSearchModal'),
  savedModal: document.getElementById('savedModal'),
  savedListBody: document.getElementById('savedListBody'),
  closeSavedModal: document.getElementById('closeSavedModal'),
  floatingTimer: document.getElementById('floatingTimer'),
  floatingTimerLabel: document.getElementById('floatingTimerLabel'),
  floatingTimerClock: document.getElementById('floatingTimerClock'),
  floatingTimerStop: document.getElementById('floatingTimerStop'),
};

// --------------------------------------------------------------------------
// Initialization
// --------------------------------------------------------------------------
function init() {
  renderHeroNav();
  applyHeroSlide(state.heroDeck[0], { initial: true });
  updateSavedBadge();
  renderCatalog();
  bindEvents();

  // Remove initial entrance class once settled
  setTimeout(() => document.body.classList.remove('is-entering'), 900);
}

function getWordLengthBucket(word) {
  const cleanLen = word.replace(/\s+/g, '').length;
  if (cleanLen <= 6) return 'short';
  if (cleanLen <= 10) return 'medium';
  return 'long';
}

function fitHeroWord() {
  dom.heroWord.style.fontSize = '';
  const cardWidth = dom.heroCard.clientWidth;
  if (!cardWidth) return;
  const maxWidth = cardWidth * 0.84;
  const currentWidth = dom.heroWord.scrollWidth;
  if (currentWidth > maxWidth) {
    const computedPx = parseFloat(getComputedStyle(dom.heroWord).fontSize);
    const scaled = Math.max(36, Math.floor(computedPx * (maxWidth / currentWidth)));
    dom.heroWord.style.fontSize = `${scaled}px`;
  }
}

function buildRadialGradient(theme) {
  return `radial-gradient(circle at 50% 48%, ${theme.center} 0%, ${theme.edge} 72%)`;
}

// --------------------------------------------------------------------------
// Hero Carousel & Curved Radial Wipe Transitions
// --------------------------------------------------------------------------
function renderHeroNav() {
  dom.heroNavLinks.innerHTML = '';
  CATEGORIES.forEach((cat) => {
    const btn = document.createElement('button');
    btn.className = `hero-nav-link ${state.activeCategory === cat.id ? 'is-active' : ''}`;
    btn.textContent = cat.label;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', state.activeCategory === cat.id ? 'true' : 'false');
    btn.addEventListener('click', () => switchHeroCategory(cat.id));
    dom.heroNavLinks.appendChild(btn);
  });
}

function switchHeroCategory(categoryId) {
  if (state.activeCategory === categoryId) return;
  state.activeCategory = categoryId;
  state.heroDeck =
    categoryId === 'all' ? [...DISHES] : DISHES.filter((d) => d.category === categoryId);
  state.heroIndex = 0;
  renderHeroNav();
  transitionToDish(state.heroDeck[0], 'next');

  // Sync catalog filter subtly if matching
  state.catalogFilter = categoryId;
  syncCatalogFilterUI();
  renderCatalog();
}

function stepHero(direction) {
  if (state.isTransitioning || state.heroDeck.length === 0) return;
  const len = state.heroDeck.length;
  state.heroIndex =
    direction === 'next'
      ? (state.heroIndex + 1) % len
      : (state.heroIndex - 1 + len) % len;
  transitionToDish(state.heroDeck[state.heroIndex], direction);
}

function jumpToDishInHero(dishId) {
  const inDeck = state.heroDeck.findIndex((d) => d.id === dishId);
  if (inDeck !== -1) {
    const dir = inDeck >= state.heroIndex ? 'next' : 'prev';
    state.heroIndex = inDeck;
    transitionToDish(state.heroDeck[state.heroIndex], dir);
  } else {
    state.activeCategory = 'all';
    state.heroDeck = [...DISHES];
    state.heroIndex = DISHES.findIndex((d) => d.id === dishId);
    renderHeroNav();
    transitionToDish(state.heroDeck[state.heroIndex], 'next');
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function transitionToDish(dish, direction = 'next') {
  if (!dish) return;
  state.isTransitioning = true;

  // 1. Crossfade outer pastel stage & shadow
  dom.root.style.setProperty('--canvas-bg', dish.theme.canvas);
  dom.root.style.setProperty('--card-shadow', dish.theme.shadow);

  // 2. Trigger curved radial wipe on bgWipe
  dom.bgWipe.style.background = buildRadialGradient(dish.theme);
  dom.bgWipe.classList.remove('is-wiping-next', 'is-wiping-prev');
  void dom.bgWipe.offsetWidth; // Force reflow
  dom.bgWipe.classList.add(direction === 'next' ? 'is-wiping-next' : 'is-wiping-prev');

  // 3. Burst garnishes momentarily
  dom.heroCard.classList.add('is-bursting');

  // 4. Exit current dish image
  dom.heroDishImg.classList.remove('is-entering-dish');
  dom.heroDishImg.classList.add('is-exiting');

  setTimeout(() => {
    applyHeroSlide(dish, { initial: false });
    dom.heroCard.classList.remove('is-bursting');
  }, 240);

  // 5. Commit wipe background after 720ms animation finishes
  setTimeout(() => {
    dom.root.style.setProperty('--card-center', dish.theme.center);
    dom.root.style.setProperty('--card-edge', dish.theme.edge);
    dom.bgBase.style.background = buildRadialGradient(dish.theme);
    dom.bgWipe.classList.remove('is-wiping-next', 'is-wiping-prev');
    state.isTransitioning = false;
  }, 740);
}

function applyHeroSlide(dish, { initial }) {
  dom.root.style.setProperty('--canvas-bg', dish.theme.canvas);
  dom.root.style.setProperty('--card-center', dish.theme.center);
  dom.root.style.setProperty('--card-edge', dish.theme.edge);
  dom.root.style.setProperty('--card-shadow', dish.theme.shadow);
  dom.bgBase.style.background = buildRadialGradient(dish.theme);

  // Counter
  const idx = state.heroIndex + 1;
  dom.slideCounter.textContent = `${padBn(idx)} / ${padBn(state.heroDeck.length)}`;

  // Giant Word Reveal
  dom.heroWord.textContent = dish.heroWord;
  dom.heroWord.setAttribute('data-len', getWordLengthBucket(dish.heroWord));
  fitHeroWord();
  dom.heroWord.classList.remove('is-animating-in');
  void dom.heroWord.offsetWidth;
  dom.heroWord.classList.add('is-animating-in');

  // Dish Cutout Enter
  dom.heroDishImg.src = dish.image;
  dom.heroDishImg.alt = dish.title;
  dom.heroDishImg.classList.remove('is-exiting', 'is-entering-dish');
  void dom.heroDishImg.offsetWidth;
  if (!initial) {
    dom.heroDishImg.classList.add('is-entering-dish');
  }

  // Bottom Copy
  dom.heroTimeChip.textContent = `⏱️ ${toBn(dish.timeMins)} মিনিট`;
  dom.heroDiffChip.textContent = dish.difficulty;
  dom.heroPitch.textContent = dish.shortPitch;
  dom.heroDishSubtitle.textContent = dish.title;
}

// --------------------------------------------------------------------------
// 50-Dish Catalog Rendering & Filtering
// --------------------------------------------------------------------------
function getFilteredCatalog() {
  const q = state.catalogQuery.trim().toLowerCase();
  return DISHES.filter((d) => {
    const matchesFilter =
      state.catalogFilter === 'all' ||
      (state.catalogFilter === 'fast15' && d.timeMins <= 15) ||
      (state.catalogFilter === 'easy' && d.difficulty.includes('ইজি')) ||
      d.category === state.catalogFilter;

    if (!matchesFilter) return false;
    if (!q) return true;

    return (
      d.title.toLowerCase().includes(q) ||
      d.heroWord.toLowerCase().includes(q) ||
      d.englishName.toLowerCase().includes(q) ||
      d.vibeTag.toLowerCase().includes(q) ||
      d.shortPitch.toLowerCase().includes(q)
    );
  });
}

function syncCatalogFilterUI() {
  dom.catalogFilters.querySelectorAll('.filter-chip').forEach((chip) => {
    chip.classList.toggle('is-active', chip.dataset.filter === state.catalogFilter);
  });
}

function renderCatalog() {
  const items = getFilteredCatalog();
  dom.catalogShowingCount.textContent = `দেখানো হচ্ছে ${toBn(items.length)}টি পদ (মোট ৫০)`;

  if (items.length === 0) {
    dom.catalogGrid.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 40px 16px;">
        <p style="font-size: 1.1rem; font-weight: 700;">উফ! এই নামে কোনো পদ পাওয়া যায়নি ভাই 😅</p>
        <p style="color: #6b7280; margin-top: 6px;">অন্য কিছু লিখে সার্চ করো অথবা 'সব পদ' এ ক্লিক করো।</p>
      </div>
    `;
    return;
  }

  const frag = document.createDocumentFragment();
  items.forEach((dish) => {
    const isSaved = state.savedIds.has(dish.id);
    const card = document.createElement('article');
    card.className = 'dish-card';
    card.innerHTML = `
      <div class="dish-card-visual" style="background: ${buildRadialGradient(dish.theme)}">
        <span class="dish-card-num">#${toBn(dish.id)}</span>
        <button class="dish-card-save" data-save-id="${dish.id}" aria-label="সেভ করো">${isSaved ? '❤️' : '🤍'}</button>
        <span class="dish-card-bg-word">${dish.heroWord}</span>
        <img src="${dish.image}" alt="${dish.title}" class="dish-card-img" loading="lazy" />
      </div>
      <div class="dish-card-body">
        <div class="dish-card-meta">
          <span>⏱️ ${toBn(dish.timeMins)} মিনিট</span>
          <span>${dish.difficulty}</span>
        </div>
        <h3 class="dish-card-title">${dish.title}</h3>
        <p class="dish-card-pitch">${dish.shortPitch}</p>
        <div class="dish-card-actions">
          <button class="card-btn-primary" data-cook-id="${dish.id}">রাঁধো 🔥</button>
          <button class="card-btn-ghost" data-hero-id="${dish.id}" title="হিরো স্টেজে দেখাও">হিরো ✨</button>
        </div>
      </div>
    `;

    card.querySelector('.dish-card-visual').addEventListener('click', (e) => {
      if (e.target.closest('[data-save-id]')) return;
      openRecipeModal(dish.id);
    });
    card.querySelector('[data-save-id]').addEventListener('click', (e) => {
      e.stopPropagation();
      toggleSaveDish(dish.id);
    });
    card.querySelector('[data-cook-id]').addEventListener('click', () => openRecipeModal(dish.id));
    card.querySelector('[data-hero-id]').addEventListener('click', () => jumpToDishInHero(dish.id));

    frag.appendChild(card);
  });

  dom.catalogGrid.innerHTML = '';
  dom.catalogGrid.appendChild(frag);
}

// --------------------------------------------------------------------------
// Interactive Recipe Cook-Along Modal + Built-In Timer
// --------------------------------------------------------------------------
function openRecipeModal(dishId) {
  const dish = DISHES.find((d) => d.id === dishId);
  if (!dish) return;

  state.modalDishId = dish.id;
  state.checkedIngredients.clear();
  state.completedSteps.clear();

  dom.modalHeroBanner.style.background = buildRadialGradient(dish.theme);
  dom.modalBgWord.textContent = dish.heroWord;
  dom.modalDishImg.src = dish.image;
  dom.modalDishImg.alt = dish.title;
  dom.modalVibeBadge.textContent = dish.vibeTag;
  dom.modalTimeTag.textContent = `⏱️ ${toBn(dish.timeMins)} মিনিট`;
  dom.modalDiffTag.textContent = dish.difficulty;
  dom.modalDishTitle.textContent = dish.title;
  dom.modalDishPitch.textContent = dish.shortPitch;
  dom.modalBroHack.textContent = dish.broHack;

  syncModalSaveBtn();

  // Ingredients checklist
  dom.modalIngredients.innerHTML = '';
  dish.ingredients.forEach((ing, i) => {
    const li = document.createElement('li');
    li.className = 'ingredient-item';
    li.innerHTML = `<span class="ing-box">⬜</span><span>${ing}</span>`;
    li.addEventListener('click', () => {
      if (state.checkedIngredients.has(i)) {
        state.checkedIngredients.delete(i);
        li.classList.remove('is-checked');
        li.querySelector('.ing-box').textContent = '⬜';
      } else {
        state.checkedIngredients.add(i);
        li.classList.add('is-checked');
        li.querySelector('.ing-box').textContent = '✅';
      }
    });
    dom.modalIngredients.appendChild(li);
  });

  // Steps + Inline Timers
  dom.modalSteps.innerHTML = '';
  dish.steps.forEach((step, idx) => {
    const li = document.createElement('li');
    li.className = 'step-card';
    const minsLabel = step.timerSec ? Math.round(step.timerSec / 60) : 0;
    li.innerHTML = `
      <div class="step-row">
        <span class="step-num">${toBn(idx + 1)}</span>
        <span class="step-text">${step.text}</span>
      </div>
      ${
        step.timerSec
          ? `<button type="button" class="step-timer-btn">⏱️ ${toBn(minsLabel)} মিনিটের টাইমার চালাও</button>`
          : ''
      }
    `;

    li.addEventListener('click', (e) => {
      if (e.target.closest('.step-timer-btn')) return;
      if (state.completedSteps.has(idx)) {
        state.completedSteps.delete(idx);
        li.classList.remove('is-done');
      } else {
        state.completedSteps.add(idx);
        li.classList.add('is-done');
      }
      updateCookProgress(dish.steps.length);
    });

    const timerBtn = li.querySelector('.step-timer-btn');
    if (timerBtn) {
      timerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        startTimer(step.timerSec, `${dish.heroWord} — ধাপ ${toBn(idx + 1)}`);
      });
    }

    dom.modalSteps.appendChild(li);
  });

  updateCookProgress(dish.steps.length);
  dom.recipeModal.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeRecipeModal() {
  dom.recipeModal.hidden = true;
  document.body.style.overflow = '';
}

function updateCookProgress(totalSteps) {
  const pct = totalSteps ? Math.round((state.completedSteps.size / totalSteps) * 100) : 0;
  dom.cookProgressFill.style.width = `${pct}%`;
  dom.cookProgressText.textContent =
    pct === 100 ? '১০০% ডান! সাবাশ ব্রো 🎉🍽️' : `${toBn(pct)}% সম্পূর্ণ`;
}

function syncModalSaveBtn() {
  if (!state.modalDishId) return;
  const saved = state.savedIds.has(state.modalDishId);
  dom.modalSaveBtn.textContent = saved ? '❤️ সেভ করা আছে' : '🤍 সেভ করো';
}

// --------------------------------------------------------------------------
// Saved Cooklist & Search Modals
// --------------------------------------------------------------------------
function toggleSaveDish(dishId) {
  if (state.savedIds.has(dishId)) {
    state.savedIds.delete(dishId);
  } else {
    state.savedIds.add(dishId);
  }
  persistSaved();
  updateSavedBadge();
  syncModalSaveBtn();
  renderCatalog();
  if (!dom.savedModal.hidden) renderSavedModal();
}

function updateSavedBadge() {
  const count = state.savedIds.size;
  dom.savedBadge.textContent = toBn(count);
  dom.savedBadge.style.display = count > 0 ? 'inline-flex' : 'none';
}

function renderSavedModal() {
  const savedDishes = DISHES.filter((d) => state.savedIds.has(d.id));
  if (savedDishes.length === 0) {
    dom.savedListBody.innerHTML =
      '<p style="text-align:center; padding: 28px 10px; color:#6b7280;">এখনো কোনো পদ সেভ করোনি ভাই! পছন্দের পদের 🤍 বাটনে চাপ দাও।</p>';
    return;
  }

  dom.savedListBody.innerHTML = '';
  savedDishes.forEach((dish) => {
    const row = document.createElement('div');
    row.className = 'mini-result-row';
    row.innerHTML = `
      <div class="mini-result-thumb" style="background: ${buildRadialGradient(dish.theme)}">
        <img src="${dish.image}" alt="" />
      </div>
      <div class="mini-result-info">
        <strong>${dish.title}</strong>
        <span>⏱️ ${toBn(dish.timeMins)} মি. • ${dish.difficulty}</span>
      </div>
      <button class="card-btn-ghost" data-remove="${dish.id}" aria-label="মুছে ফেলো">✕</button>
    `;
    row.addEventListener('click', (e) => {
      if (e.target.closest('[data-remove]')) {
        e.stopPropagation();
        toggleSaveDish(dish.id);
        return;
      }
      dom.savedModal.hidden = true;
      openRecipeModal(dish.id);
    });
    dom.savedListBody.appendChild(row);
  });
}

function renderOverlaySearch(query) {
  const q = query.trim().toLowerCase();
  const matches = q
    ? DISHES.filter(
        (d) =>
          d.title.toLowerCase().includes(q) ||
          d.heroWord.toLowerCase().includes(q) ||
          d.englishName.toLowerCase().includes(q) ||
          d.vibeTag.toLowerCase().includes(q)
      )
    : DISHES.slice(0, 12);

  dom.overlaySearchResults.innerHTML = '';
  if (matches.length === 0) {
    dom.overlaySearchResults.innerHTML =
      '<p style="text-align:center; padding:24px; color:#6b7280;">কিছু পাওয়া গেল না ব্রো! অন্য নাম লেখো।</p>';
    return;
  }

  matches.slice(0, 15).forEach((dish) => {
    const row = document.createElement('div');
    row.className = 'mini-result-row';
    row.innerHTML = `
      <div class="mini-result-thumb" style="background: ${buildRadialGradient(dish.theme)}">
        <img src="${dish.image}" alt="" />
      </div>
      <div class="mini-result-info">
        <strong>${dish.title}</strong>
        <span>${dish.heroWord} • ⏱️ ${toBn(dish.timeMins)} মিনিট</span>
      </div>
      <span style="font-size:0.8rem; font-weight:700;">দেখো →</span>
    `;
    row.addEventListener('click', () => {
      dom.searchModal.hidden = true;
      document.body.style.overflow = '';
      jumpToDishInHero(dish.id);
    });
    dom.overlaySearchResults.appendChild(row);
  });
}

// --------------------------------------------------------------------------
// Built-In Kitchen Timer & Web Audio Chime
// --------------------------------------------------------------------------
function startTimer(seconds, label) {
  stopTimer();
  state.timerRemaining = seconds;
  state.timerLabel = label;
  dom.floatingTimerLabel.textContent = label;
  dom.floatingTimer.hidden = false;
  updateTimerDisplay();

  state.timerInterval = setInterval(() => {
    state.timerRemaining -= 1;
    updateTimerDisplay();
    if (state.timerRemaining <= 0) {
      stopTimer(true);
    }
  }, 1000);
}

function updateTimerDisplay() {
  const m = Math.floor(Math.max(0, state.timerRemaining) / 60);
  const s = Math.max(0, state.timerRemaining) % 60;
  dom.floatingTimerClock.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function stopTimer(finished = false) {
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }
  if (finished) {
    playKitchenDing();
    dom.floatingTimerLabel.textContent = 'সময় শেষ! চেক করো 🔔';
    dom.floatingTimerClock.textContent = '00:00';
    setTimeout(() => {
      dom.floatingTimer.hidden = true;
    }, 5500);
  } else {
    dom.floatingTimer.hidden = true;
  }
}

function playKitchenDing() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    [880, 1174.66].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.18, ctx.currentTime + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.16 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.16);
      osc.stop(ctx.currentTime + i * 0.16 + 0.58);
    });
  } catch (_) {}
}

// --------------------------------------------------------------------------
// Event Listeners (Arrows, Keyboard, Swipe, Parallax, Modals)
// --------------------------------------------------------------------------
function bindEvents() {
  dom.nextBtn.addEventListener('click', () => stepHero('next'));
  dom.prevBtn.addEventListener('click', () => stepHero('prev'));

  dom.cookNowBtn.addEventListener('click', () => {
    const dish = state.heroDeck[state.heroIndex];
    if (dish) openRecipeModal(dish.id);
  });

  // Mascot & Random Dice -> jump to random Bengali dish
  const pickRandom = () => {
    const rnd = DISHES[Math.floor(Math.random() * DISHES.length)];
    jumpToDishInHero(rnd.id);
  };
  dom.mascotBtn.addEventListener('click', pickRandom);
  document.querySelector('[data-random-dish]')?.addEventListener('click', pickRandom);

  // Top header pills
  document.querySelector('[data-scroll-catalog]')?.addEventListener('click', () => {
    dom.catalogSection.scrollIntoView({ behavior: 'smooth' });
  });
  dom.scrollCatalogBtn.addEventListener('click', () => {
    dom.catalogSection.scrollIntoView({ behavior: 'smooth' });
  });
  document.querySelectorAll('[data-quick-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.catalogFilter = btn.dataset.quickFilter;
      syncCatalogFilterUI();
      renderCatalog();
      dom.catalogSection.scrollIntoView({ behavior: 'smooth' });
    });
  });

  // Mouse Parallax inside Hero Card
  dom.heroCard.addEventListener('mousemove', (e) => {
    const rect = dom.heroCard.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    dom.root.style.setProperty('--px', `${(nx * 26).toFixed(1)}px`);
    dom.root.style.setProperty('--py', `${(ny * 20).toFixed(1)}px`);
  });

  dom.heroCard.addEventListener('mouseleave', () => {
    dom.root.style.setProperty('--px', '0px');
    dom.root.style.setProperty('--py', '0px');
  });

  // Mobile Touch Swipe on Hero Card
  let touchStartX = 0;
  let touchStartY = 0;
  dom.heroCard.addEventListener(
    'touchstart',
    (e) => {
      touchStartX = e.changedTouches[0].clientX;
      touchStartY = e.changedTouches[0].clientY;
    },
    { passive: true }
  );
  dom.heroCard.addEventListener(
    'touchend',
    (e) => {
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        stepHero(dx < 0 ? 'next' : 'prev');
      }
    },
    { passive: true }
  );

  // Keyboard navigation
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeRecipeModal();
      dom.searchModal.hidden = true;
      dom.savedModal.hidden = true;
      document.body.style.overflow = '';
      return;
    }
    if (!dom.recipeModal.hidden || !dom.searchModal.hidden || !dom.savedModal.hidden) return;
    if (e.key === 'ArrowRight') stepHero('next');
    if (e.key === 'ArrowLeft') stepHero('prev');
  });

  // Catalog Filters & Search
  dom.catalogFilters.querySelectorAll('.filter-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.catalogFilter = chip.dataset.filter;
      syncCatalogFilterUI();
      renderCatalog();
    });
  });

  dom.catalogSearchInput.addEventListener('input', (e) => {
    state.catalogQuery = e.target.value;
    renderCatalog();
  });

  // Recipe Modal Controls
  dom.closeRecipeModal.addEventListener('click', closeRecipeModal);
  dom.recipeModal.addEventListener('click', (e) => {
    if (e.target === dom.recipeModal) closeRecipeModal();
  });
  dom.modalSaveBtn.addEventListener('click', () => {
    if (state.modalDishId) toggleSaveDish(state.modalDishId);
  });
  dom.modalLoadHeroBtn.addEventListener('click', () => {
    const id = state.modalDishId;
    closeRecipeModal();
    if (id) jumpToDishInHero(id);
  });
  dom.modalPrevDish.addEventListener('click', () => {
    const idx = DISHES.findIndex((d) => d.id === state.modalDishId);
    const prev = DISHES[(idx - 1 + DISHES.length) % DISHES.length];
    openRecipeModal(prev.id);
  });
  dom.modalNextDish.addEventListener('click', () => {
    const idx = DISHES.findIndex((d) => d.id === state.modalDishId);
    const next = DISHES[(idx + 1) % DISHES.length];
    openRecipeModal(next.id);
  });

  // Search Overlay
  dom.openSearchBtn.addEventListener('click', () => {
    dom.searchModal.hidden = false;
    document.body.style.overflow = 'hidden';
    renderOverlaySearch('');
    setTimeout(() => dom.overlaySearchInput.focus(), 60);
  });
  dom.closeSearchModal.addEventListener('click', () => {
    dom.searchModal.hidden = true;
    document.body.style.overflow = '';
  });
  dom.searchModal.addEventListener('click', (e) => {
    if (e.target === dom.searchModal) {
      dom.searchModal.hidden = true;
      document.body.style.overflow = '';
    }
  });
  dom.overlaySearchInput.addEventListener('input', (e) => renderOverlaySearch(e.target.value));

  // Saved Modal
  dom.openSavedBtn.addEventListener('click', () => {
    renderSavedModal();
    dom.savedModal.hidden = false;
    document.body.style.overflow = 'hidden';
  });
  dom.closeSavedModal.addEventListener('click', () => {
    dom.savedModal.hidden = true;
    document.body.style.overflow = '';
  });
  dom.savedModal.addEventListener('click', (e) => {
    if (e.target === dom.savedModal) {
      dom.savedModal.hidden = true;
      document.body.style.overflow = '';
    }
  });

  // Timer Stop
  dom.floatingTimerStop.addEventListener('click', () => stopTimer(false));

  // Refit giant Bengali headline on viewport resize/orientation change
  window.addEventListener('resize', () => fitHeroWord());
}

init();
