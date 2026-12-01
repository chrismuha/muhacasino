const games = {
  "monopoly-deal": {
    title: "Monopoly Deal", version: "v1.6.0", subtitle: "2–4 Player Card Game",
    isNew: false,
    path: "games/monopoly-deal/index.html", className: "card-deal",
    reels: "M DEAL M", icon: "▣", categories: ["table"],
  },
  "big-money-deluxe": {
    title: "Big Money Deluxe",
    version: "v1.5",
    subtitle: "Classic Cash",
    path: "games/big-money-deluxe/index.html",
    className: "card-money",
    reels: "7 $ 7",
    icon: "💰",
    categories: ["classic", "jackpot"],
  },
  "neon-slots": {
    title: "Neon Slots",
    version: "v1.5",
    subtitle: "Electric Casino",
    path: "games/neon-slots/index.html",
    className: "card-neon",
    reels: "⚡ BAR ⚡",
    icon: "ϟ",
    categories: ["classic", "jackpot"],
  },
  "pretty-penny": {
    title: "Pretty Penny",
    version: "v1.5",
    subtitle: "Feature Game",
    path: "games/pretty-penny/index.html",
    className: "card-penny",
    reels: "¢ ¢ ¢",
    icon: "¢",
    categories: ["feature", "jackpot"],
  },
  treasurepots: {
    title: "TreasurePots",
    version: "v1.5",
    subtitle: "Hold & Link",
    path: "games/treasurepots/index.html",
    className: "card-treasure",
    reels: "☘ $ ☘",
    icon: "🏆",
    categories: ["feature", "jackpot"],
  },
  "mine-vault": {
    title: "Mine Vault",
    version: "v1.0",
    subtitle: "Gem Wager Game",
    isNew: true,
    path: "games/mine-vault/index.html",
    className: "card-vault",
    reels: "◆ ◆ ◆",
    icon: "◆",
    categories: ["feature"],
  },
  bingo: {
    title: "Muha Bingo",
    version: "v1.2.1",
    subtitle: "75-Ball Bingo",
    path: "games/bingo/index.html",
    className: "card-bingo",
    reels: "B I N G O",
    icon: "●",
    categories: ["hall", "feature"],
  },
  sorry: {
    title: "Sorry!",
    version: "v1.1",
    subtitle: "Classic Board Game",
    path: "games/sorry/index.html",
    className: "card-sorry",
    reels: "1 2 3 4",
    icon: "♟",
    categories: ["table"],
  },
  yahtzee: {
    title: "Yahtzee",
    version: "v1.1",
    subtitle: "Classic Dice Game",
    path: "games/yahtzee/index.html",
    className: "card-yahtzee",
    reels: "⚄ ⚅ ⚄",
    icon: "⚂",
    categories: ["table"],
  },
};

// Set isNew: true on any game to show its reusable badge in every library list.
document.querySelectorAll('.game-card[data-game]').forEach(card => {
  const badge = document.createElement('new-game-badge');
  badge.isNew = games[card.dataset.game]?.isNew === true;
  card.prepend(badge);
});

const categoryNames = {
  classic: "Casino Classics",
  feature: "Feature Games",
  jackpot: "Jackpot Chase",
  hall: "Casino Hall",
  table: "Tabletop Games",
};

const slotGameIds = new Set(["big-money-deluxe", "neon-slots", "pretty-penny", "treasurepots"]);

function syncHostedCabinetScreens(gameId = null) {
  let hostDocument;
  try {
    hostDocument = window.top !== window ? window.top.document : null;
  } catch {
    return;
  }
  const device = hostDocument?.querySelector("#device");
  const controlsScreen = hostDocument?.querySelector(".cabinet-controls");
  if (!device || !controlsScreen) return;
  const slotGameActive = Boolean(gameId && games[gameId] && slotGameIds.has(gameId));
  controlsScreen.style.display = slotGameActive ? "" : "none";
  device.classList.toggle("cabinet-non-slot-game", !slotGameActive);
}

const SITE_BUILD = "20261104-deal-controls-v122";
const launcher = document.querySelector("#launcher");
const topbar = document.querySelector(".topbar");
const navMenuButton = document.querySelector(".nav-menu-button");
const primaryNavigation = document.querySelector("#primaryNavigation");

function setNavigationOpen(open) {
  const isOpen = Boolean(open);
  topbar?.classList.toggle("nav-open", isOpen);
  navMenuButton?.setAttribute("aria-expanded", String(isOpen));
  navMenuButton?.setAttribute("aria-label", isOpen ? "Close navigation menu" : "Open navigation menu");
}

