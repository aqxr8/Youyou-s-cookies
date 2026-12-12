document.addEventListener("DOMContentLoaded", () => {
  initHeroCarousel();
  initQuiz();
  initCart(); 
  init3DHoverEffect(); 
});

function initHeroCarousel() {
  const slides = document.querySelectorAll('.hero-slide');
  const dots = document.querySelectorAll('.hero-dots button');
  const hero = document.querySelector('.hero-carousel');
  
  if (!hero || slides.length === 0) return;

  let currentSlide = 0;
  let slideInterval;
  const intervalTime = 4000;

  function goToSlide(index) {
    slides[currentSlide].classList.remove('active');
    if (dots[currentSlide]) dots[currentSlide].classList.remove('active');
    
    currentSlide = (index + slides.length) % slides.length; 
    
    slides[currentSlide].classList.add('active');
    if (dots[currentSlide]) dots[currentSlide].classList.add('active');
  }

  function nextSlide() { goToSlide(currentSlide + 1); }
  function prevSlide() { goToSlide(currentSlide - 1); }

  function startSlide() {
    slideInterval = setInterval(nextSlide, intervalTime);
  }

  function resetSlide() {
    clearInterval(slideInterval);
    startSlide();
  }

  dots.forEach((dot, index) => {
    dot.addEventListener('click', () => {
      goToSlide(index);
      resetSlide();
    });
  });

  let startX = 0;
  let endX = 0;

  hero.addEventListener('touchstart', (e) => {
    startX = e.touches[0].clientX;
  }, { passive: true });

  hero.addEventListener('touchmove', (e) => {
    endX = e.touches[0].clientX;
  }, { passive: true });

  hero.addEventListener('touchend', () => {
    if (startX === 0 || endX === 0) return;
    
    const diffX = startX - endX;
    
    if (Math.abs(diffX) > 50) {
      if (diffX > 0) nextSlide();
      else prevSlide();
      resetSlide();
    }
    
    startX = 0;
    endX = 0;
  });

  startSlide();
}

function initQuiz() {
  const root = document.getElementById("quiz");
  if (!root) return;

  const startView = document.getElementById("quiz-start");
  const stepView = document.getElementById("quiz-step");
  const resultView = document.getElementById("quiz-result");
  const beginBtn = document.getElementById("quiz-begin");
  const restartBtn = document.getElementById("quiz-restart");
  const progress = document.getElementById("quiz-progress");
  const question = document.getElementById("quiz-q");
  const optionsBox = document.getElementById("quiz-options");
  const resultName = document.getElementById("quiz-name");
  const resultDesc = document.getElementById("quiz-desc");
  const resultLink = document.getElementById("quiz-link");

  const QUIZ = [
    {
      q: "What's your go-to weekend mood?",
      opts: [
        { t: "Cozy vibes with a warm drink", p: "Lotus" },
        { t: "All out indulgence, treating myself!", p: "ExtraChoc" },
        { t: "Keeping it simple and nostalgic", p: "Classic" },
        { t: "A touch of color and elegance", p: "RedVelvet" }
      ]
    },
    {
      q: "If you had to pick a texture, you'd go for:",
      opts: [
        { t: "Caramelized and crunchy", p: "Lotus" },
        { t: "Soft, melt-in-your-mouth", p: "RedVelvet" },
        { t: "Chunky and rich", p: "ExtraChoc" },
        { t: "Perfectly balanced, comforting chew", p: "Classic" }
      ]
    },
    {
      q: "Which treat calls your name?",
      opts: [
        { t: "Something packed with familiar favorites", p: "OreoKinder" },
        { t: "Pure, intense chocolate", p: "ExtraChoc" },
        { t: "Something spiced and sweet", p: "Lotus" },
        { t: "The classic chocolate chip", p: "Classic" }
      ]
    }
  ];

  const RESULTS = {
    Lotus: { name: "Cookies Lotus", price: "15 dh", desc: "Caramelized and crunchy sweetness...", ids: ["lotus-cookie"] },
    OreoKinder: { name: "Oreo or Kinder Cookies", price: "12-13 dh", desc: "You love indulgent treats!...", ids: ["kinder-cookie", "oreo-cookie"] },
    RedVelvet: { name: "Red Velvet Cookies", price: "12 dh", desc: "Soft, melt-in-your-mouth...", ids: ["red-velvet"] },
    Classic: { name: "Classic Cookies", price: "7 dh", desc: "The authentic taste that everyone loves...", ids: ["classic-cookie"] },
    ExtraChoc: { name: "Extra Chocolate Cookies", price: "10 dh", desc: "For true chocolate lovers...", ids: ["extra-chocolate"] }
  };

  // Name, price and address come from the live menu (database), so they never go out of date.
  const resolveResult = (r) => {
    const M = window.YYMenu, anchor = window.YYMenuAnchor || ((x) => x);
    const live = (M && M.byId) ? r.ids.map((id) => M.byId[id]).filter((m) => m && m.available !== false) : [];
    if (!live.length) return { name: r.name, price: r.price, href: "#" + anchor(r.ids[0]), liveIds: [] };
    const prices = live.map((m) => m.price);
    const lo = Math.min(...prices), hi = Math.max(...prices);
    return {
      name: live.length === 1 ? live[0].name : live.map((m) => m.name).join(" or "),
      price: (lo === hi ? lo : lo + "-" + hi) + " dh",
      href: "#" + anchor(live[0].id),
      liveIds: live.map((m) => m.id)
    };
  };

  let step = 0;
  const score = { Lotus: 0, OreoKinder: 0, RedVelvet: 0, Classic: 0, ExtraChoc: 0 };

  const showView = (view) => {
    [startView, stepView, resultView].forEach((v) => (v.hidden = true));
    view.hidden = false;
  };

  const drawStep = () => {
    const q = QUIZ[step];
    progress.textContent = "Question " + (step + 1) + " / " + QUIZ.length;
    question.textContent = q.q;
    optionsBox.innerHTML = "";
    q.opts.forEach((opt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quiz-option";
      btn.textContent = opt.t;
      btn.addEventListener("click", () => {
        score[opt.p] += 1;
        step += 1;
        if (step < QUIZ.length) drawStep();
        else showResult();
      });
      optionsBox.appendChild(btn);
    });
  };

  const showResult = () => {
    const maxScore = Math.max(...Object.values(score));
    const topFlavors = Object.keys(score).filter(flavor => score[flavor] === maxScore);
    const pick = topFlavors[Math.floor(Math.random() * topFlavors.length)];
    
    const base = RESULTS[pick];
    const r = Object.assign({}, base, resolveResult(base));
    resultName.textContent = r.name;
    resultDesc.textContent = r.desc;
    resultLink.textContent = "Check out '" + r.name + "' on the menu for " + r.price + " →";
    resultLink.href = r.href;
    if (window.YYPickMenu) window.YYPickMenu(r.liveIds || []);
    showView(resultView);
  };

  beginBtn.addEventListener("click", () => {
    step = 0;
    Object.keys(score).forEach((k) => (score[k] = 0));
    showView(stepView);
    drawStep();
  });

  restartBtn.addEventListener("click", () => {
    step = 0;
    Object.keys(score).forEach((k) => (score[k] = 0));
    if (window.YYPickMenu) window.YYPickMenu([]);
    showView(startView);
  });

  // The quiz lives on the menu page itself: jump to the card WITHOUT reloading the page.
  resultLink.addEventListener("click", (e) => {
    const target = (resultLink.getAttribute("href") || "").replace(/^#/, "");
    if (!target) return;
    e.preventDefault();
    if (window.YYGoToMenuItem) window.YYGoToMenuItem(target);
  });

  showView(startView);
}

// --- CLOUD-SYNCED CART MECHANIC ---

// ============================================================================
// MENU = the database (collection "menu_items", only the admin can change it).
// The list below is only the FIRST-PAINT / OFFLINE fallback and the data the admin dashboard imports
// with "Import current menu". Prices that customers pay come from the database and are enforced by
// firestore.rules (when the menu lock is on).
// ============================================================================
const DEFAULT_MENU = [{"id": "classic-cookie", "name": "Classic Cookie", "price": 7, "category": "cookies", "desc": "The authentic taste that everyone loves. Simple, good, and comforting.", "image": "assets/images/classic-cookie.webp", "badge": "", "badgeStyle": "", "available": true, "sortOrder": 10, "tags": ["classic", "chocolate"]}, {"id": "classic-brownie", "name": "Classic Brownie", "price": 10, "category": "brownies", "desc": "A rich, ultra-fudgy brownie topped with crushed Oreo and Lotus for the ultimate indulgence.", "image": "assets/images/classic-brownie.webp", "badge": "New Treat", "badgeStyle": "", "available": true, "sortOrder": 20, "tags": ["chocolate", "new"]}, {"id": "monster-cookie", "name": "Monster Cookie", "price": 15, "category": "cookies", "desc": "A playful, bright blue treat packed with sweet surprises and topped with a whole Oreo.", "image": "assets/images/monster-cookie.webp", "badge": "New Flavor", "badgeStyle": "", "available": true, "sortOrder": 30, "tags": ["new"]}, {"id": "kitkat-cookie", "name": "KitKat Cookie", "price": 15, "category": "cookies", "desc": "Our classic thick dough crowned with crispy, melting KitKat bars.", "image": "assets/images/kitkat-cookie.webp", "badge": "New Flavor", "badgeStyle": "", "available": true, "sortOrder": 40, "tags": ["chocolate", "new"]}, {"id": "extra-chocolate", "name": "Extra Chocolate", "price": 10, "category": "cookies", "desc": "For true chocolate lovers. Rich, intense, and super indulgent.", "image": "assets/images/extra-chocolate.webp", "badge": "", "badgeStyle": "", "available": true, "sortOrder": 50, "tags": ["chocolate"]}, {"id": "oreo-cookie", "name": "Oreo Cookie", "price": 12, "category": "cookies", "desc": "Crushed Oreo chunks for a 100% indulgent treat.", "image": "assets/images/oreo-cookie.webp", "badge": "", "badgeStyle": "", "available": true, "sortOrder": 60, "tags": ["chocolate"]}, {"id": "red-velvet", "name": "Red Velvet", "price": 12, "category": "cookies", "desc": "Soft, melt-in-your-mouth, and irresistible. The sweetness of red velvet in every bite.", "image": "assets/images/red-velvet.webp", "badge": "Monthly Special", "badgeStyle": "", "available": true, "sortOrder": 70, "tags": ["monthly special"]}, {"id": "kinder-cookie", "name": "Kinder Cookie", "price": 13, "category": "cookies", "desc": "The unique taste of Kinder chocolate in every bite.", "image": "assets/images/kinder-cookie.webp", "badge": "Monthly Special", "badgeStyle": "", "available": true, "sortOrder": 80, "tags": ["chocolate", "monthly special"]}, {"id": "lotus-cookie", "name": "Lotus Cookie", "price": 15, "category": "cookies", "desc": "Caramelized and crunchy sweetness with an irresistible taste.", "image": "assets/images/lotus-cookie.webp", "badge": "", "badgeStyle": "", "available": true, "sortOrder": 90, "tags": ["caramel"]}, {"id": "10-mini-cookies-box", "name": "10 Mini Cookies Box", "price": 15, "category": "boxes", "desc": "A perfect little sample box of our bite-sized favorites.", "image": "assets/images/mini-box.webp", "badge": "", "badgeStyle": "", "available": true, "sortOrder": 100, "tags": ["box"]}, {"id": "15-mini-cookies-box", "name": "15 Mini Cookies Box", "price": 20, "category": "boxes", "desc": "Our highly requested bite-sized mix. Perfect for gifts or personal cravings.", "image": "assets/images/mini-box.webp", "badge": "Best Choice", "badgeStyle": "box-badge", "available": true, "sortOrder": 110, "tags": ["box", "best seller"]}, {"id": "20-mini-cookies-box", "name": "20 Mini Cookies Box", "price": 27, "category": "boxes", "desc": "Great for sharing with friends, family, or keeping all to yourself!", "image": "assets/images/mini-box.webp", "badge": "", "badgeStyle": "", "available": true, "sortOrder": 120, "tags": ["box"]}, {"id": "30-mini-cookies-box", "name": "30 Mini Cookies Box", "price": 40, "category": "boxes", "desc": "The ultimate party box. Enough sweet treats for everyone.", "image": "assets/images/mini-box.webp", "badge": "Party Size", "badgeStyle": "box-badge", "available": true, "sortOrder": 130, "tags": ["box", "party"]}, {"id": "build-box-5", "name": "Little Box - 5 cookies", "price": 55, "category": "boxes", "desc": "Pick any 5 cookies and we pack them in a cute gift box.", "image": "assets/images/mini-box.webp", "badge": "", "badgeStyle": "", "available": true, "sortOrder": 101, "nameFr": "Petite box - 5 cookies", "nameAr": "علبة صغيرة - 5 بسكويت", "tags": [], "boxSize": 5, "pricing": "fixed"}, {"id": "build-box-9", "name": "Cozy Box - 9 cookies", "price": 95, "category": "boxes", "desc": "Pick any 9 cookies and we pack them in a cute gift box.", "image": "assets/images/mini-box.webp", "badge": "", "badgeStyle": "", "available": true, "sortOrder": 102, "nameFr": "Box cosy - 9 cookies", "nameAr": "علبة دافئة - 9 بسكويت", "tags": [], "boxSize": 9, "pricing": "fixed"}, {"id": "build-box-12", "name": "Big Box - 12 cookies", "price": 120, "category": "boxes", "desc": "Pick any 12 cookies and we pack them in a cute gift box.", "image": "assets/images/mini-box.webp", "badge": "", "badgeStyle": "", "available": true, "sortOrder": 103, "nameFr": "Grande box - 12 cookies", "nameAr": "علبة كبيرة - 12 بسكويت", "tags": [], "boxSize": 12, "pricing": "fixed"}];

const MENU_PROJECT = 'youyous-cookies';
const MENU_KEY = 'AIzaSyCeiG19dex8wZ6TGSjSNe9U2JkqhP0Lbpk'; // public Firebase web key (not a secret)
const MENU_CACHE_KEY = 'youyou_menu_v2';
const MAX_CART_LINES = 5; // the database allows at most 5 different items per order (see firestore.rules)

// Every menu item has an address: menu.html#<anchor>. Items that existed before keep their old anchor
// (so old links and the quiz keep working); new items use their own id.
const LEGACY_ANCHORS = {
  'classic-cookie': 'cookie-classic', 'monster-cookie': 'cookie-monster', 'kitkat-cookie': 'cookie-kitkat',
  'extra-chocolate': 'cookie-extra', 'oreo-cookie': 'cookie-oreo', 'red-velvet': 'cookie-redvelvet',
  'kinder-cookie': 'cookie-kinder', 'lotus-cookie': 'cookie-lotus'
};
const menuAnchor = (id) => LEGACY_ANCHORS[id] || id;
window.YYMenuAnchor = menuAnchor;

const YYMenu = window.YYMenu = { items: [], byId: {}, byName: {}, source: 'default' };

function menuSortItems(list) {
  return list.slice().sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) || String(a.name).localeCompare(String(b.name)));
}

