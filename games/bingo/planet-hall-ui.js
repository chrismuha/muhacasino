(() => {
  const launchParameters = new URLSearchParams(window.location.search);
  if (launchParameters.has("screen") || launchParameters.has("player")) return;

  let renderQueued = false;
  const cardSerialStartKey = "muha-bingo-card-serial-start";
  const cardSerialStepKey = "muha-bingo-card-serial-step";
  const specialBallStorageKey = "muha-bingo-special-ball-settings";
  const planetFooterCollapsedStorageKey = "muha-bingo-planet-footer-collapsed";

  function specialBallDisplaySettings() {
    try {
      return {
        hotEnabled: false,
        hotNumber: 1,
        hotMultiplier: 2,
        birthdayEnabled: false,
        birthdayNumber: 1,
        birthdayDate: "",
        birthdayMultiplier: 2,
        ...JSON.parse(window.localStorage.getItem(specialBallStorageKey) || "{}"),
      };
    } catch {
      return {};
    }
  }

  function birthdayDisplayIsActive(settings) {
    const today = new Date();
    const monthDay = `${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    return Boolean(settings.birthdayEnabled && settings.birthdayDate?.slice(5) === monthDay);
  }

  function syncSpecialBallDisplay(shell) {
    const settings = specialBallDisplaySettings();
    const hotFeature = shell.querySelector(".planet-idle-feature.hot-ball");
    const birthdayFeature = shell.querySelector(".planet-idle-feature.birthday-ball");
    const birthdayActive = birthdayDisplayIsActive(settings);
    const hotBall = hotFeature.querySelector(".planet-idle-ball");
    hotBall.textContent = settings.hotEnabled ? String(settings.hotNumber) : "";
    hotBall.classList.toggle("is-placeholder", !settings.hotEnabled);
    hotFeature.querySelector("small").textContent = settings.hotEnabled ? `${settings.hotMultiplier}× PRIZE` : "OFF";
    hotFeature.classList.toggle("is-active", Boolean(settings.hotEnabled));
    const birthdayBall = birthdayFeature.querySelector(".planet-idle-ball");
    birthdayBall.textContent = birthdayActive ? String(settings.birthdayNumber) : "";
    birthdayBall.classList.toggle("is-placeholder", !birthdayActive);
    birthdayFeature.querySelector("small").textContent = birthdayActive
      ? `${settings.birthdayMultiplier}× PRIZE · ACTIVE TODAY`
      : settings.birthdayEnabled ? "SCHEDULED" : "OFF";
    birthdayFeature.classList.toggle("is-active", birthdayActive);
  }

  function savedPositiveInteger(key, fallback) {
    try {
      const value = Number(window.localStorage.getItem(key));
      return Number.isSafeInteger(value) && value > 0 ? value : fallback;
    } catch {
      return fallback;
    }
  }

  function cardSerial(cardIndex) {
    const start = savedPositiveInteger(cardSerialStartKey, 1);
    const step = savedPositiveInteger(cardSerialStepKey, 1);
    return start + (cardIndex * step);
  }

  function numberFromCell(cell) {
    const value = cell.querySelector("strong")?.textContent?.trim();
    return /^\d+$/.test(value || "") ? Number(value) : null;
  }

  function cardCopy(sourceCard, cardIndex) {
    const copy = sourceCard.cloneNode(true);
    copy.classList.add("planet-card");
    copy.dataset.sourceCard = String(cardIndex);
    copy.dataset.cardLabel = `#${cardSerial(cardIndex)}`;
    const distanceText = sourceCard.querySelector(".card-distance strong")?.textContent?.trim() || "";
    const distanceMatch = distanceText.match(/^(\d+)\s+(?:left until Bingo|Away)$/i);
    copy.dataset.cardAway = /^Bingo!/i.test(distanceText)
      ? "BINGO!"
      : distanceMatch
        ? `${distanceMatch[1]} Away`
        : "— Away";
    copy.querySelectorAll("button.number-cell").forEach((cell, cellIndex) => {
      cell.dataset.sourceCell = String(cellIndex);
      cell.removeAttribute("tabindex");
    });
    return copy;
  }

  function activeCalledNumbers(sourceCards) {
    const called = new Set();
    sourceCards.forEach((card) => {
      card.querySelectorAll(".number-cell.called").forEach((cell) => {
        const number = numberFromCell(cell);
        if (number) called.add(number);
      });
    });
    return called;
  }

  function renderNumberBoard(board, calledNumbers, latestNumber) {
    if (board.children.length !== 75) {
      const cells = Array.from({length:75}, (_, index) => {
        const cell = document.createElement('span');
        cell.textContent = String(index + 1);
        return cell;
      });
      board.replaceChildren(...cells);
    }
    [...board.children].forEach((cell, index) => {
      cell.classList.toggle('called', calledNumbers.has(index + 1));
      cell.classList.toggle('latest', index + 1 === latestNumber);
    });
  }

  function syncPlanetHall() {
    renderQueued = false;
    const shell = document.querySelector(".planet-hall-shell");
    const sourceCards = [...document.querySelectorAll("#app .bingo-card:not(.preview-card):not(.verification-full-card)")];
    if (!shell) return;

    const sourceAppShell = document.querySelector("#app .app-shell");
    const appearance = sourceAppShell?.classList.contains("theme-light") ? "light" : "dark";
    if (shell.dataset.appearance !== appearance) {
      const legendInk = appearance === "light" ? "#17243a" : "#ffffff";
      shell.dataset.appearance = appearance;
      shell.querySelectorAll(".planet-legend-item, .planet-legend-label").forEach((label) => {
        label.style.setProperty("color", legendInk, "important");
        label.style.setProperty("-webkit-text-fill-color", legendInk, "important");
        label.style.setProperty("text-shadow", "none", "important");
        label.style.setProperty("opacity", "1", "important");
      });
      shell.querySelectorAll(".planet-free-item, .planet-free-item .planet-legend-label").forEach((freeLabel) => {
        freeLabel.style.setProperty("color", legendInk, "important");
        freeLabel.style.setProperty("-webkit-text-fill-color", legendInk, "important");
      });
    }

    const wall = shell.querySelector(".planet-card-wall");
    const empty = shell.querySelector(".planet-empty");
    const cardSnapshot = sourceCards.map((card, index) => `${cardSerial(index)}:${card.outerHTML}`).join('');
    if (wall._sourceSnapshot !== cardSnapshot) {
      wall.replaceChildren(...sourceCards.map(cardCopy));
      wall._sourceSnapshot = cardSnapshot;
    }
    empty.hidden = sourceCards.length > 0;

    const roundActive = document.documentElement.classList.contains("dealer-round-active");
    const idleFlashboard = shell.querySelector(".planet-idle-flashboard");
    shell.classList.toggle("planet-round-idle", !roundActive);
    if (idleFlashboard) idleFlashboard.hidden = roundActive;
    syncSpecialBallDisplay(shell);

    const sourceBall = document.querySelector(
      "#app .bingo-ball, #app .dealer-current-ball, #app .audience-ball"
    );
    const latestText = sourceBall?.querySelector("strong")?.textContent?.trim() || "#";
    const latestLetter = sourceBall?.querySelector("span, small")?.textContent?.trim() || "—";
    const latestNumber = /^\d+$/.test(latestText) ? Number(latestText) : null;
    const ballMarker = shell.querySelector(".planet-current-ball small");
    const markerText = latestNumber ? latestLetter : "—";
    if (ballMarker.textContent !== markerText) ballMarker.textContent = markerText;
    ballMarker.classList.toggle("is-placeholder", !latestNumber);
    ballMarker.closest(".planet-current-ball")?.classList.toggle("has-placeholder", !latestNumber);
    const currentBall = shell.querySelector(".planet-current-ball");
    const numberText = latestNumber ? latestText : "#";
    if (currentBall.querySelector("strong").textContent !== numberText) currentBall.querySelector("strong").textContent = numberText;
    const ballLabel = latestNumber ? `Current ball ${latestLetter} ${latestText}` : "No ball called yet";
    if (currentBall.getAttribute("aria-label") !== ballLabel) currentBall.setAttribute("aria-label", ballLabel);
    renderNumberBoard(shell.querySelector(".planet-number-board"), activeCalledNumbers(sourceCards), latestNumber);
    renderNumberBoard(shell.querySelector(".planet-idle-number-board"), activeCalledNumbers(sourceCards), latestNumber);

    const patternCopy = shell.querySelector(".planet-pattern-copy");
    const sourcePattern = document.querySelector("#app .footer-pattern");
    if (patternCopy && sourcePattern && patternCopy._sourceSnapshot !== sourcePattern.outerHTML) {
      patternCopy.replaceChildren(sourcePattern.cloneNode(true));
      patternCopy._sourceSnapshot = sourcePattern.outerHTML;
    }

    const darkMode = document.querySelector("#app .app-shell")?.classList.contains("theme-dark");
    const modeButton = shell.querySelector(".planet-mode-trigger");
    if (modeButton) {
      const modeMarkup = darkMode
        ? '<span aria-hidden="true">☀</span> LIGHT'
        : '<span aria-hidden="true">☾</span> DARK';
      if (modeButton.innerHTML !== modeMarkup) modeButton.innerHTML = modeMarkup;
      const modeLabel = darkMode ? "Use light mode" : "Use dark mode";
      if (modeButton.getAttribute("aria-label") !== modeLabel) modeButton.setAttribute("aria-label", modeLabel);
    }
  }

  function queueSync() {
    if (renderQueued) return;
    renderQueued = true;
    window.requestAnimationFrame(syncPlanetHall);
  }

  function fitTextToWidth(element, availableWidth, maximumSize, minimumSize) {
    if (!element || availableWidth <= 0) return;
    let size = maximumSize;
    element.style.fontSize = `${size * 0.75}pt`;
    while (size > minimumSize && element.scrollWidth > availableWidth) {
      size -= 0.5;
      element.style.fontSize = `${size * 0.75}pt`;
    }
  }

  function fitPlanetHallText() {
    const shell = document.querySelector(".planet-hall-shell");
    if (!shell) return;
    shell.querySelectorAll(".planet-footer-controls button").forEach((button) => {
      const label = button.querySelector("span");
      if (!label) return;
      const icon = button.querySelector(".bi");
      const style = getComputedStyle(button);
      const horizontalPadding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const gap = icon ? parseFloat(style.columnGap || style.gap || 0) : 0;
      const iconWidth = icon?.getBoundingClientRect().width || 0;
      const available = button.clientWidth - horizontalPadding - gap - iconWidth - 2;
      const isPrimary = button.matches(".hall-start-button, .hall-dealer-button");
      fitTextToWidth(label, available, isPrimary ? 20 : 16, 6);
    });

    const ball = shell.querySelector(".planet-current-ball");
    const number = ball?.querySelector("strong");
    if (ball && number) {
      const maximum = Math.min(48, Math.max(22, ball.clientHeight * 0.46));
      fitTextToWidth(number, ball.clientWidth * 0.72, maximum, 20);
    }
  }

  function syncPlanetHallViewport() {
    const shell = document.querySelector(".planet-hall-shell");
    if (!shell) return;
    const viewportHeight = Math.max(window.innerHeight || 0, document.documentElement.clientHeight || 0);
    if (!viewportHeight) return;
    const height = `${Math.round(viewportHeight)}px`;
    shell.style.setProperty("height", height, "important");
    shell.style.setProperty("min-height", height, "important");
    shell.style.setProperty("max-height", height, "important");
    const headerHeight = Math.ceil(shell.querySelector(".planet-terminal-header")?.getBoundingClientRect().height || 0);
    const footerHeight = Math.ceil(shell.querySelector(".planet-status-bar")?.getBoundingClientRect().height || 0);
    shell.style.setProperty("--planet-shell-header-height", `${headerHeight}px`);
    shell.style.setProperty("--planet-shell-footer-height", `${footerHeight}px`);
  }

  function mountPlanetHall() {
    if (document.querySelector(".planet-hall-shell")) return;
    const shell = document.createElement("main");
    shell.className = "planet-hall-shell";
    shell.innerHTML = `
      <header class="planet-terminal-header">
        <div class="muha-bingo-logo" role="img" aria-label="Muha Bingo">
          <span class="muha-bingo-words"><b>MUHA</b><span>BINGO</span></span>
        </div>
        <button class="planet-mode-trigger" type="button" aria-label="Use dark mode">
          <span aria-hidden="true">☾</span> DARK
        </button>
      </header>
      <section class="planet-play-surface">
        <section class="planet-idle-flashboard" aria-label="Waiting for dealer flashboard">
          <header>
            <div class="planet-idle-feature hot-ball">
              <span class="planet-idle-ball is-placeholder" aria-hidden="true"></span>
              <strong>HOT BALL</strong>
              <small>OFF</small>
            </div>
            <div class="planet-idle-message">
              <strong>WAITING FOR DEALER TO START GAME</strong>
              <span>The full flashboard will update when calling begins.</span>
            </div>
            <div class="planet-idle-feature birthday-ball">
              <span class="planet-idle-ball is-placeholder" aria-hidden="true"></span>
              <strong>BIRTHDAY BALL</strong>
              <small>OFF</small>
            </div>
          </header>
          <div class="planet-idle-number-board" aria-label="Bingo numbers 1 through 75"></div>
        </section>
        <div class="planet-card-area">
          <div class="planet-card-wall"></div>
          <div class="planet-empty">
            <strong>PLAYER HALL</strong>
            <span>Use PURCHASE to prepare cards for this session.</span>
          </div>
        </div>
        <aside class="planet-number-board" aria-label="Called number board"></aside>
      </section>
      <footer class="planet-status-bar">
        <button class="planet-footer-collapse bar-collapse-chevron" type="button" aria-expanded="true" aria-label="Collapse Hall footer" title="Collapse Hall footer"><span aria-hidden="true"></span></button>
        <section class="planet-pattern-box" aria-label="Current winning pattern">
          <div class="planet-pattern-copy"></div>
          <div class="planet-pattern-legend" aria-label="Card mark legend">
            <span class="planet-legend-item planet-called-item"><i class="planet-legend-swatch planet-called-swatch"></i><b class="planet-legend-label">Called</b></span>
            <span class="planet-legend-item planet-marked-item"><i class="planet-legend-swatch planet-marked-swatch"></i><b class="planet-legend-label">Player marked</b></span>
            <span class="planet-legend-item planet-free-item"><i class="planet-legend-swatch planet-free-swatch"></i><b class="planet-legend-label">Free space</b></span>
            <small>Good luck &amp; have fun!</small>
          </div>
        </section>
        <div class="planet-current-ball" aria-label="No ball called yet"><small>—</small><strong>#</strong></div>
        <div class="planet-credit"><strong>∞</strong><span>CREDITS</span></div>
      </footer>
    `;
    const setFooterCollapsed = (collapsed) => {
      const footerCollapse = shell.querySelector(".planet-footer-collapse");
      shell.classList.toggle("planet-footer-collapsed", collapsed);
      shell.scrollTop = 0;
      footerCollapse.setAttribute("aria-expanded", String(!collapsed));
      footerCollapse.setAttribute("aria-label", collapsed ? "Expand Hall footer" : "Collapse Hall footer");
      footerCollapse.title = collapsed ? "Expand Hall footer" : "Collapse Hall footer";
      window.requestAnimationFrame(syncPlanetHallViewport);
    };
    window.setPlanetFooterCollapsed = setFooterCollapsed;

    shell.addEventListener("click", (event) => {
      const footerCollapse = event.target.closest(".planet-footer-collapse");
      if (footerCollapse) {
        const collapsed = !shell.classList.contains("planet-footer-collapsed");
        setFooterCollapsed(collapsed);
        try {
          window.localStorage.setItem(planetFooterCollapsedStorageKey, String(collapsed));
        } catch {

        }
        return;
      }
      const modeTrigger = event.target.closest(".planet-mode-trigger");
      if (modeTrigger) {
        document.querySelector('#app .appearance-btn[aria-label^="Use "]')?.click();
        queueSync();
        return;
      }
      const copiedCell = event.target.closest("[data-source-cell]");
      if (!copiedCell) return;
      const copiedCard = copiedCell.closest("[data-source-card]");
      const sourceCards = [...document.querySelectorAll("#app .bingo-card:not(.preview-card):not(.verification-full-card)")];
      sourceCards[Number(copiedCard.dataset.sourceCard)]
        ?.querySelectorAll("button.number-cell")[Number(copiedCell.dataset.sourceCell)]
        ?.click();
    });
    document.body.append(shell);
    try {
      setFooterCollapsed(window.localStorage.getItem(planetFooterCollapsedStorageKey) === "true");
    } catch {
      setFooterCollapsed(false);
    }
    syncPlanetHallViewport();
    setFooterCollapsed(false);
    const footerControls = document.querySelector(".planet-footer-controls");
    if (footerControls) shell.querySelector(".planet-status-bar").append(footerControls);
    const hallResizeObserver = new ResizeObserver(() => window.requestAnimationFrame(() => {
      syncPlanetHallViewport();
      fitPlanetHallText();
    }));
    hallResizeObserver.observe(shell);
    new MutationObserver(() => window.requestAnimationFrame(fitPlanetHallText)).observe(shell, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    window.addEventListener("storage", (event) => {
      if ([cardSerialStartKey, cardSerialStepKey, specialBallStorageKey].includes(event.key)) queueSync();
    });
    window.addEventListener("muha-bingo-special-balls-changed", queueSync);
    window.addEventListener("resize", syncPlanetHallViewport, { passive: true });
    window.visualViewport?.addEventListener("resize", syncPlanetHallViewport, { passive: true });

    const sourceApp = document.querySelector("#app");
    if (sourceApp) new MutationObserver(queueSync).observe(sourceApp, { childList: true, subtree: true, attributes: true });
    new MutationObserver(queueSync).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    queueSync();
    window.requestAnimationFrame(syncPlanetHallViewport);
    window.requestAnimationFrame(fitPlanetHallText);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountPlanetHall, { once: true });
  } else {
    mountPlanetHall();
  }
})();