navMenuButton?.addEventListener("click", () => {
  setNavigationOpen(!topbar.classList.contains("nav-open"));
});
primaryNavigation?.addEventListener("click", (event) => {
  const link=event.target.closest('a');
  if(!link)return;
  setNavigationOpen(false);
  if(link.getAttribute('href')?.startsWith('#')){
    event.preventDefault();
    const target=document.querySelector(link.getAttribute('href'));
    if(!target)return;
    if(activeGameId)showLauncher();
    requestAnimationFrame(()=>target.scrollIntoView({behavior:'smooth',block:'start'}));
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") setNavigationOpen(false);
});
document.addEventListener("pointerdown", (event) => {
  if (topbar?.classList.contains("nav-open") && !topbar.contains(event.target)) setNavigationOpen(false);
});
window.matchMedia("(min-width: 621px)").addEventListener?.("change", (event) => {
  if (event.matches) setNavigationOpen(false);
});

const gameView = document.querySelector("#gameView");
const gameFrame = document.querySelector("#gameFrame");
const currentGame = document.querySelector("#currentGame");
const currentGameVersion = document.querySelector("#currentGameVersion");
const backButton = document.querySelector("#backButton");
const bingoToolbarControls = document.querySelector("#bingoToolbarControls");
const bingoThemeToolbar = document.querySelector("#bingoThemeToolbar");
const bingoThemeSelect = document.querySelector("#bingoThemeSelect");
const bingoViewButton = document.querySelector("#bingoViewButton");
const bingoAppearanceButton = document.querySelector("#bingoAppearanceButton");
const gameLoadState = document.querySelector("#gameLoadState");
const gameLoadTitle = document.querySelector("#gameLoadTitle");
const gameLoadMessage = document.querySelector("#gameLoadMessage");
const gameLoadActions = document.querySelector("#gameLoadActions");
const reloadGameButton = document.querySelector("#reloadGame");
const returnToLibraryFromError = document.querySelector("#returnToLibraryFromError");
const toolbarCollapseButton = document.querySelector("#toolbarCollapseButton");
const slotModeToolbar = document.querySelector("#slotModeToolbar");
function syncSlotModeToolbar(displayMode, locked = false) {
  const moneyMode = displayMode === "money";
  const current = moneyMode ? "Real Money" : "Fake Money";
  const action = moneyMode ? "switch to fake money credits" : "switch to real money";
  slotModeToolbar.setAttribute("aria-checked", String(moneyMode));
  slotModeToolbar.querySelector(".slot-mode-state").textContent = current;
  slotModeToolbar.setAttribute("aria-label", `${current} display; ${action}`);
  slotModeToolbar.title = `${current} display — ${action}`;
  slotModeToolbar.disabled = locked;
  slotModeToolbar.setAttribute("aria-disabled", String(locked));
  if (locked) {
    slotModeToolbar.setAttribute("aria-label", `${current} display; unavailable while a spin or feature is in progress`);
    slotModeToolbar.title = `${current} display — locked during play`;
  }
}

slotModeToolbar.addEventListener("click", () => {
  if (!slotGameIds.has(activeGameId)) return;
  const experience = gameFrame.contentWindow?.slotExperience;
  if (experience?.isInteractionLocked()) return;
  experience?.toggleDisplayMode();
  syncSlotModeToolbar(experience?.getDisplayMode(), experience?.isInteractionLocked());
});

// CSS owns the dynamic viewport. Only text-entry keyboards can temporarily
// request a smaller host; transient reload measurements never set its size.
let activeGameId = null;
let dealControlsLocked=false;
let libraryScrollY=0;
if("scrollRestoration" in history)history.scrollRestoration="manual";
function syncGameViewport() {
 // Safari may report a temporary half-height visual viewport during reload.
 // Let CSS track browser bars and restoration; only an actual text field in
 // another game can request a smaller layout while its keyboard is visible.
 const viewport=window.visualViewport;
 const editing=gameFrame.contentDocument?.activeElement?.matches('input:not([disabled]):not([readonly]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit]):not([type=color]),textarea:not([disabled]):not([readonly]),[contenteditable=true]');
 const keyboard=activeGameId!=='monopoly-deal'&&editing&&viewport?.scale===1&&viewport.height<innerHeight*.75;
 if(keyboard)gameView.style.setProperty('--casino-keyboard-height',`${viewport.height}px`);
 else gameView.style.removeProperty('--casino-keyboard-height');
}

let gameViewportTimer;
function scheduleGameViewport(){
 cancelAnimationFrame(gameViewportTimer);
 gameViewportTimer=requestAnimationFrame(syncGameViewport);
}
window.addEventListener('resize',scheduleGameViewport);
window.addEventListener('pageshow',syncGameViewport);
window.visualViewport?.addEventListener('resize',scheduleGameViewport);
window.visualViewport?.addEventListener('scroll',scheduleGameViewport);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncGameViewport();});
syncGameViewport();