function applyMenu(list, source) {
  YYMenu.items = menuSortItems(list);
  YYMenu.byId = {};
  YYMenu.byName = {};
  YYMenu.items.forEach((it) => { YYMenu.byId[it.id] = it; YYMenu.byName[it.name] = it; });
  YYMenu.source = source;
}

// Firestore REST value -> plain JS value
function menuFromRest(doc) {
  const f = (doc && doc.fields) || {};
  const val = (v) => {
    if (!v) return undefined;
    if ('stringValue' in v) return v.stringValue;
    if ('integerValue' in v) return Number(v.integerValue);
    if ('doubleValue' in v) return Number(v.doubleValue);
    if ('booleanValue' in v) return v.booleanValue;
    return undefined;
  };
  const list = (v) => (v && v.arrayValue && Array.isArray(v.arrayValue.values)) ? v.arrayValue.values.map((x) => x && x.stringValue).filter((t) => typeof t === 'string' && t) : [];
  const id = String(doc.name || '').split('/').pop();
  const price = val(f.price);
  const name = val(f.name);
  if (!id || typeof name !== 'string' || !(price > 0)) return null;
  return {
    id, name, price,
    category: (val(f.category) === 'boxes' || val(f.category) === 'brownies') ? val(f.category) : 'cookies',
    desc: val(f.desc) || '', image: val(f.image) || '',
    nameFr: val(f.nameFr) || '', nameAr: val(f.nameAr) || '', descFr: val(f.descFr) || '', descAr: val(f.descAr) || '',
    badge: val(f.badge) || '', badgeStyle: val(f.badgeStyle) === 'box-badge' ? 'box-badge' : '',
    available: val(f.available) !== false,
    tags: list(f.tags).slice(0, 8),
    boxSize: Number(val(f.boxSize)) || 0,
    pricing: val(f.pricing) === 'percent' ? 'percent' : 'fixed',
    percent: Number(val(f.percent)) || 0,
    minPrice: Number(val(f.minPrice)) || 0,
    maxPrice: Number(val(f.maxPrice)) || 0,
    sortOrder: Number(val(f.sortOrder)) || 0
  };
}

function menuSaveCache(list) {
  try { localStorage.setItem(MENU_CACHE_KEY, JSON.stringify({ t: Date.now(), items: list })); }
  catch (e) {
    try { // quota: keep everything except the big uploaded pictures
      localStorage.setItem(MENU_CACHE_KEY, JSON.stringify({ t: Date.now(), items: list.map((i) => Object.assign({}, i, { image: /^data:/.test(i.image) ? '' : i.image })) }));
    } catch (e2) { /* ignore */ }
  }
}

function menuLoadCache() {
  try {
    const c = JSON.parse(localStorage.getItem(MENU_CACHE_KEY) || 'null');
    if (c && Array.isArray(c.items) && c.items.length) return c.items.filter((i) => i && i.id && i.name && i.price > 0);
  } catch (e) { /* ignore */ }
  return null;
}

async function menuFetchFromDb() {
  const out = [];
  let token = '';
  for (let page = 0; page < 5; page++) {
    const url = 'https://firestore.googleapis.com/v1/projects/' + MENU_PROJECT + '/databases/(default)/documents/menu_items?pageSize=100&key=' + MENU_KEY + (token ? '&pageToken=' + encodeURIComponent(token) : '');
    const r = await fetch(url);
    if (!r.ok) throw new Error('menu http ' + r.status);
    const j = await r.json();
    (j.documents || []).forEach((d) => { const it = menuFromRest(d); if (it) out.push(it); });
    token = j.nextPageToken || '';
    if (!token) break;
  }
  return out;
}

const SAFE_IMG = /^(assets\/images\/[A-Za-z0-9._-]+|data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+)$/;
const menuEsc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));


// ---- TAGS: the admin gives each item tags (chocolate, classic, new ...); customers filter the menu with them ----
const TAG_I18N = {
  'chocolate': { fr: 'chocolat', ar: 'شوكولاتة' }, 'classic': { fr: 'classique', ar: 'كلاسيكي' }, 'new': { fr: 'nouveau', ar: 'جديد' },
  'caramel': { fr: 'caramel', ar: 'كراميل' }, 'nutty': { fr: 'noix', ar: 'مكسرات' }, 'fruity': { fr: 'fruité', ar: 'فواكه' },
  'monthly special': { fr: 'spécial du mois', ar: 'عرض الشهر' }, 'best seller': { fr: 'best-seller', ar: 'الأكثر مبيعاً' },
  'limited': { fr: 'édition limitée', ar: 'كمية محدودة' }, 'box': { fr: 'coffret', ar: 'علبة' }, 'party': { fr: 'fête', ar: 'حفلات' }
};
const TAG_TXT = {
  all: { en: 'All', fr: 'Tout', ar: 'الكل' },
  label: { en: 'Filter the menu', fr: 'Filtrer le menu', ar: 'تصفية القائمة' },
  empty: { en: 'Nothing with this tag yet.', fr: 'Rien avec ce tag pour le moment.', ar: 'لا يوجد شيء بهذا الوسم بعد.' }
};
let menuTag = '';
try { menuTag = String(new URLSearchParams(location.search).get('tag') || '').toLowerCase().slice(0, 20); } catch (e) { /* ignore */ }
const menuTagsOf = (it) => (it && Array.isArray(it.tags)) ? it.tags : [];
const menuTagLabel = (t, L) => (TAG_I18N[t] && TAG_I18N[t][L]) || t;

function renderMenuFilter(L) {
  const bar = document.getElementById('menu-filter');
  if (!bar) return;
  if (menuFilterOff()) menuTag = '';   // the filter is switched off in the dashboard: show everything
  const counts = {};
  const listable = YYMenu.items.filter((it) => !isBuildBoxId(it.id));
  listable.forEach((it) => menuTagsOf(it).forEach((t) => { counts[t] = (counts[t] || 0) + 1; }));
  const tags = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b));
  if (menuTag && !counts[menuTag]) menuTag = '';
  if (!tags.length) { bar.hidden = true; bar.innerHTML = ''; return; }
  bar.hidden = false;
  bar.setAttribute('aria-label', TAG_TXT.label[L] || TAG_TXT.label.en);
  const chip = (tag, label) => '<button type="button" class="tag-chip' + ((menuTag === tag) ? ' active' : '') + '" data-tag="' + menuEsc(tag) + '" aria-pressed="' + (menuTag === tag) + '">' + menuEsc(label) + '</button>';
  bar.innerHTML = chip('', TAG_TXT.all[L] || TAG_TXT.all.en) + tags.map((t) => chip(t, menuTagLabel(t, L))).join('');
  const act = bar.querySelector('.tag-chip.active');   // phones: keep the selected chip visible in the swipe row
  if (act && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = Math.max(0, act.offsetLeft - 16);
}

function menuFilterOff() { return document.documentElement.classList.contains('mf-off-filter'); }

