(function () {
    "use strict";

    const pathParts = location.pathname.split("/").filter(Boolean);
    const gameKey = (location.pathname.endsWith("/") ? pathParts.at(-1) : pathParts.at(-2)) || "slots";
    const storageKey = `muhaCasino.slotExperience.${gameKey}.v1`;
    const defaultWheelPrizes = [
        { type: "multiplier", value: 1 },
        { type: "multiplier", value: 1.5 },
        { type: "multiplier", value: 2 },
        { type: "fixed", value: 10 },
        { type: "multiplier", value: 3 },
        { type: "jackpot", tier: "mini" },
    ];
    const defaultWheelSizes = [10, 10, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8];

    function normalizeWheelSizes(sizes) {
        const normalized = Array.from({ length: 12 }, (_, index) => {
            const value = Number(sizes?.[index]);
            return Math.max(2, Math.min(78, Math.round((Number.isFinite(value) ? value : defaultWheelSizes[index]) / 2) * 2));
        });
        let difference = 100 - normalized.reduce((sum, size) => sum + size, 0);
        while (difference !== 0) {
            const direction = Math.sign(difference) * 2;
            const index = normalized.findIndex((size) => direction > 0 ? size <= 76 : size >= 4);
            if (index < 0) break;
            normalized[index] += direction;
            difference -= direction;
        }
        return normalized;
    }
    const jackpotScheduleDefaults = { mini: 10, minor: 100, major: 1000, grand: 25000 };

    // Award policy only: wagers, deposits, and threshold counters retain cents.
    function roundWinUSD(value) {
        const amount = Number(value);
        return Number.isFinite(amount) && amount > 0 ? Math.max(1, Math.ceil(amount - 1e-9)) : 0;
    }

    function thresholdCents(value, fallback) {
        const amount = Number(value);
        return Math.round(Math.max(0.01, Math.min(1_000_000_000,
            Number.isFinite(amount) && amount > 0 ? amount : fallback)) * 100);
    }

    function normalizeJackpotSchedule(saved = {}) {
        return {
            enabled: saved.enabled === true,
            tiers: Object.fromEntries(Object.entries(jackpotScheduleDefaults).map(([name, fallback]) => {
                const tier = saved.tiers?.[name] || {};
                return [name, {
                    enabled: tier.enabled !== false,
                    firstCents: thresholdCents(Number(tier.firstCents) / 100, fallback),
                    repeatCents: thresholdCents(Number(tier.repeatCents) / 100, fallback),
                    middleCents: Array.isArray(tier.middleCents) ? Array.from({ length: 3 }, (_, index) =>
                        thresholdCents(Number(tier.middleCents[index]) / 100, Number(tier.repeatCents) / 100 || fallback)) : null,
                    spentCents: Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(Number(tier.spentCents) || 0))),
                    hitCount: Math.max(0, Math.floor(Number(tier.hitCount) || 0)),
                    pendingCount: Math.max(0, Math.floor(Number(tier.pendingCount) || 0)),
                }];
            })),
        };
    }

    function jackpotMiddleIntervals(tier) {
        return tier.middleCents || [tier.repeatCents, tier.repeatCents, tier.repeatCents];
    }

    function earnedScheduledJackpots(tier) {
        if (tier.spentCents < tier.firstCents) return 0;
        let remaining = tier.spentCents - tier.firstCents;
        let earned = 1;
        for (const interval of jackpotMiddleIntervals(tier)) {
            if (remaining < interval) return earned;
            remaining -= interval;
            earned += 1;
        }
        return earned + Math.floor(remaining / tier.repeatCents);
    }

    function nextScheduledJackpotAt(tier) {
        const middle = jackpotMiddleIntervals(tier);
        return tier.firstCents + middle.slice(0, Math.min(3, tier.hitCount)).reduce((sum, value) => sum + value, 0)
            + Math.max(0, tier.hitCount - 3) * tier.repeatCents;
    }

    // All accounting uses integer cents so repeated small wagers hit exactly.
    function advanceJackpotSchedule(schedule, amount) {
        if (!schedule.enabled || !Number.isFinite(amount) || amount <= 0) return;
        const cents = Math.round(amount * 100);
        Object.values(schedule.tiers).forEach((tier) => {
            if (!tier.enabled) return;
            tier.spentCents = Math.min(Number.MAX_SAFE_INTEGER, tier.spentCents + cents);
            const earned = earnedScheduledJackpots(tier);
            tier.pendingCount += Math.max(0, earned - tier.hitCount);
            tier.hitCount = earned;
        });
    }

    function resetJackpotScheduleProgress(schedule) {
        Object.values(schedule.tiers).forEach((tier) => {
            tier.spentCents = 0;
            tier.hitCount = 0;
            tier.pendingCount = 0;
        });
    }

    function normalizeStickyLinkSettings(saved = {}) {
        const chance = Number(saved.triggerChance);
        const duration = Number(saved.spins);
        return {
            enabled: saved.enabled !== false,
            triggerChance: Number.isFinite(chance) ? Math.min(100, Math.max(0, chance)) : 3,
            spins: Number.isFinite(duration) ? Math.min(100, Math.max(1, Math.round(duration))) : 5,
        };
    }

    const state = {
        displayMode: "credits",
        withdrawalDemo: false,
        buyBonusEnabled: true,
        luckyWheel: true,
        autoLowerBet: true,
        wheelOdds: 0.5,
        wheelSizes: [...defaultWheelSizes],
        wheelPrizes: defaultWheelPrizes.map((prize) => ({ ...prize })),
        pointerOdds: [60, 30, 10],
        stickyLink: normalizeStickyLinkSettings(),
        linkChips: { minMultiplier: 1, maxMultiplier: 25, minCount: 2, maxCount: 4, winChance: 10, teaserChance: 3 },
        lifetimeWagered: 0,
        lifetimeWon: 0,
        lifetimeLost: 0,
        collapseEmptyResults: false,
        revealDoors: "off",
        revealDoorRows: [0, 1, 2, 3, 4],
        deposited: 100,
        played: 0,
        balance: 100,
        jackpots: null,
        jackpotSchedule: normalizeJackpotSchedule(),
        interactionLocked: false,
    };

    try {
        const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
        state.displayMode = ["credits", "money"].includes(saved.displayMode)
            ? saved.displayMode
            : (saved.moneyMode ? "money" : "credits");
        state.withdrawalDemo = typeof saved.withdrawalDemo === "boolean"
            ? saved.withdrawalDemo
            : Boolean(saved.moneyMode);
        state.buyBonusEnabled = saved.buyBonusEnabled !== false;
        state.luckyWheel = saved.luckyWheel !== false;
        state.autoLowerBet = saved.autoLowerBet !== false;
        state.wheelOdds = Math.min(0.99, Math.max(0.01, Number(saved.wheelOdds) || 0.5));
        state.wheelSizes = normalizeWheelSizes(saved.wheelSizes);
        state.pointerOdds = Array.isArray(saved.pointerOdds) && saved.pointerOdds.length === 3
            ? saved.pointerOdds.map((value, index) => {
                const numericValue = Number(value);
                return Number.isFinite(numericValue)
                    ? Math.max(0, Math.min(100, numericValue))
                    : [60, 30, 10][index];
            })
            : [60, 30, 10];
        if (state.pointerOdds.every((value) => value === 0)) state.pointerOdds = [60, 30, 10];
        state.wheelPrizes = Array.isArray(saved.wheelPrizes) && saved.wheelPrizes.length === 6
            ? saved.wheelPrizes.map((prize, index) => normalizeWheelPrize(prize, defaultWheelPrizes[index]))
            : defaultWheelPrizes.map((prize, index) => ({
                ...prize,
                ...(Array.isArray(saved.wheelMultipliers) && index < saved.wheelMultipliers.length
                    ? { type: "multiplier", value: Math.max(1, Number(saved.wheelMultipliers[index]) || index + 1) }
                    : {}),
            }));
        state.collapseEmptyResults = saved.collapseEmptyResults === true;
        state.revealDoors = ["off", "reels", "symbols"].includes(saved.revealDoors) ? saved.revealDoors : "off";
        state.revealDoorRows = Array.isArray(saved.revealDoorRows)
            ? [...new Set(saved.revealDoorRows.map(Number).filter((row) => Number.isInteger(row) && row >= 0 && row < 5))]
            : [0, 1, 2, 3, 4];
        state.jackpotSchedule = normalizeJackpotSchedule(saved.jackpotSchedule);
        state.jackpots = saved.jackpots && typeof saved.jackpots === "object" ? saved.jackpots : null;
        state.stickyLink = normalizeStickyLinkSettings(saved.stickyLink);
        state.linkChips = { ...state.linkChips, ...(saved.linkChips || {}) };
        state.lifetimeWagered = Math.max(0, Number(saved.lifetimeWagered) || 0);
        state.lifetimeWon = Math.max(0, Number(saved.lifetimeWon) || 0);
        state.lifetimeLost = Math.max(0, Number(saved.lifetimeLost) || 0);
    } catch {  }

    const MAX_JACKPOT_AMOUNT = 3_000_000;

    function numericAmount(value) {
        const amount = Math.min(MAX_JACKPOT_AMOUNT, Math.max(0, Number(value) || 0));
        return amount.toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
            useGrouping: true,
        });
    }

    function money(value) {
        return `$${numericAmount(value)}`;
    }

    function formatAmount(value) {
        const amount = numericAmount(value);
        return state.displayMode === "money" ? `$${amount}` : `${amount} cr`;
    }

    function formatJackpotAmount(value) {
        const amount = Math.min(MAX_JACKPOT_AMOUNT, Math.max(0, Math.round(Number(value) || 0)))
            .toLocaleString("en-US", { maximumFractionDigits: 0, useGrouping: true });
        return state.displayMode === "money" ? `$${amount}` : `${amount} cr`;
    }

    function save() {
        try {
            localStorage.setItem(storageKey, JSON.stringify({
                displayMode: state.displayMode,
                withdrawalDemo: state.withdrawalDemo,
                buyBonusEnabled: state.buyBonusEnabled,
                luckyWheel: state.luckyWheel,
                autoLowerBet: state.autoLowerBet,
                wheelOdds: state.wheelOdds,
                wheelSizes: state.wheelSizes,
                wheelPrizes: state.wheelPrizes,
                pointerOdds: state.pointerOdds,
                linkChips: state.linkChips,
                stickyLink: state.stickyLink,
                lifetimeWagered: state.lifetimeWagered,
                lifetimeWon: state.lifetimeWon,
                lifetimeLost: state.lifetimeLost,
                collapseEmptyResults: state.collapseEmptyResults,
                revealDoors: state.revealDoors,
                revealDoorRows: state.revealDoorRows,
                jackpots: state.jackpots,
                jackpotSchedule: state.jackpotSchedule,
            }));
        } catch {  }
    }

    function withdrawable() {
        return state.played + 0.0001 >= state.deposited ? Math.max(0, state.balance) : 0;
    }

    function normalizeWheelPrize(prize, fallback = { type: "multiplier", value: 1 }) {
        const type = ["multiplier", "fixed", "jackpot"].includes(prize?.type) ? prize.type : fallback.type;
        if (type === "jackpot") {
            const tier = ["mini", "minor", "major", "grand"].includes(prize?.tier) ? prize.tier : (fallback.tier || "mini");
            return { type, tier };
        }
        const value = Number(prize?.value) || Number(fallback.value) || 1;
        return { type, value: type === "fixed" ? roundWinUSD(value) || 1 : Math.max(0.25, value) };
    }

    function formatWheelPrize(prize) {
        if (prize.type === "jackpot") return prize.tier.toUpperCase();
        if (prize.type === "fixed") return money(prize.value);
        return `${Number(prize.value).toLocaleString(undefined, { maximumFractionDigits: 2 })}×`;
    }

    function spinWheel(element, targetDegrees, duration = 5600) {
        if (!element) return Promise.resolve();
        const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
        const spinDuration = reduceMotion ? Math.min(2600, Math.max(1800, Number(duration) || 0)) : Math.max(5200, Number(duration) || 0);
        element.getAnimations?.().forEach((animation) => animation.cancel());
        element.style.transition = "none";
        element.style.transform = "rotate(0deg)";
        // Force the reset to paint before applying the target transform. Mobile
        // Safari otherwise sometimes batches both writes and skips the spin.
        void element.offsetWidth;

        return new Promise((resolve) => {
            const start = performance.now();
            const animateFrame = (now) => {
                const progress = Math.min(1, (now - start) / spinDuration);
                const eased = 1 - Math.pow(1 - progress, 5);
                element.style.transform = `rotate(${targetDegrees * eased}deg)`;
                if (progress < 1) window.requestAnimationFrame(animateFrame);
                else { element.style.transform = `rotate(${targetDegrees}deg)`; resolve(); }
            };
            window.requestAnimationFrame(animateFrame);
        });
    }

    function pickWheelPointerCount(options = {}) {
        const totalOdds = state.pointerOdds.reduce((sum, value) => sum + value, 0) || 1;
        let roll = Math.random() * totalOdds;
        let winningValue = 1;
        for (let index = 0; index < state.pointerOdds.length; index++) {
            roll -= state.pointerOdds[index];
            if (roll <= 0) { winningValue = index + 1; break; }
        }
        if (options.automatic) return Promise.resolve(winningValue);
        const pointerLabel = `${winningValue} ${winningValue === 1 ? "POINTER" : "POINTERS"}`;
        const values = [
            { key: "winner-star", value: winningValue, label: `★ ${pointerLabel}` },
            { key: "winner-star", value: winningValue, label: `★ ${pointerLabel}` },
            { key: "winner-diamond", value: winningValue, label: `◆ ${pointerLabel}` },
            { key: "winner-diamond", value: winningValue, label: `◆ ${pointerLabel}` },
            { key: "winner-circle", value: winningValue, label: `● ${pointerLabel}` },
            { key: "winner-circle", value: winningValue, label: `● ${pointerLabel}` },
        ];
        for (let index = values.length - 1; index > 0; index--) {
            const swapIndex = Math.floor(Math.random() * (index + 1));
            [values[index], values[swapIndex]] = [values[swapIndex], values[index]];
        }
        const overlay = document.createElement("div");
        overlay.className = "overlay wheel-pointer-pick-overlay";
        overlay.innerHTML = `<div class="overlay-panel wheel-pointer-pick-panel" role="dialog" aria-modal="true"><h2>Pick &amp; Match Pointers</h2><p>Match two cards to choose how many pointers play the wheel.</p><div class="wheel-pointer-pick-grid"></div><strong class="wheel-pointer-pick-result">Pick a card</strong></div>`;
        document.body.append(overlay);
        const grid = overlay.querySelector(".wheel-pointer-pick-grid");
        const result = overlay.querySelector(".wheel-pointer-pick-result");
        const firstByValue = new Map();
        let finished = false;
        let acceptingPick = false;
        return new Promise((resolve) => {
            values.forEach((card, index) => {
                const button = document.createElement("button");
                button.type = "button";
                button.textContent = "?";
                button.disabled = true;
                button.style.setProperty("--deal-index", index);
                button.onclick = () => {
                    if (finished || !acceptingPick || button.classList.contains("is-revealed")) return;
                    acceptingPick = false;
                    button.disabled = true;
                    button.classList.add("is-revealed", "is-flipping");
                    button.textContent = card.label;
                    button.setAttribute("aria-label", card.label);
                    const firstMatch = firstByValue.get(card.key);
                    if (!firstMatch) {
                        firstByValue.set(card.key, button);
                        result.textContent = "Keep picking — find its match";
                        setTimeout(() => {
                            button.classList.remove("is-flipping");
                            acceptingPick = true;
                        }, 480);
                        return;
                    }
                    finished = true;
                    firstMatch.classList.add("is-winner");
                    button.classList.add("is-winner");
                    grid.querySelectorAll("button").forEach((card) => {
                        card.disabled = true;
                        if (!card.classList.contains("is-winner")) card.classList.add("is-loser");
                    });
                    result.textContent = `${card.value} ${card.value === 1 ? "POINTER" : "POINTERS"} WON!`;
                    setTimeout(() => { overlay.remove(); resolve(card.value); }, 1900);
                };
                grid.append(button);
                setTimeout(() => button.classList.add("is-dealt"), 120 * index);
            });
            setTimeout(() => {
                grid.querySelectorAll("button").forEach((button) => { button.disabled = false; });
                acceptingPick = true;
                result.textContent = "Pick a card";
                grid.querySelector("button")?.focus();
            }, values.length * 120 + 320);
        });
    }

    function showWheelPointers(wrap, count, pointerClass) {
        wrap?.querySelectorAll(`.${pointerClass}`).forEach((pointer) => pointer.remove());
        const positions = count === 1 ? [50] : count === 2 ? [42, 58] : [35, 50, 65];
        positions.forEach((left) => {
            const pointer = document.createElement("span");
            pointer.className = pointerClass;
            pointer.style.left = `${left}%`;
            pointer.setAttribute("aria-hidden", "true");
            wrap?.append(pointer);
        });
    }

    function wheelPrizeEditor(prize, index) {
        const value = prize.type === "jackpot" ? 1 : prize.value;
        const tier = prize.type === "jackpot" ? prize.tier : "mini";
        return `<div class="wheel-prize-card" data-wheel-editor="${index}" data-prize-type="${prize.type}">
            <strong>Win ${index + 1}</strong>
            <label>Type<select data-wheel-prize-type="${index}">
                <option value="multiplier"${prize.type === "multiplier" ? " selected" : ""}>Bet multiplier</option>
                <option value="fixed"${prize.type === "fixed" ? " selected" : ""}>Fixed value</option>
                <option value="jackpot"${prize.type === "jackpot" ? " selected" : ""}>Jackpot</option>
            </select></label>
            <label class="wheel-prize-number">Amount<input type="number" min="${prize.type === "fixed" ? 1 : 0.25}" max="1000000" step="${prize.type === "fixed" ? 1 : 0.25}" value="${value}" data-wheel-prize-value="${index}"></label>
            <label class="wheel-prize-tier">Tier<select data-wheel-prize-tier="${index}">
                ${["mini", "minor", "major", "grand"].map((name) => `<option value="${name}"${tier === name ? " selected" : ""}>${name[0].toUpperCase()}${name.slice(1)}</option>`).join("")}
            </select></label>
        </div>`;
    }

    function getConfiguredJackpotAmount(tierName, wager, _denomination = 0.01, fallback = 0.01) {
        const config = state.jackpots;
        const base = Number(config?.amounts?.[tierName] ?? fallback);
        if (!config?.enabled) return Math.min(MAX_JACKPOT_AMOUNT, roundWinUSD(base));
        const bet = Math.max(0.01, Number(wager) || config.baseWager);
        const amount = config.mode === "increment"
            ? base + ((bet - config.baseWager) / config.betStep) * config.stepAmount
            : base * (bet / config.baseWager);
        return Math.min(MAX_JACKPOT_AMOUNT, roundWinUSD(Math.max(1, amount)));
    }

    function updateMoneyUi() {
        document.body.classList.toggle("money-display-mode", state.displayMode === "money");
        document.body.classList.toggle("credits-display-mode", state.displayMode === "credits");
        const withdrawalToggle = document.getElementById("withdrawalDemoToggle");
        if (withdrawalToggle) withdrawalToggle.checked = state.withdrawalDemo;
        const button = document.getElementById("withdrawalButton");
        if (button) button.hidden = !state.withdrawalDemo;
        const balanceLabel = document.querySelector('.stat:has(#balance) .muted');
        if (balanceLabel) balanceLabel.textContent = state.displayMode === "money" ? "Available Balance:" : "Available Credits:";
        const adjustmentLabel = document.querySelector('label[for="creditStep"]');
        if (adjustmentLabel) adjustmentLabel.textContent = state.displayMode === "money" ? "Adjust Money (dollars):" : "Adjust Credits:";
        const insertedLabel = document.querySelector('.stat:has(#creditsInserted) .muted');
        if (insertedLabel) insertedLabel.textContent = state.displayMode === "money" ? "Money Added:" : "Credits Inserted:";
        const values = {
            withdrawalDeposited: state.deposited,
            withdrawalPlayed: state.played,
            withdrawalAvailable: withdrawable(),
        };
        Object.entries(values).forEach(([id, value]) => {
            const element = document.getElementById(id);
            if (element) element.textContent = money(value);
        });
        const progress = document.getElementById("withdrawalProgress");
        if (progress) {
            const remaining = Math.max(0, state.deposited - state.played);
            progress.textContent = remaining > 0
                ? `Play ${money(remaining)} more in paid wagers to meet the withdrawal rule.`
                : "Play-through requirement met for this session.";
        }
        save();
    }

    function updateResultBarUi() {
        document.body.classList.toggle("collapse-empty-slot-results", state.collapseEmptyResults);
        const toggle = document.getElementById("collapseEmptyResultsToggle");
        if (toggle) toggle.checked = state.collapseEmptyResults;
    }

    function getLuckyWheelSegments() {
        const totalSize = state.wheelSizes.reduce((sum, size) => sum + size, 0);
        let angle = 0;
        return Array.from({ length: 12 }, (_, index) => {
            const size = (state.wheelSizes[index] / totalSize) * 360;
            const segment = { index, start: angle, end: angle + size, center: angle + (size / 2), size, won: index % 2 === 0 };
            angle += size;
            return segment;
        });
    }

    function getWheelGroupOdds() {
        const total = state.wheelSizes.reduce((sum, size) => sum + size, 0);
        const wins = state.wheelSizes.reduce((sum, size, index) => sum + (index % 2 === 0 ? size : 0), 0);
        return total > 0 ? wins / total : 0.5;
    }

    function updateLuckyWheelUi() {
        const disc = document.querySelector(".lucky-wheel-disc");
        if (!disc) return;
        const winColors = ["#f8e8bb", "#f2cc63", "#dcebdc", "#f3c58f", "#f8e8bb", "#f2cc63"];
        const segments = getLuckyWheelSegments();
        disc.style.background = `conic-gradient(${segments.map((segment) => {
            const color = segment.won ? winColors[segment.index / 2] : "#167a5d";
            return `${color} ${segment.start}deg ${segment.end}deg`;
        }).join(",")})`;
        disc.setAttribute("aria-label", `Lucky wheel with ${Math.round(state.wheelOdds * 100)}% winning area and ${Math.round((1 - state.wheelOdds) * 100)}% no-award area`);
        disc.querySelectorAll("span").forEach((label, index) => {
            const segment = segments[index];
            const radians = segment.center * Math.PI / 180;
            label.style.left = `${50 + Math.sin(radians) * 33}%`;
            label.style.top = `${50 - Math.cos(radians) * 33}%`;
            label.hidden = segment.size < 0.1;
        });
    }

    function closeOverlay(id) {
        const overlay = document.getElementById(id);
        if (overlay) overlay.hidden = true;
        if (id === "luckyWheelOverlay") {
            pendingWheel = null;
            window.slotExperience?.setInteractionLocked(false);
        }
        document.body.classList.remove("slot-experience-overlay-open");
        document.documentElement.classList.remove("slot-experience-overlay-open");
        document.getElementById(id === "withdrawalOverlay" ? "withdrawalButton" : "spin")?.focus();
    }

    function injectUi() {
        document.body.classList.add(`slot-game-${gameKey}`);
        const settingsRoot = document.querySelector(".controls, .settings, .control-panel") || document.body;
        const settings = document.createElement("div");
        settings.className = "slot-experience-settings";
        settings.innerHTML = `
            <label class="checkbox-setting slot-withdrawal-setting">
                <input id="withdrawalDemoToggle" type="checkbox">
                <span><strong>Withdrawal Demonstration</strong><small>Show the separate simulated withdrawal experience.</small></span>
            </label>
            <label class="checkbox-setting slot-buy-bonus-setting">
                <input id="buyBonusToggle" type="checkbox" checked>
                <span><strong>Show Buy Bonus Button</strong><small>Show or hide Buy Bonus on the game screen and casino cabinet controls.</small></span>
            </label>
            <label class="checkbox-setting slot-auto-lower-bet-setting">
                <input id="autoLowerBetToggle" type="checkbox" checked>
                <span><strong>Automatically Lower Bet</strong><small>Use the highest affordable lower bet step before offering a rescue. Keeps your denomination and paylines.</small></span>
            </label>
            <label class="checkbox-setting slot-wheel-setting">
                <input id="luckyWheelToggle" type="checkbox" checked>
                <span><strong>One Rescue Wheel When Credits Run Out</strong><small>Available once per session after paid play leaves too few credits for the current wager.</small></span>
            </label>
            <div class="select slot-pointer-odds-setting">
                <strong>Wheel Pointer Match Chances</strong>
                <div class="wheel-pointer-odds-grid">
                    ${state.pointerOdds.map((value, index) => `<label>${index + 1} Pointer${index ? "s" : ""}<input type="number" min="0" max="100" step="1" inputmode="numeric" value="${value}" data-pointer-odds="${index}"><span>%</span></label>`).join("")}
                </div>
                <small id="wheelPointerOddsSummary">Relative chances are normalized automatically.</small>
            </div>
            <label class="checkbox-setting slot-result-bars-setting">
                <input id="collapseEmptyResultsToggle" type="checkbox">
                <span><strong>Hide Empty Result Bars</strong><small>Moves controls upward while idle, but the layout will shift when a result or feature message appears. Off by default.</small></span>
            </label>
            <div class="select slot-wheel-odds-setting">
                <strong>Lucky Wheel Individual Wedge Sizes</strong>
                <div class="wheel-percentage-grid">
                    ${Array.from({ length: 12 }, (_, index) => `<label>${index % 2 === 0 ? `Win ${index / 2 + 1}` : `No Award ${(index + 1) / 2}`}<input type="number" min="2" max="78" step="2" inputmode="numeric" value="${state.wheelSizes[index]}" data-wheel-size="${index}"><span>%</span></label>`).join("")}
                </div>
                <small id="luckyWheelSizeSummary">Use even percentages across the 12 wedges. They always total exactly 100%.</small>
            </div>
            <div class="jackpot-config-setting slot-wheel-prizes-setting">
                <strong>Lucky Wheel Winning Wedges</strong>
                <div class="wheel-prize-grid">
                    ${state.wheelPrizes.map(wheelPrizeEditor).join("")}
                </div>
                <small>Configure the six winning wedge awards here. The individual wedge-size controls above determine both each wedge's visible size and exact landing chance.</small>
            </div>
            <div class="jackpot-config-setting jackpot-schedule-setting">
                <strong>Jackpot Wager Thresholds</strong>
                <label class="jackpot-schedule-toggle"><input id="jackpotScheduleEnabled" type="checkbox"><span>Trigger Reel Jackpots by Total Paid Wagers</span></label>
                <p class="overlay-note">Off: normal random reel jackpots. On: guaranteed jackpots at the thresholds below, independent of wins or losses. Counts paid reel wagers only; deposits, free spins, and Buy Bonus costs do not count. Prizes still use Jackpot Amounts and Bet Scaling. Bonus-game jackpot prizes keep their own rules. A tier switched off here does not pay reel jackpots while threshold mode is on.</p>
                <p class="overlay-note">Set five successive wager amounts for each tier: the first-hit amount, then additional wagers for hits 2, 3, 4, and 5. After hit 5, the fifth interval repeats. Example: $10 first, then $25,000, $50, $100, and $500 more; later hits repeat every additional $500. Enabling starts from the saved progress, without counting earlier wagers. Turning off pauses progress. Editing an amount restarts that tier’s progress; Reset Session clears all progress. Progress and settings are saved separately for each slot.</p>
                <div class="jackpot-schedule-tiers">
                    ${Object.entries(jackpotScheduleDefaults).map(([name]) => `<fieldset class="jackpot-schedule-tier"><legend>${name[0].toUpperCase() + name.slice(1)}</legend>
                        <label class="jackpot-schedule-toggle"><input type="checkbox" data-schedule-tier="${name}"><span>Schedule ${name[0].toUpperCase() + name.slice(1)} Jackpot</span></label>
                        <label>First Hit After ($ wagered)<input type="number" min="0.01" max="1000000000" step="0.01" inputmode="decimal" data-schedule-first="${name}" aria-label="${name} first jackpot wager threshold"></label>
                        ${[2, 3, 4].map((hit, index) => `<label>Hit ${hit}: Additional Wager ($)<input type="number" min="0.01" max="1000000000" step="0.01" inputmode="decimal" data-schedule-step="${name}-${index}" data-schedule-name="${name}" data-schedule-index="${index}" aria-label="${name} jackpot hit ${hit} additional wager"></label>`).join("")}
                        <label>Hit 5 and Later: Additional Wager ($)<input type="number" min="0.01" max="1000000000" step="0.01" inputmode="decimal" data-schedule-repeat="${name}" aria-label="${name} repeat jackpot wager interval"></label>
                        <p class="jackpot-schedule-progress" data-schedule-progress="${name}"></p>
                    </fieldset>`).join("")}
                </div>
            </div>
            <div class="jackpot-config-setting jackpot-amounts-setting">
                <strong>Jackpot Amounts</strong>
                <div class="jackpot-base-grid">
                    ${["Mini", "Minor", "Major", "Grand"].map((name) => `<label>${name}<input type="number" min="1" max="${MAX_JACKPOT_AMOUNT}" step="1" data-jackpot-base="${name.toLowerCase()}"></label>`).join("")}
                </div>
                <small>Set the base Mini, Minor, Major, and Grand awards.</small>
            </div>
            <div class="jackpot-config-setting sticky-link-settings" hidden>
                <strong>Sticky LINK Row</strong>
                <label class="jackpot-schedule-toggle"><input id="stickyLinkEnabled" type="checkbox"><span>Enable Sticky LINK Row</span></label>
                <label>Trigger Chance per Paid Spin (%)<input id="stickyLinkChance" type="number" min="0" max="100" step="0.1" inputmode="decimal" aria-label="Sticky LINK trigger chance percent"></label>
                <label>How Many Reel Spins to Hold<input id="stickyLinkSpins" type="number" min="1" max="100" step="1" inputmode="numeric" aria-label="Sticky LINK hold duration"></label>
                <p class="overlay-note">A random paid spin can hold a first-reel LINK anchor in one row. It is a LINK, not a wild. The anchor stays in that row while fresh connected values roll and pay each turn, even if the regular symbols lose. Default: 3% trigger chance and 5 reel spins, including the trigger spin. Active holds also use a turn on regular free spins; bonus-game turns do not use a turn. Sticky LINK and held-Wild rows stay separate. Paid-spin value chips advance their matching pots; free-spin values do not. Duration edits apply to the next hold; turning off clears the current hold before the next spin. Reset Session clears active holds. These settings are saved per slot.</p>
            </div>
            <div class="jackpot-config-setting link-chip-settings" hidden>
                <strong>Winning LINK Chip Controls</strong>
                <div class="jackpot-scale-grid">
                    <label>Minimum Value (× bet)<input type="number" min="0.25" max="1000" step="0.25" data-link-setting="minMultiplier"></label>
                    <label>Maximum Value (× bet)<input type="number" min="0.25" max="1000" step="0.25" data-link-setting="maxMultiplier"></label>
                    <label>Minimum Chips<input type="number" min="1" max="4" step="1" data-link-setting="minCount"></label>
                    <label>Maximum Chips<input type="number" min="1" max="4" step="1" data-link-setting="maxCount"></label>
                    <label>Winning LINK Chance %<input type="number" min="0" max="100" step="1" data-link-setting="winChance"></label>
                    <label>Non-Winning Preview Chance %<input type="number" min="0" max="100" step="1" data-link-setting="teaserChance"></label>
                </div>
                <small>Values scale with the current total bet. Set how many value chips may appear and how often winning and preview Links can occur.</small>
            </div>
            <div class="jackpot-config-setting jackpot-scaling-setting">
                <strong>Jackpot Bet Scaling</strong>
                <label class="jackpot-scale-toggle"><input id="jackpotScalingEnabled" type="checkbox" checked><span>Adjust Jackpots with Total Bet</span></label>
                <label>Scaling Method<select id="jackpotScalingMode"><option value="multiply">Multiply with Bet</option><option value="increment">Add an Amount per Bet Step</option></select></label>
                <div class="jackpot-scale-grid">
                    <label>Reference Bet<input id="jackpotBaseWager" type="number" min="0.01" step="0.01"></label>
                    <label>Bet Step<input id="jackpotBetStep" type="number" min="0.01" step="0.01"></label>
                    <label>Amount per Step<input id="jackpotStepAmount" type="number" min="0" step="0.01"></label>
                </div>
            </div>
            ${gameKey === "pretty-penny" ? `<div class="select penny-door-setting">
                <label for="pennyRevealDoors">Pretty Penny Reveal Doors</label>
                <select id="pennyRevealDoors">
                    <option value="off">Off</option>
                    <option value="reels">Cover Selected Rows</option>
                    <option value="symbols">Cover Individual Symbols in Selected Rows</option>
                </select>
                <div class="penny-door-rows" role="group" aria-labelledby="pennyDoorRowsTitle">
                    <strong id="pennyDoorRowsTitle">Rows Concealed</strong>
                    ${Array.from({ length: 5 }, (_, row) => `<label><input type="checkbox" data-penny-door-row="${row}"> Row ${row + 1}</label>`).join("")}
                </div>
                <small>Choose one, several, or all rows. Doors are off by default.</small>
            </div>` : ""}`;
        settingsRoot.appendChild(settings);

        const betSelect = document.getElementById("bet");
        if (betSelect && !betSelect.dataset.buttonBetsReady) {
            betSelect.dataset.buttonBetsReady = "true";
            const betSetting = betSelect.parentElement;
            const denomSelect = document.getElementById("denom");
            const linesSelect = document.getElementById("lines");
            const betLabel = betSetting.querySelector('label[for="bet"]');
            if (betLabel) betLabel.textContent = "Total Bet";
            betSetting.hidden = false;
            betSelect.hidden = true;
            betSelect.tabIndex = -1;
            betSelect.setAttribute("aria-hidden", "true");

            const presets = document.createElement("div");
            presets.className = "bet-presets";
            presets.setAttribute("aria-label", "Quick total bet presets");
            const totalBetPresets = [
                { total: 0.5, label: "50¢", bet: "5" },
                { total: 1.5, label: "$1.50", bet: "15" },
                { total: 4, label: "$4.00", bet: "40" },
                { total: 8, label: "$8.00", bet: "80" },
            ];
            totalBetPresets.forEach(({ total, label, bet }) => {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "bet-preset";
                button.dataset.betTotal = String(total);
                button.dataset.baseLabel = label;
                button.textContent = label;
                button.setAttribute("aria-label", `Set total bet to ${label}`);
                button.addEventListener("click", () => {
                    if (linesSelect) linesSelect.value = "10";
                    betSelect.value = bet;
                    linesSelect?.dispatchEvent(new Event("change", { bubbles: true }));
                    betSelect.dispatchEvent(new Event("change", { bubbles: true }));
                });
                presets.appendChild(button);
            });
            const wagerRow = document.createElement("div");
            wagerRow.className = "slot-wager-row";
            wagerRow.appendChild(presets);
            const denomSetting = denomSelect?.closest(".select");
            if (denomSetting) {
                denomSetting.classList.add("slot-denomination-control");
                const denomLabel = denomSetting.querySelector('label[for="denom"]');
                if (denomLabel) denomLabel.textContent = "Denom";
                wagerRow.appendChild(denomSetting);
            }
            betSetting.appendChild(wagerRow);

            const syncBetPresets = () => {
                const denomination = Number(denomSelect?.value || 0.01);
                const denominationScale = denomination / 0.01;
                const currentTotal = denomination * Number(linesSelect?.value || 0) * Number(betSelect.value || 0);
                presets.querySelectorAll(".bet-preset").forEach((button) => {
                    const scaledTotal = Number(button.dataset.betTotal) * denominationScale;
                    const display = denominationScale === 1 ? button.dataset.baseLabel : money(scaledTotal);
                    const selected = Math.abs(scaledTotal - currentTotal) < 0.001;
                    button.textContent = display;
                    button.setAttribute("aria-label", `Set total bet to ${display} at the current denomination`);
                    button.classList.toggle("is-selected", selected);
                    button.setAttribute("aria-pressed", String(selected));
                });
            };
            betSelect.addEventListener("change", syncBetPresets);
            denomSelect?.addEventListener("change", syncBetPresets);
            linesSelect?.addEventListener("change", syncBetPresets);
            syncBetPresets();

            betSetting.classList.add("slot-bet-control");
            document.querySelector(".right")?.prepend(betSetting);
        }

        document.body.insertAdjacentHTML("beforeend", `
            <button id="buyBonus" class="buy-bonus-button" type="button" hidden>Buy Bonus</button>
            <button id="withdrawalButton" class="withdrawal-button" type="button" hidden>Withdraw</button>
            <div id="buyBonusOverlay" class="overlay slot-experience-overlay" role="dialog" aria-modal="true" aria-labelledby="buyBonusTitle" hidden>
                <div class="overlay-panel overlay-panel-compact slot-experience-panel buy-bonus-panel">
                    <div class="overlay-head"><h3 id="buyBonusTitle">Buy a Bonus</h3><button type="button" class="overlay-close" data-close="buyBonusOverlay">Close</button></div>
                    <p class="overlay-note">Choose the bonus game, then choose the purchase amount. Higher purchases play the feature at a higher wager.</p>
                    <div id="buyBonusTypes" class="buy-bonus-types" role="group" aria-label="Choose bonus game">
                        <button type="button" data-bonus-type="wheel">Wheel</button>
                        <button type="button" data-bonus-type="match">Match &amp; Win</button>
                        <button type="button" data-bonus-type="diamonds">Diamond Collector</button>
                        <button type="button" data-bonus-type="random">Random</button>
                    </div>
                    <div id="buyBonusOptions" class="buy-bonus-options"></div>
                    <button id="buyBonusConfirm" class="buy-bonus-confirm" type="button" disabled>Buy Selected Bonus</button>
                </div>
            </div>
            <div id="withdrawalOverlay" class="overlay slot-experience-overlay" role="dialog" aria-modal="true" aria-labelledby="withdrawalTitle" hidden>
                <div class="overlay-panel overlay-panel-compact slot-experience-panel">
                    <div class="overlay-head"><h3 id="withdrawalTitle">Withdrawals not available right now</h3><button type="button" class="overlay-close" data-close="withdrawalOverlay">Close</button></div>
                    <p class="overlay-note">Withdrawal rule: all deposited credits must be played in paid wagers before any balance becomes withdrawable.</p>
                    <div class="withdrawal-totals">
                        <div><span>Total deposited</span><strong id="withdrawalDeposited">$0.00</strong></div>
                        <div><span>Total played</span><strong id="withdrawalPlayed">$0.00</strong></div>
                        <div><span>Total withdrawable</span><strong id="withdrawalAvailable">$0.00</strong></div>
                    </div>
                    <p id="withdrawalProgress" class="overlay-note"></p>
                </div>
            </div>
            <div id="luckyWheelOverlay" class="overlay slot-experience-overlay" role="dialog" aria-modal="true" aria-labelledby="luckyWheelTitle" hidden>
                <div class="overlay-panel overlay-panel-compact slot-experience-panel lucky-wheel-panel">
                    <div class="overlay-head"><h3 id="luckyWheelTitle">Lucky Credit Wheel</h3><button type="button" class="overlay-close" data-close="luckyWheelOverlay">Close</button></div>
                    <p class="overlay-note">You are short on credits. Spin for a chance to keep playing.</p>
                    <div class="lucky-wheel"><div class="lucky-wheel-pointer">▼</div><div class="lucky-wheel-disc">${Array.from({ length: 12 }, (_, index) => index % 2 === 0 ? `<span data-wheel-result="win" data-wheel-value="${index / 2}">${formatWheelPrize(state.wheelPrizes[index / 2])}</span>` : '<span data-wheel-result="loss">0×</span>').join("")}</div></div>
                    <p id="luckyWheelResult" class="last-chance-summary">The wheel odds follow your setting.</p>
                    <button id="luckyWheelSpin" type="button">Spin Lucky Wheel</button>
                </div>
            </div>`);

        const withdrawalButton = document.getElementById("withdrawalButton");
        const buyBonusButton = document.getElementById("buyBonus");
        const actionArea = document.querySelector(".right");
        if (actionArea) {
            const actionStatus = actionArea.querySelector(".auto-spin-hint, .message");
            actionArea.insertBefore(withdrawalButton, actionStatus);
            actionArea.insertBefore(buyBonusButton, actionStatus);
        }
        const matchSpinPresentation = () => {
            const spinButton = document.getElementById("spin");
            if (!spinButton) return;
            const spinStyle = getComputedStyle(spinButton);
            ["background", "backgroundColor", "backgroundImage", "borderColor", "borderStyle", "borderWidth", "borderRadius", "boxShadow", "color", "fontFamily", "fontWeight", "letterSpacing", "textTransform"]
                .forEach((property) => { buyBonusButton.style[property] = spinStyle[property]; });
        };
        matchSpinPresentation();
        window.addEventListener("resize", matchSpinPresentation);
        buyBonusButton.addEventListener("click", () => {
            if (!bonusBuyConfig || buyBonusButton.disabled) return;
            openBonusBuyOverlay();
        });

        const withdrawalToggle = document.getElementById("withdrawalDemoToggle");
        const buyBonusToggle = document.getElementById("buyBonusToggle");
        const autoLowerBetToggle = document.getElementById("autoLowerBetToggle");
        const wheelToggle = document.getElementById("luckyWheelToggle");
        const resultBarsToggle = document.getElementById("collapseEmptyResultsToggle");
        const revealDoors = document.getElementById("pennyRevealDoors");
        withdrawalToggle.checked = state.withdrawalDemo;
        buyBonusToggle.checked = state.buyBonusEnabled;
        autoLowerBetToggle.checked = state.autoLowerBet;
        wheelToggle.checked = state.luckyWheel;
        resultBarsToggle.checked = state.collapseEmptyResults;
        const syncWheelSizeSummary = () => {
            state.wheelOdds = getWheelGroupOdds();
            const summary = document.getElementById("luckyWheelSizeSummary");
            if (summary) summary.textContent = `100% allocated · ${Math.round(state.wheelOdds * 100)}% winning · ${Math.round((1 - state.wheelOdds) * 100)}% no award. Changing one wedge automatically rebalances the others.`;
        };
        syncWheelSizeSummary();
        if (revealDoors) revealDoors.value = state.revealDoors;
        const revealDoorRows = Array.from(document.querySelectorAll("[data-penny-door-row]"));
        revealDoorRows.forEach((checkbox) => {
            checkbox.checked = state.revealDoorRows.includes(Number(checkbox.dataset.pennyDoorRow));
            checkbox.addEventListener("change", () => {
                state.revealDoorRows = revealDoorRows
                    .filter((rowCheckbox) => rowCheckbox.checked)
                    .map((rowCheckbox) => Number(rowCheckbox.dataset.pennyDoorRow));
                save();
            });
        });
        withdrawalToggle.addEventListener("change", () => {
            state.withdrawalDemo = withdrawalToggle.checked;
            updateMoneyUi();
        });
        buyBonusToggle.addEventListener("change", () => {
            state.buyBonusEnabled = buyBonusToggle.checked;
            updateBonusBuyButton();
            save();
        });
        autoLowerBetToggle.addEventListener("change", () => {
            state.autoLowerBet = autoLowerBetToggle.checked;
            save();
            window.dispatchEvent(new CustomEvent("slot-experience-settings-change"));
        });
        wheelToggle.addEventListener("change", () => {
            state.luckyWheel = wheelToggle.checked;
            save();
            window.dispatchEvent(new CustomEvent("slot-experience-settings-change"));
        });
        resultBarsToggle.addEventListener("change", () => {
            state.collapseEmptyResults = resultBarsToggle.checked;
            updateResultBarUi();
            save();
        });
        const syncPointerOdds = () => {
            document.querySelectorAll("[data-pointer-odds]").forEach((input) => {
                state.pointerOdds[Number(input.dataset.pointerOdds)] = Math.max(0, Math.min(100, Number(input.value) || 0));
            });
            if (state.pointerOdds.every((value) => value === 0)) {
                state.pointerOdds = [60, 30, 10];
                document.querySelectorAll("[data-pointer-odds]").forEach((input) => {
                    input.value = String(state.pointerOdds[Number(input.dataset.pointerOdds)]);
                });
            }
            const total = state.pointerOdds.reduce((sum, value) => sum + value, 0);
            const summary = document.getElementById("wheelPointerOddsSummary");
            if (summary) summary.textContent = state.pointerOdds.map((value, index) => `${index + 1}: ${Math.round(value / total * 100)}%`).join(" · ");
            save();
        };
        document.querySelectorAll("[data-pointer-odds]").forEach((input) => input.addEventListener("change", syncPointerOdds));
        syncPointerOdds();
        document.querySelectorAll("[data-wheel-size]").forEach((input) => {
            input.addEventListener("change", () => {
                const index = Number(input.dataset.wheelSize);
                const next = Math.max(2, Math.min(78, Math.round((Number(input.value) || 2) / 2) * 2));
                const previous = state.wheelSizes[index];
                state.wheelSizes[index] = next;
                let difference = previous - next;
                const otherIndexes = Array.from({ length: 11 }, (_, offset) => (index + offset + 1) % 12);
                while (difference !== 0) {
                    const direction = Math.sign(difference) * 2;
                    const target = otherIndexes.find((otherIndex) => direction > 0 ? state.wheelSizes[otherIndex] <= 76 : state.wheelSizes[otherIndex] >= 4);
                    if (target == null) { state.wheelSizes[index] = previous; break; }
                    state.wheelSizes[target] += direction;
                    difference -= direction;
                }
                document.querySelectorAll("[data-wheel-size]").forEach((sizeInput) => {
                    sizeInput.value = String(state.wheelSizes[Number(sizeInput.dataset.wheelSize)]);
                });
                syncWheelSizeSummary();
                updateLuckyWheelUi();
                save();
            });
        });
        const updateWheelPrize = (index) => {
            const editor = document.querySelector(`[data-wheel-editor="${index}"]`);
            const type = document.querySelector(`[data-wheel-prize-type="${index}"]`)?.value;
            const valueInput = document.querySelector(`[data-wheel-prize-value="${index}"]`);
            const tier = document.querySelector(`[data-wheel-prize-tier="${index}"]`)?.value;
            state.wheelPrizes[index] = normalizeWheelPrize({ type, value: valueInput?.value, tier }, defaultWheelPrizes[index]);
            if (editor) editor.dataset.prizeType = state.wheelPrizes[index].type;
            if (valueInput && state.wheelPrizes[index].type !== "jackpot") {
                valueInput.value = String(state.wheelPrizes[index].value);
                valueInput.min = state.wheelPrizes[index].type === "fixed" ? "1" : "0.25";
                valueInput.step = state.wheelPrizes[index].type === "fixed" ? "1" : "0.25";
            }
            const wedge = document.querySelector(`[data-wheel-value="${index}"]`);
            if (wedge) wedge.textContent = formatWheelPrize(state.wheelPrizes[index]);
            save();
        };
        state.wheelPrizes.forEach((_, index) => {
            document.querySelector(`[data-wheel-prize-type="${index}"]`)?.addEventListener("change", () => updateWheelPrize(index));
            document.querySelector(`[data-wheel-prize-value="${index}"]`)?.addEventListener("change", () => updateWheelPrize(index));
            document.querySelector(`[data-wheel-prize-tier="${index}"]`)?.addEventListener("change", () => updateWheelPrize(index));
        });
        document.querySelectorAll("[data-link-setting]").forEach((input) => {
            input.value = state.linkChips[input.dataset.linkSetting];
            input.addEventListener("change", () => {
                const key = input.dataset.linkSetting;
                const integer = key.endsWith("Count") || key.endsWith("Chance");
                state.linkChips[key] = integer ? Math.round(Number(input.value) || 0) : Math.max(.25, Number(input.value) || .25);
                state.linkChips.minCount = Math.max(1, Math.min(4, state.linkChips.minCount));
                state.linkChips.maxCount = Math.max(state.linkChips.minCount, Math.min(4, state.linkChips.maxCount));
                state.linkChips.maxMultiplier = Math.max(state.linkChips.minMultiplier, state.linkChips.maxMultiplier);
                state.linkChips.winChance = Math.max(0, Math.min(100, state.linkChips.winChance));
                state.linkChips.teaserChance = Math.max(0, Math.min(100, state.linkChips.teaserChance));
                document.querySelectorAll("[data-link-setting]").forEach((field) => { field.value = state.linkChips[field.dataset.linkSetting]; });
                save();
                window.dispatchEvent(new CustomEvent("slot-experience-settings-change"));
            });
        });
        revealDoors?.addEventListener("change", () => { state.revealDoors = revealDoors.value; save(); });
        document.querySelectorAll(".jackpot-amounts-setting input, .jackpot-scaling-setting input, .jackpot-scaling-setting select").forEach((control) => {
            control.addEventListener("change", () => {
                if (!state.jackpots) return;
                state.jackpots.enabled = document.getElementById("jackpotScalingEnabled").checked;
                state.jackpots.mode = document.getElementById("jackpotScalingMode").value === "increment" ? "increment" : "multiply";
                state.jackpots.baseWager = Math.max(0.01, Number(document.getElementById("jackpotBaseWager").value) || 0.5);
                state.jackpots.betStep = Math.max(0.01, Number(document.getElementById("jackpotBetStep").value) || 0.5);
                state.jackpots.stepAmount = Math.max(0, Number(document.getElementById("jackpotStepAmount").value) || 0);
                document.querySelectorAll("[data-jackpot-base]").forEach((input) => {
                    state.jackpots.amounts[input.dataset.jackpotBase] = roundWinUSD(Number(input.value)) || 1;
                });
                save();
                window.dispatchEvent(new CustomEvent("slot-experience-settings-change"));
            });
        });
        syncStickyLinkUi();
        document.querySelectorAll(".sticky-link-settings input").forEach((input) => {
            const commit = () => {
                if (state.interactionLocked) { syncStickyLinkUi(); return; }
                state.stickyLink = normalizeStickyLinkSettings({
                    enabled: document.getElementById("stickyLinkEnabled").checked,
                    triggerChance: document.getElementById("stickyLinkChance").value,
                    spins: document.getElementById("stickyLinkSpins").value,
                });
                syncStickyLinkUi();
                save();
                window.dispatchEvent(new CustomEvent("slot-experience-settings-change"));
            };
            input.addEventListener("change", commit);
            input.addEventListener("blur", commit);
        });
        syncJackpotScheduleUi();
        document.querySelectorAll(".jackpot-schedule-setting input").forEach((input) => {
            const commitScheduleInput = () => {
                if (state.interactionLocked) { syncJackpotScheduleUi(); return; }
                const schedule = state.jackpotSchedule;
                if (input.id === "jackpotScheduleEnabled") schedule.enabled = input.checked;
                else if (input.dataset.scheduleTier) schedule.tiers[input.dataset.scheduleTier].enabled = input.checked;
                else {
                    const name = input.dataset.scheduleFirst || input.dataset.scheduleRepeat || input.dataset.scheduleName;
                    const tier = schedule.tiers[name];
                    const key = input.dataset.scheduleFirst ? "firstCents" : "repeatCents";
                    const index = input.dataset.scheduleIndex === undefined ? null : Number(input.dataset.scheduleIndex);
                    const previous = index === null ? tier[key] : jackpotMiddleIntervals(tier)[index];
                    const nextValue = thresholdCents(input.value, previous / 100);
                    if (nextValue !== previous) {
                        if (!tier.middleCents) tier.middleCents = [...jackpotMiddleIntervals(tier)];
                        if (index === null) tier[key] = nextValue;
                        else { tier.middleCents = [...jackpotMiddleIntervals(tier)]; tier.middleCents[index] = nextValue; }
                        tier.spentCents = 0;
                        tier.hitCount = 0;
                        tier.pendingCount = 0;
                    }
                }
                syncJackpotScheduleUi();
                save();
                window.dispatchEvent(new CustomEvent("slot-experience-settings-change"));
            };
            input.addEventListener("change", commitScheduleInput);
            input.addEventListener("blur", commitScheduleInput);
        });
        withdrawalButton.addEventListener("click", () => {
            updateMoneyUi();
            document.getElementById("withdrawalOverlay").hidden = false;
            document.body.classList.add("slot-experience-overlay-open");
            document.documentElement.classList.add("slot-experience-overlay-open");
            document.querySelector('#withdrawalOverlay [data-close]')?.focus();
        });
        document.querySelectorAll(".slot-experience-overlay [data-close]").forEach((button) => button.addEventListener("click", () => closeOverlay(button.dataset.close)));
        document.addEventListener("keydown", (event) => {
            const openOverlay = ["buyBonusOverlay", "luckyWheelOverlay", "withdrawalOverlay"]
                .map((id) => document.getElementById(id))
                .find((overlay) => overlay && !overlay.hidden);
            if (!openOverlay) return;
            if (event.key === "Escape") {
                event.preventDefault();
                event.stopImmediatePropagation();
                closeOverlay(openOverlay.id);
                return;
            }
            if (event.key !== "Tab") event.stopImmediatePropagation();
        }, true);
        updateMoneyUi();
        updateResultBarUi();
        updateLuckyWheelUi();
    }

    let pendingWheel = null;
    let luckyWheelUsed = false;
    let rescueRearmCredits = 0;
    let bonusBuyConfig = null;

    // One shared feature keeps board rules and awards consistent across every slot.
    function playDiamondCollector(totalBetUSD, options = {}) {
        const wager = Math.max(0.01, Number(totalBetUSD) || 0.01);
        const previousFocus = document.activeElement;
        const wasLocked = state.interactionLocked;
        const overlay = document.createElement("div");
        overlay.className = "overlay diamond-collector-overlay";
        overlay.setAttribute("role", "dialog");
        overlay.setAttribute("aria-modal", "true");
        overlay.setAttribute("aria-labelledby", "diamondCollectorTitle");
        overlay.innerHTML = `<div class="overlay-panel slot-experience-panel diamond-collector-panel">
            <h3 id="diamondCollectorTitle">◆ Diamond Collector</h3>
            <p>Start with 10 free spins. Diamonds stay held. Complete each board to bank its values, add 3 spins, and grow from 2×2 to 5×5. Full 5×5 boards restart at 5×5. Collect your total when spins run out.</p>
            <div class="diamond-collector-status" role="status" aria-live="polite"></div>
            <div class="diamond-collector-board" aria-label="Diamond collection board"></div>
            <p class="diamond-collector-total"></p>
            <button type="button" class="diamond-collector-spin">Free Spin</button>
        </div>`;
        if (!options.automatic) {
            document.body.appendChild(overlay);
            window.slotExperience.setInteractionLocked(true);
        }
        const board = overlay.querySelector(".diamond-collector-board");
        const status = overlay.querySelector(".diamond-collector-status");
        const total = overlay.querySelector(".diamond-collector-total");
        const button = overlay.querySelector("button");
        let size = 2;
        let freeSpins = 10;
        let banked = 0;
        const diamondValue = (weight) => roundWinUSD(weight * wager);
        let cells = [diamondValue(1), 0, 0, 0];
        let complete = false;
        const sum = () => cells.reduce((value, cell) => value + cell, 0);
        const award = () => Math.round((banked + sum()) * 100) / 100;
        const render = (message = "") => {
            if (options.automatic) return;
            board.style.setProperty("--diamond-size", size);
            board.replaceChildren(...cells.map((value) => {
                const cell = document.createElement("div");
                cell.className = `diamond-collector-cell${value ? " is-held" : ""}`;
                cell.textContent = value ? formatAmount(value) : "·";
                cell.setAttribute("aria-label", value ? `Held diamond worth ${formatAmount(value)}` : "Empty space");
                return cell;
            }));
            status.textContent = `${message}${size}×${size} board · ${freeSpins} free spins left`;
            total.textContent = `Collected: ${formatAmount(award())}`;
            button.textContent = complete ? `Collect ${formatAmount(award())}` : "Free Spin";
        };
        render();
        if (!options.automatic) button.focus();
        return new Promise((resolve) => {
            // Keep keyboard play within the active feature, including embedded cabinets.
            const handleKey = (event) => {
                if (event.key === "Tab") { event.preventDefault(); button.focus(); }
                else if (event.key === "Escape") { event.preventDefault(); event.stopImmediatePropagation(); }
                else if (event.key === " " || event.key === "Enter") {
                    event.preventDefault(); event.stopImmediatePropagation(); button.click();
                }
            };
            if (!options.automatic) document.addEventListener("keydown", handleKey, true);
            button.onclick = () => {
                if (complete) {
                    const winUSD = award();
                    document.removeEventListener("keydown", handleKey, true);
                    overlay.remove();
                    if (!options.automatic) {
                        window.slotExperience.setInteractionLocked(wasLocked);
                        previousFocus?.focus();
                    }
                    resolve(winUSD);
                    return;
                }
                freeSpins -= 1;
                let landed = false;
                cells = cells.map((value) => {
                    if (value || Math.random() >= 0.28) return value;
                    landed = true;
                    return diamondValue([1, 2, 3, 5, 10][Math.floor(Math.random() * 5)]);
                });
                let message = landed ? "New diamonds! " : "No new diamonds. ";
                if (cells.every(Boolean)) {
                    banked += sum();
                    size = Math.min(5, size + 1);
                    cells = Array(size * size).fill(0);
                    freeSpins += 3;
                    message = "Board complete! Awards banked. Fresh board + 3 free spins. ";
                }
                if (freeSpins === 0) { complete = true; message = "Bonus game over! "; }
                render(message);
            };
            if (options.automatic) {
                while (!complete) button.onclick();
                button.onclick();
            }
        });
    }

    function syncStickyLinkUi() {
        const enabled = document.getElementById("stickyLinkEnabled");
        if (!enabled) return;
        enabled.checked = state.stickyLink.enabled;
        document.getElementById("stickyLinkChance").value = String(state.stickyLink.triggerChance);
        document.getElementById("stickyLinkSpins").value = String(state.stickyLink.spins);
        document.querySelectorAll(".sticky-link-settings input").forEach((input) => { input.disabled = state.interactionLocked; });
    }

    function showFeatureWin({ title = "Bonus Win!", entries = [] } = {}) {
        const awards = entries.filter((entry) => Number.isFinite(entry.amountUSD) && entry.amountUSD > 0);
        if (!awards.length) return Promise.resolve();
        const total = Math.round(awards.reduce((sum, entry) => sum + entry.amountUSD, 0) * 100) / 100;
        const previousFocus = document.activeElement;
        const wasLocked = state.interactionLocked;
        const overlay = document.createElement("div");
        overlay.className = "overlay feature-win-overlay";
        overlay.setAttribute("role", "dialog");
        overlay.setAttribute("aria-modal", "true");
        overlay.setAttribute("aria-labelledby", "featureWinTitle");
        overlay.innerHTML = `<div class="overlay-panel feature-win-panel"><div aria-hidden="true" class="feature-win-mark">★</div><h2 id="featureWinTitle"></h2><p class="feature-win-caption">You won</p><strong class="feature-win-amount"></strong><ul class="feature-win-breakdown"></ul><p class="feature-win-note">Your winnings have been added to your credits.</p><button type="button" class="feature-win-close">Close</button></div>`;
        overlay.querySelector("h2").textContent = title;
        const formatWin = (value) => {
            const amount = value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            return state.displayMode === "money" ? `$${amount}` : `${amount} cr`;
        };
        overlay.querySelector(".feature-win-amount").textContent = formatWin(total);
        const list = overlay.querySelector("ul");
        awards.forEach((entry) => {
            const row = document.createElement("li");
            const label = document.createElement("span");
            label.textContent = entry.label;
            const amount = document.createElement("strong");
            amount.textContent = formatWin(entry.amountUSD);
            row.append(label, amount);
            list.appendChild(row);
        });
        document.body.appendChild(overlay);
        window.slotExperience.setInteractionLocked(true);
        const close = overlay.querySelector("button");
        close.focus();
        return new Promise((resolve) => {
            let closed = false;
            const finish = () => {
                if (closed) return;
                closed = true;
                document.removeEventListener("keydown", handleKey, true);
                overlay.remove();
                window.slotExperience.setInteractionLocked(wasLocked);
                if (previousFocus?.isConnected) previousFocus.focus();
                resolve();
            };
            const handleKey = (event) => {
                event.stopImmediatePropagation();
                if (event.key === "Tab") { event.preventDefault(); close.focus(); }
                else if (["Escape", "Enter", " "].includes(event.key)) { event.preventDefault(); finish(); }
            };
            document.addEventListener("keydown", handleKey, true);
            close.onclick = finish;
        });
    }

    function formatThresholdMoney(cents) {
        return `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }

    function syncJackpotScheduleUi() {
        const root = document.querySelector(".jackpot-schedule-setting");
        if (!root) return;
        const schedule = state.jackpotSchedule;
        document.getElementById("jackpotScheduleEnabled").checked = schedule.enabled;
        root.querySelectorAll("input").forEach((input) => { input.disabled = state.interactionLocked; });
        Object.entries(schedule.tiers).forEach(([name, tier]) => {
            root.querySelector(`[data-schedule-tier="${name}"]`).checked = tier.enabled;
            root.querySelector(`[data-schedule-first="${name}"]`).value = String(tier.firstCents / 100);
            root.querySelector(`[data-schedule-repeat="${name}"]`).value = String(tier.repeatCents / 100);
            jackpotMiddleIntervals(tier).forEach((value, index) => {
                root.querySelector(`[data-schedule-step="${name}-${index}"]`).value = String(value / 100);
            });
            const next = nextScheduledJackpotAt(tier);
            root.querySelector(`[data-schedule-progress="${name}"]`).textContent =
                `${schedule.enabled && tier.enabled ? "Counting" : "Paused"} · Wagered ${formatThresholdMoney(tier.spentCents)} · Next at ${formatThresholdMoney(next)} · ${formatThresholdMoney(Math.max(0, next - tier.spentCents))} remaining · ${tier.hitCount} hit(s)`;
        });
    }

    function resolveScheduledJackpots(tiers, wager) {
        if (!state.jackpotSchedule.enabled) return null;
        const awards = [];
        tiers.forEach((tier) => {
            const scheduled = state.jackpotSchedule.tiers[tier.name.toLowerCase()];
            if (!scheduled?.enabled || scheduled.pendingCount === 0) return;
            const hitCount = scheduled.pendingCount;
            scheduled.pendingCount = 0;
            const perHit = getConfiguredJackpotAmount(tier.name.toLowerCase(), wager, 0.01, tier.amountUSD);
            awards.push({ ...tier, amountUSD: Math.round(perHit * hitCount * 100) / 100, hitCount });
        });
        save();
        syncJackpotScheduleUi();
        return awards;
    }

    function getBonusBuyOptions() {
        const configured = bonusBuyConfig?.getOptions?.();
        const options = Array.isArray(configured) ? configured : [];
        return options
            .map((option) => ({ wager: Math.max(0.01, Number(option.wager) || 0.01), cost: Math.max(0.01, Number(option.cost) || 0.01) }))
            .filter((option, index, all) => all.findIndex((item) => Math.abs(item.cost - option.cost) < 0.001) === index)
            .sort((a, b) => a.cost - b.cost);
    }

    function openBonusBuyOverlay() {
        const overlay = document.getElementById("buyBonusOverlay");
        const optionsRoot = document.getElementById("buyBonusOptions");
        const typesRoot = document.getElementById("buyBonusTypes");
        const confirmButton = document.getElementById("buyBonusConfirm");
        if (!overlay || !optionsRoot || !typesRoot || !confirmButton || !bonusBuyConfig) return;
        const fallbackCost = Math.max(0.01, Number(bonusBuyConfig.getCost?.()) || 0.01);
        const options = getBonusBuyOptions();
        const purchases = options.length ? options : [{ wager: fallbackCost / 100, cost: fallbackCost, multiple: 100 }];
        let selectedBonus = null;
        let selectedPurchase = null;
        const updateConfirmation = () => {
            confirmButton.disabled = !selectedBonus || !selectedPurchase;
        };
        typesRoot.querySelectorAll("[data-bonus-type]").forEach((typeButton) => {
            typeButton.classList.remove("is-selected");
            typeButton.setAttribute("aria-pressed", "false");
            typeButton.onclick = () => {
                selectedBonus = typeButton.dataset.bonusType;
                typesRoot.querySelectorAll("[data-bonus-type]").forEach((button) => {
                    const isSelected = button === typeButton;
                    button.classList.toggle("is-selected", isSelected);
                    button.setAttribute("aria-pressed", String(isSelected));
                });
                updateConfirmation();
            };
        });
        optionsRoot.innerHTML = "";
        purchases.forEach(({ wager, cost }) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "buy-bonus-option";
            button.disabled = bonusBuyConfig.canBuy?.({ wager, cost }) === false;
            button.textContent = money(cost);
            button.setAttribute("aria-pressed", "false");
            button.addEventListener("click", () => {
                if (button.disabled) return;
                selectedPurchase = { wager, cost };
                optionsRoot.querySelectorAll("button").forEach((optionButton) => {
                    const isSelected = optionButton === button;
                    optionButton.classList.toggle("is-selected", isSelected);
                    optionButton.setAttribute("aria-pressed", String(isSelected));
                });
                updateConfirmation();
            });
            optionsRoot.appendChild(button);
        });
        confirmButton.onclick = async () => {
            if (confirmButton.disabled || !selectedBonus || !selectedPurchase) return;
            confirmButton.disabled = true;
            try {
                closeOverlay("buyBonusOverlay");
                await bonusBuyConfig.buy({ ...selectedPurchase, bonus: selectedBonus });
            } finally { updateBonusBuyButton(); }
        };
        updateConfirmation();
        overlay.hidden = false;
        document.body.classList.add("slot-experience-overlay-open");
        document.documentElement.classList.add("slot-experience-overlay-open");
        optionsRoot.querySelector("button:not(:disabled)")?.focus();
    }

    function updateBonusBuyButton() {
        const button = document.getElementById("buyBonus");
        if (!button || !bonusBuyConfig) return;
        const cost = Math.max(0.01, Number(bonusBuyConfig.getCost?.()) || 0.01);
        button.hidden = !state.buyBonusEnabled;
        // Keep the chooser accessible even when the current balance cannot
        // afford a purchase. The overlay communicates availability by
        // disabling individual amounts instead of making this button inert.
        // The chooser is always available. Its amount buttons call canBuy with
        // the current game state, and buyInstantBonus performs the same guard
        // again before charging, so a reel-control lock must not strand this
        // launcher after a completed spin.
        button.disabled = false;
        button.textContent = "Buy Bonus";
        button.setAttribute("aria-label", `Choose a bonus purchase amount starting at ${money(cost)}`);
        const overlay = document.getElementById("buyBonusOverlay");
        if (overlay && !overlay.hidden) openBonusBuyOverlay();
    }
    function lowerBetToAffordable({ balance, wager, denomination, lines, betSelect }) {
        if (!state.autoLowerBet || !betSelect) return null;
        const availableCents = Math.round(Number(balance) * 100);
        const wagerCents = Math.round(Number(wager) * 100);
        if (!Number.isFinite(availableCents) || !Number.isFinite(wagerCents) || availableCents >= wagerCents) return null;
        if (!(denomination > 0) || !(lines > 0)) return null;
        const candidates = Array.from(betSelect.options).filter(option => !option.disabled).map(option => ({
            value: option.value,
            cents: Math.round(Number(option.value) * lines * denomination * 100),
        })).filter(option => option.cents > 0 && option.cents <= availableCents && option.cents < wagerCents);
        candidates.sort((a, b) => b.cents - a.cents);
        if (!candidates.length) return null;
        const selected = candidates[0];
        betSelect.value = selected.value;
        betSelect.dispatchEvent(new Event("change", { bubbles: true }));
        return { bet: selected.value, totalBetUSD: selected.cents / 100 };
    }

    function offerLuckyWheel({ needed, wager, denomination = 0.01, onAward }) {
        const currentWager = Math.max(0.01, Number(wager) || 0.01);
        const hasPlayedToDepletion = state.played > 0 && state.balance + 0.0001 < currentWager;
        if (!state.luckyWheel || luckyWheelUsed || pendingWheel || !hasPlayedToDepletion) return false;
        pendingWheel = { needed: Math.max(0.01, needed), wager, denomination, onAward };
        const overlay = document.getElementById("luckyWheelOverlay");
        const button = document.getElementById("luckyWheelSpin");
        const result = document.getElementById("luckyWheelResult");
        overlay.hidden = false;
        document.body.classList.add("slot-experience-overlay-open");
        document.documentElement.classList.add("slot-experience-overlay-open");
        result.textContent = `${Math.round(state.wheelOdds * 100)}% chance to win enough credits for another spin.`;
        button.disabled = false;
        button.textContent = "Spin Lucky Wheel";
        button.onclick = () => {
            luckyWheelUsed = true;
            button.disabled = true;
            window.slotExperience?.setInteractionLocked(true);
            const attempt = pendingWheel;
            const disc = overlay.querySelector(".lucky-wheel-disc");
            const segments = getLuckyWheelSegments();
            const roll = Math.random() * 360;
            const slice = segments.findIndex((segment) => roll < segment.end);
            const won = segments[slice].won;
            const prizeIndex = won ? slice / 2 : -1;
            const sliceCenter = segments[slice].center;
            spinWheel(disc, 2160 + (360 - sliceCenter), 4200).then(async () => {
                if (pendingWheel !== attempt) return;
                if (!won) {
                    result.textContent = "No award this time. The one rescue spin for this session has been used.";
                    window.slotExperience?.setInteractionLocked(false);
                    button.disabled = false;
                    button.textContent = "Close";
                    button.onclick = () => closeOverlay("luckyWheelOverlay");
                    return;
                }
                const prize = state.wheelPrizes[prizeIndex];
                const award = roundWinUSD(prize.type === "jackpot"
                    ? getConfiguredJackpotAmount(prize.tier, attempt.wager, attempt.denomination)
                    : prize.type === "fixed"
                        ? prize.value
                        : attempt.needed * prize.value);
                result.textContent = `Lucky win — ${formatWheelPrize(prize)}! ${money(award)} in simulated credits was added.`;
                const callback = attempt.onAward;
                await callback(award);
                if (pendingWheel !== attempt) return;
                window.slotExperience?.setInteractionLocked(false);
                button.disabled = false;
                button.textContent = "Close";
                button.onclick = () => closeOverlay("luckyWheelOverlay");
            });
        };
        button.focus();
        return true;
    }

    function animateReels(drawFrame) {
        let frameId;
        let timerId;
        let active = true;
        let resolve;
        const finished = new Promise((done) => { resolve = done; });
        const end = (stopped) => {
            if (!active) return;
            active = false;
            cancelAnimationFrame(frameId);
            clearTimeout(timerId);
            resolve(stopped);
        };
        const start = performance.now();
        const frame = (now) => {
            if (!active || now - start >= 650) return;
            drawFrame();
            frameId = requestAnimationFrame(frame);
        };
        frameId = requestAnimationFrame(frame);
        timerId = setTimeout(() => end(false), 700);
        return { finished, stop: () => end(true) };
    }

    function configureRevealWinnings({ reels, setting, getBalance, format }) {
        const key = `${gameKey}-reveal-winnings`;
        const result = document.createElement("section");
        result.className = "slot-reveal-result";
        result.hidden = true;
        result.setAttribute("role", "status");
        result.innerHTML = '<span>Reveal Winnings</span><h3>Ready to reveal</h3><p>Press Spin to see your result.</p>';
        reels.after(result);
        const headline = result.querySelector("h3");
        const details = result.querySelector("p");
        const enabled = () => Boolean(setting.checked);
        const position = () => {
            if (!enabled()) return;
            Object.assign(result.style, {
                top: `${reels.offsetTop}px`,
                left: `${reels.offsetLeft}px`,
                width: `${reels.offsetWidth}px`,
                height: `${reels.offsetHeight}px`,
            });
        };
        const sync = () => {
            document.body.classList.toggle("slot-reveal-mode", enabled());
            result.hidden = !enabled();
            reels.setAttribute("aria-hidden", String(enabled()));
            position();
        };
        try { setting.checked = localStorage.getItem(key) === "true"; } catch {}
        setting.addEventListener("change", () => {
            try { localStorage.setItem(key, String(enabled())); } catch {}
            sync();
        });
        new ResizeObserver(position).observe(reels);
        window.addEventListener("resize", position);
        sync();
        return {
            enabled,
            show({ wagerUSD, payoutUSD, free, freeSpinsAwarded = 0 }) {
                const net = Math.round((payoutUSD - wagerUSD) * 100) / 100;
                headline.textContent = payoutUSD > 0 ? `Won ${format(payoutUSD)}` : "No win";
                const netLabel = net < 0 ? "Net loss" : "Net gain";
                const award = freeSpinsAwarded ? ` · ${freeSpinsAwarded} free spins awarded` : "";
                details.textContent = `${free ? "Free spin" : `Bet ${format(wagerUSD)}`} · ${netLabel} ${format(Math.abs(net))} · Balance ${format(getBalance())}${award}`;
                result.dataset.outcome = net < 0 ? "loss" : "win";
            },
        };
    }

    function closeReelDoors(reels) {
        if (state.revealDoors === "off" || state.revealDoorRows.length === 0) return;
        const host = reels?.parentElement;
        if (!reels || !host || host.querySelector(":scope > .penny-reveal-doors")) return;
        host.classList.add("penny-door-host");
        reels.classList.add("penny-doors-active");
        const selectedRows = new Set(state.revealDoorRows);
        const doorMarkup = state.revealDoors === "symbols"
            ? `<div class="penny-symbol-doors">${Array.from({ length: 25 }, (_, index) => {
                const selected = selectedRows.has(Math.floor(index / 5));
                return `<i class="${selected ? "selected" : "uncovered"}"><span>${index % 2 ? "Penny" : "Pretty"}</span></i>`;
            }).join("")}</div>`
            : `<div class="penny-row-doors">${Array.from({ length: 5 }, (_, row) => selectedRows.has(row)
                ? `<div class="penny-row-door-track"><i class="penny-door left"><span>Pretty</span></i><i class="penny-door right"><span>Penny</span></i></div>`
                : "<div></div>").join("")}</div>`;
        host.insertAdjacentHTML("beforeend", `<div class="penny-reveal-doors mode-${state.revealDoors}" aria-hidden="true">${doorMarkup}</div>`);
        const doors = host.querySelector(":scope > .penny-reveal-doors");
        doors.style.top = `${reels.offsetTop}px`;
        doors.style.left = `${reels.offsetLeft}px`;
        doors.style.width = `${reels.offsetWidth}px`;
        doors.style.height = `${reels.offsetHeight}px`;
    }

    async function revealReelDoors(reels, { instant = false } = {}) {
        const doors = reels?.parentElement?.querySelector(":scope > .penny-reveal-doors");
        if (!doors) return;
        if (!instant) {
            await new Promise((resolve) => window.setTimeout(resolve, 450));
            doors.classList.add("open");
            await new Promise((resolve) => window.setTimeout(resolve, 850));
        }
        doors.remove();
        reels.classList.remove("penny-doors-active");
        reels.parentElement?.classList.remove("penny-door-host");
    }

    function renderResultMessage(element, message) {
        if (!element) return;
        const winMatch = /^WIN\s+(\S+)\s+—\s+(.+)$/.exec(message);
        element.classList.toggle("has-win-breakdown", Boolean(winMatch));
        element.setAttribute("aria-label", message.trim());
        if (!winMatch) {
            element.textContent = message;
            return;
        }
        const primary = document.createElement("strong");
        primary.className = "win-result-primary";
        primary.textContent = `WIN ${winMatch[1]}`;
        const details = document.createElement("span");
        details.className = "win-result-details";
        winMatch[2].split(" • ").forEach((text, index) => {
            if (index) details.append(" • ");
            const part = document.createElement("span");
            part.className = /(FREE SPINS|BONUS|JACKPOT|WHEEL)/i.test(text)
                ? "win-result-feature"
                : "win-result-explanation";
            part.textContent = text;
            details.append(part);
        });
        element.replaceChildren(primary, details);
    }

    function renderFeatureStatus(element, primaryText = "", detailText = "") {
        if (!element) return;
        element.classList.toggle("feature-active", Boolean(primaryText));
        element.setAttribute("aria-label", [primaryText, detailText].filter(Boolean).join(" — "));
        if (!primaryText) {
            element.replaceChildren();
            return;
        }
        const primary = document.createElement("strong");
        primary.className = "feature-status-primary";
        primary.textContent = primaryText;
        const detail = document.createElement("span");
        detail.className = "feature-status-detail";
        detail.textContent = detailText;
        element.replaceChildren(primary, ...(detailText ? [detail] : []));
    }

    injectUi();
    function isCabinetScreen() {
        try {
            return window.top !== window
                && window.top.document.querySelector("#device")?.classList.contains("cabinet");
        } catch (_) {
            return false;
        }
    }

    function initializeCabinetBridge() {
        let hostDocument;
        try {
            if (window.top === window) return;
            hostDocument = window.top.document;
        } catch (_) {
            return;
        }
        const device = hostDocument?.querySelector("#device");
        const upper = hostDocument?.querySelector(".cabinet-upper");
        const controls = hostDocument?.querySelector(".cabinet-controls");
        if (!device || !upper || !controls) return;

        const rootStyle = getComputedStyle(document.documentElement);
        const bodyStyle = getComputedStyle(document.body);
        const themeValue = (...values) => {
            const fallback = values.pop();
            return values.map((name) => rootStyle.getPropertyValue(name).trim()).find(Boolean) || fallback;
        };
        const gameTitle = document.querySelector(".title")?.textContent?.replace(/\s+/g, " ").trim()
            || document.title;

        let hostStyle = hostDocument.querySelector("#slot-cabinet-game-theme");
        if (!hostStyle) {
            hostStyle = hostDocument.createElement("style");
            hostStyle.id = "slot-cabinet-game-theme";
            hostDocument.head.append(hostStyle);
        }
        hostStyle.textContent = `
          .device.cabinet[data-slot-game] .cabinet-topper {
            color:#fffaf0; background:radial-gradient(ellipse at center, color-mix(in srgb,var(--slot-cabinet-accent2) 48%,#111923), color-mix(in srgb,var(--slot-cabinet-accent) 22%,#091015) 56%,#05080d 88%);
          }
          .device.cabinet[data-slot-game] .cabinet-topper strong { color:#fffaf0; text-shadow:0 0 24px color-mix(in srgb,var(--slot-cabinet-accent) 58%,transparent),0 2px 3px #000; }
          .device.cabinet[data-slot-game] #cabinet-topper-status { color:#ffe08a; text-shadow:0 1px 3px #000,0 0 14px color-mix(in srgb,var(--slot-cabinet-accent2) 55%,transparent); }
          .cabinet-title-art { display:flex; width:100%; max-width:96%; margin-inline:auto; flex-wrap:nowrap; align-items:center; justify-content:center; gap:.22em; white-space:nowrap; font-size:inherit; line-height:.92; }
          .cabinet-title-art > span:not(.title-mark) { flex:0 0 auto; white-space:nowrap; }
          .cabinet-title-art .title-mark { flex:0 0 auto; object-fit:contain; color:var(--slot-cabinet-accent); filter:drop-shadow(0 0 12px color-mix(in srgb,var(--slot-cabinet-accent) 55%,transparent)); }
          .cabinet-title-art.slot-title-big-money-deluxe { color:#f6d778; font-family:Georgia,"Times New Roman",serif; letter-spacing:.12em; text-shadow:0 2px 0 #513b12,0 0 18px #e7bd546b; }
          .cabinet-title-art.slot-title-neon-slots { color:#fff; letter-spacing:.08em; animation:cabinet-neon-title-cycle 2.4s linear infinite; }
          .cabinet-title-art.slot-title-pretty-penny { color:#fff0bd; letter-spacing:.08em; text-shadow:0 2px 0 #5c2f12,0 4px 12px #0009; }
          .cabinet-title-art.slot-title-pretty-penny .title-mark { width:1.6em; height:1.6em; flex-basis:1.6em; }
          .cabinet-title-art.slot-title-treasurepots { color:#ffe69a; letter-spacing:.08em; text-shadow:0 2px 0 #3c2904,0 0 24px #e6b83f70; }
          .cabinet-title-art.slot-title-treasurepots .title-mark { display:inline-grid; width:1.34em; height:1.34em; flex-basis:1.34em; place-items:center; border:3px double #fff4cf; border-radius:50%; color:#39d49f; background:#bd623f; box-shadow:0 3px 0 #83402a; font-family:Georgia,"Times New Roman",serif; font-size:.82em; font-style:normal; line-height:1; filter:none; }
          .device.cabinet[data-slot-game] .cabinet-upper {
            color: var(--slot-cabinet-text); background: radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--slot-cabinet-accent) 24%, var(--slot-cabinet-card)), var(--slot-cabinet-card) 55%, var(--slot-cabinet-bg) 90%);
          }
          .device.cabinet[data-slot-game] .cabinet-controls { background: linear-gradient(color-mix(in srgb, var(--slot-cabinet-card) 90%, white 7%), var(--slot-cabinet-bg)); }
          .device.cabinet[data-slot-game] .cabinet-upper h2 { color: var(--slot-cabinet-accent2); text-shadow: 0 0 18px color-mix(in srgb, var(--slot-cabinet-accent2) 55%, transparent); }
          .device.cabinet[data-slot-game="neon-slots"] :is(.cabinet-topper,.cabinet-upper,.cabinet-controls) { border-color:#7df9ff; background:radial-gradient(circle at 50% 42%,#18223b 0%,#0b0f17 58%,#05070d 100%); animation:cabinet-neon-surface-cycle 2.4s linear infinite; }
          .device.cabinet[data-slot-game="neon-slots"] #cabinet-topper-status { color:#7df9ff; animation:cabinet-neon-title-cycle 2.4s linear infinite reverse; }
          .device.cabinet[data-slot-game="neon-slots"] .cabinet-upper h2 { color:#fff; animation:cabinet-neon-title-cycle 2.4s linear infinite; }
          .device.cabinet[data-slot-game="neon-slots"] :is(.cabinet-live-stat,.cabinet-live-prize,.cabinet-meter) { border-color:#7df9ff; box-shadow:0 0 8px #7df9ff99,inset 0 0 12px #7df9ff1f; }
          .device.cabinet[data-slot-game="neon-slots"] .cabinet-buttons button { border-color:#7df9ff; color:#fff; background:#121828; text-shadow:0 0 7px #7df9ff; box-shadow:0 0 9px #7df9ff80,inset 0 0 10px #7df9ff1f; animation:cabinet-neon-control-cycle 2.4s linear infinite; }
          @keyframes cabinet-neon-title-cycle { 0%,100% { text-shadow:0 0 5px #00e0ffdb,0 0 10px #00e0ffcc,0 0 20px #00e0ffad,0 0 40px #00e0ff80; } 20% { text-shadow:0 0 5px #39ff14d1,0 0 10px #39ff14bd,0 0 20px #39ff149e,0 0 40px #39ff1470; } 40% { text-shadow:0 0 5px #ffe600d6,0 0 10px #ffe600c2,0 0 20px #ffe600a3,0 0 40px #ffe60075; } 60% { text-shadow:0 0 5px #ff8c00d6,0 0 10px #ff8c00c2,0 0 20px #ff8c00a3,0 0 40px #ff8c0075; } 80% { text-shadow:0 0 5px #ff4242d1,0 0 10px #ff4242bd,0 0 20px #ff42429e,0 0 40px #ff424270; } }
          @keyframes cabinet-neon-surface-cycle { 0%,100% { box-shadow:inset 0 0 0 1px #00e0ff,0 0 18px #00e0ff9c,inset 0 0 30px #00e0ff24; } 20% { box-shadow:inset 0 0 0 1px #39ff14,0 0 18px #39ff1490,inset 0 0 30px #39ff1424; } 40% { box-shadow:inset 0 0 0 1px #ffe600,0 0 18px #ffe60090,inset 0 0 30px #ffe60024; } 60% { box-shadow:inset 0 0 0 1px #ff8c00,0 0 18px #ff8c0090,inset 0 0 30px #ff8c0024; } 80% { box-shadow:inset 0 0 0 1px #ff4242,0 0 18px #ff424290,inset 0 0 30px #ff424224; } }
          @keyframes cabinet-neon-control-cycle { 0%,100% { border-color:#00e0ff; box-shadow:0 0 9px #00e0ff99,inset 0 0 10px #00e0ff24; } 20% { border-color:#39ff14; box-shadow:0 0 9px #39ff1490,inset 0 0 10px #39ff1424; } 40% { border-color:#ffe600; box-shadow:0 0 9px #ffe60090,inset 0 0 10px #ffe60024; } 60% { border-color:#ff8c00; box-shadow:0 0 9px #ff8c0090,inset 0 0 10px #ff8c0024; } 80% { border-color:#ff4242; box-shadow:0 0 9px #ff424290,inset 0 0 10px #ff424224; } }
          @media (prefers-reduced-motion:reduce) { .cabinet-title-art.slot-title-neon-slots,.device.cabinet[data-slot-game="neon-slots"] :is(.cabinet-topper,.cabinet-upper,.cabinet-controls,.cabinet-topper span,.cabinet-upper h2,.cabinet-buttons button) { animation:none; } }
          .cabinet-live-stats { position:relative; display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:16px; }
          .cabinet-live-stat { min-width:0; padding:20px 12px; border:2px solid var(--slot-cabinet-accent); border-radius:14px; color:var(--slot-cabinet-text); background:color-mix(in srgb,var(--slot-cabinet-card) 88%,transparent); text-align:center; }
          .cabinet-live-stat span,.cabinet-live-stat strong { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
          .cabinet-live-stat span { color:var(--slot-cabinet-accent); font-size:max(9pt,calc(var(--cabinet-width)*.014)); text-transform:uppercase; }
          .cabinet-live-stat strong { margin-top:8px; font-size:max(13.5pt,calc(var(--cabinet-width)*.026)); }
          .cabinet-live-stat.is-game-status strong { overflow:visible; text-overflow:clip; white-space:normal; overflow-wrap:anywhere; line-height:1.15; }
          .cabinet-buttons .cabinet-game-action { border-color:var(--slot-cabinet-accent2); background:var(--slot-cabinet-card); color:var(--slot-cabinet-text); }
          .cabinet-live-prizes { position:relative; display:grid; grid-template-columns:repeat(auto-fit,minmax(130px,1fr)); gap:10px; }
          .cabinet-live-prize { min-width:0; padding:10px 8px; border:2px solid var(--slot-cabinet-accent2); border-radius:12px; background:color-mix(in srgb,var(--slot-cabinet-card) 92%,transparent); text-align:center; }
          .cabinet-live-prize span,.cabinet-live-prize strong { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
          .cabinet-live-prize span { color:var(--slot-cabinet-accent); font-size:max(7.5pt,calc(var(--cabinet-width)*.011)); font-weight:900; text-transform:uppercase; }
          .cabinet-live-prize strong { margin-top:4px; color:var(--slot-cabinet-text); font-size:max(11.25pt,calc(var(--cabinet-width)*.019)); }
        `;

        const setTheme = () => {
            device.dataset.slotGame = gameKey;
            device.style.setProperty("--slot-cabinet-bg", themeValue("--cabinet-bg", "--bg", "--game-bg", bodyStyle.backgroundColor));
            device.style.setProperty("--slot-cabinet-card", themeValue("--cabinet-card", "--card", "--game-surface", "#171d2b"));
            device.style.setProperty("--slot-cabinet-accent", themeValue("--cabinet-accent", "--accent", "--gold", "#62d9df"));
            device.style.setProperty("--slot-cabinet-accent2", themeValue("--cabinet-accent2", "--accent2", "--win", "#f3cd57"));
            device.style.setProperty("--slot-cabinet-text", themeValue("--cabinet-text", "--text", "--game-text", bodyStyle.color));
        };

        const renderCabinetTitle = () => {
            const target = hostDocument.querySelector("#cabinet-game-name");
            if (!target || target.dataset.cabinetTitleGame === gameKey) return;
            const source = document.querySelector(".title");
            const artwork = hostDocument.createElement("span");
            artwork.className = `cabinet-title-art slot-title-${gameKey}`;
            [...source.childNodes].forEach((node) => {
                if (node.nodeType === Node.ELEMENT_NODE && node.matches("button")) return;
                const clone = hostDocument.importNode(node, true);
                if (node.nodeType === Node.ELEMENT_NODE && node.matches("img")) clone.src = node.src;
                artwork.append(clone);
            });
            target.replaceChildren(artwork);
            target.dataset.cabinetTitleGame = gameKey;
        };

        const ensureControl = (action, label, sourceSelector) => {
            const container = controls.querySelector(".cabinet-buttons");
            if (!container || container.querySelector(`[data-slot-cabinet-action="${action}"], [data-cabinet-action="${action}"]`)) return;
            const button = hostDocument.createElement("button");
            button.type = "button";
            button.className = "cabinet-game-action";
            button.dataset.slotCabinetAction = action;
            button.textContent = label;
            button.addEventListener("click", () => document.querySelector(sourceSelector)?.click());
            container.append(button);
        };

        const numericPrizeValue = (value) => {
            const text = String(value || "").trim();
            return /\d/.test(text) ? text : "$0.00";
        };

        const syncPrizeValues = () => {
            const sources = [
                ...document.querySelectorAll(".jackpot-pill"),
                ...document.querySelectorAll(".pot"),
            ];
            let panel = upper.querySelector(".cabinet-live-prizes");
            if (!panel) {
                panel = hostDocument.createElement("div");
                panel.className = "cabinet-live-prizes";
                upper.append(panel);
            }
            panel.replaceChildren(...sources.map((source, index) => {
                const card = hostDocument.createElement("div");
                card.className = "cabinet-live-prize";
                const label = hostDocument.createElement("span");
                const isSubJackpot = source.classList.contains("pot");
                label.textContent = source.querySelector(isSubJackpot ? "b" : "span")?.textContent?.trim() || `Prize ${index + 1}`;
                const value = hostDocument.createElement("strong");
                value.textContent = numericPrizeValue(source.querySelector(isSubJackpot ? "small" : "b")?.textContent);
                card.append(label, value);
                return card;
            }));
        };

        const render = () => {
            if (!device.classList.contains("cabinet")) {
                document.body.classList.remove("cabinet-game-surface");
                return;
            }
            document.body.classList.add("cabinet-game-surface");
            setTheme();
            renderCabinetTitle();
            const status = hostDocument.querySelector("#cabinet-topper-status");
            if (status) status.textContent = "";
            const heading = upper.querySelector("h2");
            if (heading) heading.textContent = `${gameTitle} Jackpots & Stats`;
            syncPrizeValues();
            let stats = upper.querySelector(".cabinet-live-stats");
            if (!stats) {
                stats = hostDocument.createElement("div");
                stats.className = "cabinet-live-stats";
                const jackpots = upper.querySelector(".cabinet-jackpots");
                if (jackpots) jackpots.style.display = "none";
                upper.append(stats);
            }
            const values = [
                ["Credits", document.querySelector("#balance")?.textContent?.trim() || "—"],
                ["Total bet", document.querySelector("#totalBet")?.textContent?.trim() || "—"],
                ["Game status", document.querySelector("#message")?.textContent?.trim() || document.querySelector("#featureStatus")?.textContent?.trim() || "Ready"],
                ["Money added", document.querySelector("#creditsInserted")?.textContent?.trim() || "—"],
                ["Elapsed", document.querySelector("#autoSpinElapsed")?.textContent?.replace(/^Time elapsed:\s*/i, "").trim() || "00:00"],
                ["Denomination", document.querySelector("#denom option:checked")?.textContent?.trim() || "—"],
            ];
            const cabinetBalance = hostDocument.querySelector("#cabinet-balance");
            const cabinetBet = hostDocument.querySelector("#cabinet-bet");
            if (cabinetBalance) cabinetBalance.textContent = values[0][1];
            if (cabinetBet) cabinetBet.textContent = values[1][1];
            stats.replaceChildren(...values.map(([label, value]) => {
                const card = hostDocument.createElement("div");
                card.className = "cabinet-live-stat";
                if (label === "Game status") card.classList.add("is-game-status");
                const name = hostDocument.createElement("span"); name.textContent = label;
                const output = hostDocument.createElement("strong"); output.textContent = value;
                card.append(name, output);
                return card;
            }));
            ensureControl("max", "Max Bet", "#max");
            ensureControl("reset", "Reset Session", "#resetSession");
            ensureControl("settings", "Settings", "#settingsButton");
            ensureControl("history", "Spin history", ".slot-history-button");
            if (state.buyBonusEnabled) ensureControl("buy-bonus", "Buy Bonus", "#buyBonus");
            else controls.querySelector('[data-slot-cabinet-action="buy-bonus"]')?.remove();
            const cabinetActions = {
                "denom-down": ["#denom", -1],
                "denom-up": ["#denom", 1],
                "bet-down": ["#bet", -1],
                "bet-up": ["#bet", 1],
                "credit-down": ["#creditDown", -1],
                "credit-up": ["#creditUp", 1],
                "settings": ["#settingsButton", 0],
            };
            controls.querySelectorAll("[data-cabinet-action]").forEach((button) => {
                const action = button.dataset.cabinetAction;
                if (action === "spin") {
                    const spin = document.querySelector("#spin");
                    button.disabled = Boolean(spin?.disabled);
                    if (spin && button.textContent !== spin.textContent) button.textContent = spin.textContent;
                }
                else if (cabinetActions[action]) button.disabled = Boolean(document.querySelector(cabinetActions[action][0])?.disabled);
            });
            const cabinetBuyBonus = controls.querySelector('[data-slot-cabinet-action="buy-bonus"]');
            const buyBonus = document.querySelector("#buyBonus");
            if (cabinetBuyBonus) cabinetBuyBonus.disabled = !buyBonus || buyBonus.hidden || buyBonus.disabled;
            controls.querySelector(".cabinet-pinned-settings")?.remove();
            const pinRow = document.querySelector(".settings-pin-row");
            if (pinRow) pinRow.style.display = "none";
        };

        const releaseCabinetScreens = () => {
            window.clearInterval(renderTimer);
            document.body.classList.remove("cabinet-game-surface");
            delete device.dataset.slotGame;
            const title = hostDocument.querySelector("#cabinet-game-name");
            if (title) delete title.dataset.cabinetTitleGame;
            ["bg", "card", "accent", "accent2", "text"].forEach((name) => device.style.removeProperty(`--slot-cabinet-${name}`));
            upper.querySelector(".cabinet-live-stats")?.remove();
            upper.querySelector(".cabinet-live-prizes")?.remove();
            const jackpots = upper.querySelector(".cabinet-jackpots");
            if (jackpots) jackpots.style.removeProperty("display");
            const heading = upper.querySelector("h2");
            if (heading) heading.textContent = "Progressive jackpots";
            controls.querySelectorAll("[data-slot-cabinet-action]").forEach((button) => button.remove());
            controls.querySelector(".cabinet-pinned-settings")?.remove();
            document.querySelector(".settings-pin-row")?.style.removeProperty("display");
        };

        render();
        const renderTimer = window.setInterval(render, 200);
        window.slotExperienceReleaseCabinetScreens = releaseCabinetScreens;
        window.addEventListener("pagehide", () => {
            window.clearInterval(renderTimer);
            document.body.classList.remove("cabinet-game-surface");
            let anotherSlotIsLoading = false;
            try {
                const launcherDocument = window.parent.document;
                anotherSlotIsLoading = launcherDocument.body.classList.contains("game-open")
                    && !launcherDocument.querySelector("#slotModeToolbar")?.hidden;
            } catch (_) {
                // If the host cannot be inspected, clean up this bridge normally.
            }
            if (!anotherSlotIsLoading) releaseCabinetScreens();
        }, { once: true });
    }

    // Keep the original controls and listeners when switching to compact play.
    function initializePhoneControls() {
        if (document.body.classList.contains("cabinet-game-surface")) return;
        const hud = document.querySelector(".hud");
        const spin = document.getElementById("spin");
        const card = document.querySelector(".game > .card");
        if (!hud || !spin || !card) return;
        const hudHome = document.createComment("phone-controls-home");
        const spinHome = document.createComment("phone-spin-home");
        hud.before(hudHome);
        spin.before(spinHome);
        const dock = document.createElement("footer");
        dock.className = "slot-phone-dock";
        dock.hidden = true;
        dock.setAttribute("aria-label", "Play controls");
        dock.innerHTML = `<div class="slot-phone-summary"><span><span data-phone-balance-label>Available Credits</span><strong data-phone-balance></strong></span><span>Bet<strong data-phone-bet></strong></span></div>
            <div class="slot-phone-actions"><button type="button" class="slot-phone-open" aria-haspopup="dialog" aria-controls="slotPhoneControls" aria-expanded="false">Controls</button></div>
            <div class="slot-phone-status" role="status"></div>`;
        card.append(dock);
        const sheet = document.createElement("dialog");
        sheet.id = "slotPhoneControls";
        sheet.className = "slot-phone-sheet";
        sheet.setAttribute("aria-labelledby", "slotPhoneControlsTitle");
        sheet.innerHTML = `<div class="slot-phone-sheet-heading"><h2 id="slotPhoneControlsTitle">Game controls</h2><button type="button" class="slot-phone-close" autofocus>Done</button></div>
            <div class="slot-phone-sheet-content"></div>`;
        document.body.append(sheet);
        const open = dock.querySelector(".slot-phone-open");
        const close = () => { if (sheet.open) sheet.close(); open.setAttribute("aria-expanded", "false"); };
        open.addEventListener("click", () => { sheet.showModal(); sheet.scrollTop = 0; sheet.querySelector('.slot-phone-sheet-content').scrollTop=0; open.setAttribute("aria-expanded", "true"); });
        sheet.querySelector(".slot-phone-close").addEventListener("click", close);
        sheet.addEventListener("close", () => open.setAttribute("aria-expanded", "false"));
        // Close the top-layer sheet before existing settings/bonus dialogs open.
        sheet.addEventListener("click", event => { if (event.target.closest("#settingsButton,#buyBonus,#withdrawalButton,.slot-phone-info,.slot-history-button")) close(); }, true);
        sheet.addEventListener("keydown", event => { if(event.key !== "Escape" && !event.target.matches("input,select,textarea")) event.stopPropagation(); });
        const info = document.createElement("button");
        info.type = "button"; info.className = "slot-phone-info"; info.textContent = "Payouts & rules";
        info.addEventListener("click", () => document.getElementById("payInfo")?.click());
        const balanceLabel = document.querySelector("#balance")?.previousElementSibling;
        const dockBalanceLabel = dock.querySelector("[data-phone-balance-label]");
        const syncSummary = () => {
            const label = balanceLabel?.textContent.replace(/:\s*$/, "");
            if (label && dockBalanceLabel.textContent !== label) dockBalanceLabel.textContent = label;
            for (const [source, target] of [["#balance", "[data-phone-balance]"], ["#totalBet", "[data-phone-bet]"], ["#autoSpinHint", ".slot-phone-status"]]) {
                const element = document.querySelector(source);
                const value = element && !element.hidden ? element.textContent : "";
                const output = dock.querySelector(target);
                if(output.textContent !== value) output.textContent = value;
            }
        };
        const observer = new MutationObserver(syncSummary);
        if (balanceLabel) observer.observe(balanceLabel, {childList:true,subtree:true,characterData:true});
        for (const source of document.querySelectorAll("#balance,#totalBet,#autoSpinHint")) observer.observe(source, {childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:["hidden"]});
        const overlayObserver = new MutationObserver(() => {
            if (document.body.matches(".overlay-open,.slot-experience-overlay-open")) close();
        });
        overlayObserver.observe(document.body, {attributes:true,attributeFilter:["class"]});
        const chipValues = new WeakMap();
        const chipSelector = ":is(.money-chip,.jackpot-chip,.link-chip,.hold-gem,.hold-coin) > :is(strong,span), .money-chip:not(:has(*))";
        const compact = new Intl.NumberFormat("en-US", {notation:"compact",maximumFractionDigits:1});
        const syncChipValues = () => {
            chipObserver.disconnect();
            for (const label of card.querySelectorAll(`${chipSelector}, .jackpot-pill > b`)) {
                const saved = chipValues.get(label);
                const source = saved && label.textContent === saved.output ? saved.source : label.textContent;
                let output = source;
                if (document.body.classList.contains("slot-phone-play") && smallLabels.matches) {
                    if (source === "NOT CONNECTED") output = "NO LINK";
                    const match = source.trim().match(/^(\$?)([\d,]+(?:\.\d+)?)(\s*(?:cr|credits?))?$/i);
                    if (match) {
                        const amount = Number(match[2].replaceAll(",", ""));
                        output = match[1] + (amount >= 1000 ? compact.format(amount) : String(amount)) + (match[3] ? " cr" : "");
                    }
                }
                if (label.textContent !== output) label.textContent = output;
                if (output !== source) label.title = source;
                else if (saved && label.title === saved.source) label.removeAttribute("title");
                chipValues.set(label, {source,output});
            }
            if (document.body.classList.contains("slot-phone-play")) chipObserver.observe(card,{childList:true,subtree:true,characterData:true});
        };
        const chipObserver = new MutationObserver(syncChipValues);
        const smallLabels = matchMedia("(max-width:950px)");
        smallLabels.addEventListener("change", syncChipValues);
        const media = matchMedia("(max-width:700px), (max-height:740px)");
        const sync = () => {
            const phone = media.matches;
            document.body.classList.toggle("slot-phone-play", phone);
            dock.hidden = !phone;
            if (phone) {
                sheet.querySelector(".slot-phone-sheet-content").append(hud);
                dock.querySelector(".slot-phone-actions").append(spin);
                hud.querySelector(".right").append(info);
                const bonus=document.getElementById("buyBonus");if(bonus)hud.querySelector(".right").append(bonus);
            } else {
                close(); hudHome.after(hud); spinHome.after(spin); info.remove();
            }
            const label = document.querySelector(".settings-pin-row > span");
            if (label) label.textContent = phone ? "Show this setting in Controls" : "Show this setting on the home screen";
            syncSummary();
            syncChipValues();
        };
        media.addEventListener("change", sync);
        window.addEventListener("pagehide", close);
        sync();
    }
    window.addEventListener("DOMContentLoaded", initializePhoneControls, {once:true});

    const spinHistoryKey = `${storageKey}.spinHistory`;
    let spinHistory = [];
    try {
        const saved = JSON.parse(localStorage.getItem(spinHistoryKey) || '[]');
        if (Array.isArray(saved)) spinHistory = saved.filter(row => row && Number.isFinite(row.wagerUSD) && Number.isFinite(row.payoutUSD) && typeof row.time === 'string').slice(0, 100);
    } catch (_) {}
    function renderSpinHistory() {
        const list = document.querySelector('#slot-history-list');
        if (!list) return;
        list.replaceChildren();
        if (!spinHistory.length) { const empty=document.createElement('p');empty.textContent='No completed spins yet. Play a spin to start your history.';list.append(empty);return; }
        for (const row of spinHistory) {
            const item=document.createElement('article'),heading=document.createElement('h3'),time=document.createElement('time'),values=document.createElement('p');
            heading.textContent=row.kind || (row.free ? 'Free spin' : 'Spin');
            time.dateTime=row.time;time.textContent=new Date(row.time).toLocaleString();
            const net=row.payoutUSD-row.wagerUSD;
            values.textContent=`Wager ${money(row.wagerUSD)} · Award ${money(row.payoutUSD)} · Net ${net<0?'−':'+'}${money(Math.abs(net))} · Balance ${money(row.balanceUSD || 0)}`;
            item.append(heading,time,values);list.append(item);
        }
    }
    function recordSpin(result) {
        if (!Number.isFinite(result.wagerUSD) || !Number.isFinite(result.payoutUSD)) return;
        spinHistory.unshift({...result,time:new Date().toISOString()});spinHistory=spinHistory.slice(0,100);
        try { localStorage.setItem(spinHistoryKey,JSON.stringify(spinHistory)); } catch (_) {}
        renderSpinHistory();
    }
    function initializeSpinHistory() {
        const dialog=document.createElement('dialog');dialog.id='slot-history-dialog';dialog.className='slot-history-dialog';dialog.setAttribute('aria-labelledby','slot-history-title');
        dialog.innerHTML='<header><h2 id="slot-history-title">Spin history</h2><button type="button" class="slot-history-close" autofocus>Close</button></header><p>Last 100 completed spins and bonus purchases, newest first. History is saved separately for this game on this device. Amounts follow your current display mode.</p><section id="slot-history-list" aria-label="Completed spins"></section>';
        document.body.append(dialog);
        const button=document.createElement('button');button.type='button';button.className='slot-history-button';button.textContent='Spin history';button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-controls','slot-history-dialog');
        document.querySelector('.hud .right')?.append(button);
        button.addEventListener('click',()=>{renderSpinHistory();dialog.showModal();});
        dialog.querySelector('.slot-history-close').onclick=()=>dialog.close();
        dialog.addEventListener('keydown',event=>{if(event.key!=='Escape')event.stopPropagation();});
    }
    initializeSpinHistory();
    window.addEventListener('slot-experience-settings-change',renderSpinHistory);

    initializeCabinetBridge();

    window.slotExperience = {
        roundWinUSD,
        recordSpin,
        formatAmount,
        formatJackpotAmount,
        getDisplayMode: () => state.displayMode,
        isCabinetScreen,
        releaseCabinetScreens: () => window.slotExperienceReleaseCabinetScreens?.(),
        toggleDisplayMode() {
            if (state.interactionLocked) return false;
            state.displayMode = state.displayMode === "money" ? "credits" : "money";
            updateMoneyUi();
            window.dispatchEvent(new CustomEvent("slot-experience-settings-change"));
            return true;
        },
        isInteractionLocked: () => state.interactionLocked,
        setInteractionLocked(locked) {
            const next = Boolean(locked);
            if (state.interactionLocked === next) return;
            state.interactionLocked = next;
            syncStickyLinkUi();
            syncJackpotScheduleUi();
            updateBonusBuyButton();
            window.parent.postMessage({ type: "muha-slot-interaction-lock", locked: next }, window.location.origin);
        },
        configureBonusBuy(config) {
            bonusBuyConfig = config;
            updateBonusBuyButton();
        },
        configureLinkChips() {
            const panel = document.querySelector(".link-chip-settings");
            if (panel) panel.hidden = false;
            const sticky = document.querySelector(".sticky-link-settings");
            if (sticky) sticky.hidden = false;
        },
        getStickyLinkSettings: () => ({ ...state.stickyLink }),
        getLinkChipSettings: () => ({ ...state.linkChips }),
        updateBonusBuyButton,
        configureJackpots(tiers, { baseWager = 0.5 } = {}) {
            const defaults = Object.fromEntries(tiers.map((tier) => [tier.name.toLowerCase(), Number(tier.amountUSD)]));
            const saved = state.jackpots || {};
            state.jackpots = {
                enabled: saved.enabled !== false,
                mode: saved.mode === "increment" ? "increment" : "multiply",
                baseWager: Math.max(0.01, Number(saved.baseWager) || baseWager),
                betStep: Math.max(0.01, Number(saved.betStep) || baseWager),
                stepAmount: Math.max(0, Number(saved.stepAmount) || 10),
                amounts: Object.fromEntries(Object.entries({ ...defaults, ...(saved.amounts || {}) })
                    .map(([name, amount]) => [name, roundWinUSD(Number(amount) || defaults[name] || 1)])),
            };
            document.getElementById("jackpotScalingEnabled").checked = state.jackpots.enabled;
            document.getElementById("jackpotScalingMode").value = state.jackpots.mode;
            document.getElementById("jackpotBaseWager").value = state.jackpots.baseWager;
            document.getElementById("jackpotBetStep").value = state.jackpots.betStep;
            document.getElementById("jackpotStepAmount").value = state.jackpots.stepAmount;
            document.querySelectorAll("[data-jackpot-base]").forEach((input) => { input.value = state.jackpots.amounts[input.dataset.jackpotBase]; });
            save();
        },
        getJackpotAmount(tier, wager, denomination = 0.01) {
            return getConfiguredJackpotAmount(tier.name.toLowerCase(), wager, denomination, tier.amountUSD);
        },
        showFeatureWin,
        resolveScheduledJackpots,
        isJackpotScheduleEnabled: () => state.jackpotSchedule.enabled,
        playDiamondCollector,
        lowerBetToAffordable,
        offerLuckyWheel,
        spinWheel,
        pickWheelPointerCount,
        showWheelPointers,
        animateReels,
        configureRevealWinnings,
        closeReelDoors,
        revealReelDoors,
        renderResultMessage,
        renderFeatureStatus,
        isLuckyWheelEnabled: () => state.luckyWheel && !luckyWheelUsed,
        recordDeposit(amount) {
            if (amount > 0) {
                state.deposited += amount;
                if (luckyWheelUsed) rescueRearmCredits += amount;
            }
            updateMoneyUi();
        },
        recordPlay(amount, { jackpotEligible = false } = {}) {
            if (amount > 0) {
                state.played += amount;
                if (jackpotEligible) {
                    advanceJackpotSchedule(state.jackpotSchedule, amount);
                    syncJackpotScheduleUi();
                }
                state.lifetimeWagered += amount;
                if (luckyWheelUsed && rescueRearmCredits + 0.0001 >= amount) {
                    luckyWheelUsed = false;
                    rescueRearmCredits = 0;
                }
            }
            updateMoneyUi();
            save();
        },
        recordWin(amount) {
            if (amount > 0) state.lifetimeWon += amount;
            save();
        },
        recordLoss(amount) {
            if (amount > 0) state.lifetimeLost += amount;
            save();
        },
        setBalance(amount) { state.balance = Math.max(0, Number(amount) || 0); updateMoneyUi(); updateBonusBuyButton(); },
        reset(balance = 100) { resetJackpotScheduleProgress(state.jackpotSchedule); syncJackpotScheduleUi(); save(); state.deposited = balance; state.played = 0; state.balance = balance; luckyWheelUsed = false; rescueRearmCredits = 0; updateMoneyUi(); },
    };
})();