function syncDealControls(){
 const locked=activeGameId==='monopoly-deal'&&(dealControlsLocked||document.documentElement.classList.contains('deal-setup-locked'));
 gameView.querySelectorAll('[data-deal-command="appearance"], [data-deal-command="guide"]').forEach(button=>{
  button.disabled=locked;
 });
}
new MutationObserver(syncDealControls).observe(document.documentElement,{attributes:true,attributeFilter:['class']});

function setGameToolbarCollapsed(collapsed) {
  gameView.classList.toggle("toolbar-collapsed", collapsed);
  syncGameViewport();
  toolbarCollapseButton.setAttribute("aria-expanded", String(!collapsed));
  toolbarCollapseButton.setAttribute("aria-label", collapsed ? "Expand game header" : "Collapse game header");
  toolbarCollapseButton.title = collapsed ? "Expand game header" : "Collapse game header";
}

toolbarCollapseButton.addEventListener("click", () => {
  const collapsed = !gameView.classList.contains("toolbar-collapsed");
  setGameToolbarCollapsed(collapsed);
});

setGameToolbarCollapsed(false);

function compareGameTitles(leftId, rightId) {
  return games[leftId].title.localeCompare(games[rightId].title, undefined, { sensitivity: "base" });
}

const allGamesRail = document.querySelector("#allGames");
if (allGamesRail) {
  [...allGamesRail.querySelectorAll(":scope > [data-game]")]
    .sort((left, right) => compareGameTitles(left.dataset.game, right.dataset.game))
    .forEach((card) => allGamesRail.append(card));
}

const heroTrack = document.querySelector("#heroTrack");
if (heroTrack) {
  [...heroTrack.querySelectorAll(":scope > [data-hero-game]")]
    .sort((left, right) => compareGameTitles(left.dataset.heroGame, right.dataset.heroGame))
    .forEach((slide) => heroTrack.append(slide));
}

const slides = [...document.querySelectorAll(".hero-slide")];
const heroDots = document.querySelector("#heroDots");
const categoryResults = document.querySelector("#categoryResults");
const categoryTitle = document.querySelector("#categoryTitle");
const categoryRail = document.querySelector("#categoryRail");
let activeSlide = 0;
let sliderTimer;
const featuredSection = document.querySelector('#featured');
let featuredLayoutFrame = 0;

// Measure all slides, not only the active one, so slide changes cannot move the copy.
function syncFeaturedLayout() {
  if (!featuredSection || !featuredSection.clientWidth || launcher.hidden) return;
  const slots = [
    ['--featured-eyebrow-height', '.hero-content > .eyebrow'],
    ['--featured-title-height', '.hero-content > h1'],
    ['--featured-copy-height', '.hero-content > p:not(.eyebrow)'],
    ['--featured-actions-height', '.hero-actions'],
  ];
  const sizes = slots.map(([property, selector]) => {
    const height = Math.ceil(Math.max(0, ...slides.map(slide => slide.querySelector(selector)?.getBoundingClientRect().height || 0)));
    const value = `${height}px`;
    if (featuredSection.style.getPropertyValue(property) !== value) featuredSection.style.setProperty(property, value);
    return height;
  });
  const copyHeight = sizes.reduce((total, height) => total + height, 0);
  const required = Math.ceil(Math.max(0, ...slides.map(slide => {
    const padding = getComputedStyle(slide);
    const content = getComputedStyle(slide.querySelector('.hero-content'));
    return parseFloat(padding.paddingTop) + parseFloat(padding.paddingBottom) + copyHeight + 3 * (parseFloat(content.rowGap) || 0);
  })));
  const minimum = `${required}px`;
  if (featuredSection.style.getPropertyValue('--featured-content-min-height') !== minimum) {
    featuredSection.style.setProperty('--featured-content-min-height', minimum);
  }
}