function menuSetTag(tag, scrollToBar) {
  menuTag = menuFilterOff() ? '' : String(tag || '').toLowerCase().slice(0, 20);
  try {
    const u = new URL(location.href);
    if (menuTag) u.searchParams.set('tag', menuTag); else u.searchParams.delete('tag');
    history.replaceState(null, '', u.pathname + u.search + (u.hash && !menuTag ? u.hash : ''));
  } catch (e) { /* ignore */ }
  renderMenuPage();
  if (scrollToBar) { const bar = document.getElementById('menu-filter'); if (bar) bar.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
}
document.addEventListener('click', (e) => {
  const t = e.target.closest && e.target.closest('#menu-filter .tag-chip, .new-menu-card .card-tag');
  if (!t) return;
  menuSetTag(t.getAttribute('data-tag') || '', !!t.classList.contains('card-tag'));
});


// ---- ANNOUNCEMENT LINE: the moving text under the header on the home page. Edited in the dashboard (Announcement tab),
//      stored in site_content/announcement (public read). Used by the home page and by the dashboard preview. ----
const TICKER_SPEEDS = { slow: 35, normal: 60, fast: 95 };   // pixels per second
function renderTicker(track, lines, speed) {
  const clean = (lines || []).map((s) => String(s || '').trim()).filter(Boolean);
  if (!track || !clean.length) return false;
  const li = (t) => '<li>' + menuEsc(t) + '</li>';
  const one = clean.map(li).join('');
  track.style.animation = 'none';
  track.innerHTML = one;
  const box = (track.parentElement && track.parentElement.clientWidth) || window.innerWidth || 1200;
  const reps = Math.max(1, Math.ceil(box / Math.max(1, track.scrollWidth)));
  const half = new Array(reps + 1).join(one);          // enough copies to fill the width ...
  track.innerHTML = half + half;                        // ... twice, so the loop is seamless (the CSS moves it by -50%)
  const px = TICKER_SPEEDS[speed] || TICKER_SPEEDS.normal;
  track.style.animation = '';
  track.style.animationDuration = Math.max(8, (track.scrollWidth / 2) / px) + 's';
  return true;
}
window.YYTicker = { render: renderTicker, speeds: TICKER_SPEEDS };

let lastAnnouncement = null;
function applyAnnouncement(a) {
  const bar = document.querySelector('.ticker');
  if (!bar || !a) return;
  lastAnnouncement = a;
  const track = bar.querySelector('.ticker-track');
  const admin = !!window.YYIsAdmin;
  bar.classList.remove('ticker-off');
  if (a.enabled === false) {
    if (!admin) { bar.hidden = true; return; }
    // the admin still sees a slim bar so the Edit button stays reachable
    bar.hidden = false; bar.classList.add('ticker-off');
    track.style.animation = 'none'; track.innerHTML = '<li>The announcement bar is switched off (visitors do not see it)</li>';
  } else {
    bar.hidden = false;
    if (!renderTicker(track, a.items, a.speed) && !(a.items && a.items.length)) { if (!admin) { bar.hidden = true; return; } }
  }
  // admin only: a small Edit button that opens the dashboard on the Announcement tab
  if (admin && !bar.querySelector('.ticker-edit')) {
    const link = document.createElement('a');
    link.className = 'ticker-edit';
    link.href = 'admin.html#announcement';
    link.textContent = 'Edit';
    link.setAttribute('data-i18n-skip', '');
    bar.appendChild(link);
  }
}
window.addEventListener('yy:admin', () => { if (lastAnnouncement) applyAnnouncement(lastAnnouncement); });
function loadAnnouncement() {
  const bar = document.querySelector('.ticker');
  if (!bar) return;
  let cached = null;
  try { cached = JSON.parse(localStorage.getItem('yy_announce_v1') || 'null'); } catch (e) { /* ignore */ }
  const fallback = Array.from(bar.querySelectorAll('.ticker-track li')).map((li) => li.textContent);
  applyAnnouncement(cached || { enabled: true, speed: 'normal', items: fallback });
  const url = 'https://firestore.googleapis.com/v1/projects/' + MENU_PROJECT + '/databases/(default)/documents/site_content/announcement?key=' + MENU_KEY;
  fetch(url).then((r) => (r.status === 404 ? null : r.ok ? r.json() : Promise.reject(r.status))).then((doc) => {
    if (!doc || !doc.fields) return;   // nothing saved yet: keep the default lines
    const fl = doc.fields;
    const a = {
      enabled: !(fl.enabled && fl.enabled.booleanValue === false),
      speed: fl.speed && fl.speed.stringValue,
      items: ((fl.items && fl.items.arrayValue && fl.items.arrayValue.values) || []).map((v) => v.stringValue).filter((t) => typeof t === 'string')
    };
    try { localStorage.setItem('yy_announce_v1', JSON.stringify(a)); } catch (e) { /* ignore */ }
    applyAnnouncement(a);
  }).catch(() => { /* offline: keep what is shown */ });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', loadAnnouncement); else loadAnnouncement();

// ---- MENU FEATURES: the admin switches parts of the menu page on/off (database: site_content/menu_features, public read) ----
const MENU_FEATURE_KEYS = ['boxBuilder', 'filter', 'cardTags', 'miniBoxes', 'extras', 'sidebar', 'quiz'];
function applyMenuFeatures(flags) {
  const root = document.documentElement;
  MENU_FEATURE_KEYS.forEach((k) => root.classList.toggle('mf-off-' + k, flags && flags[k] === false));
  if (typeof renderMenuPage === 'function' && document.getElementById('cookies')) renderMenuPage();
}
function loadMenuFeatures() {
  if (!document.getElementById('cookies')) return;   // only the menu page uses them
  const url = 'https://firestore.googleapis.com/v1/projects/' + MENU_PROJECT + '/databases/(default)/documents/site_content/menu_features?key=' + MENU_KEY;
  fetch(url).then((r) => (r.status === 404 ? { fields: {} } : r.ok ? r.json() : Promise.reject(r.status))).then((doc) => {
    const flags = {};
    MENU_FEATURE_KEYS.forEach((k) => { const v = doc.fields && doc.fields[k]; flags[k] = !(v && v.booleanValue === false); });
    try { localStorage.setItem('yy_menu_features_v1', JSON.stringify(flags)); } catch (e) { /* ignore */ }
    applyMenuFeatures(flags);
  }).catch(() => { /* offline: keep the last known state */ });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', loadMenuFeatures); else loadMenuFeatures();

function renderMenuPage() {
  const cookiesGrid = document.getElementById('cookies');
  const boxesGrid = document.getElementById('boxes-grid');
  const browniesGrid = document.getElementById('brownies-grid');   // optional: only the menu page has it
  if (!cookiesGrid || !boxesGrid) return;
  const L = (window.YYLang && window.YYLang()) || 'en';
  const SOLD = { en: 'Sold out', fr: 'Épuisé', ar: 'نفد' };
  renderMenuFilter(L);
  const card = (it) => {
    // custom French / Arabic text (set in the dashboard) wins; otherwise English, which the site translates itself when it knows it
    const nameX = L === 'fr' ? it.nameFr : L === 'ar' ? it.nameAr : '';
    const descX = L === 'fr' ? it.descFr : L === 'ar' ? it.descAr : '';
    const title = nameX ? '<h3 data-i18n-skip>' + menuEsc(nameX) + '</h3>' : '<h3>' + menuEsc(it.name) + '</h3>';
    const descHtml = descX ? '<p class="desc" data-i18n-skip>' + menuEsc(descX) + '</p>' : '<p class="desc">' + menuEsc(it.desc) + '</p>';
    const img = SAFE_IMG.test(it.image || '') ? it.image : (it.category === 'brownies' ? 'assets/images/classic-brownie.webp' : 'assets/images/classic-cookie.webp');
    const badge = it.badge ? '<span class="badge' + (it.badgeStyle ? ' ' + menuEsc(it.badgeStyle) : '') + '">' + menuEsc(it.badge) + '</span>' : '';
    const btn = it.available === false
      ? '<button class="add-to-box-btn" type="button" disabled data-i18n-skip style="opacity:.55;cursor:not-allowed">' + SOLD[L] + '</button>'
      : '<button class="add-to-box-btn add-to-cart" data-id="' + menuEsc(it.id) + '" data-name="' + menuEsc(it.name) + '" data-price="' + menuEsc(it.price) + '">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path d="M8 1a2.5 2.5 0 0 1 2.5 2.5V4h-5v-.5A2.5 2.5 0 0 1 8 1zm3.5 3v-.5a3.5 3.5 0 1 0-7 0V4H1v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V4h-3.5zM2 5h12v9a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5z"/><path d="M8 7.5a.5.5 0 0 1 .5.5v1.5H10a.5.5 0 0 1 0 1H8.5V12a.5.5 0 0 1-1 0v-1.5H6a.5.5 0 0 1 0-1h1.5V8a.5.5 0 0 1 .5-.5z"/></svg> Add to Box</button>';
    const tagsHtml = menuTagsOf(it).length ? '<div class="card-tags" data-i18n-skip>' + menuTagsOf(it).map((t) => '<button type="button" class="card-tag" data-tag="' + menuEsc(t) + '">' + menuEsc(menuTagLabel(t, L)) + '</button>').join('') + '</div>' : '';
    return '<div class="new-menu-card reveal visible" id="' + menuEsc(menuAnchor(it.id)) + '" data-menu-id="' + menuEsc(it.id) + '"><div class="card-img"><img src="' + menuEsc(img) + '" alt="' + menuEsc(it.name) + '" loading="lazy" decoding="async">' + badge + '</div>' +
      '<div class="card-info"><div class="card-header">' + title + '<span class="price">' + menuEsc(it.price) + ' DH</span></div>' +
      descHtml + tagsHtml + btn + '</div></div>';
  };
  const listableAll = YYMenu.items.filter((i) => !isBuildBoxId(i.id));
  const shown = menuTag ? listableAll.filter((i) => menuTagsOf(i).indexOf(menuTag) !== -1) : listableAll;
  const cookieList = shown.filter((i) => i.category === 'cookies');
  const boxList = shown.filter((i) => i.category === 'boxes');
  const brownieList = shown.filter((i) => i.category === 'brownies');
  cookiesGrid.innerHTML = cookieList.map(card).join('');
  if (browniesGrid) browniesGrid.innerHTML = brownieList.map(card).join('');
  boxesGrid.innerHTML = boxList.map(card).join('');
  // while a tag is active: hide the empty sections (and the fixed "Flavours & Extras" block, which has no tags)
  const hide = (el, on) => { if (el) el.classList.toggle('tag-hide', !!on); };
  hide(cookiesGrid.previousElementSibling, menuTag && !cookieList.length); hide(cookiesGrid, menuTag && !cookieList.length);
  hide(boxesGrid.previousElementSibling, menuTag && !boxList.length); hide(boxesGrid, menuTag && !boxList.length);
  // Brownies section: hidden whenever it has no items (all removed, or none match the active tag)
  if (browniesGrid) { hide(browniesGrid.previousElementSibling, !brownieList.length); hide(browniesGrid, !brownieList.length); }
  const extrasHead = boxesGrid.nextElementSibling, extrasGrid = extrasHead && extrasHead.nextElementSibling;
  hide(extrasHead, menuTag); hide(extrasGrid, menuTag);
  const empty = document.getElementById('menu-filter-empty');
  if (empty) { empty.hidden = !(menuTag && !shown.length); empty.textContent = TAG_TXT.empty[L] || TAG_TXT.empty.en; }
  if (typeof init3DHoverEffect === 'function') init3DHoverEffect();
  menuApplyPicked();
  menuScrollToHash(false);
}

// ---- "your match" glow (quiz) ----
let menuPicked = [];
function menuApplyPicked() {
  document.querySelectorAll('.new-menu-card[data-menu-id]').forEach((card) => {
    card.classList.toggle('menu-picked', menuPicked.indexOf(card.getAttribute('data-menu-id')) !== -1);
  });
}
window.YYPickMenu = function (ids) { menuPicked = Array.isArray(ids) ? ids.slice() : []; menuApplyPicked(); };

// scroll to a card on THIS page (smooth, no reload) and flash it
window.YYGoToMenuItem = function (key) {
  const hit = YYMenu.byId[key];
  if (menuTag && hit && menuTagsOf(hit).indexOf(menuTag) === -1) menuSetTag('');
  const el = document.getElementById(key) || (hit && document.getElementById(menuAnchor(hit.id)));
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.add('menu-flash');
  setTimeout(() => el.classList.remove('menu-flash'), 2600);
  try { history.replaceState(null, '', '#' + el.id); } catch (e) { /* ignore */ }
};

let menuHashDone = false;
function menuScrollToHash(force) {
  if (menuHashDone && !force) return;
  const raw = (location.hash || '').replace(/^#/, '');
  if (!raw) return;
  let key = raw;
  try { key = decodeURIComponent(raw); } catch (e) { /* keep raw */ }
  let el = document.getElementById(key);
  if (!el) { // also accept the database id (menu.html#lotus-cookie)
    const hit = YYMenu.byId[key];
    if (hit && menuTag && menuTagsOf(hit).indexOf(menuTag) === -1) { menuSetTag(''); return; }   // hidden by the tag filter: show everything again
    if (hit) el = document.getElementById(menuAnchor(hit.id));
  }
  if (!el || !el.classList.contains('new-menu-card')) return;
  menuHashDone = true;
  setTimeout(() => {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('menu-flash');
    setTimeout(() => el.classList.remove('menu-flash'), 2600);
  }, 150);
}
window.addEventListener('hashchange', () => menuScrollToHash(true));

// prices shown on other pages (homepage cards): <span data-menu-price="item-id"> and data-menu-price-from="boxes"
function menuApplyPrices() {
  document.querySelectorAll('[data-menu-price]').forEach((el) => {
    const m = YYMenu.byId[el.getAttribute('data-menu-price')];
    if (m && m.available !== false) el.textContent = m.price + 'dh';
  });
  document.querySelectorAll('[data-menu-price-from]').forEach((el) => {
    const cat = el.getAttribute('data-menu-price-from');
    const prices = YYMenu.items.filter((i) => i.category === cat && i.available !== false).map((i) => i.price);
    if (prices.length) el.textContent = 'From ' + Math.min.apply(null, prices) + 'dh';
  });
}

function menuChanged() {
  window.dispatchEvent(new CustomEvent('menu-updated'));
  renderMenuPage();
  menuApplyPrices();
}
document.addEventListener('DOMContentLoaded', menuApplyPrices);
document.addEventListener('yy:langchange', renderMenuPage); // custom French/Arabic item text

// 1) paint at once from the saved copy (or the built-in list)  2) refresh from the database
applyMenu(menuLoadCache() || DEFAULT_MENU, menuLoadCache() ? 'cache' : 'default');
document.addEventListener('DOMContentLoaded', renderMenuPage);
YYMenu.ready = (async () => {
  try {
    const list = await menuFetchFromDb();
    if (list.length) { applyMenu(list, 'db'); menuSaveCache(list); menuChanged(); }
  } catch (e) { console.warn('[menu] could not load the menu from the database, using the saved copy:', e); }
})();
window.YYMenuDefaults = DEFAULT_MENU;

// ---- BUILD-A-BOX: "build-box-5 / -9 / -12" are normal menu items (price editable in the dashboard);
//      the cookies the customer picks travel with the cart line (line.box.picks) and are written into the order line's name ----
const BUILD_BOX_ID = /^build-box-[A-Za-z0-9_-]{1,40}$/;
function isBuildBoxId(id) { return BUILD_BOX_ID.test(String(id || '')); }
// how many cookies fit in this box: the "boxSize" saved by the admin (old items: the number in the id)
function buildBoxSize(id) {
  if (!isBuildBoxId(id)) return 0;
  const it = YYMenu.byId[id];
  if (it && it.boxSize > 0) return it.boxSize;
  const m = /^build-box-(\d{1,2})$/.exec(String(id));
  return m ? parseInt(m[1], 10) : 0;
}
// "fixed" boxes cost the price set in the dashboard; "percent" boxes cost (price of the picked cookies) x percent
function boxUsable(it) { return !!it && (it.pricing !== 'percent' || (it.percent > 0 && it.minPrice > 0 && it.maxPrice >= it.minPrice)); }
function boxPrice(it, picks) {
  if (!it) return 0;
  if (it.pricing !== 'percent') return it.price;
  let sum = 0;
  (picks || []).forEach((p) => { const c = YYMenu.byId[p.id]; if (c) sum += c.price * p.qty; });
  return Math.round(sum * it.percent / 100);
}
window.YYBoxUsable = boxUsable;
window.YYBoxPrice = boxPrice;
window.YYBuildBoxSize = buildBoxSize;
function cleanBoxPicks(picks, size) {
  if (!Array.isArray(picks) || !size) return null;
  const map = {};
  let total = 0;
  for (let k = 0; k < picks.length; k++) {
    const p = picks[k];
    if (!p || typeof p.id !== 'string') return null;
    const it = YYMenu.byId[p.id];
    const q = parseInt(p.qty, 10);
    if (!it || it.category !== 'cookies' || it.available === false || !(q >= 1)) return null;
    map[p.id] = (map[p.id] || 0) + q;
    total += q;
  }
  if (total !== size) return null;
  return Object.keys(map).sort().map((id) => ({ id: id, qty: map[id] }));
}
const boxSig = (picks) => picks.map((p) => p.id + ':' + p.qty).join('|');
function boxLabel(item) {
  if (!item || !item.box || !Array.isArray(item.box.picks)) return item ? item.name : '';
  const parts = item.box.picks.map((p) => { const it = YYMenu.byId[p.id]; return p.qty + 'x ' + (it ? it.name : p.id); });
  return item.name + ': ' + parts.join(', ');
}
window.YYBoxLabel = boxLabel;

function menuLookup(idOrName, name) {
  return (idOrName && YYMenu.byId[idOrName]) || (name && YYMenu.byName[name]) || null;
}

function sanitizeCart(raw) {
  const out = [];
  if (!Array.isArray(raw)) return out;
  raw.forEach((item) => {
    if (!item || typeof item.name !== 'string') return;
    const m = menuLookup(typeof item.id === 'string' ? item.id : '', item.name);
    if (!m || m.available === false) return;
    const qty = Math.min(99, Math.max(1, parseInt(item.quantity, 10) || 1));
    const bsize = buildBoxSize(m.id);
    if (bsize) {   // a custom box: keep it only if its picks are still valid, and never merge boxes with different picks
      const picks = cleanBoxPicks(item.box && item.box.picks, bsize);
      if (!picks || !boxUsable(m)) return;
      const same = out.find((i) => i.id === m.id && i.box && boxSig(i.box.picks) === boxSig(picks));
      if (same) { same.quantity = Math.min(99, same.quantity + qty); same.price = boxPrice(m, picks); }
      else if (out.length < MAX_CART_LINES) out.push({ id: m.id, name: m.name, price: boxPrice(m, picks), quantity: qty, box: { picks: picks } });
      return;
    }
    const existing = out.find((i) => i.id === m.id);
    if (existing) existing.quantity = Math.min(99, existing.quantity + qty);
    else if (out.length < MAX_CART_LINES) out.push({ id: m.id, name: m.name, price: m.price, quantity: qty });
  });
  return out;
}

function readStoredCart() {
  try {
    return sanitizeCart(JSON.parse(localStorage.getItem('youyou_cart') || '[]'));
  } catch (e) {
    return [];
  }
}

function initCart() {
  let cart = readStoredCart();
  window.cart = cart;

  const cartPanel = document.getElementById('cart-panel');
  const cartOverlay = document.getElementById('cart-overlay');
  const cartItemsList = document.getElementById('cart-items');
  const cartTotal = document.getElementById('cart-total');
  const cartFooter = document.getElementById('cart-footer');
  const checkoutBtn = document.getElementById('checkout-btn');
  const clearBtn = document.getElementById('clear-cart-btn');
  
  window.openBoxModal = function() {
    if (cartPanel) {
      cartPanel.classList.add('open');
      if (cartOverlay) cartOverlay.classList.add('show');
    } else {
      window.location.href = "menu.html";
    }
  };

  window.closeCart = function() {
    if (cartPanel) cartPanel.classList.remove('open');
    if (cartOverlay) cartOverlay.classList.remove('show');
  };

  if (cartOverlay) {
    cartOverlay.addEventListener('click', window.closeCart);
  }

  window.addEventListener('cart-synced', () => {
    cart = readStoredCart();
    window.cart = cart;
    updateCartUI();
  });

  // The menu changed in the database (price / item removed / sold out): re-price the box right away.
  window.addEventListener('menu-updated', () => {
    cart = sanitizeCart(cart);
    window.cart = cart;
    saveCart();
  });

  document.addEventListener('click', (e) => {
    const button = e.target.closest('.add-to-cart');
    if (!button) return;

    const m = menuLookup(button.getAttribute('data-id'), button.getAttribute('data-name'));
    if (!m || m.available === false) return;
    const name = m.name;
    
    const existing = cart.find(i => i.id === m.id && !i.box);
    if (existing) {
      existing.quantity = Math.min(99, existing.quantity + 1);
    } else {
      if (cart.length >= MAX_CART_LINES) {
        alert('You can order up to ' + MAX_CART_LINES + ' different items at a time. Please place a second order for the rest, thank you!');
        return;
      }
      cart.push({ id: m.id, name: m.name, price: m.price, quantity: 1 });
    }
    
    saveCart();

    const rect = button.getBoundingClientRect();
    flyCookie(rect.left + rect.width / 2, rect.top + rect.height / 2);

    const toast = document.createElement('div');
    toast.textContent = `Added ${name} to your box!`;
    toast.setAttribute('role', 'status');
    toast.style.cssText = `
      position: fixed; bottom: calc(24px + env(safe-area-inset-bottom, 0px)); left: 50%; transform: translate(-50%, 20px); 
      width: max-content; max-width: calc(100vw - 32px); text-align: center; pointer-events: none; 
      background: var(--caramel); color: white; padding: 12px 24px; border-radius: 999px; 
      box-shadow: 0 10px 30px rgba(0,0,0,0.25); font-weight: 600; z-index: 2000;
      transition: opacity 0.3s, transform 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275); opacity: 0;
    `;
    document.body.appendChild(toast);

    requestAnimationFrame(() => {
      toast.style.transform = 'translate(-50%, 0)';
      toast.style.opacity = '1';
    });
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translate(-50%, 20px)';
      setTimeout(() => toast.remove(), 300);
    }, 2000);
  });

  // used by the box builder (assets/js/box-builder.js)
  window.YYAddBoxToCart = function (boxId, picks) {
    const m = YYMenu.byId[boxId];
    const size = buildBoxSize(boxId);
    if (!m || m.available === false || !size || !boxUsable(m)) return false;
    const clean = cleanBoxPicks(picks, size);
    if (!clean) return false;
    const existing = cart.find((i) => i.id === m.id && i.box && boxSig(i.box.picks) === boxSig(clean));
    if (existing) {
      existing.quantity = Math.min(99, existing.quantity + 1);
    } else {
      if (cart.length >= MAX_CART_LINES) {
        alert('You can order up to ' + MAX_CART_LINES + ' different items at a time. Please place a second order for the rest, thank you!');
        return false;
      }
      cart.push({ id: m.id, name: m.name, price: boxPrice(m, clean), quantity: 1, box: { picks: clean } });
    }
    saveCart();
    return true;
  };

  function flyCookie(startX, startY) {
    const cookie = document.createElement('div');
    cookie.className = 'flying-cookie';
    cookie.style.left = startX + 'px';
    cookie.style.top = startY + 'px';
    document.body.appendChild(cookie);

    const cartIcon = document.getElementById('nav-cart-icon');
    const cartRect = cartIcon ? cartIcon.getBoundingClientRect() : { left: window.innerWidth - 60, top: 20 };

    void cookie.offsetWidth; 

    cookie.style.left = (cartRect.left + 5) + 'px';
    cookie.style.top = (cartRect.top + 5) + 'px';
    cookie.style.transform = 'scale(0.1) rotate(180deg)';
    cookie.style.opacity = '0';

    setTimeout(() => {
      cookie.remove();
      if(cartIcon) {
        cartIcon.classList.add('cart-pop'); 
        setTimeout(() => cartIcon.classList.remove('cart-pop'), 400);
      }
    }, 600);
  }

  async function saveCart() {
    try { localStorage.setItem('youyou_cart', JSON.stringify(cart)); } catch (e) { /* storage unavailable */ }
    updateCartUI();

    if (window.currentUserObj) {
      try {
        const { getFirestore, doc, updateDoc } = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
        const db = getFirestore();
        await updateDoc(doc(db, "users", window.currentUserObj.uid), { cart: cart });
      } catch (err) {
        console.warn("Unable to sync cart to cloud:", err);
      }
    }
  }

  window.updateQuantity = function(index, change) {
    if (!cart[index]) return;
    cart[index].quantity = Math.min(99, cart[index].quantity + change);
    if (cart[index].quantity <= 0) {
      cart.splice(index, 1);
    }
    saveCart();
  };

  window.updateCartUI = function() {
    const cartBadge = document.getElementById('cart-badge');
    let totalItemCount = 0;
    cart.forEach(item => {
      totalItemCount += item.quantity;
    });

    if (cartBadge) {
      if (totalItemCount > 0) {
        cartBadge.textContent = totalItemCount;
        cartBadge.style.display = 'flex';
      } else {
        cartBadge.style.display = 'none';
      }
    }

    if (!cartItemsList) return;

    let subtotal = 0;
    cart.forEach(item => {
      subtotal += (item.price * item.quantity);
    });

    const STANDARD_DELIVERY_FEE = 15;
    const FREE_SHIPPING_THRESHOLD = 100;
    const deliveryFee = subtotal === 0 ? 0 : (subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_DELIVERY_FEE);
    
    // ====== PROMO CODE MATH INTEGRATION ======
    let totalDiscount = 0;
    let freeItemText = "";
    
    const discountRow = document.getElementById("cart-discount-row");
    const discountAmountEl = document.getElementById("cart-discount-amount");
    const appliedPromoNameEl = document.getElementById("applied-promo-name");

    if (window.activePromo) {
      if (window.activePromo.minAmount && subtotal < window.activePromo.minAmount) {
        window.activePromo = null;
        const promoMsg = document.getElementById('promo-message');
        if(promoMsg) {
            promoMsg.textContent = "Promo removed (minimum amount not met).";
            promoMsg.className = "promo-message error";
            promoMsg.style.display = "block";
            promoMsg.style.color = "#c62828";
        }
        if(discountRow) discountRow.style.display = "none";
      } else {
        if(discountRow) discountRow.style.display = "flex";
        if(appliedPromoNameEl) appliedPromoNameEl.textContent = window.activePromo.code;
        
        if (window.activePromo.type === 'discount_percent') {
          totalDiscount = subtotal * (parseFloat(window.activePromo.value) / 100);
          if(discountAmountEl) discountAmountEl.textContent = "-" + totalDiscount.toFixed(2) + " DH";
        } else if (window.activePromo.type === 'discount_fixed') {
          totalDiscount = parseFloat(window.activePromo.value);
          if (totalDiscount > subtotal) totalDiscount = subtotal; 
          if(discountAmountEl) discountAmountEl.textContent = "-" + totalDiscount.toFixed(2) + " DH";
        } else if (window.activePromo.type === 'free_item') {
          freeItemText = window.activePromo.value;
          if(discountAmountEl) discountAmountEl.textContent = "" + freeItemText;
        }
      }
    } else {
      if(discountRow) discountRow.style.display = "none";
    }

    let finalTotal = (subtotal - totalDiscount) + deliveryFee;
    if (finalTotal < 0) finalTotal = 0;

    let tracker = document.getElementById('shipping-tracker');
    
    if (!tracker && cartItemsList.parentElement) {
      tracker = document.createElement('div');
      tracker.id = 'shipping-tracker';
      tracker.className = 'shipping-tracker';
      
      const cartBody = cartItemsList.parentElement;
      cartBody.parentNode.insertBefore(tracker, cartBody);
    }

    if (tracker) {
      if (cart.length === 0) {
        tracker.style.display = 'none';
      } else {
        tracker.style.display = 'flex';
        const progressPercentage = Math.min((subtotal / FREE_SHIPPING_THRESHOLD) * 100, 100);
        const amountLeft = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
        
        if (subtotal >= FREE_SHIPPING_THRESHOLD) {
          tracker.innerHTML = `
            <div class="shipping-text shipping-success">Congratulations! Free delivery unlocked.</div>
            <div class="shipping-bar-bg">
              <div class="shipping-bar-fill success" style="width: 100%;"></div>
            </div>
          `;
        } else {
          tracker.innerHTML = `
            <div class="shipping-text">Add <span>${amountLeft} DH</span> to get free delivery!</div>
            <div class="shipping-bar-bg">
              <div class="shipping-bar-fill" style="width: ${progressPercentage}%;"></div>
            </div>
          `;
        }
      }
    }

    cartItemsList.innerHTML = '';

    if (cart.length === 0) {
      cartItemsList.innerHTML = `
        <div class="cart-empty">
          <div class="cart-empty-icon"><svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 8v13H3V8"/><path d="M1 3h22v5H1z"/><path d="M10 12h4"/></svg></div>
          <h4 style="color: var(--brown); font-size: 1.4rem; margin-bottom: 10px; font-family: 'Cormorant Garamond', serif; font-weight: 700;">Your box is empty!</h4>
          <p>It looks like you haven't added any sweet treats yet.</p>
          <button onclick="window.openBoxModal(); window.location.href='menu.html'" class="btn btn-dark" style="margin-top: 20px;">Explore Menu</button>
        </div>
      `;
      if(cartFooter) cartFooter.style.display = 'none';
    } else {
      if(cartFooter) cartFooter.style.display = 'block';
      
      cart.forEach((item, index) => {
        const itemTotal = item.price * item.quantity;
        
        const li = document.createElement('li');
        li.className = 'cart-item-row';
        li.innerHTML = `
          <div class="cart-item-info">
            <div class="cart-item-title"></div>
            <div class="cart-item-price">${itemTotal} DH <span style="font-size:0.8rem; opacity:0.7;">(${item.price} DH each)</span></div>
          </div>
          <div class="qty-controls">
            <button onclick="window.updateQuantity(${index}, -1)" class="qty-btn" title="Remove" aria-label="Remove one">&minus;</button>
            <span class="qty-val">${item.quantity}</span>
            <button onclick="window.updateQuantity(${index}, 1)" class="qty-btn" title="Add" aria-label="Add one">&plus;</button>
          </div>
        `;
        li.querySelector('.cart-item-title').textContent = item.name;
        if (item.box && Array.isArray(item.box.picks)) {
          const ul = document.createElement('ul');
          ul.className = 'cart-box-picks';
          ul.setAttribute('data-i18n-skip', '');
          item.box.picks.forEach((p) => {
            const it = YYMenu.byId[p.id];
            const row = document.createElement('li');
            row.textContent = p.qty + ' x ' + (it ? it.name : p.id);
            ul.appendChild(row);
          });
          li.querySelector('.cart-item-info').insertBefore(ul, li.querySelector('.cart-item-price'));
        }
        cartItemsList.appendChild(li);
      });

      const existingFeeRow = document.getElementById('cart-delivery-fee-row');
      if (existingFeeRow) existingFeeRow.remove();

      const totalRowEl = document.querySelector('.cart-total-row');
      if (totalRowEl && totalRowEl.parentNode) {
        const feeRow = document.createElement('div');
        feeRow.id = 'cart-delivery-fee-row';
        feeRow.style.cssText = 'display: flex; justify-content: space-between; font-size: 0.9rem; color: var(--brown-soft); margin-bottom: 8px;';
        feeRow.innerHTML = `<span>Delivery:</span><span>${deliveryFee === 0 ? '<strong style="color: #57a05f;">Free</strong>' : deliveryFee + ' DH'}</span>`;
        totalRowEl.parentNode.insertBefore(feeRow, totalRowEl);
      }
    }
    
    if (cartTotal) cartTotal.textContent = finalTotal.toFixed(2);
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      cart = [];
      saveCart();
    });
  }

  let confirmModal = document.getElementById('checkout-confirm-modal');
  
  if (!confirmModal) {
    confirmModal = document.createElement('div');
    confirmModal.id = 'checkout-confirm-modal';
    confirmModal.className = 'confirm-modal-overlay';
    confirmModal.style.cssText = 'display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.6); z-index: 3000; place-items: center; backdrop-filter: blur(4px);';
    confirmModal.innerHTML = `
      <div class="confirm-modal-content" style="background: var(--cream); padding: 25px; border-radius: 16px; width: 90%; max-width: 400px; box-shadow: 0 20px 40px rgba(0,0,0,0.2);">
        <div class="confirm-modal-header" style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(74,55,40,0.1); padding-bottom: 15px; margin-bottom: 15px;">
          <h3 style="font-family: 'Cormorant Garamond', serif; font-size: 1.5rem; color: var(--brown); margin: 0;">Confirm Order</h3>
          <button id="close-confirm-modal" style="background: none; border: none; font-size: 1.5rem; cursor: pointer; color: var(--brown);">&times;</button>
        </div>
        <div class="confirm-order-summary">
          <strong style="color: var(--brown);">Items Summary:</strong>
          <pre id="confirm-items-summary" style="font-family: inherit; white-space: pre-wrap; margin: 8px 0; color: var(--brown); font-size: 0.95rem; line-height: 1.4;"></pre>
          
          <div id="confirm-real-price-summary" style="font-size: 0.95rem; color: var(--brown-soft); text-decoration: line-through; display: none;"></div>
          <div id="confirm-promo-summary" style="font-size: 0.95rem; color: #57a05f; font-weight: bold; display: none;"></div>
          
          <div id="confirm-delivery-summary" style="font-size: 0.85rem; color: var(--brown-soft); margin-top: 5px;"></div>
          <div style="text-align: right; font-weight: bold; color: var(--caramel); font-size: 1.1rem; border-top: 1px dashed rgba(74,55,40,0.2); padding-top: 10px; margin-top: 10px;">
            New Price: <span id="confirm-total-price">0 DH</span>
          </div>
        </div>
        <div style="margin-top: 15px;">
          <label for="confirm-phone-input" style="display:block; margin-bottom:5px; color:var(--brown); font-weight:600; font-size: 0.9rem;">Phone Number (WhatsApp):</label>
          <input type="tel" id="confirm-phone-input" style="width:100%; padding:12px; border:1px solid rgba(74,55,40,0.2); border-radius:8px; font-family:inherit; background: #fff; color: var(--brown);" placeholder="+212 6XX-XXXXXX" required>
        </div>
        <div style="margin-top: 15px; margin-bottom: 20px;">
          <label for="confirm-address-input" style="display:block; margin-bottom:5px; color:var(--brown); font-weight:600; font-size: 0.9rem;">Delivery Address in Settat:</label>
          <textarea id="confirm-address-input" style="width:100%; padding:12px; border:1px solid rgba(74,55,40,0.2); border-radius:8px; font-family:inherit; background: #fff; color: var(--brown); min-height:80px; resize: vertical;" placeholder="Neighborhood, street, building..."></textarea>
        </div>
        <button id="confirm-submit-order" class="btn btn-dark" style="width:100%; padding: 14px; font-size: 1.1rem; background: var(--caramel); border-color: var(--caramel);">Confirm Order</button>
        <p style="margin: 10px 0 0; text-align: center; font-size: .78rem; color: var(--brown-soft);">By confirming you accept our <a href="privacy.html" target="_blank" rel="noopener" style="color: var(--caramel); font-weight: 700;">Privacy Policy</a>.</p>
      </div>
    `;
    document.body.appendChild(confirmModal);
  }

  const confirmList = document.getElementById('confirm-items-summary');
  const confirmRealPriceSummary = document.getElementById('confirm-real-price-summary');
  const confirmPromoSummary = document.getElementById('confirm-promo-summary');
  const confirmDeliverySummary = document.getElementById('confirm-delivery-summary');
  const confirmTotal = document.getElementById('confirm-total-price');
  const confirmCloseBtn = document.getElementById('close-confirm-modal');
  let confirmSubmitBtn = document.getElementById('confirm-submit-order');
  const confirmAddressInput = document.getElementById('confirm-address-input');

  if (checkoutBtn) {
    checkoutBtn.addEventListener('click', () => {
      if (cart.length === 0) return;
      window.closeCart();

      let subtotal = 0;
      let summaryText = "";
      cart.forEach(item => {
        const itemTotal = item.price * item.quantity;
        summaryText += `• ${item.quantity}x ${item.box ? boxLabel(item) : item.name} (${itemTotal} DH)\n`;
        subtotal += itemTotal;
      });

      let totalDiscount = 0;
      let freeItemText = "";
      if (window.activePromo && (!window.activePromo.minAmount || subtotal >= window.activePromo.minAmount)) {
         if (window.activePromo.type === 'discount_percent') {
            totalDiscount = subtotal * (parseFloat(window.activePromo.value) / 100);
         } else if (window.activePromo.type === 'discount_fixed') {
            totalDiscount = parseFloat(window.activePromo.value);
            if (totalDiscount > subtotal) totalDiscount = subtotal;
         } else if (window.activePromo.type === 'free_item') {
            freeItemText = window.activePromo.value;
         }
      }

      const deliveryFee = subtotal >= 100 ? 0 : 15;
      let finalTotal = (subtotal - totalDiscount) + deliveryFee;
      if (finalTotal < 0) finalTotal = 0;

      if (confirmList) confirmList.textContent = summaryText;
      
      if (confirmRealPriceSummary) {
        if (window.activePromo) {
          confirmRealPriceSummary.style.display = "block";
          confirmRealPriceSummary.textContent = `Real Price: ${subtotal.toFixed(2)} DH`;
        } else {
          confirmRealPriceSummary.style.display = "none";
        }
      }

      if (confirmPromoSummary) {
        if (window.activePromo) {
          confirmPromoSummary.style.display = "block";
          if(freeItemText) confirmPromoSummary.textContent = `Promo Code Used: ${window.activePromo.code} (Gift: ${freeItemText})`;
          else confirmPromoSummary.textContent = `Promo Code Used: ${window.activePromo.code} (-${totalDiscount.toFixed(2)} DH)`;
        } else {
          confirmPromoSummary.style.display = "block";
          confirmPromoSummary.style.color = "var(--brown-soft)";
          confirmPromoSummary.textContent = `Promo Code Used: None`;
        }
      }
      
      if (confirmDeliverySummary) {
        confirmDeliverySummary.textContent = deliveryFee === 0 ? "Delivery Fee: Free (Order ≥ 100 DH)" : `Delivery Fee: ${deliveryFee} DH`;
      }
      if (confirmTotal) confirmTotal.textContent = `${finalTotal.toFixed(2)} DH`;

      if (window.currentUserObj && window.userDataObj) {
         if (confirmAddressInput) confirmAddressInput.value = window.userDataObj.address || "";
         const phoneInp = document.getElementById('confirm-phone-input');
         if (phoneInp) phoneInp.value = window.userDataObj.phone || "";
      }

      confirmModal.style.display = 'grid'; 
    });
  }

  if (confirmCloseBtn) {
    confirmCloseBtn.addEventListener('click', () => {
      confirmModal.style.display = 'none';
      window.openBoxModal(); 
    });
  }
  confirmModal.addEventListener('click', (e) => {
    if (e.target === confirmModal) confirmModal.style.display = 'none';
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && confirmModal.style.display !== 'none') confirmModal.style.display = 'none';
  });

  if (confirmSubmitBtn) {
    const newSubmitBtn = confirmSubmitBtn.cloneNode(true);
    confirmSubmitBtn.parentNode.replaceChild(newSubmitBtn, confirmSubmitBtn);
    confirmSubmitBtn = newSubmitBtn;

    confirmSubmitBtn.addEventListener('click', async () => {
      const phone = document.getElementById('confirm-phone-input').value.trim();
      const address = document.getElementById('confirm-address-input').value.trim();

      const phoneDigits = phone.replace(/\D/g, "");
      if (phoneDigits.length < 9 || phoneDigits.length > 15) {
        alert("Please enter a valid phone number (9 to 15 digits) to finalize your order.");
        return; 
      }
      if (!address) {
        alert("Please enter your delivery address in Settat.");
        return;
      }

      confirmSubmitBtn.disabled = true;
      confirmSubmitBtn.textContent = "Processing...";

      try {
        await processFinalCheckout(phone, address);
      } catch (err) {
        console.error("Checkout error:", err);
        if (err && err.message === "ORDER_BLOCKED") {
          alert("We can't accept this order online right now. Please contact us on Instagram @youyou_s_cookies.");
        } else if (err && err.message === "PROMO_USED") {
          alert("You already used this promo code. It was removed from your box - confirm your order again.");
        } else {
          alert("Something went wrong while sending your order. Please try again.");
        }
      } finally {
        confirmSubmitBtn.disabled = false;
        confirmSubmitBtn.textContent = "Confirm Order";
        confirmModal.style.display = 'none';
      }
    });
  }

  async function processFinalCheckout(phone = "", address = "") {
    cart = sanitizeCart(cart);
    window.cart = cart;
    if (cart.length === 0) return;
    let subtotal = 0;
    cart.forEach(i => subtotal += (i.price * i.quantity));
    
    let totalDiscount = 0;
    let freeItemText = "";
    if (window.activePromo && (!window.activePromo.minAmount || subtotal >= window.activePromo.minAmount)) {
       if (window.activePromo.type === 'discount_percent') {
          totalDiscount = subtotal * (parseFloat(window.activePromo.value) / 100);
       } else if (window.activePromo.type === 'discount_fixed') {
          totalDiscount = parseFloat(window.activePromo.value);
          if (totalDiscount > subtotal) totalDiscount = subtotal;
       } else if (window.activePromo.type === 'free_item') {
          freeItemText = window.activePromo.value;
       }
    }

    const deliveryFee = subtotal >= 100 ? 0 : 15;
    let finalTotal = (subtotal - totalDiscount) + deliveryFee;
    if (finalTotal < 0) finalTotal = 0;

    // 1) Save the order (never block the WhatsApp message for more than a few seconds)
    let orderId = null;
    if (window.saveOrderToFirestore) {
      try {
        orderId = await Promise.race([
          window.saveOrderToFirestore({
            customerName: window.currentUserObj ? (window.currentUserObj.displayName || window.currentUserObj.email) : "Guest",
            phone: phone,
            address: address || "Settat",
            items: cart,
            originalPrice: subtotal,
            totalAmount: finalTotal,
            promoCode: window.activePromo ? window.activePromo.code : null,
            promo: window.activePromo && window.activePromo.id ? { id: window.activePromo.id, code: window.activePromo.code } : null,
            discountAmount: totalDiscount
          }),
          new Promise((resolve) => setTimeout(() => resolve(null), 6000))
        ]);
      } catch (err) {
        console.warn("Order save failed:", err);
      }
    }

    // 2) The promo use is saved together with the order (auth.js). Only if the Firestore rules are still the
    //    old ones do we fall back to the old "usedBy" list.
    if (!orderId && window.__orderSaveError === "blocked") {
      throw new Error("ORDER_BLOCKED");
    }
    if (!orderId && window.__orderSaveError === "promo_used") {
      window.activePromo = null;
      updateCartUI();
      throw new Error("PROMO_USED");
    }
    if (orderId && window.__promoFallback && window.activePromo && window.activePromo.id && window.currentUserObj) {
      try {
        const { db, firestore } = await getPromoFirebaseContext();
        const promoRef = firestore.doc(db, "promo_codes", window.activePromo.id);
        await firestore.updateDoc(promoRef, {
          usedBy: firestore.arrayUnion(window.currentUserObj.uid)
        });
      } catch (err) {
        console.warn("Unable to record promo code usage:", err);
      }
    }

    // 3) The order must really be saved (the bakery is alerted on Telegram from there).
    //    If it was not, keep the cart and let the customer try again - never lose an order silently.
    if (!orderId) throw new Error("Order could not be saved");

    // 4) Clear the cart and show the confirmation on the site (no redirect)
    const trackCode = window.__lastTrackingCode || "";
    const orderRef = "#" + (trackCode || String(orderId).slice(-6).toUpperCase());
    const lang = (window.YYLang && window.YYLang()) || "en";
    const tr = (txt) => (window.YYT ? window.YYT(txt) : txt);
    const user = window.currentUserObj;
    const receipt = {
      orderRef: orderRef,
      trackCode: trackCode,
      lang: lang,
      name: (user && (user.displayName || (window.userDataObj && window.userDataObj.username))) || "",
      items: cart.map((i) => ({ name: i.box ? boxLabel(i) : tr(i.name), price: i.price, quantity: i.quantity })),
      discount: totalDiscount,
      promoCode: window.activePromo ? window.activePromo.code : "",
      deliveryFee: deliveryFee,
      address: address || "Settat",
      phone: phone
    };
    cart = [];
    window.activePromo = null;
    saveCart();
    if (window.closeCart) window.closeCart();
    showOrderSuccess(orderRef, receipt);
  }

  // Emails the receipt through /api/send-receipt. Resolves true / false.
  function loadReceiptPdfModule() {
    if (window.buildReceiptPdf) return Promise.resolve(true);
    return new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = "assets/js/receipt-pdf.js?v=20261030a";
      s.onload = () => resolve(!!window.buildReceiptPdf);
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }

  async function sendReceiptEmail(email, receipt) {
    try {
      // PDF is a bonus: if it cannot be built, the email still goes out with the receipt in the body.
      if (receipt.pdfBase64 === undefined) {
        receipt.pdfBase64 = null;
        if (await loadReceiptPdfModule()) receipt.pdfBase64 = await window.buildReceiptPdf(receipt);
      }
      const res = await fetch("/api/send-receipt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.assign({}, receipt, { email: email }))
      });
      window.__lastReceiptError = "";
      if (!res.ok) {
        let info = "";
        try { info = await res.text(); } catch (e) { /* ignore */ }
        console.error("Receipt email failed (" + res.status + "):", info);
        let code = "";
        try { const j = JSON.parse(info); code = [j.code, j.error, j.detail].filter(Boolean).join(" - "); } catch (e) { code = String(info).slice(0, 120); }
        window.__lastReceiptError = "HTTP " + res.status + (code ? " - " + code : "");
      }
      return res.ok;
    } catch (err) {
      console.warn("Receipt email failed:", err);
      window.__lastReceiptError = "Network: " + (err && err.message ? err.message : err);
      return false;
    }
  }

  function showOrderSuccess(orderRef, receipt) {
    const old = document.getElementById('order-success-modal');
    if (old) old.remove();
    const user = window.currentUserObj;
    const accountEmail = user && user.email ? String(user.email) : "";
    const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const m = document.createElement('div');
    m.id = 'order-success-modal';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:4000;display:grid;place-items:center;backdrop-filter:blur(4px);padding:16px;overflow:auto;';
    const inputStyle = "width:100%;padding:12px;border:1px solid rgba(74,55,40,0.2);border-radius:8px;font-family:inherit;background:#fff;color:var(--brown);box-sizing:border-box;";
    const receiptBlock = accountEmail
      ? '<p id="receipt-status" style="color:var(--brown);margin:0 0 18px;font-weight:600;">Sending receipt to ' + esc(accountEmail) + '...</p>'
      : '<div id="receipt-guest" style="margin:0 0 18px;text-align:start;">' +
          '<label for="receipt-email" style="display:block;margin-bottom:6px;color:var(--brown);font-weight:600;font-size:.92rem;">Enter your email to receive your receipt.</label>' +
          '<input type="email" id="receipt-email" autocomplete="email" placeholder="Your email" style="' + inputStyle + '">' +
          '<button type="button" id="receipt-send" class="btn btn-dark" style="width:100%;margin-top:10px;background:var(--caramel);border-color:var(--caramel);">Send my receipt</button>' +
          '<p id="receipt-status" style="margin:10px 0 0;font-size:.9rem;font-weight:600;"></p>' +
        '</div>';
    m.innerHTML = `
      <div style="background:var(--cream);padding:30px 26px;border-radius:18px;width:100%;max-width:400px;text-align:center;box-shadow:0 20px 40px rgba(0,0,0,.25);">
        <div style="line-height:0;margin-bottom:12px;color:var(--caramel);"><svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M8 12l3 3 5-6"/></svg></div>
        <h3 style="font-family:'Cormorant Garamond',serif;font-size:1.7rem;color:var(--brown);margin:0 0 8px;">Order received!</h3>
        <p style="color:var(--brown-soft);margin:0 0 6px;font-weight:600;">Order ${orderRef}</p>
        <p style="color:var(--brown);margin:0 0 18px;line-height:1.5;">Thank you! Aya has your order and will bake it fresh. We deliver between 15:00 and 20:00 and you pay in cash on delivery.</p>
        ${receiptBlock}
        ${receipt.trackCode ? '<a href="track.html?code=' + receipt.trackCode + '" class="btn btn-dark" style="display:block;margin-bottom:10px;background:var(--caramel);border-color:var(--caramel);">Track my order</a>' : ''}
        ${user ? '<a href="profile.html" class="btn btn-outline" style="display:block;margin-bottom:10px;">View my orders</a>' : ''}
        <button type="button" id="order-success-close" class="btn btn-dark" style="width:100%;">Close</button>
      </div>`;
    document.body.appendChild(m);
    const close = () => m.remove();
    m.querySelector('#order-success-close').addEventListener('click', close);
    m.addEventListener('click', (e) => { if (e.target === m) close(); });

    const status = m.querySelector('#receipt-status');
    const setStatus = (text, ok) => {
      if (!status) return;
      status.textContent = text;
      status.style.color = ok === false ? '#c62828' : (ok ? '#2e7d32' : 'var(--brown)');
      const oldHint = m.querySelector('#receipt-hint');
      if (oldHint) oldHint.remove();
      if (ok === true) {
        const hint = document.createElement('p');
        hint.id = 'receipt-hint';
        hint.style.cssText = 'margin:6px 0 14px;font-size:.8rem;color:var(--brown-soft);';
        hint.textContent = "Can't find it? Check your spam folder.";
        status.insertAdjacentElement('afterend', hint);
      }
      let dbg = m.querySelector('#receipt-debug');
      if (dbg) dbg.remove();
      if (ok === false && window.__lastReceiptError) {
        dbg = document.createElement('p');
        dbg.id = 'receipt-debug';
        dbg.setAttribute('data-i18n-skip', '');
        dbg.style.cssText = 'margin:6px 0 14px;font-size:.75rem;color:#8a6a62;word-break:break-word;direction:ltr;';
        dbg.textContent = 'Reason: ' + window.__lastReceiptError;
        status.insertAdjacentElement('afterend', dbg);
      }
    };

    if (accountEmail) {
      // logged in: send it to the account email automatically
      sendReceiptEmail(accountEmail, receipt).then((ok) => {
        setStatus(ok ? 'Receipt sent to ' + accountEmail : 'Could not send the receipt. Please try again.', ok);
      });
    } else {
      // guest: ask for an email
      const emailInput = m.querySelector('#receipt-email');
      const sendBtn = m.querySelector('#receipt-send');
      sendBtn.addEventListener('click', async () => {
        const email = String(emailInput.value || '').trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
          setStatus('Please enter a valid email address.', false);
          emailInput.focus();
          return;
        }
        sendBtn.disabled = true;
        setStatus('Sending...', null);
        const ok = await sendReceiptEmail(email, receipt);
        sendBtn.disabled = false;
        setStatus(ok ? 'Receipt sent to ' + email : 'Could not send the receipt. Please try again.', ok);
      });
    }
  }

  // ====== APPLY PROMO CODE ENGINE ======
  window.applyPromoCode = async function () {
    const input = document.getElementById("promo-code-input");
    const message = document.getElementById("promo-message");
    const button = document.getElementById("btn-apply-promo");

    const showMessage = (htmlText, isError = false) => {
      if (!message) return;
      message.innerHTML = htmlText;
      message.style.display = "block";
      message.style.color = isError ? "#c62828" : "#2e7d32";
      message.setAttribute("role", "status");
    };

    // 1. MUST BE LOGGED IN TO USE PROMO CODES
    const user = window.currentUserObj;
    if (!user) {
      showMessage('Please <a href="login.html" style="text-decoration: underline; font-weight: bold; color: inherit;">log in</a> to use promo codes.', true);
      return;
    }

    const code = String(input?.value || "").trim().toUpperCase();
    if (!code) {
      showMessage("Enter a promo code first.", true);
      input?.focus();
      return;
    }

    const subtotal = cart.reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 0), 0);
    if (subtotal <= 0) {
      showMessage("Add something to your box before applying a coupon.", true);
      return;
    }

    const originalButtonText = button ? button.textContent : "Apply";
    if (button) {
      button.disabled = true;
      button.textContent = "Checking...";
    }

    try {
      const { db, firestore } = await getPromoFirebaseContext();
      const promoQuery = firestore.query(
        firestore.collection(db, "promo_codes"),
        firestore.where("code", "==", code)
      );
      const snapshot = await firestore.getDocs(promoQuery);

      // 2. RANDOM / NON-EXISTENT CODE
      if (snapshot.empty) {
        showMessage("That promo code does not exist.", true);
        return;
      }

      const matchingDoc = snapshot.docs[0];
      const data = matchingDoc.data();

      // 3. CHECK EXPIRED, DISABLED, OR ALREADY USED BY THIS USER
      const isExpired = data.expiresAt && new Date(data.expiresAt) <= new Date();
      let isUsedByUser = Array.isArray(data.usedBy) && data.usedBy.includes(user.uid);
      if (!isUsedByUser) {
        try {
          const useSnap = await firestore.getDoc(firestore.doc(db, "promo_uses", matchingDoc.id + "_" + user.uid));
          isUsedByUser = useSnap.exists();
        } catch (e) { /* old rules: the server check at checkout still applies */ }
      }
      const isDisabled = data.active !== true;

      if (isUsedByUser) {
        showMessage("You already used this promo code.", true);
        return;
      }
      if (isDisabled || isExpired) {
        showMessage("This promo code is expired or already used.", true);
        return;
      }

      // 4. MIN AMOUNT CHECK
      const minAmount = Math.max(0, Number(data.minAmount) || 0);
      if (subtotal < minAmount) {
        showMessage(`This coupon requires an order of at least ${minAmount} DH.`, true);
        return;
      }

      // 5. VALIDATE REWARD TYPE
      if (data.type === "discount_percent") {
        const value = Number(data.value);
        if (!Number.isFinite(value) || value <= 0 || value > 100) {
          showMessage("This coupon has an invalid discount. Please contact the store.", true);
          return;
        }
      } else if (data.type === "discount_fixed") {
        const value = Number(data.value);
        if (!Number.isFinite(value) || value <= 0) {
          showMessage("This coupon has an invalid discount. Please contact the store.", true);
          return;
        }
      } else if (data.type === "free_item") {
        if (!String(data.value || "").trim()) {
          showMessage("This coupon has an invalid reward. Please contact the store.", true);
          return;
        }
      }

      window.activePromo = {
        id: matchingDoc.id,
        code: String(data.code || code).trim().toUpperCase(),
        minAmount,
        type: data.type,
        value: data.value,
        active: true
      };
      updateCartUI();
      showMessage(`Coupon ${window.activePromo.code} applied successfully!`);
    } catch (error) {
      console.error("Unable to apply promo code:", error);
      showMessage("Could not verify this coupon. Check your connection and try again.", true);
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = originalButtonText;
      }
    }
  };

  const promoInput = document.getElementById("promo-code-input");
  if (promoInput) {
    promoInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        window.applyPromoCode();
      }
    });
  }

  updateCartUI();
}