(() => {
  let contrastFrame = 0;

  const dealerShortcuts = [
    ["Space", "Call number"],
    ["P", "Play / pause"],
    ["U", "Undo"],
    ["V", "Verify claim"],
    ["A", "Audience"],
  ];

  function enhanceDealerShortcuts() {
    document.querySelectorAll("#app .dealer-layout .fixed-dealer-status > small:not([data-shortcuts-enhanced])").forEach((shortcutBar) => {
      shortcutBar.dataset.shortcutsEnhanced = "true";
      shortcutBar.classList.add("dealer-shortcuts");
      shortcutBar.replaceChildren(...dealerShortcuts.map(([key, label]) => {
        const item = document.createElement("span");
        const keycap = document.createElement("kbd");
        const copy = document.createElement("span");
        keycap.textContent = key;
        copy.textContent = label;
        item.append(keycap, copy);
        return item;
      }));
      shortcutBar.setAttribute("aria-label", "Dealer keyboard shortcuts");
    });
    document.querySelectorAll("#app .dealer-layout .fixed-dealer-status").forEach((statusBar) => {
      const dealerLayout = statusBar.closest(".dealer-layout");
      if (dealerLayout && statusBar !== dealerLayout.lastElementChild) dealerLayout.append(statusBar);
    });
  }

  function enforceDealerHeaderContrast() {
    contrastFrame = 0;
    enhanceDealerShortcuts();
    const shell = document.querySelector("#app .app-shell");
    const heading = shell?.querySelector(".dealer-layout .dealer-hero .eyebrow");
    if (!heading) return;
    const surface = heading.closest(".dealer-hero") || heading.closest(".dealer-layout");
    const rgb = getComputedStyle(surface).backgroundColor.match(/[\d.]+/g)?.slice(0, 3).map(Number);
    const luminance = rgb?.length === 3 ? (rgb[0] * 0.299) + (rgb[1] * 0.587) + (rgb[2] * 0.114) : 0;
    const isClassicLight = shell.classList.contains("theme-light")
      && ["classic", "current"].includes(document.documentElement.dataset.bingoTheme);
    const color = isClassicLight || luminance > 140 ? "#000000" : "#ffffff";
    if (heading.style.getPropertyValue("color") !== color) {
      heading.style.setProperty("color", color, "important");
      heading.style.setProperty("-webkit-text-fill-color", color, "important");
      heading.style.setProperty("opacity", "1", "important");
    }
  }

  function queueDealerHeaderContrast() {
    if (contrastFrame) return;
    contrastFrame = window.requestAnimationFrame(enforceDealerHeaderContrast);
  }

  function observeDealerHeaderContrast() {
    const app = document.querySelector("#app");
    if (!app) return;
    new MutationObserver(queueDealerHeaderContrast).observe(app, {
      attributes: true,
      attributeFilter: ["class"],
      childList: true,
      subtree: true,
    });
    queueDealerHeaderContrast();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", observeDealerHeaderContrast, { once: true });
  } else {
    observeDealerHeaderContrast();
  }
})();