function scheduleFeaturedLayout() {
  cancelAnimationFrame(featuredLayoutFrame);
  featuredLayoutFrame = requestAnimationFrame(syncFeaturedLayout);
}

if (featuredSection) {
  let previousWidth = -1;
  const observer = new ResizeObserver(entries => {
    const width = entries[0].contentRect.width;
    if (Math.abs(width - previousWidth) > .5) {
      previousWidth = width;
      scheduleFeaturedLayout();
    }
  });
  observer.observe(featuredSection);
  window.addEventListener('resize', scheduleFeaturedLayout);
  document.fonts?.ready.then(scheduleFeaturedLayout);
  document.fonts?.addEventListener('loadingdone', scheduleFeaturedLayout);
}
let heroWheelLast=0,heroWheelTotal=0,heroWheelDirection=0,heroWheelLocked=false;

let gameLoadTimer = 0;
const bingoThemeChannel = "BroadcastChannel" in window
  ? new BroadcastChannel("muha-bingo-theme-sync")
  : null;

function showSlide(index) {
  activeSlide = (index + slides.length) % slides.length;
  slides.forEach((slide, slideIndex) => {
    const active = slideIndex === activeSlide;
    slide.classList.toggle('active', active);
    slide.setAttribute('aria-hidden', String(!active));
    slide.inert = !active;
  });
  [...heroDots.children].forEach((dot, dotIndex) => {
    dot.classList.toggle("active", dotIndex === activeSlide);
    dot.setAttribute("aria-current", dotIndex === activeSlide ? "true" : "false");
  });
}

function restartSlider() {
  window.clearInterval(sliderTimer);
  sliderTimer = window.setInterval(() => {
    if (document.hidden || launcher.hidden || featuredSection?.matches(':focus-within')) return;
    showSlide(activeSlide + 1);
  }, 6500);
}

slides.forEach((slide, index) => {
  const dot = document.createElement("button");
  dot.className = "hero-dot";
  dot.type = "button";
  dot.setAttribute("aria-label", `Show ${games[slide.dataset.heroGame].title}`);
  dot.addEventListener("click", () => {
    showSlide(index);
    restartSlider();
  });
  heroDots.append(dot);
});

document.querySelector("#heroPrevious").addEventListener("click", () => {
  showSlide(activeSlide - 1);
  restartSlider();
});

document.querySelector("#heroNext").addEventListener("click", () => {
  showSlide(activeSlide + 1);
  restartSlider();
});

function addHorizontalSwipe(element, onSwipe, { dragScroll = false } = {}) {
  let pointerId = null;
  let startX = 0;
  let startY = 0;
  let startScrollLeft = 0;
  let dragged = false;

  element.style.touchAction = "pan-y pinch-zoom";
  element.addEventListener("pointerdown", (event) => {
    const interactiveTarget = event.target.closest("button, a, input, select, textarea, label");
    if (interactiveTarget && (!dragScroll || !interactiveTarget.matches(".game-card"))) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    pointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    startScrollLeft = element.scrollLeft;
    dragged = false;
    if (!dragScroll) {
      element.setPointerCapture?.(pointerId);
    }
  });
  element.addEventListener("pointermove", (event) => {
    if (event.pointerId !== pointerId) return;
    const deltaX = event.clientX - startX;
    const deltaY = event.clientY - startY;
    if (Math.abs(deltaX) < 5 || Math.abs(deltaX) <= Math.abs(deltaY) * 1.1) return;
    dragged = true;
    if (dragScroll) {
      element.classList.add("is-direct-scrolling");
      element.scrollLeft = startScrollLeft - deltaX;
    }
  });
  element.addEventListener("pointerup", (event) => {
    if (event.pointerId !== pointerId) return;
    const deltaX = event.clientX - startX;
    const deltaY = event.clientY - startY;
    element.releasePointerCapture?.(pointerId);
    pointerId = null;
    element.classList.remove("is-direct-scrolling");
    if (!dragScroll && Math.abs(deltaX) >= 30 && Math.abs(deltaX) > Math.abs(deltaY)) {
      onSwipe(deltaX < 0 ? 1 : -1);
    }
  });
  element.addEventListener("pointercancel", () => {
    pointerId = null;
    element.classList.remove("is-direct-scrolling");
  });
  element.addEventListener("click", (event) => {
    if (!dragged) return;
    event.preventDefault();
    event.stopPropagation();
    dragged = false;
  }, true);
}