function init3DHoverEffect() {
  const cards = document.querySelectorAll('.new-menu-card, .product-card');
  if (window.innerWidth <= 900) return;

  cards.forEach(card => {
    card.addEventListener('mousemove', (e) => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left; 
      const y = e.clientY - rect.top;
      
      const rotateX = ((y - (rect.height / 2)) / (rect.height / 2)) * -5;
      const rotateY = ((x - (rect.width / 2)) / (rect.width / 2)) * 5;
      
      card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale3d(1.015, 1.015, 1.015)`;
      card.style.transition = 'none'; 
      card.style.zIndex = '10';
      card.style.boxShadow = `0 28px 46px -20px rgba(120, 50, 45, 0.45)`;
    });

    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
      card.style.transition = 'transform 0.5s cubic-bezier(0.25, 0.8, 0.25, 1), box-shadow 0.5s ease';
      card.style.zIndex = '1';
      card.style.boxShadow = '';
    });
  });
}

/* =========================================================
   SHARED FIRESTORE PROMO CODE ENGINE
========================================================= */
const YOUYOU_FIREBASE_CONFIG = {
  apiKey: "AIzaSyCeiG19dex8wZ6TGSjSNe9U2JkqhP0Lbpk",
  authDomain: "youyous-cookies.firebaseapp.com",
  projectId: "youyous-cookies",
  storageBucket: "youyous-cookies.firebasestorage.app",
  messagingSenderId: "893318787156",
  appId: "1:893318787156:web:9780bb29b3eb597db97dc1",
  measurementId: "G-85M038ZLQ2"
};

let youyouPromoFirebasePromise = null;

async function getPromoFirebaseContext() {
  if (!youyouPromoFirebasePromise) {
    youyouPromoFirebasePromise = (async () => {
      const appSdk = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js");
      const firestore = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js");
      const authSdk = await import("https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js");
      const app = appSdk.getApps().find((candidate) => candidate.name === "[DEFAULT]")
        || appSdk.initializeApp(YOUYOU_FIREBASE_CONFIG);
      return { db: firestore.getFirestore(app), firestore, auth: authSdk.getAuth(app), authSdk };
    })().catch((error) => {
      youyouPromoFirebasePromise = null;
      throw error;
    });
  }
  return youyouPromoFirebasePromise;
}

async function requirePromoAdmin(context) {
  let user = context.auth.currentUser;
  if (!user) {
    user = await new Promise((resolve, reject) => {
      let unsubscribe = () => {};
      unsubscribe = context.authSdk.onAuthStateChanged(
        context.auth,
        (currentUser) => {
          unsubscribe();
          resolve(currentUser);
        },
        (error) => {
          unsubscribe();
          reject(error);
        }
      );
    });
  }
  if (!user || String(user.email || "").toLowerCase() !== "youyouscookies@gmail.com") {
    throw new Error("Please sign in with the store administrator account before managing coupons.");
  }
  return user;
}

document.addEventListener("DOMContentLoaded", () => {
  const addPromoForm = document.getElementById("add-promo-form");
  const promoTypeSelect = document.getElementById("new-promo-type");
  const adminPromoList = document.getElementById("admin-promo-list");
  if (!addPromoForm || !adminPromoList) return;

  const valPercent = document.getElementById("val-percent");
  const valFixed = document.getElementById("val-fixed");
  const valFree = document.getElementById("val-free");
  const expiresInput = document.getElementById("new-promo-expires");
  let promoSnapshotDocs = [];
  let promoUses = {};            // promoId -> [{uid,userName,userEmail,orderId,createdAt}]
  let usersById = {};            // uid -> user doc data (for old records)
  const openPromoIds = new Set();

  let feedback = document.getElementById("admin-promo-feedback");
  if (!feedback) {
    feedback = document.createElement("p");
    feedback.id = "admin-promo-feedback";
    feedback.setAttribute("role", "status");
    feedback.style.cssText = "display:none; margin:10px 0 16px; font-weight:600; font-size:.9rem;";
    addPromoForm.insertAdjacentElement("afterend", feedback);
  }

  const setFeedback = (text, isError = false) => {
    feedback.textContent = text;
    feedback.style.display = text ? "block" : "none";
    feedback.style.color = isError ? "#c62828" : "#2e7d32";
  };

  const formatReward = (promo) => {
    if (promo.type === "discount_percent") return `${Number(promo.value)}% OFF`;
    if (promo.type === "discount_fixed") return `${Number(promo.value)} DH OFF`;
    return `FREE GIFT: ${String(promo.value || "")}`;
  };

  const renderPromos = (docs) => {
    promoSnapshotDocs = docs;
    adminPromoList.replaceChildren();

    if (!docs.length) {
      const empty = document.createElement("p");
      empty.textContent = "No promo codes created yet.";
      empty.style.cssText = "color:var(--brown-soft); padding:10px;";
      adminPromoList.appendChild(empty);
      return;
    }

    docs.forEach((promoDoc) => {
      const promo = promoDoc.data();
      const usedBy = Array.isArray(promo.usedBy) ? promo.usedBy : [];
      // everyone who used it: new records (promo_uses) + old ones (usedBy list), without duplicates
      const newUses = promoUses[promoDoc.id] || [];
      const seenUids = new Set(newUses.map((u) => u.uid));
      const oldUses = usedBy.filter((uid) => !seenUids.has(uid)).map((uid) => ({
        uid: uid,
        userName: (usersById[uid] && usersById[uid].username) || "",
        userEmail: (usersById[uid] && usersById[uid].email) || "",
        orderId: "",
        createdAt: null
      }));
      const allUses = newUses.concat(oldUses);
      const usedCount = allUses.length;

      // Timer & Expiration Calculation
      let isExpired = false;
      let timerString = "";

      if (promo.expiresAt) {
        const expDate = new Date(promo.expiresAt);
        const now = new Date();
        if (expDate <= now) {
          isExpired = true;
          timerString = `Expired on ${expDate.toLocaleDateString()} ${expDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        } else {
          const diffMs = expDate - now;
          const hrs = Math.floor(diffMs / (1000 * 60 * 60));
          const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
          const secs = Math.floor((diffMs % (1000 * 60)) / 1000);
          timerString = `Timer: ${hrs}h ${mins}m ${secs}s remaining`;
        }
      }

      promoDoc._wasExpired = isExpired;
      const active = promo.active === true && !isExpired;
      const card = document.createElement("div");
      card.className = `admin-promo-item ${active ? "" : "disabled"}`;

      const info = document.createElement("div");
      info.className = "promo-info";
      
      const title = document.createElement("h3");
      title.appendChild(document.createTextNode(String(promo.code || "(missing code)")));
      
      const badge = document.createElement("span");
      if (isExpired) {
        badge.className = "promo-status-badge expired";
        badge.textContent = "Expired";
      } else {
        badge.className = `promo-status-badge ${active ? "active" : "disabled"}`;
        badge.textContent = active ? "Active" : "Disabled";
      }
      title.appendChild(badge);

      const details = document.createElement("p");
      const minAmount = Math.max(0, Number(promo.minAmount) || 0);
      let conditionText = minAmount > 0 ? `Orders over ${minAmount} DH` : "No minimum amount";
      let usageText = `Used by: ${usedCount} ${usedCount === 1 ? 'user' : 'users'}`;

      details.textContent = `Reward: ${formatReward(promo)} | Condition: ${conditionText} | ${usageText}`;
      if (timerString) {
        details.appendChild(document.createTextNode(" | "));
        const timerEl = document.createElement("span");
        timerEl.textContent = timerString;
        if (!isExpired) timerEl.dataset.promoTimer = promo.expiresAt;
        details.appendChild(timerEl);
      }
      info.append(title, details);

      if (usedCount > 0) {
        const det = document.createElement("details");
        det.className = "promo-users";
        det.open = openPromoIds.has(promoDoc.id);
        det.addEventListener("toggle", () => {
          if (det.open) openPromoIds.add(promoDoc.id); else openPromoIds.delete(promoDoc.id);
        });
        const sum = document.createElement("summary");
        sum.textContent = `Who used it (${usedCount})`;
        det.appendChild(sum);
        const ul = document.createElement("ul");
        allUses
          .slice()
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
          .forEach((u) => {
            const li = document.createElement("li");
            const when = u.createdAt?.toDate ? u.createdAt.toDate().toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "";
            const order = u.orderId ? "Order #" + String(u.orderId).slice(-6).toUpperCase() : "";
            li.textContent = [u.userName || "(unknown)", u.userEmail, when, order].filter(Boolean).join(" · ");
            ul.appendChild(li);
          });
        det.appendChild(ul);
        info.appendChild(det);
      }

      const actions = document.createElement("div");
      actions.className = "promo-actions";
      
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "btn-promo-action btn-toggle-promo";
      toggle.dataset.promoAction = "toggle";
      toggle.dataset.id = promoDoc.id;
      toggle.textContent = active ? "Disable" : "Enable";

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn-promo-action btn-delete-promo";
      remove.dataset.promoAction = "delete";
      remove.dataset.id = promoDoc.id;
      remove.textContent = "Delete";
      actions.append(toggle, remove);
      
      card.append(info, actions);
      adminPromoList.appendChild(card);
    });
  };

  // Live countdown ticker: only re-render when a code actually expires; otherwise just refresh the text
  setInterval(() => {
    if (!promoSnapshotDocs.length) return;
    const now = Date.now();
    const expiredChanged = promoSnapshotDocs.some((d) => {
      const exp = d.data().expiresAt;
      if (!exp) return false;
      const isExp = new Date(exp).getTime() <= now;
      return isExp !== (d._wasExpired === true);
    });
    if (expiredChanged) {
      renderPromos(promoSnapshotDocs);
      return;
    }
    adminPromoList.querySelectorAll('[data-promo-timer]').forEach((el) => {
      const exp = new Date(el.dataset.promoTimer).getTime();
      const diff = exp - now;
      if (diff <= 0) return;
      const hrs = Math.floor(diff / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      el.textContent = `Timer: ${hrs}h ${mins}m ${secs}s remaining`;
    });
  }, 1000);

  const startPromoListener = async () => {
    try {
      const context = await getPromoFirebaseContext();
      await requirePromoAdmin(context);
      const { db, firestore } = context;
      try {
        const us = await firestore.getDocs(firestore.collection(db, "users"));
        us.forEach((d) => { usersById[d.id] = d.data(); });
      } catch (e) { console.warn("Could not load users for the promo list:", e); }
      firestore.onSnapshot(
        firestore.collection(db, "promo_uses"),
        (snapshot) => {
          const map = {};
          snapshot.forEach((d) => {
            const x = d.data();
            (map[x.promoId] = map[x.promoId] || []).push(x);
          });
          promoUses = map;
          if (promoSnapshotDocs.length) renderPromos(promoSnapshotDocs);
        },
        (error) => console.warn("Could not load promo usage (publish the new firestore.rules):", error)
      );
      firestore.onSnapshot(
        firestore.collection(db, "promo_codes"),
        (snapshot) => {
          const docs = [...snapshot.docs].sort((a, b) => {
            const aTime = a.data().createdAt?.toMillis?.() || 0;
            const bTime = b.data().createdAt?.toMillis?.() || 0;
            return bTime - aTime;
          });
          renderPromos(docs);
        },
        (error) => {
          console.error("Error loading promo codes:", error);
          adminPromoList.textContent = "Could not load promo codes. Check Firestore permissions.";
          adminPromoList.style.color = "#c62828";
        }
      );
    } catch (error) {
      console.error("Unable to initialize promo manager:", error);
      adminPromoList.textContent = "Could not connect to Firebase. Check the browser console for details.";
      adminPromoList.style.color = "#c62828";
    }
  };

  addPromoForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    setFeedback("");

    const codeInput = document.getElementById("new-promo-code");
    const minAmountInput = document.getElementById("new-promo-min-amount");
    const code = String(codeInput?.value || "").trim().toUpperCase();
    const minAmount = Number(minAmountInput?.value);
    const type = promoTypeSelect?.value;
    const expiresAt = expiresInput?.value ? expiresInput.value : null;
    let value;

    if (!code) {
      setFeedback("Please enter a promo code.", true);
      codeInput?.focus();
      return;
    }
    if (!Number.isFinite(minAmount) || minAmount < 0) {
      setFeedback("Please enter a valid minimum order amount.", true);
      return;
    }
    if (type === "discount_percent") {
      value = Number(valPercent?.value);
      if (!Number.isFinite(value) || value < 1 || value > 100) {
        setFeedback("Enter a percentage between 1 and 100.", true);
        valPercent?.focus();
        return;
      }
    } else if (type === "discount_fixed") {
      value = Number(valFixed?.value);
      if (!Number.isFinite(value) || value <= 0) {
        setFeedback("Enter a fixed discount greater than 0 DH.", true);
        valFixed?.focus();
        return;
      }
    } else if (type === "free_item") {
      value = String(valFree?.value || "").trim();
      if (!value) {
        setFeedback("Enter the name of the free gift.", true);
        valFree?.focus();
        return;
      }
    } else {
      setFeedback("Please select a valid reward type.", true);
      return;
    }

    const submitButton = addPromoForm.querySelector('button[type="submit"]');
    const originalText = submitButton?.textContent || "Save Promo Code";
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "Saving...";
    }

    try {
      const context = await getPromoFirebaseContext();
      await requirePromoAdmin(context);
      const { db, firestore } = context;
      const existing = await firestore.getDocs(firestore.collection(db, "promo_codes"));
      const duplicate = existing.docs.some((promoDoc) =>
        String(promoDoc.data().code || "").trim().toUpperCase() === code
      );
      if (duplicate) {
        setFeedback(`The promo code ${code} already exists. Choose a different code.`, true);
        return;
      }

      await firestore.addDoc(firestore.collection(db, "promo_codes"), {
        code,
        minAmount,
        type,
        value,
        expiresAt,
        usedBy: [],
        active: true,
        createdAt: firestore.serverTimestamp()
      });

      addPromoForm.reset();
      if (promoTypeSelect) promoTypeSelect.dispatchEvent(new Event("change", { bubbles: true }));
      setFeedback(`Promo code ${code} saved successfully. It should now appear in the list below.`);
    } catch (error) {
      console.error("Error saving promo code:", error);
      setFeedback(`Failed to save promo code: ${error.message || "Unknown Firebase error"}`, true);
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = originalText;
      }
    }
  });

  adminPromoList.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-promo-action]");
    if (!button) return;
    const id = button.dataset.id;
    const action = button.dataset.promoAction;
    if (!id) return;
    if (action === "delete" && !window.confirm("Permanently delete this promo code?")) return;

    button.disabled = true;
    try {
      const context = await getPromoFirebaseContext();
      await requirePromoAdmin(context);
      const { db, firestore } = context;
      if (action === "toggle") {
        const record = promoSnapshotDocs.find((item) => item.id === id);
        if (!record) throw new Error("Promo code not found. Refresh the page and try again.");
        await firestore.updateDoc(firestore.doc(db, "promo_codes", id), {
          active: record.data().active !== true
        });
        setFeedback("Promo status updated.");
      } else if (action === "delete") {
        await firestore.deleteDoc(firestore.doc(db, "promo_codes", id));
        setFeedback("Promo code deleted.");
      }
    } catch (error) {
      console.error("Unable to update promo code:", error);
      setFeedback(`Promo action failed: ${error.message || "Unknown Firebase error"}`, true);
    } finally {
      button.disabled = false;
    }
  });

  startPromoListener();
});