addHorizontalSwipe(document.querySelector("#heroTrack"), (direction) => {
  showSlide(activeSlide + direction);
  restartSlider();
});

document.querySelector('#featured').addEventListener('wheel',event=>{
 if(event.ctrlKey||event.metaKey||Math.abs(event.deltaX)<=Math.abs(event.deltaY)*1.2)return;
 const dx=event.deltaX*(event.deltaMode===1?16:event.deltaMode===2?innerWidth:1);
 if(Math.abs(dx)<.5)return;
 const now=performance.now(),direction=Math.sign(dx);
 if(now-heroWheelLast>200||direction!==heroWheelDirection){heroWheelTotal=0;heroWheelLocked=false;heroWheelDirection=direction;}
 heroWheelLast=now;event.preventDefault();
 if(heroWheelLocked)return;
 heroWheelTotal+=dx;
 if(Math.abs(heroWheelTotal)>=32){heroWheelLocked=true;showSlide(activeSlide+direction);restartSlider();}
},{passive:false});

document.querySelectorAll(".game-rail").forEach((rail) => {
  let wheelEndTimer = 0;
  addHorizontalSwipe(rail, () => {}, { dragScroll: true });
  rail.addEventListener("wheel", (event) => {
    if (rail.scrollWidth <= rail.clientWidth) return;
    const horizontalGesture = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    const delta = horizontalGesture ? event.deltaX : event.deltaY;
    if (!delta) return;
    const atStart = rail.scrollLeft <= 0;
    const atEnd = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 1;
    if (!horizontalGesture && ((delta < 0 && atStart) || (delta > 0 && atEnd))) return;
    event.preventDefault();
    window.clearTimeout(wheelEndTimer);
    rail.classList.add("is-direct-scrolling");
    rail.scrollBy({ left: delta, behavior: "auto" });
    wheelEndTimer = window.setTimeout(() => {
      rail.classList.remove("is-direct-scrolling");
    }, 140);
  }, { passive: false });
});

function moveLibraryGameFocus(direction) {
  const cards = [...document.querySelectorAll("#allGames > .game-card")];
  if (!cards.length) return;
  const focusedCard = document.activeElement?.closest?.("#allGames > .game-card");
  const currentIndex = focusedCard ? cards.indexOf(focusedCard) : (direction > 0 ? -1 : 0);
  const nextCard = cards[(currentIndex + direction + cards.length) % cards.length];
  nextCard.focus({ preventScroll: true });
  nextCard.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
}

document.addEventListener("keydown", (event) => {
  if (launcher.hidden || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  if (event.target.closest?.("input, select, textarea, [contenteditable='true']")) return;
  event.preventDefault();
  moveLibraryGameFocus(event.key === "ArrowRight" ? 1 : -1);
});

function releaseActiveGameFrame(){
 dealControlsLocked=false;
 try{
  gameFrame.contentWindow?.dispatchEvent(new Event('muha-host-leave'));
  gameFrame.contentDocument?.activeElement?.blur?.();
  gameFrame.contentWindow?.slotExperience?.releaseCabinetScreens?.();
 }catch{}
 syncDealControls();
 cancelAnimationFrame(gameViewportTimer);
 gameView.style.removeProperty('--casino-keyboard-height');
}

function showLauncher(updateHistory = true) {
  window.clearTimeout(gameLoadTimer);
  releaseActiveGameFrame();
  activeGameId = null;
  navigateGameFrame("about:blank");
  document.documentElement.classList.remove('deal-host-open');
  gameLoadState.hidden = true;
  gameView.hidden = true;
  launcher.hidden = false;
  scheduleFeaturedLayout();
  document.body.classList.remove("game-open");
  window.scrollTo({top:libraryScrollY,left:0,behavior:"instant"});
  bingoToolbarControls.hidden = true;
  slotModeToolbar.hidden = true;
  syncHostedCabinetScreens();
  document.title = "Muha Casino";
  if (updateHistory) history.replaceState(null, "", window.location.pathname);
  restartSlider();
}

function showGameLoading() {
  window.clearTimeout(gameLoadTimer);
  gameLoadState.classList.remove("is-error");
  gameLoadTitle.textContent = "Loading game…";
  gameLoadMessage.textContent = "Preparing the latest version.";
  gameLoadActions.hidden = true;
  gameLoadState.hidden = false;
  gameLoadTimer = window.setTimeout(() => {
    showGameError("This game is taking too long to load.");
  }, 12000);
}

function showGameError(message = "The game could not be loaded.") {
  window.clearTimeout(gameLoadTimer);
  gameLoadState.classList.add("is-error");
  gameLoadTitle.textContent = "Game unavailable";
  gameLoadMessage.textContent = message;
  gameLoadActions.hidden = false;
  gameLoadState.hidden = false;
}

function activeGameUrl() {
  const game = games[activeGameId];
  if (!game) return null;
  const url = new URL(game.path, window.location.href);
  url.searchParams.set("build", SITE_BUILD);
  url.searchParams.set("reload", Date.now().toString());
  return url.href;
}

function navigateGameFrame(url) {
  if (!url) return;
  try {
    gameFrame.contentWindow.location.replace(url);
  } catch {
    gameFrame.src = url;
  }
}

function launchGame(gameId, updateHistory = true) {
  const game = games[gameId];
  if (!game) return;

  window.clearInterval(sliderTimer);
  if(!activeGameId)libraryScrollY=window.scrollY;
  releaseActiveGameFrame();
  activeGameId = gameId;
  gameView.dataset.hostedGame = gameId;
  document.documentElement.classList.toggle('deal-host-open',gameId==='monopoly-deal');
  syncHostedCabinetScreens(gameId);
  setGameToolbarCollapsed(gameId === "monopoly-deal");
  showGameLoading();
  gameView.classList.toggle("tabletop-game", game.categories.includes("table"));
  currentGame.textContent = game.title;
  currentGameVersion.textContent = game.version;
  bingoToolbarControls.hidden = gameId !== "bingo";
  document.querySelector("#dealToolbarControls").hidden=gameId!=="monopoly-deal";
  slotModeToolbar.hidden = !slotGameIds.has(gameId);
  if (gameId === "bingo") {
    let selectedTheme = "planet";
    try {
      const liveState = JSON.parse(localStorage.getItem("muha-bingo-live-state") || "null");
      const roundHasProgress = Boolean(liveState && (
        liveState.calledNumbers?.length
        || liveState.winningCardIds?.length
        || liveState.pendingWinnerIds?.length
        || liveState.rejectedCardIds?.length
      ));
      const storedTheme = localStorage.getItem("muha-bingo-theme");
      selectedTheme = roundHasProgress && ["planet", "classic", "current"].includes(storedTheme)
        ? storedTheme
        : "planet";
      localStorage.setItem("muha-bingo-theme", selectedTheme);
      localStorage.setItem("muha-bingo-theme-id-version", "legacy-restored-v1");
    } catch { }
    bingoThemeSelect.value = selectedTheme;
    gameView.dataset.bingoTheme = selectedTheme;
  } else {
    delete gameView.dataset.bingoTheme;
  }
  gameFrame.title = game.title;
  launcher.hidden = true;
  gameView.hidden = false;
  document.body.classList.add("game-open");
  window.scrollTo({top:0,left:0,behavior:"instant"});
  syncGameViewport();
  // Size the visible host before the child document starts its first layout.
  gameFrame.getBoundingClientRect();
  navigateGameFrame(activeGameUrl());
  document.title = `${game.title} | Muha Casino`;

  if (updateHistory) history.pushState({ gameId }, "", `#${gameId}`);
}

function gameCard(gameId) {
  const game = games[gameId];
  const card = document.createElement("button");
  card.className = `game-card ${game.className}`;
  card.type = "button";
  card.dataset.game = gameId;
  card.innerHTML = `
    <span class="card-visual"><span class="mini-reels">${game.reels}</span><i>${game.icon}</i></span>
    <new-game-badge${game.isNew ? ' is-new' : ''}></new-game-badge>
    <span class="card-details"><strong>${game.title}</strong><small>${game.subtitle}</small></span>
    <span class="card-play">▶</span>
  `;
  return card;
}

function showCategory(categoryId) {
  categoryTitle.textContent = categoryNames[categoryId];
  categoryRail.replaceChildren();
  Object.entries(games)
    .filter(([, game]) => game.categories.includes(categoryId))
    .sort(([leftId], [rightId]) => compareGameTitles(leftId, rightId))
    .forEach(([gameId]) => categoryRail.append(gameCard(gameId)));
  categoryResults.hidden = false;
  categoryResults.scrollIntoView({ behavior: "smooth", block: "start" });
}

document.addEventListener("click", (event) => {
  const playIcon = event.target.closest(".card-play");
  const gameButton = event.target.closest("[data-game]");
  const launchTarget = playIcon?.closest(".game-card") ?? gameButton;

  if (launchTarget) {
    launchGame(launchTarget.dataset.game);
  }

  const categoryButton = event.target.closest("[data-category]");
  if (categoryButton) showCategory(categoryButton.dataset.category);

  const scrollButton = event.target.closest("[data-scroll-to]");
  if (scrollButton) document.querySelector(`#${scrollButton.dataset.scrollTo}`).scrollIntoView({ behavior: "smooth" });

  const railButton = event.target.closest("[data-rail]");
  if (railButton) {
    document.querySelector(`#${railButton.dataset.rail}`).scrollBy({
      left: Number(railButton.dataset.direction) * 390,
      behavior: "smooth",
    });
  }
});

document.querySelector("#closeCategory").addEventListener("click", () => {
  categoryResults.hidden = true;
  document.querySelector("#categories").scrollIntoView({ behavior: "smooth" });
});

backButton.addEventListener("click", (event) => {
  event.preventDefault();
  event.stopPropagation();
  if(backButton.getAttribute("aria-disabled")==="true")return;
  showLauncher();
});

bingoThemeSelect.addEventListener("change", () => {
  const theme = bingoThemeSelect.value;
  try {
    localStorage.setItem("muha-bingo-theme", theme);
  } catch {

  }
  sendBingoTheme(theme);
});

bingoAppearanceButton.addEventListener("click", () => {
  if (activeGameId !== "bingo") return;
  gameFrame.contentWindow?.postMessage({ type: "muha-bingo-toggle-appearance" }, window.location.origin);
});

bingoViewButton.addEventListener("click", () => {
  if (activeGameId !== "bingo") return;
  gameFrame.contentWindow?.postMessage({ type: "muha-bingo-toggle-view" }, window.location.origin);
});

function syncBingoAppearanceButton(appearance) {
  const isDark = appearance === "dark";
  const action = isDark ? "light" : "dark";
  bingoAppearanceButton.querySelector("span").textContent = isDark ? "☀" : "☾";
  bingoAppearanceButton.querySelector("b").textContent = action.toUpperCase();
  bingoAppearanceButton.setAttribute("aria-label", `Use ${action} mode`);
  bingoAppearanceButton.title = `Use ${action} mode`;
}

function sendBingoTheme(theme) {
  gameView.dataset.bingoTheme = theme;
  gameFrame.contentWindow?.postMessage({
    type: "muha-bingo-theme",
    theme,
  }, window.location.origin);
}

bingoThemeChannel?.addEventListener("message", (event) => {
  const theme = event.data?.theme;
  if (!["planet", "classic", "current"].includes(theme)) return;
  bingoThemeSelect.value = theme;
  if (!bingoToolbarControls.hidden) sendBingoTheme(theme);
});

window.addEventListener("message", (event) => {
  if (event.origin !== window.location.origin) return;
  if(event.data?.type==='muha-deal-controls'&&event.source===gameFrame.contentWindow&&activeGameId==='monopoly-deal'){
   dealControlsLocked=event.data.locked===true;syncDealControls();return;
  }
  if(event.data?.type==='muha-deal-background'&&event.source===gameFrame.contentWindow&&activeGameId==='monopoly-deal'){
   const color=event.data.color;
   if(/^#[0-9a-f]{6}$/i.test(color))document.documentElement.style.setProperty('--deal-host-background',color);
   return;
  }
  if(event.data?.type==='muha-deal-ready'){
   if(event.source===gameFrame.contentWindow&&activeGameId==='monopoly-deal'){
    setGameToolbarCollapsed(true);
    gameFrame.contentWindow.postMessage({type:'muha-deal-host-ready'},location.origin);
   }
   return;
  }
  if(event.data?.type==='muha-deal-started'){
   if(event.source===gameFrame.contentWindow&&activeGameId==='monopoly-deal')setGameToolbarCollapsed(true);
   return;
  }
  if (event.data?.type === "muha-slot-interaction-lock" && slotGameIds.has(activeGameId)) {
    const experience = gameFrame.contentWindow?.slotExperience;
    syncSlotModeToolbar(experience?.getDisplayMode(), Boolean(event.data.locked));
    return;
  }
  if (event.data?.type === "muha-bingo-appearance" && activeGameId === "bingo") {
    syncBingoAppearanceButton(event.data.appearance);
    return;
  }
  if (event.data?.type !== "muha-bingo-focus-player-hall") return;
  if (activeGameId !== "bingo") launchGame("bingo");
  window.focus();
  gameFrame.focus();
});

function syncPrettyPennyFrameWidth() {
  if (activeGameId !== "pretty-penny") return;
  const frameDocument = gameFrame.contentDocument;
  if (!frameDocument?.documentElement || !frameDocument.body) return;
  const frameWidth = Math.floor(frameDocument.documentElement.clientWidth);
  if (frameWidth < 1) return;

  const fixedWidth = `${frameWidth}px`;
  frameDocument.documentElement.style.width = fixedWidth;
  frameDocument.documentElement.style.maxWidth = fixedWidth;
  frameDocument.body.style.width = fixedWidth;
  frameDocument.body.style.maxWidth = fixedWidth;

  const game = frameDocument.querySelector(".game");
  const card = frameDocument.querySelector(".card");
  if (game) {
    game.style.width = "100%";
    game.style.maxWidth = "100%";
    game.style.marginInline = "0";
  }
  if (card) {
    card.style.width = "100%";
    card.style.maxWidth = "100%";
  }
}

window.addEventListener("resize", syncPrettyPennyFrameWidth);

gameFrame.addEventListener("load", () => {
  if (!activeGameId) return;
  try{if(gameFrame.contentWindow.location.href==="about:blank")return;}catch{}
  window.clearTimeout(gameLoadTimer);
  try {
    const frameDocument = gameFrame.contentDocument;
    const visibleText = frameDocument?.body?.innerText?.trim();
    const hasContent = Boolean(frameDocument?.body?.children?.length || visibleText);
    if (!hasContent) {
      showGameError("The game opened without any content.");
      return;
    }
  } catch {

  }
  gameFrame.contentDocument?.addEventListener('focusin',scheduleGameViewport);
  gameFrame.contentDocument?.addEventListener('focusout',scheduleGameViewport);
  syncPrettyPennyFrameWidth();
  window.requestAnimationFrame(syncPrettyPennyFrameWidth);
  window.setTimeout(syncPrettyPennyFrameWidth, 150);
  // Keep the loading cover until the sized frame has had a complete paint turn.
  const loadedGame=activeGameId,loadedDocument=gameFrame.contentDocument;
  syncGameViewport();
  window.requestAnimationFrame(()=>{
   if(activeGameId!==loadedGame||gameFrame.contentDocument!==loadedDocument)return;
   syncGameViewport();
   gameFrame.getBoundingClientRect();
   window.requestAnimationFrame(()=>{
    if(activeGameId!==loadedGame||gameFrame.contentDocument!==loadedDocument||gameView.hidden)return;
    syncGameViewport();
    gameLoadState.hidden=true;
   });
  });
  if (slotGameIds.has(activeGameId)) {
    const experience = gameFrame.contentWindow?.slotExperience;
    syncSlotModeToolbar(experience?.getDisplayMode(), experience?.isInteractionLocked());
  }
  if (!bingoToolbarControls.hidden) {
    sendBingoTheme(bingoThemeSelect.value);
    gameFrame.contentWindow?.postMessage({ type: "muha-bingo-request-appearance" }, window.location.origin);
  }
});

gameFrame.addEventListener("error", () => {
  if (activeGameId) showGameError();
});

reloadGameButton.addEventListener("click", () => {
  const url = activeGameUrl();
  if (!url) return showLauncher();
  showGameLoading();
  navigateGameFrame(url);
});

returnToLibraryFromError.addEventListener("click", showLauncher);

window.addEventListener("popstate", () => {
  const gameId = window.location.hash.slice(1);
  if (games[gameId]) { if(activeGameId!==gameId)launchGame(gameId, false); }
  else showLauncher(false);
});

syncFeaturedLayout();
showSlide(Math.max(0, slides.findIndex((slide) => slide.dataset.heroGame === "mine-vault")));
restartSlider();
const requestedGame = window.location.hash.slice(1);
if (games[requestedGame]) launchGame(requestedGame, false);

// The shared collapsible bar owns hosted Monopoly Deal's utility controls.
document.querySelectorAll('[data-deal-command]').forEach(button=>{
 button.addEventListener('click',()=>{
  if(activeGameId!=='monopoly-deal')return;
  gameFrame.contentWindow?.postMessage({type:'muha-deal-command',command:button.dataset.dealCommand},location.origin);
 });
});
