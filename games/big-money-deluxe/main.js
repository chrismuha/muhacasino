const BONUS_SYMBOL = "bonus";

const SYMBOLS = ["💎", "🍀", "⭐", "🔔", "🍋", "🍒"];


const WEIGHTS = {
    "💎": 1,
    "🍀": 3,
    "⭐": 4,
    "🔔": 6,
    "🍋": 7,
    "🍒": 8,
};


const PAYTABLE = {
    "💎": { 3: 60, 4: 240, 5: 1200 },
    "🍀": { 3: 30, 4: 120, 5: 600 },
    "⭐": { 3: 18, 4: 72, 5: 360 },
    "🔔": { 3: 12, 4: 48, 5: 240 },
    "🍋": { 3: 8, 4: 30, 5: 150 },
    "🍒": { 3: 5, 4: 20, 5: 100 },
};

const JACKPOT_TIERS = [
    { name: "Mini", elementId: "jackpotMini", oddsElementId: "miniJackpotOdds", customId: "miniJackpotCustomOdds", winInputId: "miniJackpotWinPercent", lossInputId: "miniJackpotLossPercent", defaultRate: 0.001, amountUSD: 10 },
    { name: "Minor", elementId: "jackpotMinor", oddsElementId: "minorJackpotOdds", customId: "minorJackpotCustomOdds", winInputId: "minorJackpotWinPercent", lossInputId: "minorJackpotLossPercent", defaultRate: 0.0002, amountUSD: 100 },
    { name: "Major", elementId: "jackpotMajor", oddsElementId: "majorJackpotOdds", customId: "majorJackpotCustomOdds", winInputId: "majorJackpotWinPercent", lossInputId: "majorJackpotLossPercent", defaultRate: 0.00005, amountUSD: 1000 },
    { name: "Grand", elementId: "jackpotGrand", oddsElementId: "grandJackpotOdds", customId: "grandJackpotCustomOdds", winInputId: "grandJackpotWinPercent", lossInputId: "grandJackpotLossPercent", defaultRate: 0.00001, amountUSD: 10000 },
];
window.slotExperience?.configureJackpots(JACKPOT_TIERS, { baseWager: 0.50 });

function getScaledJackpotAmount(tier, totalBetUSD = getActiveTotalBetUSD()) {
    if (tier.name === "Blank") return 0;
    return window.slotExperience?.getJackpotAmount(tier, totalBetUSD, getDenominationValue()) ?? tier.amountUSD;
}

const ROWS = 5;
const COLS = 5;
const MAX_OUTCOME_ATTEMPTS = 200;
const MONTE_CARLO_BASELINES_BY_LINES = {
    spins: 500000,
    byLines: {
        1: { winRate: 0.047536, lossRate: 0.952464, rtp: 0.406668, houseEdge: 0.593332 },
        2: { winRate: 0.093756, lossRate: 0.906244, rtp: 0.418394, houseEdge: 0.581606 },
        3: { winRate: 0.136486, lossRate: 0.863514, rtp: 0.42093733333333333, houseEdge: 0.5790626666666667 },
        4: { winRate: 0.177584, lossRate: 0.822416, rtp: 0.416944, houseEdge: 0.583056 },
        5: { winRate: 0.217176, lossRate: 0.782824, rtp: 0.4209688, houseEdge: 0.5790312 },
        6: { winRate: 0.253474, lossRate: 0.746526, rtp: 0.417354, houseEdge: 0.582646 },
        7: { winRate: 0.285758, lossRate: 0.714242, rtp: 0.4150897142857143, houseEdge: 0.5849102857142857 },
        8: { winRate: 0.318648, lossRate: 0.681352, rtp: 0.4166925, houseEdge: 0.5833075 },
        9: { winRate: 0.339284, lossRate: 0.660716, rtp: 0.41754355555555556, houseEdge: 0.5824564444444444 },
        10: { winRate: 0.358774, lossRate: 0.641226, rtp: 0.4148412, houseEdge: 0.5851588 },
    },
};


const PAYLINES = [
    [2, 2, 2, 2, 2],
    [0, 0, 0, 0, 0],
    [4, 4, 4, 4, 4],
    [1, 1, 1, 1, 1],
    [3, 3, 3, 3, 3],
    [0, 1, 2, 3, 4],
    [4, 3, 2, 1, 0],
    [1, 2, 3, 2, 1],
    [0, 1, 0, 1, 0],
    [4, 3, 4, 3, 4],
];



const reelsEl = document.getElementById("reels");
const messageEl = document.getElementById("message");
const balanceEl = document.getElementById("balance");
const totalBetEl = document.getElementById("totalBet");
const denomEl = document.getElementById("denom");
const linesEl = document.getElementById("lines");
const betEl = document.getElementById("bet");
const winOddsEl = document.getElementById("winOdds");
const freeSpinsOddsEl = document.getElementById("freeSpinsOdds");
const freeSpinsAwardEl = document.getElementById("freeSpinsAward");
const bonusGameOddsEl = document.getElementById("bonusGameOdds");
const featureOddsRulesEl = document.getElementById("featureOddsRules");
const bonusPrizeSelectEls = [1, 2, 3].map((number) => document.getElementById(`bonusPrize${number}`));
const bonusPrizeCustomEls = [1, 2, 3].map((number) => document.getElementById(`bonusPrize${number}Custom`));
const maxBetUsesAvailableCreditsEl = document.getElementById("maxBetUsesAvailableCredits");
const skipWinAnimationDelayEl = document.getElementById("skipWinAnimationDelay");
const creditStepEl = document.getElementById("creditStep");
const creditStepEffectEl = document.getElementById("creditStepEffect");
const creditUpBtn = document.getElementById("creditUp");
const creditDownBtn = document.getElementById("creditDown");
const spinBtn = document.getElementById("spin");
const maxBtn = document.getElementById("max");
const resetSessionBtn = document.getElementById("resetSession");
const settingsButtonEl = document.getElementById("settingsButton");
const soundEffectsEl = document.getElementById("soundEffects");
const soundToggleEl = document.getElementById("soundToggle");
const autoSpinHintEl = document.getElementById("autoSpinHint");
const autoSpinElapsedEl = document.getElementById("autoSpinElapsed");
const payInfoBtn = document.getElementById("payInfo");
const previewOverlayEl = document.getElementById("previewOverlay");
const previewOverlayCloseBtn = document.getElementById("previewOverlayClose");
const lastChanceOverlayEl = document.getElementById("lastChanceOverlay");
const lastChanceCloseBtn = document.getElementById("lastChanceClose");
const lastChanceCancelBtn = document.getElementById("lastChanceCancel");
const lastChanceConfirmBtn = document.getElementById("lastChanceConfirm");
const lastChanceSummaryEl = document.getElementById("lastChanceSummary");
const lastChanceQuestionEl = document.getElementById("lastChanceQuestion");
const linesPreviewOverlayEl = document.getElementById("linesPreviewOverlay");
const overlayPrevBtn = document.getElementById("overlayPrev");
const overlayNextBtn = document.getElementById("overlayNext");
const overlayPageLabelEl = document.getElementById("overlayPageLabel");
const overlayPageEls = Array.from(document.querySelectorAll("[data-info-page]"));
const casinoAdvantageTextEl = document.getElementById("casinoAdvantageText");
const winLossOddsTextEl = document.getElementById("winLossOddsText");
const sessionStatDisplayEl = document.getElementById("sessionStatDisplay");
const creditsInsertedEl = document.getElementById("creditsInserted");
const SESSION_STAT_CLEANUP_SELECTORS = [
    "#sessionWinningsBox",
    "#sessionLossesBox",
    "#netSessionWinningsBox",
    "#netSessionLossesBox",
    "#actualSessionWinningsBox",
    "#actualSessionLossesBox",
    "#sessionWinnings",
    "#sessionLosses",
    "#netSessionWinnings",
    "#netSessionLosses",
    "#actualSessionWinnings",
    "#actualSessionLosses",
];
const SESSION_VISIBILITY_BY_MODE = {
    both: { winnings: true, losses: true, netWinnings: false, netLosses: false, actualWinnings: false, actualLosses: false },
    winnings: { winnings: true, losses: false, netWinnings: false, netLosses: false, actualWinnings: false, actualLosses: false },
    losses: { winnings: false, losses: true, netWinnings: false, netLosses: false, actualWinnings: false, actualLosses: false },
    netBoth: { winnings: false, losses: false, netWinnings: true, netLosses: true, actualWinnings: false, actualLosses: false },
    netWinnings: { winnings: false, losses: false, netWinnings: true, netLosses: false, actualWinnings: false, actualLosses: false },
    netLosses: { winnings: false, losses: false, netWinnings: false, netLosses: true, actualWinnings: false, actualLosses: false },
    actualNetBoth: { winnings: false, losses: false, netWinnings: false, netLosses: false, actualWinnings: true, actualLosses: true },
    actualNetWinnings: { winnings: false, losses: false, netWinnings: false, netLosses: false, actualWinnings: true, actualLosses: false },
    actualNetLosses: { winnings: false, losses: false, netWinnings: false, netLosses: false, actualWinnings: false, actualLosses: true },
};



const INITIAL_CREDITS_USD = 100.0;
let balance = INITIAL_CREDITS_USD;
let displayedBalanceUSD = null;
let displayedTotalBetUSD = null;
let isSpinning = false;
let stopReelAnimation = null;
let overlayPageIndex = 0;
let autoSpinRunning = false;
let autoSpinStopRequested = false;
let autoSpinRemaining = 0;
let autoSpinLimit = 25;
let autoSpinStartedAt = 0;
let spinElapsedAccumulatedMs = 0;
let autoSpinElapsedTimer = 0;
let spinHoldTimer = 0;
let spaceSpinHoldTimer = 0;
let suppressSpinClick = false;
let lastTouchEndAt = 0;
let pendingLastChanceSpinUSD = 0;
let totalBetDisplayOverrideUSD = null;
let settingsOverlayEl = null;
let settingsPageIndex = 0;
let settingsItems = [];
let settingsPins = {};
const SETTINGS_PIN_STORAGE_KEY = "bigMoneyDeluxe.settingsPins.v2";
const LEGACY_SETTINGS_PIN_STORAGE_KEY = "bigMoneyDeluxe.settingsPins.v1";
const IS_CABINET_SCREEN = window.slotExperience?.isCabinetScreen?.() === true;
const ACTIVE_SETTINGS_PIN_STORAGE_KEY = `${SETTINGS_PIN_STORAGE_KEY}${IS_CABINET_SCREEN ? ".cabinet" : ""}`;
const SOUND_EFFECTS_STORAGE_KEY = `bigMoneyDeluxe.soundEffects.v1${IS_CABINET_SCREEN ? ".cabinet" : ""}`;
const GAME_SOUND_SOURCES = {
    click: "../../assets/Audio/UI/click_001.ogg",
    hover: "../../assets/Audio/UI/tick_001.ogg",
    select: "../../assets/Audio/UI/select_001.ogg",
    open: "../../assets/Audio/UI/open_001.ogg",
    close: "../../assets/Audio/UI/close_001.ogg",
    confirmation: "../../assets/Audio/UI/confirmation_001.ogg",
    notification: "../../assets/Audio/UI/bong_001.ogg",
    reels: "../../assets/Audio/Casino/slot-reels.mp3",
    reelStop: "../../assets/Audio/Casino/chip-lay-1.ogg",
    bonus: "../../assets/Audio/Casino/chips-stack-1.ogg",
    bonusWheel: "../../assets/Audio/Casino/roulette-spin.mp3",
    smallWin: "../../assets/Audio/Winning/win-small.ogg",
    bigWin: "../../assets/Audio/Winning/win-fantasia.mp3",
    jackpot: "../../assets/Audio/Winning/jackpot-arp.mp3",
    payout: "../../assets/Audio/Winning/coin-payout.mp3",
    loss: "../../assets/Audio/Losing/error_001.ogg",
};
const WIN_SOUND_NAMES = new Set(["smallWin", "bigWin", "jackpot"]);
const gameSoundPlayers = new Map();


let sessionWinningsUSD = 0;
let sessionLossesUSD = 0;
let netSessionWinningsUSD = 0;
let netSessionLossesUSD = 0;
let actualSessionNetUSD = 0;
let creditsInsertedUSD = INITIAL_CREDITS_USD;
let freeSpinsRemaining = 0;
let freeSpinWagerConfig = null;
let freeSpinWinTotalUSD = 0;
let featureStatusEl = document.getElementById("featureStatus");
let bonusOverlayEl = null;

function playGameSound(name, { loop = false, volume = 1 } = {}) {
    if (!soundEffectsEl?.checked) return;
    const source = GAME_SOUND_SOURCES[name];
    if (!source) throw new Error(`Unknown Big Money Deluxe sound: ${name}`);

    let player = gameSoundPlayers.get(name);
    if (!player) {
        player = new Audio(source);
        player.preload = "none";
        gameSoundPlayers.set(name, player);
    }

    if (!player.paused) return;
    player.loop = loop;
    const volumeMultiplier = WIN_SOUND_NAMES.has(name) ? 1.45 : 1.15;
    player.volume = Math.min(1, Math.max(0, volume * volumeMultiplier));
    player.currentTime = 0;
    try {
        const playback = player.play();
        if (playback && typeof playback.catch === "function") {
            playback.catch((error) => {
                if (error?.name !== "NotAllowedError" && error?.name !== "AbortError") {
                    console.warn(`Unable to play Big Money Deluxe sound "${name}".`, error);
                }
            });
        }
    } catch (error) {
        console.warn(`Unable to play Big Money Deluxe sound "${name}".`, error);
    }
}

function stopGameSound(name) {
    const player = gameSoundPlayers.get(name);
    if (!player) return;
    player.pause();
    player.currentTime = 0;
}

function stopAllGameSounds() {
    for (const name of gameSoundPlayers.keys()) stopGameSound(name);
}

function stopSpinOutcomeSounds() {
    ["reels", "reelStop", "bonus", "bonusWheel", "smallWin", "bigWin", "jackpot", "payout", "loss", "notification"].forEach(stopGameSound);
}

function updateSoundToggle() {
    if (!soundToggleEl || !soundEffectsEl) return;
    const enabled = soundEffectsEl.checked;
    const label = enabled ? "Mute sound effects" : "Enable sound effects";
    soundToggleEl.setAttribute("aria-pressed", String(enabled));
    soundToggleEl.setAttribute("aria-label", label);
    soundToggleEl.title = label;
}

function scheduleReelStopSounds() {
    const timers = Array.from({ length: COLS }, (_, index) => window.setTimeout(() => {
        stopGameSound("reelStop");
        playGameSound("reelStop", { volume: 0.22 });
    }, 240 + index * 85));
    return () => timers.forEach(window.clearTimeout);
}

function setupGameAudioPreferences() {
    if (!soundEffectsEl) return;
    try {
        const savedPreference = localStorage.getItem(SOUND_EFFECTS_STORAGE_KEY);
        if (savedPreference === "true" || savedPreference === "false") {
            soundEffectsEl.checked = savedPreference === "true";
        }
    } catch (error) {
        console.warn("Unable to load Big Money Deluxe sound preference.", error);
    }

    soundEffectsEl.addEventListener("change", () => {
        updateSoundToggle();
        try {
            localStorage.setItem(SOUND_EFFECTS_STORAGE_KEY, String(soundEffectsEl.checked));
        } catch (error) {
            console.warn("Unable to save Big Money Deluxe sound preference.", error);
        }
        if (soundEffectsEl.checked) {
            playGameSound("confirmation", { volume: 0.35 });
        } else {
            stopAllGameSounds();
        }
    });

    updateSoundToggle();
    soundToggleEl?.addEventListener("click", () => {
        soundEffectsEl.checked = !soundEffectsEl.checked;
        soundEffectsEl.dispatchEvent(new Event("change", { bubbles: true }));
    });
}

setupGameAudioPreferences();

const SOUND_MANAGED_BUTTONS = "#spin, #settingsButton, #soundToggle, #payInfo, #previewOverlayClose, #lastChanceClose, #lastChanceCancel, #lastChanceConfirm, .settings-close, .overlay-close";
document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest("button");
    if (!button || button.disabled || button.matches(SOUND_MANAGED_BUTTONS)) return;
    playGameSound("click", { volume: 0.3 });
});
document.addEventListener("pointerover", (event) => {
    if (event.pointerType !== "mouse" || !(event.target instanceof Element)) return;
    const control = event.target.closest("button, select");
    if (!control || control.disabled || (event.relatedTarget instanceof Node && control.contains(event.relatedTarget))) return;
    playGameSound("hover", { volume: 0.12 });
});
document.addEventListener("change", (event) => {
    if (event.target instanceof HTMLSelectElement) playGameSound("select", { volume: 0.28 });
});

document.addEventListener("gesturestart", (e) => e.preventDefault());
document.addEventListener("gesturechange", (e) => e.preventDefault());
document.addEventListener("gestureend", (e) => e.preventDefault());
document.addEventListener("touchmove", (e) => {
    if (e.touches.length > 1) {
        e.preventDefault();
    }
}, { passive: false });
document.addEventListener("touchend", (e) => {
    if (e.target.closest?.("#spin")) return;
    const now = Date.now();
    if (now - lastTouchEndAt < 300) {
        e.preventDefault();
    }
    lastTouchEndAt = now;
}, { passive: false });



function fmtUSD(n) {
    return window.slotExperience?.formatAmount(n) || `$${Number(n).toFixed(2)}`;
}

function fmtPercent(n) {
    return `${(Number(n) * 100).toFixed(2)}%`;
}

function fmtOneIn(p) {
    if (!Number.isFinite(p) || p <= 0) return "N/A";
    return `1 in ${(1 / p).toFixed(2)}`;
}

function roundUSD(value) {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function roundWinUSD(value) {
    return window.slotExperience.roundWinUSD(value);
}

function clampBalanceUSD(value) {
    return roundUSD(Math.max(0, value));
}

function syncCreditStepFieldMode() {
    if (!creditStepEl) return;
    creditStepEl.inputMode = "numeric";
    creditStepEl.pattern = "[1-9][0-9]*";
}

function isValidCreditStepValue(rawValue) {
    const value = String(rawValue ?? "").trim();
    if (!/^[1-9]\d*$/.test(value)) return false;
    return true;
}

function isPotentialCreditStepValue(rawValue) {
    const value = String(rawValue ?? "").trim();
    if (value === "") return true;
    return /^\d*$/.test(value);
}

function normalizeCreditStepValue(rawValue) {
    if (!isValidCreditStepValue(rawValue)) return 1;
    const parsed = Number.parseFloat(String(rawValue).trim());
    if (!Number.isFinite(parsed) || parsed <= 0) return 1;
    return Math.max(1, Math.round(parsed));
}

function formatCreditStepValue(value) {
    const normalized = normalizeCreditStepValue(value);
    return normalized.toFixed(2).replace(/\.?0+$/, "");
}

function updateCreditStepEffect() {
    if (!creditStepEffectEl || !creditStepEl) return;
    const creditStep = normalizeCreditStepValue(creditStepEl.value);
    creditStepEffectEl.textContent = `Each arrow press: ${fmtUSD(creditStep)}`;
}

function getAvailableCreditsBetUSD() {
    return clampBalanceUSD(balance);
}

function shouldSkipWinAnimationDelay() {
    return Boolean(skipWinAnimationDelayEl?.checked);
}

function getNextInputValue(input, insertedText) {
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    return `${input.value.slice(0, start)}${insertedText}${input.value.slice(end)}`;
}

function cleanupCreditStepWhileTyping(rawValue) {
    const value = String(rawValue ?? "");
    if (!value) return value;

    if (allowsFractionalCreditSteps()) {
        if (/^0+\d/.test(value)) {
            return value.replace(/^0+/, "");
        }
        return value;
    }

    if (/^0+\d/.test(value)) {
        return value.replace(/^0+/, "");
    }
    return value;
}

function syncCreditStepInput(rawValue) {
    syncCreditStepFieldMode();
    if (isValidCreditStepValue(rawValue)) {
        const normalized = formatCreditStepValue(rawValue);
        creditStepEl.value = normalized;
        creditStepEl.dataset.lastValidValue = normalized;
        updateCreditStepEffect();
        return;
    }
    const fallbackValue = formatCreditStepValue(creditStepEl.dataset.lastValidValue || "1");
    creditStepEl.value = fallbackValue;
    creditStepEl.dataset.lastValidValue = fallbackValue;
    updateCreditStepEffect();
}

function getTargetSpinWinRate() {
    const value = Number.parseFloat(winOddsEl?.value ?? "0.5");
    if (!Number.isFinite(value)) return 0.5;
    return Math.min(0.99, Math.max(0.01, value));
}

function getTargetJackpotRate(tier) {
    const select = document.getElementById(tier.oddsElementId);
    const value = select?.value === "custom"
        ? Number.parseFloat(document.getElementById(tier.winInputId)?.value) / 100
        : Number.parseFloat(select?.value ?? tier.defaultRate);
    return Number.isFinite(value) ? Math.min(1, Math.max(0.00001, value)) : tier.defaultRate;
}

function syncCustomJackpotOdds(tier, changedSide = null) {
    const select = document.getElementById(tier.oddsElementId);
    const customRow = document.getElementById(tier.customId);
    const winInput = document.getElementById(tier.winInputId);
    const lossInput = document.getElementById(tier.lossInputId);
    if (!select || !customRow || !winInput || !lossInput) return;
    customRow.hidden = select.value !== "custom";
    if (select.value !== "custom") return;
    if (!changedSide) changedSide = "win";
    if (changedSide === "win") {
        const win = Math.min(100, Math.max(0.1, Math.round((Number.parseFloat(winInput.value) || 0.1) * 10) / 10));
        winInput.value = String(win);
        lossInput.value = String(Math.round((100 - win) * 10) / 10);
    } else {
        const loss = Math.min(99.9, Math.max(0, Math.round((Number.parseFloat(lossInput.value) || 0) * 10) / 10));
        lossInput.value = String(loss);
        winInput.value = String(Math.round((100 - loss) * 10) / 10);
    }
    updateGameOddsDisplay();
}

function resetCustomJackpotOdds() {
    for (const tier of JACKPOT_TIERS) {
        document.getElementById(tier.oddsElementId).value = String(tier.defaultRate);
        const defaultWinPercent = tier.defaultRate * 100;
        document.getElementById(tier.winInputId).value = String(defaultWinPercent);
        document.getElementById(tier.lossInputId).value = String(100 - defaultWinPercent);
        syncCustomJackpotOdds(tier);
    }
}

function choiceWeighted(weightsMap) {
    const entries = Object.entries(weightsMap);
    const total = entries.reduce((s, [, w]) => s + w, 0);
    let r = Math.random() * total;
    for (const [sym, w] of entries) {
        if ((r -= w) <= 0) return sym;
    }
    return entries[entries.length - 1][0];
}

function createGrid(cellFactory) {
    return Array.from({ length: ROWS }, () =>
        Array.from({ length: COLS }, (_, col) => cellFactory(col))
    );
}

function randomSymbol() {
    return SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];
}

function getDenominationValue() {
    const value = Number.parseFloat(denomEl?.value ?? "1");
    return Number.isFinite(value) && value > 0 ? value : 1;
}

function getTotalBet() {
    const lines = parseInt(linesEl.value, 10);
    const betPerLine = parseFloat(betEl.value);
    const denom = getDenominationValue();

    return roundUSD(lines * betPerLine * denom);
}

function getActiveTotalBetUSD(totalBetOverrideUSD = totalBetDisplayOverrideUSD) {
    return Number.isFinite(totalBetOverrideUSD)
        ? roundUSD(totalBetOverrideUSD)
        : getTotalBet();
}

function lowerBetIfNeeded(totalBetOverrideUSD = totalBetDisplayOverrideUSD) {
    if (isSpinning || freeSpinsRemaining > 0) return false;
    return Boolean(window.slotExperience?.lowerBetToAffordable({
        balance,
        wager: getActiveTotalBetUSD(totalBetOverrideUSD),
        denomination: getDenominationValue(),
        lines: Number(linesEl.value),
        betSelect: betEl,
    }));
}

function shouldOfferLastChanceSpin(totalBetOverrideUSD = totalBetDisplayOverrideUSD) {
    if (freeSpinsRemaining > 0) return false;
    const totalBetUSD = getActiveTotalBetUSD(totalBetOverrideUSD);
    return balance < totalBetUSD && (balance > 0 || window.slotExperience?.isLuckyWheelEnabled());
}

function getWagerConfig(totalBetOverrideUSD = null) {
    const linesActive = parseInt(linesEl.value, 10);
    const denom = getDenominationValue();
    const totalBetUSD = Number.isFinite(totalBetOverrideUSD) ? roundUSD(totalBetOverrideUSD) : getTotalBet();
    const betPerLine = linesActive > 0 && denom > 0 ? totalBetUSD / (linesActive * denom) : 0;
    return { linesActive, denom, totalBetUSD, betPerLine };
}

function getHighestBetOptionValue() {
    const betOptions = Array.from(betEl?.options ?? []);
    if (betOptions.length <= 0) return null;
    return betOptions.reduce((max, option) =>
        parseFloat(option.value) > parseFloat(max.value) ? option : max
    ).value;
}

function updateTotals() {
    const totalBet = getActiveTotalBetUSD();
    if (displayedTotalBetUSD === null) {
        totalBetEl.textContent = fmtUSD(totalBet);
    } else if (displayedTotalBetUSD !== totalBet) {
        window.bigMoneyMotion?.countValue(totalBetEl, displayedTotalBetUSD, totalBet, fmtUSD, 320);
    }
    displayedTotalBetUSD = totalBet;
    updateJackpotDisplay();
    if (displayedBalanceUSD === null) {
        balanceEl.textContent = fmtUSD(balance);
    } else if (displayedBalanceUSD !== balance) {
        window.bigMoneyMotion?.countValue(balanceEl, displayedBalanceUSD, balance, fmtUSD, 520);
    }
    displayedBalanceUSD = balance;
    window.slotExperience?.setBalance(balance);
    const canSpinNow = freeSpinsRemaining > 0 || balance >= totalBet;
    const canUseLastChance = balance < totalBet && (balance > 0 || window.slotExperience?.isLuckyWheelEnabled());
    const wagerLocked = isSpinning || autoSpinRunning || freeSpinsRemaining > 0;
    window.slotExperience?.setInteractionLocked(wagerLocked);
    spinBtn.disabled = !(autoSpinRunning || stopReelAnimation || (!isSpinning && (canSpinNow || canUseLastChance)));
    updateAutoSpinControls();
    maxBtn.disabled = wagerLocked;
    denomEl.disabled = wagerLocked;
    linesEl.disabled = wagerLocked;
    betEl.disabled = wagerLocked;
    document.querySelectorAll(".bet-preset").forEach((button) => { button.disabled = wagerLocked; });
    if (resetSessionBtn) resetSessionBtn.disabled = isSpinning || autoSpinRunning;
}

function clearMessage() {
    if (messageEl) {
        delete messageEl.dataset.outcome;
        delete messageEl.dataset.outcomeLabel;
    }
    window.slotExperience?.renderResultMessage(messageEl, " ");
}

function setMessage(msg) {
    if (messageEl) {
        delete messageEl.dataset.outcome;
        delete messageEl.dataset.outcomeLabel;
    }
    window.slotExperience?.renderResultMessage(messageEl, msg);
    if (!messageEl) return;

    const winMatch = /^WIN\s+(.+?)\s+—\s+(.+)$/.exec(msg);
    if (winMatch) {
        if (!messageEl.classList.contains("has-win-breakdown")) {
            const amount = document.createElement("strong");
            amount.className = "win-result-primary";
            amount.textContent = winMatch[1];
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
            messageEl.classList.add("has-win-breakdown");
            messageEl.replaceChildren(amount, details);
            messageEl.setAttribute("aria-label", msg.trim());
        }
        const amount = messageEl.querySelector(".win-result-primary");
        if (amount) amount.textContent = winMatch[1];
        return;
    }

    const lossMatch = /^No win\s+—\s+(.+)$/i.exec(msg);
    if (lossMatch) {
        messageEl.textContent = lossMatch[1];
        messageEl.setAttribute("aria-label", msg.trim());
        return;
    }

    if (/^Free spin\s+—\s+no win\.?$/i.test(msg)) {
        messageEl.textContent = "No win this spin.";
        messageEl.setAttribute("aria-label", msg.trim());
    }
}

function updateFeatureStatus() {
    if (!featureStatusEl) return;
    window.slotExperience?.renderFeatureStatus(featureStatusEl, freeSpinsRemaining > 0 ? `FREE SPINS ${freeSpinsRemaining}` : "");
}

function getFeatureRate(select, fallback) {
    const value = Number.parseFloat(select?.value);
    return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
}

function getFreeSpinsAward() {
    const value = Number.parseInt(freeSpinsAwardEl?.value, 10);
    return Number.isFinite(value) && value > 0 ? value : 8;
}

function getBonusPrizeMultiplier(index) {
    const select = bonusPrizeSelectEls[index];
    const source = select?.value === "custom" ? bonusPrizeCustomEls[index]?.value : select?.value;
    const value = Number.parseFloat(source);
    return Number.isFinite(value) && value > 0 ? value : [10, 25, 50][index];
}

function getBonusPrizeMultipliers() {
    return [0, 1, 2].map(getBonusPrizeMultiplier);
}

const revealWinningsEl = document.getElementById("revealWinnings");
const { enabled: revealWinningsEnabled, show: showRevealedWinnings } = window.slotExperience.configureRevealWinnings({
    reels: reelsEl, setting: revealWinningsEl, getBalance: () => balance, format: fmtUSD,
});

function shuffledCopy(values) {
    const shuffled = [...values];
    for (let index = shuffled.length - 1; index > 0; index--) {
        const swapIndex = Math.floor(Math.random() * (index + 1));
        [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
    }
    return shuffled;
}

function chooseMatchJackpot() {
    const weightedTiers = JACKPOT_TIERS.map((tier) => ({ tier, weight: getTargetJackpotRate(tier) }));
    const totalWeight = weightedTiers.reduce((sum, item) => sum + item.weight, 0);
    if (totalWeight <= 0) return JACKPOT_TIERS[0] || null;
    let roll = Math.random() * totalWeight;
    for (const item of weightedTiers) {
        roll -= item.weight;
        if (roll <= 0) return item.tier;
    }
    return weightedTiers.at(-1)?.tier || null;
}

function playMatchAndWinBonus(totalBetUSD, automatic = false) {
    const winningTier = chooseMatchJackpot();
    if (automatic) return Promise.resolve(getScaledJackpotAmount(winningTier, totalBetUSD));
    const decoys = shuffledCopy(JACKPOT_TIERS.filter((tier) => tier !== winningTier).flatMap((tier) => [tier, tier]));
    const board = shuffledCopy([winningTier, winningTier, winningTier, ...decoys.slice(0, 6)]);
    const overlay = document.createElement("div");
    overlay.className = "feature-overlay match-win-overlay";
    overlay.innerHTML = `<div class="feature-dialog match-win-dialog" role="dialog" aria-modal="true" aria-labelledby="matchWinTitle"><h2 id="matchWinTitle">Match & Win</h2><p>Reveal the cards. Match three jackpot values to win that jackpot!</p><div class="match-win-grid"></div><p class="match-win-result" aria-live="polite">Pick a card to begin.</p></div>`;
    document.body.appendChild(overlay);
    const grid = overlay.querySelector(".match-win-grid");
    const result = overlay.querySelector(".match-win-result");
    const counts = new Map();
    let finished = false;
    return new Promise((resolve) => {
        board.forEach((tier) => {
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = "?";
            button.setAttribute("aria-label", "Hidden jackpot card");
            const revealCard = () => {
                if (finished || button.disabled) return;
                button.disabled = true;
                button.className = `jackpot-${tier.name.toLowerCase()}`;
                const awardUSD = getScaledJackpotAmount(tier, totalBetUSD);
                button.innerHTML = `<strong>${tier.name}</strong><span>${fmtUSD(awardUSD)}</span>`;
                const count = (counts.get(tier.name) || 0) + 1;
                counts.set(tier.name, count);
                const remaining = grid.querySelectorAll("button:not(:disabled)").length;
                if (count === 3) {
                    finished = true;
                    grid.querySelectorAll("button").forEach((card) => { card.disabled = true; });
                    result.textContent = `${tier.name.toUpperCase()} JACKPOT — ${fmtUSD(awardUSD)}`;
                    setTimeout(() => { overlay.remove(); resolve(awardUSD); }, 1400);
                } else if (remaining === 0) {
                    finished = true;
                    result.textContent = "No three-of-a-kind this time.";
                    setTimeout(() => { overlay.remove(); resolve(0); }, 1400);
                }
            };
            button.addEventListener("pointerdown", (event) => { event.preventDefault(); revealCard(); });
            button.addEventListener("click", (event) => { if (event.detail === 0) revealCard(); });
            grid.appendChild(button);
        });
        grid.querySelector("button")?.focus();
    });
}

function syncBonusPrizeCustomInput(index) {
    const customInput = bonusPrizeCustomEls[index];
    const customLabel = customInput?.closest(".bonus-custom-label");
    if (!customLabel) return;
    customLabel.hidden = bonusPrizeSelectEls[index]?.value !== "custom";
}

function updateFeatureRules() {
    if (!featureOddsRulesEl) return;
    const freeRate = getFeatureRate(freeSpinsOddsEl, 0.03);
    const bonusRate = getFeatureRate(bonusGameOddsEl, 0.01);
    const prizes = getBonusPrizeMultipliers().map((value) => `${value}x`).join(", ");
    featureOddsRulesEl.textContent = `With the current settings, each paid spin independently has a ${(freeRate * 100).toFixed(0)}% win / ${((1 - freeRate) * 100).toFixed(0)}% loss chance to award ${getFreeSpinsAward()} free spins, and a ${(bonusRate * 100).toFixed(0)}% win / ${((1 - bonusRate) * 100).toFixed(0)}% loss chance to open Bonus Plays. Six BONUS symbols anywhere on the reels choose equally among the bonus wheel, Match & Win, and Diamond Collector. The three equally likely wheel prizes are ${prizes} the triggering bet.`;
}

function setupFeatureUI() {
    bonusOverlayEl = document.createElement("div");
    bonusOverlayEl.className = "feature-overlay";
    bonusOverlayEl.hidden = true;
    bonusOverlayEl.addEventListener("keydown", (event) => {
        if (event.code !== "Space") return;
        event.preventDefault();
        event.stopPropagation();
        if (event.target?.matches("button") && !event.target.disabled) event.target.click();
    });
    document.body.appendChild(bonusOverlayEl);
    updateFeatureStatus();
}

async function playWheelBonusGame(totalBetUSD, automatic = false) {
    const pointerCount = await window.slotExperience.pickWheelPointerCount({ automatic });
    const prizes = getBonusPrizeMultipliers();
    if (automatic) {
        const index = Math.floor(Math.random() * prizes.length);
        return roundWinUSD(totalBetUSD * prizes[index] * pointerCount);
    }
    bonusOverlayEl.hidden = false;
    bonusOverlayEl.innerHTML = `<div class="feature-dialog slot-bonus-wheel-dialog" role="dialog" aria-modal="true" aria-labelledby="bonusTitle"><span class="slot-wheel-kicker">Big Money Bonus</span><h2 id="bonusTitle">Spin the Big Money Wheel</h2><div class="slot-bonus-wheel-wrap"><span class="slot-bonus-pointer" aria-hidden="true"></span><div class="slot-bonus-wheel" role="img" aria-label="Prize wheel"><span>${prizes[0]}×</span><span>${prizes[1]}×</span><span>${prizes[2]}×</span></div><b class="slot-wheel-center" aria-hidden="true">$</b></div><p class="wheel-result" aria-live="polite">Ready to spin!</p><button type="button" class="wheel-spin">Spin Wheel</button></div>`;
    const wheel = bonusOverlayEl.querySelector(".slot-bonus-wheel");
    const button = bonusOverlayEl.querySelector(".wheel-spin");
    const result = bonusOverlayEl.querySelector(".wheel-result");
    window.slotExperience.showWheelPointers(bonusOverlayEl.querySelector(".slot-bonus-wheel-wrap"), pointerCount, "slot-bonus-pointer");
    button.focus();
    return new Promise((resolve) => {
        button.onclick = async () => {
            if (button.disabled) return;
            button.disabled = true;
            const index = Math.floor(Math.random() * prizes.length);
            result.textContent = "Spinning…";
            playGameSound("bonusWheel", { volume: 0.45 });
            try {
                await window.slotExperience.spinWheel(wheel, 2160 + 360 - (index * 120 + 60));
                const winUSD = roundWinUSD(totalBetUSD * prizes[index] * pointerCount);
                result.textContent = `${pointerCount} pointer${pointerCount === 1 ? "" : "s"} × ${prizes[index]}× — ${fmtUSD(winUSD)}`;
                setTimeout(() => { bonusOverlayEl.hidden = true; resolve(winUSD); }, 1400);
            } catch (error) {
                console.error("Bonus wheel failed", error);
                bonusOverlayEl.hidden = true;
                resolve(0);
            } finally {
                stopGameSound("bonusWheel");
            }
        };
    });
}

function playBonusGame(totalBetUSD, choice = "random", automatic = revealWinningsEnabled()) {
    const bonuses = ["wheel", "match", "diamonds"];
    if (!bonuses.includes(choice)) {
        choice = bonuses[Math.floor(Math.random() * bonuses.length)];
    }
    stopGameSound("bonus");
    playGameSound("bonus", { volume: 0.55 });
    if (choice === "diamonds") return window.slotExperience.playDiamondCollector(totalBetUSD, { automatic });
    if (choice === "wheel") return playWheelBonusGame(totalBetUSD, automatic);
    return playMatchAndWinBonus(totalBetUSD, automatic);
}

async function buyInstantBonus(option = {}) {
    const wager = roundUSD(Number(option.wager) || getActiveTotalBetUSD());
    const cost = roundUSD(Number(option.cost) || wager * 100);
    if (isSpinning || autoSpinRunning || freeSpinsRemaining > 0) return;
    if (balance < cost) { setMessage(`Buy Bonus costs ${fmtUSD(cost)} (100× the current bet).`); return; }
    isSpinning = true; balance = clampBalanceUSD(balance - cost); window.slotExperience?.recordPlay(cost);
    addSessionLosses(cost); addNetSessionLosses(cost); subtractNetSessionWinnings(cost); adjustActualSessionNet(-cost); updateTotals();
    try {
        const award = Math.max(roundWinUSD(cost * 0.25), roundWinUSD(Number(await playBonusGame(wager, option.bonus)) || 0));
        if (award > 0) { balance = clampBalanceUSD(balance + award); addSessionWinnings(award); addNetSessionWinnings(award); subtractNetSessionLosses(award); adjustActualSessionNet(award); }
        window.slotExperience?.recordSpin({wagerUSD:cost,payoutUSD:award,balanceUSD:balance,kind:"Bonus purchase"});
        setMessage(`BONUS COMPLETE — Cost ${fmtUSD(cost)} • Award ${fmtUSD(award)}`);
        updateTotals();
        if (revealWinningsEnabled()) showRevealedWinnings({ wagerUSD: cost, payoutUSD: award, free: false });
        else await window.slotExperience?.showFeatureWin({ title: "Bonus Complete!", entries: [{ label: "Purchased bonus", amountUSD: award }] });
    } finally { isSpinning = false; updateTotals(); }
}

function addBonusChipWin(grid) {
    const bonusGrid = grid.map((row) => [...row]);
    // Preserve LINK, held Wild, and free-spin symbols already on the reels.
    const positions = shuffledCopy(Array.from({ length: ROWS * COLS }, (_, index) =>
        [Math.floor(index / COLS), index % COLS]
    ).filter(([row, col]) => typeof grid[row][col] !== "object" && grid[row][col] !== "scatter"));
    const winningPositions = new Set();
    for (const [row, col] of positions.slice(0, 6)) {
        bonusGrid[row][col] = BONUS_SYMBOL;
        winningPositions.add(`${row},${col}`);
    }
    return { grid: bonusGrid, count: winningPositions.size, winningPositions };
}

function getCreditStatusMessage(totalBetOverrideUSD = totalBetDisplayOverrideUSD) {
    if (freeSpinsRemaining > 0) return "";
    const totalBetUSD = getActiveTotalBetUSD(totalBetOverrideUSD);
    if (balance <= 0) return "Out of credits. Add credits to continue.";
    if (balance < totalBetUSD) return "Insufficient credits for this bet. Lower bet/lines or add credits.";
    return "";
}

function isCreditStatusMessage(msg) {
    const text = (msg || "").trim();
    return (
        text === "Out of credits. Add credits to continue." ||
        text === "Insufficient credits for this bet. Lower bet/lines or add credits."
    );
}

function updateRealtimeCreditMessage() {
    if (isSpinning) return;
    const status = getCreditStatusMessage();
    if (status) {
        setMessage(status);
        return;
    }
    if (isCreditStatusMessage(messageEl?.textContent)) {
        clearMessage();
    }
}

function createCell(content = "", isWinning = false) {
    const cell = document.createElement("div");
    cell.className = "cell";
    if (isWinning) cell.classList.add("win");
    if (content === BONUS_SYMBOL) {
        cell.innerHTML = '<span class="money-chip bonus-chip"><strong>BONUS</strong><span>6 TO PLAY</span></span>';
        cell.setAttribute("aria-label", "Bonus symbol — six trigger a bonus");
        return cell;
    }
    if (content) {
        const chip = document.createElement("span");
        chip.className = "money-chip";
        if (typeof content === "object") {
            chip.classList.add("jackpot-chip", `jackpot-${content.jackpot.toLowerCase()}`);
            const name = document.createElement("strong");
            name.textContent = content.jackpot;
            const value = document.createElement("span");
            value.textContent = content.value;
            chip.append(name, value);
        } else {
            chip.textContent = content;
        }
        chip.setAttribute("aria-hidden", "true");
        cell.appendChild(chip);
        const spokenContent = typeof content === "object"
            ? `${content.jackpot} jackpot, won ${content.value}`
            : `Won ${content}`;
        cell.setAttribute("aria-label", isWinning ? spokenContent : "Dollar chip");
    } else {
        cell.setAttribute("aria-label", "Blank reel");
    }
    return cell;
}

function renderGrid(grid, winningPositions = new Set(), { reveal = false } = {}) {
    reelsEl.innerHTML = "";
    for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
            const key = `${row},${col}`;
            const isWin = winningPositions.has(key);
            const cell = createCell(grid[row][col], isWin);
            if (reveal && grid[row][col]) {
                cell.classList.add("is-revealing");
                cell.style.setProperty("--reveal-delay", `${col * 42 + row * 12}ms`);
            }
            reelsEl.appendChild(cell);
        }
    }
}

function renderBlankGrid() {
    renderGrid(createGrid(() => ""));
}

function renderWinningPayouts(lineWins, jackpotWins = [], bonusResult = null) {
    const payoutsByPosition = new Map();

    for (const win of lineWins) {
        const payoutColumn = win.count - 1;
        const payoutRow = PAYLINES[win.lineIndex - 1][payoutColumn];
        const key = `${payoutRow},${payoutColumn}`;
        const prior = payoutsByPosition.get(key) || 0;
        payoutsByPosition.set(key, roundUSD(prior + win.winUSD));
    }

    const payoutGrid = createGrid(() => "");
    for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
            const payout = payoutsByPosition.get(`${row},${col}`);
            payoutGrid[row][col] = payout ? fmtUSD(payout) : "";
        }
    }


    const preferredPositions = [[2, 2], [2, 1], [2, 3], [1, 2], [3, 2], [0, 2], [4, 2], [1, 1], [1, 3]];
    for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) preferredPositions.push([row, col]);
    }
    for (const jackpotWin of jackpotWins) {
        const [row, col] = preferredPositions.find(([r, c]) => !payoutGrid[r][c]);
        payoutGrid[row][col] = { jackpot: jackpotWin.name, value: fmtUSD(jackpotWin.amountUSD) };
        payoutsByPosition.set(`${row},${col}`, jackpotWin.amountUSD);
    }

    if (bonusResult) {
        const openPositions = shuffledCopy(preferredPositions.filter(([r, c], index, all) =>
            !payoutGrid[r][c] && all.findIndex(([row, col]) => row === r && col === c) === index));
        for (const [row, col] of openPositions.slice(0, 6)) {
            payoutGrid[row][col] = BONUS_SYMBOL;
            payoutsByPosition.set(`${row},${col}`, 0);
        }
    }
    renderGrid(payoutGrid, new Set(payoutsByPosition.keys()), { reveal: true });
}

function resolveJackpotWins() {
    const scheduled = window.slotExperience?.resolveScheduledJackpots(JACKPOT_TIERS, getActiveTotalBetUSD());
    if (scheduled !== null && scheduled !== undefined) return scheduled;
    const jackpotTiers = JACKPOT_TIERS.map((tier) => ({
        tier,
        rate: getTargetJackpotRate(tier)
    }));
    const jackpotRate = Math.max(...jackpotTiers.map(({ rate }) => rate));
    if (Math.random() >= jackpotRate) return [];
    return jackpotTiers
        .filter(({ rate }) => Math.random() < rate / jackpotRate)
        .map(({ tier }) => ({ ...tier, amountUSD: getScaledJackpotAmount(tier) }));
}

function updateJackpotDisplay() {
    for (const tier of JACKPOT_TIERS) {
        const valueEl = document.getElementById(tier.elementId);
        if (!valueEl) continue;
        valueEl.textContent = fmtUSD(getScaledJackpotAmount(tier));
    }
}

function animateSpinOutcome(totalWinUSD, totalBetUSD, jackpotWins, { freeSpinsTriggered = false, isFreeSpin = false, bonusCompleted = false } = {}) {
    if (!messageEl) return;
    const winningTiers = new Set(jackpotWins.map((jackpot) => jackpot.name));
    for (const tier of JACKPOT_TIERS) {
        const pill = document.getElementById(tier.elementId)?.closest(".jackpot-pill");
        if (!pill) continue;
        pill.classList.remove("is-jackpot-hit");
        if (winningTiers.has(tier.name)) {
            window.requestAnimationFrame(() => pill.classList.add("is-jackpot-hit"));
        }
    }

    if (totalWinUSD <= 0) {
        const featureLabel = freeSpinsTriggered
            ? "FEATURE AWARDED"
            : bonusCompleted
                ? "BONUS COMPLETE"
                : isFreeSpin
                    ? "FREE SPIN"
                    : "";
        messageEl.dataset.outcome = featureLabel ? "feature" : "loss";
        messageEl.dataset.outcomeLabel = featureLabel || "NO WIN";
        window.bigMoneyMotion?.celebrate(reelsEl, "loss");
        return;
    }

    const multiplier = totalBetUSD > 0 ? totalWinUSD / totalBetUSD : 0;
    const level = jackpotWins.length > 0
        ? "jackpot"
        : multiplier >= 10
            ? "big"
            : multiplier >= 3
                ? "medium"
                : "small";
    messageEl.dataset.outcome = level;
    messageEl.dataset.outcomeLabel = level === "jackpot"
        ? "JACKPOT!"
        : level === "big"
            ? "BIG WIN"
            : level === "medium"
            ? "NICE WIN"
            : "WIN";
    window.bigMoneyMotion?.celebrate(reelsEl, level);
}

function spinOnce() {
    return createGrid(() => choiceWeighted(WEIGHTS));
}

function getLineMatchResult(path, grid) {
    const lineSymbols = path.map((row, col) => grid[row][col]);
    const baseSymbol = lineSymbols[0];

    let count = 0;
    for (const symbol of lineSymbols) {
        if (symbol === baseSymbol) {
            count += 1;
            continue;
        }
        break;
    }

    return { count, symbol: baseSymbol };
}

function resolveSpinGrid(forceWin) {
    for (let attempt = 0; attempt < MAX_OUTCOME_ATTEMPTS; attempt++) {
        const grid = spinOnce();
        const { totalWinUSD } = evaluateGrid(grid);
        const isWin = totalWinUSD > 0;
        if (isWin === forceWin) return grid;
    }

    return spinOnce();
}


function evaluateGrid(grid, wagerConfig = getWagerConfig()) {
    const { linesActive, betPerLine, denom } = wagerConfig;

    let totalWinUSD = 0;
    const lineWins = [];
    const winningPositions = new Set();

    for (let li = 0; li < linesActive; li++) {
        const path = PAYLINES[li];
        const { count, symbol } = getLineMatchResult(path, grid);

        if (count >= 3 && PAYTABLE[symbol]?.[count]) {
            const multiplier = PAYTABLE[symbol][count];
            const winUSD = roundWinUSD(multiplier * betPerLine * denom);
            totalWinUSD = roundUSD(totalWinUSD + winUSD);

            lineWins.push({ lineIndex: li + 1, count, symbol, winUSD });

            for (let c = 0; c < count; c++) {
                const r = path[c];
                winningPositions.add(`${r},${c}`);
            }
        }
    }

    return { totalWinUSD, lineWins, winningPositions };
}

function renderSpinningFrame() {
    renderGrid(createGrid(() => Math.random() < 0.38 ? "$" : ""));
}



function renderSingleLinesPreview(targetEl) {
    if (!targetEl) return;
    const active = parseInt(linesEl.value, 10);
    targetEl.innerHTML = "";

    for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
            const dot = document.createElement("div");
            dot.className = "dot2";
            for (let li = 0; li < active; li++) {
                const path = PAYLINES[li];
                if (path[col] === row) {
                    dot.classList.add("path");
                    break;
                }
            }
            targetEl.appendChild(dot);
        }
    }
}

function renderLinesPreview() {
    renderSingleLinesPreview(linesPreviewOverlayEl);
}

function getPerLineOddsAndReturn() {
    const totalWeight = Object.values(WEIGHTS).reduce((sum, w) => sum + w, 0);
    let lineWinProb = 0;
    let lineExpectedReturn = 0;
    const wager = getWagerConfig();
    const lineWagerUSD = wager.totalBetUSD / Math.max(1, wager.linesActive);
    const roundedMultiplier = (multiplier) => lineWagerUSD > 0 ? roundWinUSD(multiplier * lineWagerUSD) / lineWagerUSD : 0;

    for (const symbol of SYMBOLS) {
        const p = (WEIGHTS[symbol] || 0) / totalWeight;
        const p3 = p ** 3;
        const p4 = p ** 4;
        const p5 = p ** 5;

        lineWinProb += p3;
        lineExpectedReturn +=
            roundedMultiplier(PAYTABLE[symbol]?.[3] || 0) * p3 * (1 - p) +
            roundedMultiplier(PAYTABLE[symbol]?.[4] || 0) * p4 * (1 - p) +
            roundedMultiplier(PAYTABLE[symbol]?.[5] || 0) * p5;
    }

    return {
        lineWinProb,
        lineLossProb: Math.max(0, 1 - lineWinProb),
        returnToPlayer: lineExpectedReturn,
        casinoAdvantage: Math.max(0, 1 - lineExpectedReturn),
    };
}

function updateGameOddsDisplay() {
    if (!casinoAdvantageTextEl || !winLossOddsTextEl) return;

    const { lineWinProb, lineLossProb, returnToPlayer, casinoAdvantage } = getPerLineOddsAndReturn();
    const linesActive = Math.min(10, Math.max(1, parseInt(linesEl.value, 10) || 1));
    const targetSpinWinRate = getTargetSpinWinRate();
    const jackpotOddsText = JACKPOT_TIERS
        .map((tier) => `${tier.name} ${fmtPercent(getTargetJackpotRate(tier))}`)
        .join(", ");

    casinoAdvantageTextEl.textContent =
        `Configured spin resolution: win ${fmtPercent(targetSpinWinRate)}, loss ${fmtPercent(1 - targetSpinWinRate)}. ` +
        (window.slotExperience?.isJackpotScheduleEnabled()
            ? "Reel jackpots use guaranteed paid-wager thresholds instead of random odds. See Jackpot Wager Thresholds in Settings; bonus jackpot prizes keep their own rules."
            : `Independent jackpot chances: ${jackpotOddsText}. Multiple jackpots and a regular win can occur together.`);

    winLossOddsTextEl.textContent =
        `Current ${linesActive}-line paytable model: per-line win ${fmtPercent(lineWinProb)} (${fmtOneIn(lineWinProb)}), ` +
        `per-line loss ${fmtPercent(lineLossProb)}, whole-dollar payout model RTP ${fmtPercent(returnToPlayer)} / house edge ${fmtPercent(casinoAdvantage)}.`;
}



function applyOverlayPage(index) {
    const max = Math.max(overlayPageEls.length - 1, 0);
    overlayPageIndex = Math.min(Math.max(index, 0), max);

    overlayPageEls.forEach((el, i) => {
        el.hidden = i !== overlayPageIndex;
    });

    if (overlayPageLabelEl) {
        overlayPageLabelEl.textContent = `Page ${overlayPageIndex + 1} of ${Math.max(overlayPageEls.length, 1)}`;
    }
}

function stepOverlayPage(delta) {
    const total = overlayPageEls.length;
    if (total <= 0) return;
    const wrappedIndex = ((overlayPageIndex + delta) % total + total) % total;
    applyOverlayPage(wrappedIndex);
}

function togglePreviewOverlay(force) {
    if (!previewOverlayEl) return;
    const wantOpen = (typeof force === "boolean") ? force : previewOverlayEl.hidden;
    if (previewOverlayEl.hidden !== !wantOpen) {
        playGameSound(wantOpen ? "open" : "close", { volume: 0.35 });
    }
    previewOverlayEl.hidden = !wantOpen;
    payInfoBtn?.setAttribute("aria-expanded", String(wantOpen));
    syncOverlayOpenState();
}

function syncOverlayOpenState() {
    const anyOpen =
        (previewOverlayEl && !previewOverlayEl.hidden) ||
        (lastChanceOverlayEl && !lastChanceOverlayEl.hidden) ||
        (settingsOverlayEl && !settingsOverlayEl.hidden);
    document.body.classList.toggle("overlay-open", Boolean(anyOpen));
    document.documentElement.classList.toggle("overlay-open", Boolean(anyOpen));
}

function closeLastChanceOverlay({ restoreFocus = false } = {}) {
    const wasOpen = Boolean(lastChanceOverlayEl && !lastChanceOverlayEl.hidden);
    pendingLastChanceSpinUSD = 0;
    if (lastChanceOverlayEl) lastChanceOverlayEl.hidden = true;
    if (wasOpen) playGameSound("close", { volume: 0.35 });
    syncOverlayOpenState();
    if (restoreFocus) spinBtn?.focus();
}

function updateLastChanceOverlayContent() {
    if (!lastChanceSummaryEl || !lastChanceQuestionEl) return;
    const totalBetUSD = getActiveTotalBetUSD();
    const remainderUSD = clampBalanceUSD(balance);
    const requiredCreditUSD = roundUSD(Math.max(totalBetUSD - remainderUSD, 0));
    lastChanceSummaryEl.textContent =
        `You have ${fmtUSD(remainderUSD)} left, and your current bet needs ${fmtUSD(totalBetUSD)}.`;
    lastChanceQuestionEl.textContent =
        `Add ${fmtUSD(requiredCreditUSD)} so you can make one last spin at your current wager across ${parseInt(linesEl.value, 10)} lines?`;
    if (lastChanceConfirmBtn) {
        lastChanceConfirmBtn.textContent = `Add ${fmtUSD(requiredCreditUSD)} and Spin`;
    }
}

function openLastChanceOverlay() {
    if (lowerBetIfNeeded()) return false;
    if (!shouldOfferLastChanceSpin() || !lastChanceOverlayEl || autoSpinRunning || isSpinning) return false;
    const totalBetUSD = getActiveTotalBetUSD();
    const requiredCreditUSD = roundUSD(Math.max(totalBetUSD - balance, 0));
    if (window.slotExperience?.offerLuckyWheel({
        needed: requiredCreditUSD,
        wager: totalBetUSD,
        denomination: getDenominationValue(),
        onAward: async (awardUSD) => {
            balance = clampBalanceUSD(balance + awardUSD);
            updateCreditsInsertedDisplay();
            updateTotals();
        },
    })) return true;
    pendingLastChanceSpinUSD = getActiveTotalBetUSD();
    updateLastChanceOverlayContent();
    lastChanceOverlayEl.hidden = false;
    playGameSound("open", { volume: 0.35 });
    syncOverlayOpenState();
    lastChanceConfirmBtn?.focus();
    return true;
}

async function tryLastChanceSpin() {
    if (!pendingLastChanceSpinUSD) {
        closeLastChanceOverlay();
        updateRealtimeCreditMessage();
        return;
    }
    const totalBetUSD = roundUSD(pendingLastChanceSpinUSD);
    const requiredCreditUSD = roundUSD(Math.max(totalBetUSD - balance, 0));
    if (requiredCreditUSD > 0) {
        balance = clampBalanceUSD(balance + requiredCreditUSD);
        creditsInsertedUSD = roundUSD(creditsInsertedUSD + requiredCreditUSD);
        window.slotExperience?.recordDeposit(requiredCreditUSD);
        updateCreditsInsertedDisplay();
    }
    closeLastChanceOverlay();
    await doSpin({ totalBetOverrideUSD: totalBetUSD, offerLastChance: false });
}

async function handleSpinAction() {
    let totalBetOverrideUSD = Number.isFinite(totalBetDisplayOverrideUSD)
        ? roundUSD(totalBetDisplayOverrideUSD)
        : null;

    if (autoSpinRunning) {
        cancelAutoSpin();
        return;
    }

    if (isSpinning) {
        stopReelAnimation?.();
        return;
    }

    if (lowerBetIfNeeded(totalBetOverrideUSD)) totalBetOverrideUSD = null;

    if (shouldOfferLastChanceSpin(totalBetOverrideUSD)) {
        openLastChanceOverlay();
        return;
    }

    await doSpin({ offerLastChance: true, totalBetOverrideUSD });
}

function syncLastChanceOverlayState() {
    if (shouldOfferLastChanceSpin()) {
        if (lastChanceOverlayEl && !lastChanceOverlayEl.hidden) {
            pendingLastChanceSpinUSD = getTotalBet();
            updateLastChanceOverlayContent();
        }
        return;
    }
    if (lastChanceOverlayEl && !lastChanceOverlayEl.hidden) {
        closeLastChanceOverlay();
    }
}

function bindRapidPress(button, action, options = {}) {
    if (!button || typeof action !== "function") return;

    const { immediate = false, repeatDelayMs = 220, repeatIntervalMs = 85 } = options;
    let holdTimer = 0;
    let repeatTimer = 0;
    let didRepeat = false;
    let handledOnPointerDown = false;

    const clearRepeat = () => {
        if (holdTimer) {
            clearTimeout(holdTimer);
            holdTimer = 0;
        }
        if (repeatTimer) {
            clearInterval(repeatTimer);
            repeatTimer = 0;
        }
    };

    button.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        didRepeat = false;
        handledOnPointerDown = false;
        clearRepeat();
        if (immediate) {
            action();
            handledOnPointerDown = true;
        }
        holdTimer = setTimeout(() => {
            didRepeat = true;
            action();
            repeatTimer = setInterval(action, repeatIntervalMs);
        }, repeatDelayMs);
    });

    ["pointerup", "pointercancel", "pointerleave"].forEach((evt) => {
        button.addEventListener(evt, clearRepeat);
    });

    button.addEventListener("click", () => {
        if (didRepeat) {
            didRepeat = false;
            return;
        }
        if (handledOnPointerDown) {
            handledOnPointerDown = false;
            return;
        }
        action();
    });
}

function handleEsc(e) {
    if (e.key !== "Escape") return;

    if (settingsOverlayEl && !settingsOverlayEl.hidden) {
        closeSettingsOverlay();
        settingsButtonEl?.focus();
        return;
    }

    if (lastChanceOverlayEl && !lastChanceOverlayEl.hidden) {
        closeLastChanceOverlay({ restoreFocus: true });
        return;
    }

    if (previewOverlayEl && !previewOverlayEl.hidden) {
        togglePreviewOverlay(false);
        payInfoBtn?.focus();
    }
}

function getSettingsDefinitions() {
    return [
        { key: "playMode", title: "Credits or Money", element: document.getElementById("playModeSelect")?.closest(".select") },
        { key: "withdrawalDemo", title: "Withdrawal Demonstration", element: document.getElementById("withdrawalDemoToggle")?.closest(".checkbox-setting") },
        { key: "buyBonusButton", title: "Buy Bonus Button", element: document.getElementById("buyBonusToggle")?.closest(".checkbox-setting") },
        { key: "autoLowerBet", title: "Automatically Lower Bet", element: document.getElementById("autoLowerBetToggle")?.closest(".checkbox-setting") },
        { key: "luckyWheel", title: "Lucky Wheel", element: document.getElementById("luckyWheelToggle")?.closest(".checkbox-setting") },
        { key: "pointerOdds", title: "Wheel Pointer Match Chances", element: document.querySelector(".slot-pointer-odds-setting") },
        { key: "resultBars", title: "Result Bar Layout", element: document.getElementById("collapseEmptyResultsToggle")?.closest(".checkbox-setting") },
        { key: "luckyWheelOdds", title: "Lucky Wheel Wedge Sizes", element: document.querySelector(".slot-wheel-odds-setting") },
        { key: "luckyWheelPrizes", title: "Lucky Wheel Winning Wedges", element: document.querySelector(".slot-wheel-prizes-setting") },
        { key: "adjustMoney", title: "Adjust Money", element: creditStepEl?.closest(".credit-controls") },
        { key: "lines", title: "Lines", element: linesEl?.closest(".select") },
        { key: "maxBetCredits", title: "Max Bet Credits", element: maxBetUsesAvailableCreditsEl?.closest(".checkbox-setting") },
        { key: "autoSpinCount", title: "Auto-Spin Count", element: document.getElementById("autoSpinSettings") },
        { key: "soundEffects", title: "Sound Effects", element: soundEffectsEl?.closest(".checkbox-setting") },
        { key: "revealWinnings", title: "Reveal Winnings", element: revealWinningsEl.closest(".checkbox-setting") },
        { key: "winDelay", title: "Winning Highlight Delay", element: skipWinAnimationDelayEl?.closest(".checkbox-setting") },
        { key: "sessionStats", title: "Session Stats Display", element: sessionStatDisplayEl?.closest(".select") },
        { key: "elapsedTime", title: "Time Elapsed", element: autoSpinElapsedEl },
        { key: "creditsInserted", title: "Money Added / Credits Inserted", element: creditsInsertedEl?.closest(".stat") },
        { key: "winOdds", title: "Regular Win Odds", element: winOddsEl?.closest(".select") },
        { key: "jackpotSchedule", title: "Jackpot Wager Thresholds", element: document.querySelector(".jackpot-schedule-setting") },
        { key: "jackpotAmounts", title: "Jackpot Amounts", element: document.querySelector(".jackpot-amounts-setting") },
        { key: "jackpotScaling", title: "Jackpot Bet Scaling", element: document.querySelector(".jackpot-scaling-setting") },
        ...JACKPOT_TIERS.map((tier) => ({
            key: `${tier.name.toLowerCase()}JackpotOdds`,
            title: `${tier.name} Jackpot Odds`,
            element: document.getElementById(tier.oddsElementId)?.closest(".select"),
        })),
        { key: "freeSpinsOdds", title: "Free Spins Odds", element: freeSpinsOddsEl?.closest(".select") },
        { key: "freeSpinsAward", title: "Free Spins Award", element: freeSpinsAwardEl?.closest(".select") },
        { key: "bonusGameOdds", title: "Bonus Plays Odds", element: bonusGameOddsEl?.closest(".select") },
        ...bonusPrizeSelectEls.map((select, index) => ({ key: `bonusPrize${index + 1}`, title: `Bonus Plays Prize ${index + 1}`, element: select?.closest(".select") })),
    ].filter((setting) => setting.element);
}

function saveSettingsPins() {
    try {
        localStorage.setItem(ACTIVE_SETTINGS_PIN_STORAGE_KEY, JSON.stringify(settingsPins));
    } catch {

    }
}

function placeSettingsOnHome() {
    for (const setting of settingsItems) {
        setting.element.dataset.homePinned = String(Boolean(settingsPins[setting.key]));
        setting.element.dataset.homeSettingKey = setting.key;
        if (settingsPins[setting.key]) {
            setting.marker.parentNode.insertBefore(setting.element, setting.marker.nextSibling);
        } else {
            settingsOverlayEl.querySelector(".settings-stash").appendChild(setting.element);
        }
    }
}

function showSettingsPage(index) {
    if (!settingsItems.length) return;
    const stash = settingsOverlayEl.querySelector(".settings-stash");
    const stage = settingsOverlayEl.querySelector(".settings-stage");
    const current = stage.firstElementChild;
    if (current) stash.appendChild(current);
    settingsPageIndex = (index + settingsItems.length) % settingsItems.length;
    const setting = settingsItems[settingsPageIndex];
    stage.appendChild(setting.element);
    settingsOverlayEl.querySelector(".settings-page-title").textContent = setting.title;
    settingsOverlayEl.querySelector(".settings-page-count").textContent =
        `Page ${settingsPageIndex + 1} of ${settingsItems.length}`;
    settingsOverlayEl.querySelector(".settings-page-jump").value = String(settingsPageIndex);
    settingsOverlayEl.querySelector(".settings-pin-toggle").checked = Boolean(settingsPins[setting.key]);
}

function openSettingsOverlay() {
    if (!settingsOverlayEl) return;
    const wasOpen = !settingsOverlayEl.hidden;
    settingsOverlayEl.hidden = false;
    if (!wasOpen) playGameSound("open", { volume: 0.35 });
    settingsButtonEl?.setAttribute("aria-expanded", "true");
    showSettingsPage(0);
    syncOverlayOpenState();
}

function closeSettingsOverlay() {
    if (!settingsOverlayEl) return;
    const wasOpen = !settingsOverlayEl.hidden;
    const stageSetting = settingsOverlayEl.querySelector(".settings-stage").firstElementChild;
    if (stageSetting) settingsOverlayEl.querySelector(".settings-stash").appendChild(stageSetting);
    placeSettingsOnHome();
    settingsOverlayEl.hidden = true;
    if (wasOpen) playGameSound("close", { volume: 0.35 });
    settingsButtonEl?.setAttribute("aria-expanded", "false");
    syncOverlayOpenState();
}

function setupSettingsOverlay() {
    try {
        const savedPins = localStorage.getItem(ACTIVE_SETTINGS_PIN_STORAGE_KEY);
        const legacyPins = IS_CABINET_SCREEN ? null : localStorage.getItem(LEGACY_SETTINGS_PIN_STORAGE_KEY);
        settingsPins = JSON.parse(savedPins || legacyPins || "{}");
        if (!savedPins) Object.keys(settingsPins).filter((key) => /Odds$/i.test(key)).forEach((key) => delete settingsPins[key]);
    } catch {
        settingsPins = {};
    }
    const defaultHomePin = !IS_CABINET_SCREEN;
    const homeDefaultMigrationKey = `${ACTIVE_SETTINGS_PIN_STORAGE_KEY}.screenDefaults.v1.${location.pathname}`;
    if (!localStorage.getItem(homeDefaultMigrationKey)) {
        settingsPins.denomination = defaultHomePin;
        settingsPins.adjustMoney = defaultHomePin;
        settingsPins.creditsInserted = defaultHomePin;
        localStorage.setItem(homeDefaultMigrationKey, "1");
    }
    const wedgeSizesMigrationKey = `${SETTINGS_PIN_STORAGE_KEY}.wedgeSizesDefaultOff.${location.pathname}`;
    if (!localStorage.getItem(wedgeSizesMigrationKey)) {
        settingsPins.luckyWheelOdds = false;
        localStorage.setItem(wedgeSizesMigrationKey, "1");
    }
    saveSettingsPins();

    settingsOverlayEl = document.createElement("div");
    settingsOverlayEl.className = "overlay settings-overlay";
    settingsOverlayEl.hidden = true;
    settingsOverlayEl.innerHTML = `
        <div class="overlay-panel settings-panel" role="dialog" aria-modal="true" aria-labelledby="settingsOverlayTitle">
            <div class="overlay-head">
                <h3 id="settingsOverlayTitle">Game Settings</h3>
                <button type="button" class="overlay-close settings-close">Close</button>
            </div>
            <div class="settings-toolbar">
                <button type="button" class="settings-prev" aria-label="Previous setting">← Previous</button>
                <label class="settings-page-jump-wrap"><span class="settings-page-count"></span><select class="settings-page-jump" aria-label="Jump to setting page"></select></label>
                <button type="button" class="settings-next" aria-label="Next setting">Next →</button>
            </div>
            <h4 class="settings-page-title"></h4>
            <div class="settings-stage"></div>
            <label class="settings-pin-row">
                <input type="checkbox" class="settings-pin-toggle" />
                <span>Show This Setting on the Home Screen</span>
            </label>
            <div class="settings-stash" hidden></div>
        </div>`;
    document.body.appendChild(settingsOverlayEl);

    settingsItems = getSettingsDefinitions().map((setting) => {
        const marker = document.createComment(`settings-home-${setting.key}`);
        setting.element.parentNode.insertBefore(marker, setting.element);
        return { ...setting, marker };
    });
    settingsOverlayEl.querySelector(".settings-page-jump").innerHTML = settingsItems
        .map((setting, index) => `<option value="${index}">${setting.title}</option>`).join("");

    settingsOverlayEl.querySelector(".settings-close").addEventListener("click", closeSettingsOverlay);
    const bindSettingsPager = (selector, direction) => {
        const button = settingsOverlayEl.querySelector(selector);
        let repeatDelay = 0;
        let repeatTimer = 0;
        const stopRepeating = () => {
            window.clearTimeout(repeatDelay);
            window.clearInterval(repeatTimer);
        };
        button.addEventListener("pointerdown", (event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            button.focus({ preventScroll: true });
            showSettingsPage(settingsPageIndex + direction);
            repeatDelay = window.setTimeout(() => {
                repeatTimer = window.setInterval(() => showSettingsPage(settingsPageIndex + direction), 110);
            }, 350);
        });
        ["pointerup", "pointercancel", "lostpointercapture", "pointerleave"].forEach((eventName) => {
            button.addEventListener(eventName, stopRepeating);
        });
        button.addEventListener("click", (event) => {
            event.preventDefault();
            if (event.detail === 0) showSettingsPage(settingsPageIndex + direction);
        });
    };
    bindSettingsPager(".settings-prev", -1);
    bindSettingsPager(".settings-next", 1);
    settingsOverlayEl.querySelector(".settings-page-jump").addEventListener("change", (event) => showSettingsPage(Number(event.target.value)));
    settingsOverlayEl.querySelector(".settings-pin-toggle").addEventListener("change", (event) => {
        settingsPins[settingsItems[settingsPageIndex].key] = event.target.checked;
        saveSettingsPins();
    });
    settingsButtonEl?.addEventListener("click", openSettingsOverlay);
    placeSettingsOnHome();
}







const BOX_SELECTOR = ".credits-box, .available-box, .stat-box, .box, .tile, .panel, .balance-box, .stat";


function findAvailableCreditsBox() {
    if (!balanceEl) return null;
    let node = balanceEl;
    while (node && node !== document.body) {
        if (node.matches?.(BOX_SELECTOR)) {
            const lbl = node.querySelector(".label, [data-label], label") || node.firstElementChild;
            const txt = (lbl?.textContent || "").trim().toLowerCase();
            if (txt.includes("available")) return node;
        }
        node = node.parentElement;
    }
    return balanceEl.closest(BOX_SELECTOR) || balanceEl.parentElement || null;
}


function matchValueTypography(srcValueEl, destValueEl) {
    if (!srcValueEl || !destValueEl) return;
    const cs = getComputedStyle(srcValueEl);
    destValueEl.style.fontFamily = cs.fontFamily;
    destValueEl.style.fontWeight = cs.fontWeight;
    destValueEl.style.fontStyle = cs.fontStyle;
    destValueEl.style.letterSpacing = cs.letterSpacing;
    destValueEl.style.fontSize = cs.fontSize;
    destValueEl.style.lineHeight = cs.lineHeight;
    destValueEl.style.color = cs.color;
    destValueEl.style.textTransform = cs.textTransform;
    destValueEl.style.textShadow = cs.textShadow;
}

function createSessionStatBox({ availBox, boxId, valueId, labelText }) {
    const statBox = document.createElement("div");
    statBox.className = availBox.className || "stat";
    statBox.id = boxId;

    const label = document.createElement("span");
    label.className = "muted";
    label.textContent = `${labelText}:`;

    const value = document.createElement("b");
    value.id = valueId;
    value.textContent = fmtUSD(0);
    value.setAttribute("aria-label", labelText);

    matchValueTypography(balanceEl, value);

    statBox.append(label, document.createTextNode(" "), value);
    return statBox;
}


function ensureSessionStatsUI() {

    SESSION_STAT_CLEANUP_SELECTORS.forEach((selector) => {
        document.querySelectorAll(selector).forEach((n) => n.remove());
    });

    const availBox = findAvailableCreditsBox();
    if (!availBox) return;

    const winningsBox = createSessionStatBox({
        availBox,
        boxId: "sessionWinningsBox",
        valueId: "sessionWinnings",
        labelText: "Session Winnings",
    });
    availBox.insertAdjacentElement("afterend", winningsBox);

    const lossesBox = createSessionStatBox({
        availBox,
        boxId: "sessionLossesBox",
        valueId: "sessionLosses",
        labelText: "Session Losses",
    });
    winningsBox.insertAdjacentElement("afterend", lossesBox);

    const netWinningsBox = createSessionStatBox({
        availBox,
        boxId: "netSessionWinningsBox",
        valueId: "netSessionWinnings",
        labelText: "Net Session Winnings",
    });
    lossesBox.insertAdjacentElement("afterend", netWinningsBox);

    const netLossesBox = createSessionStatBox({
        availBox,
        boxId: "netSessionLossesBox",
        valueId: "netSessionLosses",
        labelText: "Net Session Losses",
    });
    netWinningsBox.insertAdjacentElement("afterend", netLossesBox);

    const actualWinningsBox = createSessionStatBox({
        availBox,
        boxId: "actualSessionWinningsBox",
        valueId: "actualSessionWinnings",
        labelText: "Actual Net Session Winnings",
    });
    netLossesBox.insertAdjacentElement("afterend", actualWinningsBox);

    const actualLossesBox = createSessionStatBox({
        availBox,
        boxId: "actualSessionLossesBox",
        valueId: "actualSessionLosses",
        labelText: "Actual Net Session Losses",
    });
    actualWinningsBox.insertAdjacentElement("afterend", actualLossesBox);

    const creditsSetting = settingsItems.find((setting) => setting.key === "creditsInserted");
    if (creditsSetting?.marker) {
        actualLossesBox.after(creditsSetting.marker);
        if (settingsPins.creditsInserted) creditsSetting.marker.after(creditsSetting.element);
    }
}

function updateSessionDisplay(valueId, amountUSD) {
    const el = document.getElementById(valueId);
    if (el) el.textContent = fmtUSD(amountUSD);
}

function updateSessionWinningsDisplay() {
    updateSessionDisplay("sessionWinnings", sessionWinningsUSD);
}

function updateSessionLossesDisplay() {
    updateSessionDisplay("sessionLosses", sessionLossesUSD);
}

function updateNetSessionWinningsDisplay() {
    updateSessionDisplay("netSessionWinnings", netSessionWinningsUSD);
}

function updateNetSessionLossesDisplay() {
    updateSessionDisplay("netSessionLosses", netSessionLossesUSD);
}

function updateActualSessionWinningsDisplay() {
    updateSessionDisplay("actualSessionWinnings", Math.max(actualSessionNetUSD, 0));
}

function updateActualSessionLossesDisplay() {
    updateSessionDisplay("actualSessionLosses", Math.max(-actualSessionNetUSD, 0));
}

function updateSessionStatsVisibility() {
    const mode = sessionStatDisplayEl?.value || "actualNetBoth";
    const winningsBox = document.getElementById("sessionWinningsBox");
    const lossesBox = document.getElementById("sessionLossesBox");
    const netWinningsBox = document.getElementById("netSessionWinningsBox");
    const netLossesBox = document.getElementById("netSessionLossesBox");
    const actualWinningsBox = document.getElementById("actualSessionWinningsBox");
    const actualLossesBox = document.getElementById("actualSessionLossesBox");
    if (
        !winningsBox ||
        !lossesBox ||
        !netWinningsBox ||
        !netLossesBox ||
        !actualWinningsBox ||
        !actualLossesBox
    ) return;

    const selected = SESSION_VISIBILITY_BY_MODE[mode] || SESSION_VISIBILITY_BY_MODE.actualNetBoth;

    winningsBox.hidden = !selected.winnings;
    lossesBox.hidden = !selected.losses;
    netWinningsBox.hidden = !selected.netWinnings;
    netLossesBox.hidden = !selected.netLosses;
    actualWinningsBox.hidden = !selected.actualWinnings;
    actualLossesBox.hidden = !selected.actualLosses;
}

function addSessionWinnings(amountUSD) {
    if (!Number.isFinite(amountUSD) || amountUSD <= 0) return;
    sessionWinningsUSD += amountUSD;
    window.slotExperience?.recordWin(amountUSD);
    updateSessionWinningsDisplay();
}

function addSessionLosses(amountUSD) {
    if (!Number.isFinite(amountUSD) || amountUSD <= 0) return;
    sessionLossesUSD += amountUSD;
    window.slotExperience?.recordLoss(amountUSD);
    updateSessionLossesDisplay();
}

function addNetSessionWinnings(amountUSD) {
    if (!Number.isFinite(amountUSD) || amountUSD === 0) return;
    netSessionWinningsUSD = Math.max(0, netSessionWinningsUSD + amountUSD);
    updateNetSessionWinningsDisplay();
}

function addNetSessionLosses(amountUSD) {
    if (!Number.isFinite(amountUSD) || amountUSD === 0) return;
    netSessionLossesUSD = Math.max(0, netSessionLossesUSD + amountUSD);
    updateNetSessionLossesDisplay();
}

function subtractNetSessionWinnings(amountUSD) {
    if (!Number.isFinite(amountUSD) || amountUSD <= 0) return;
    addNetSessionWinnings(-amountUSD);
}

function subtractNetSessionLosses(amountUSD) {
    if (!Number.isFinite(amountUSD) || amountUSD <= 0) return;
    addNetSessionLosses(-amountUSD);
}

function adjustActualSessionNet(amountUSD) {
    if (!Number.isFinite(amountUSD) || amountUSD === 0) return;
    actualSessionNetUSD += amountUSD;
    updateActualSessionWinningsDisplay();
    updateActualSessionLossesDisplay();
}

function updateAllSessionDisplays() {
    updateSessionWinningsDisplay();
    updateSessionLossesDisplay();
    updateNetSessionWinningsDisplay();
    updateNetSessionLossesDisplay();
    updateActualSessionWinningsDisplay();
    updateActualSessionLossesDisplay();
    updateCreditsInsertedDisplay();
}

function updateCreditsInsertedDisplay() {
    if (creditsInsertedEl) creditsInsertedEl.textContent = fmtUSD(creditsInsertedUSD);
}

function resetSessionState() {
    if (isSpinning || autoSpinRunning) return;

    balance = INITIAL_CREDITS_USD;
    totalBetDisplayOverrideUSD = null;
    pendingLastChanceSpinUSD = 0;
    sessionWinningsUSD = 0;
    sessionLossesUSD = 0;
    netSessionWinningsUSD = 0;
    netSessionLossesUSD = 0;
    actualSessionNetUSD = 0;
    creditsInsertedUSD = INITIAL_CREDITS_USD;
    window.slotExperience?.reset(INITIAL_CREDITS_USD);
    spinElapsedAccumulatedMs = 0;
    autoSpinStartedAt = 0;
    window.clearInterval(autoSpinElapsedTimer);
    autoSpinElapsedTimer = 0;
    updateAutoSpinElapsed();
    freeSpinsRemaining = 0;
    freeSpinWagerConfig = null;
    freeSpinWinTotalUSD = 0;
    updateFeatureStatus();
    resetCustomJackpotOdds();
    updateGameOddsDisplay();

    if (lastChanceOverlayEl && !lastChanceOverlayEl.hidden) {
        closeLastChanceOverlay();
    }

    updateTotals();
    updateAllSessionDisplays();
    updateRealtimeCreditMessage();
    updateAutoSpinControls();
    updateAutoSpinHint();
    syncLastChanceOverlayState();
    setMessage("Session reset.");
}

function adjustBalanceByCredits(creditDelta) {
    const step = normalizeCreditStepValue(creditStepEl.value);
    creditStepEl.value = formatCreditStepValue(step);
    const adjustmentUSD = roundUSD(step * creditDelta);
    const previousBalanceUSD = balance;
    balance = clampBalanceUSD(balance + adjustmentUSD);
    const appliedAdjustmentUSD = roundUSD(balance - previousBalanceUSD);
    creditsInsertedUSD = clampBalanceUSD(creditsInsertedUSD + appliedAdjustmentUSD);
    if (appliedAdjustmentUSD > 0) window.slotExperience?.recordDeposit(appliedAdjustmentUSD);
    updateCreditsInsertedDisplay();
    updateTotals();
    updateRealtimeCreditMessage();
    syncLastChanceOverlayState();
}

function updateAutoSpinControls() {
    if (!spinBtn) return;
    const label = autoSpinRunning ? "Cancel" : stopReelAnimation ? "Stop" : "Spin";
    if (spinBtn.textContent !== label) spinBtn.textContent = label;
}

function updateAutoSpinElapsed() {
    if (!autoSpinElapsedEl) return;
    const activeElapsedMs = autoSpinStartedAt ? Date.now() - autoSpinStartedAt : 0;
    const totalSeconds = Math.floor((spinElapsedAccumulatedMs + activeElapsedMs) / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    autoSpinElapsedEl.textContent = `Time elapsed: ${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function startSpinElapsedTimer() {
    if (autoSpinStartedAt) return;
    autoSpinStartedAt = Date.now();
    window.clearInterval(autoSpinElapsedTimer);
    updateAutoSpinElapsed();
    autoSpinElapsedTimer = window.setInterval(updateAutoSpinElapsed, 250);
}

function pauseSpinElapsedTimer() {
    if (autoSpinStartedAt) {
        spinElapsedAccumulatedMs += Date.now() - autoSpinStartedAt;
        autoSpinStartedAt = 0;
    }
    window.clearInterval(autoSpinElapsedTimer);
    autoSpinElapsedTimer = 0;
    updateAutoSpinElapsed();
}

function updateAutoSpinHint() {
    if (!autoSpinHintEl) return;
    autoSpinHintEl.hidden = !autoSpinRunning;
    if (autoSpinRunning) {
        const totalBetUSD = getTotalBet();
        if (balance < totalBetUSD) {
            autoSpinHintEl.textContent = `Auto spin paused. Add credits or tap Cancel to stop.`;
            return;
        }
        autoSpinHintEl.textContent = `Auto spin running (${autoSpinRemaining} of ${autoSpinLimit} spins). Tap Cancel to stop.`;
        return;
    }
    autoSpinHintEl.textContent = "";
}

function cancelAutoSpin() {
    if (!autoSpinRunning) return;
    autoSpinStopRequested = true;
    setMessage("Stopping auto spins...");
}

async function runAutoSpin() {
    if (autoSpinRunning || isSpinning) return;
    const requestedCount = await window.slotAutoSpin.requestCount();
    if (requestedCount === null || autoSpinRunning || isSpinning) return;
    autoSpinLimit = requestedCount;

    autoSpinRunning = true;
    autoSpinStopRequested = false;
    autoSpinRemaining = 0;
    updateAutoSpinControls();
    updateAutoSpinHint();
    updateTotals();

    let stoppedForInsufficientCredits = false;
    while (!autoSpinStopRequested && autoSpinRemaining < autoSpinLimit) {
        const result = await doSpin({ silentNoWin: true });
        if (!result?.completed) {
            if (result?.reason === "insufficient_credits") {
                updateRealtimeCreditMessage();
                stoppedForInsufficientCredits = true;
                break;
            }

            await new Promise((resolve) => setTimeout(resolve, 100));
            continue;
        }
        autoSpinRemaining += 1;
        updateAutoSpinHint();
        if (autoSpinStopRequested || autoSpinRemaining >= autoSpinLimit) break;

        if (revealWinningsEnabled()) await new Promise(resolve => setTimeout(resolve, 450));
        else if (result.totalWinUSD > 0 && !autoSpinStopRequested && !shouldSkipWinAnimationDelay()) {
            await new Promise((resolve) => setTimeout(resolve, 5000));
        }
    }

    const wasStopped = autoSpinStopRequested;
    const completedCount = autoSpinRemaining;
    autoSpinRunning = false;
    autoSpinStopRequested = false;
    autoSpinRemaining = 0;

    if (wasStopped) {
        setMessage("Auto spin canceled.");
    } else if (!stoppedForInsufficientCredits) {
        setMessage(`Auto spin complete: ${completedCount} spins.`);
    }

    updateAutoSpinControls();
    updateAutoSpinHint();
    updateTotals();
    if (stoppedForInsufficientCredits) openLastChanceOverlay();
}

function playSpinOutcomeSounds(totalWinUSD, totalBetUSD, jackpotWins, freeSpinsTriggered, isFreeSpin) {
    if (totalWinUSD > 0) {
        const cue = jackpotWins.length
            ? "jackpot"
            : totalWinUSD >= totalBetUSD * 10
                ? "bigWin"
                : "smallWin";
        playGameSound(cue, { volume: cue === "smallWin" ? 0.58 : 0.72 });
        playGameSound("payout", { volume: 0.3 });
        return;
    }
    if (freeSpinsTriggered) {
        playGameSound("notification", { volume: 0.48 });
        return;
    }
    if (!isFreeSpin) playGameSound("loss", { volume: 0.48 });
}

async function doSpin(options = {}) {
    if (isSpinning) {
        return { completed: false, reason: "busy", totalWinUSD: 0 };
    }
    const isFreeSpin = freeSpinsRemaining > 0;
    let wagerConfig = isFreeSpin && freeSpinWagerConfig
        ? { ...freeSpinWagerConfig }
        : getWagerConfig(options.totalBetOverrideUSD);
    if (!isFreeSpin && balance < wagerConfig.totalBetUSD && lowerBetIfNeeded(options.totalBetOverrideUSD)) {
        wagerConfig = getWagerConfig();
        options = { ...options, totalBetOverrideUSD: null };
    }
    const { totalBetUSD } = wagerConfig;
    if (!isFreeSpin && balance < totalBetUSD) {
        totalBetDisplayOverrideUSD = null;
        updateRealtimeCreditMessage();
        return { completed: false, reason: "insufficient_credits", totalWinUSD: 0 };
    }

    stopSpinOutcomeSounds();
    startSpinElapsedTimer();
    isSpinning = true;
    totalBetDisplayOverrideUSD = Number.isFinite(options.totalBetOverrideUSD) ? totalBetUSD : null;
    updateTotals();
    clearMessage();


    if (isFreeSpin) {
        freeSpinsRemaining -= 1;
        updateFeatureStatus();
    } else {
        balance = clampBalanceUSD(balance - totalBetUSD);
        window.slotExperience?.recordPlay(totalBetUSD, { jackpotEligible: true });
    }
    updateTotals();

    const revealMode = revealWinningsEnabled();
    const instantSpin = Boolean(options.instant) || revealMode;
    let stopped = false;
    if (!instantSpin) {
        stopGameSound("reels");
        playGameSound("reels", { volume: 0.42 });
        const cancelReelStopSounds = scheduleReelStopSounds();
        const animation = window.slotExperience.animateReels(renderSpinningFrame);
        if (!autoSpinRunning) {
            stopReelAnimation = animation.stop;
            updateTotals();
        }
        try {
            stopped = await animation.finished;
        } finally {
            cancelReelStopSounds();
            stopGameSound("reels");
        }
        stopReelAnimation = null;
        updateTotals();
    }


    const shouldWin = Math.random() < getTargetSpinWinRate();
    let grid = resolveSpinGrid(shouldWin);
    const bonusTriggered = !isFreeSpin && Math.random() < getFeatureRate(bonusGameOddsEl, 0.01);
    const bonusResult = bonusTriggered ? addBonusChipWin(grid) : null;
    if (bonusResult) grid = bonusResult.grid;
    const { totalWinUSD: regularWinUSD, lineWins } = evaluateGrid(grid, wagerConfig);
    const jackpotWins = resolveJackpotWins();
    const jackpotWinUSD = jackpotWins.reduce((sum, jackpot) => sum + jackpot.amountUSD, 0);
    renderWinningPayouts(lineWins, jackpotWins, bonusResult);
    if (!revealMode && !stopped && bonusResult?.count === 6) await new Promise((resolve) => setTimeout(resolve, 650));
    const bonusWinUSD = bonusResult?.count === 6 ? await playBonusGame(totalBetUSD, "random", revealMode) : 0;
    const freeSpinsTriggered = !isFreeSpin && Math.random() < getFeatureRate(freeSpinsOddsEl, 0.03);
    const freeSpinsAwarded = getFreeSpinsAward();
    if (freeSpinsTriggered) {
        freeSpinWinTotalUSD = 0;
        freeSpinsRemaining += freeSpinsAwarded;
        freeSpinWagerConfig = { ...wagerConfig };
        updateFeatureStatus();
    }
    const totalWinUSD = roundWinUSD(regularWinUSD + jackpotWinUSD + bonusWinUSD);
    playSpinOutcomeSounds(totalWinUSD, totalBetUSD, jackpotWins, freeSpinsTriggered, isFreeSpin);
    const lossComponentUSD = isFreeSpin ? 0 : Math.max(totalBetUSD - totalWinUSD, 0);
    addSessionLosses(lossComponentUSD);
    addNetSessionLosses(lossComponentUSD);
    subtractNetSessionWinnings(lossComponentUSD);
    if (!isFreeSpin) adjustActualSessionNet(-totalBetUSD);


    if (totalWinUSD > 0) {
        balance = clampBalanceUSD(balance + totalWinUSD);
        addSessionWinnings(totalWinUSD);
        addNetSessionWinnings(totalWinUSD);
        subtractNetSessionLosses(totalWinUSD);
        adjustActualSessionNet(totalWinUSD);

        const linesText = lineWins
            .map(w => `Line ${w.lineIndex}: ${fmtUSD(w.winUSD)}`)
            .concat(jackpotWins.map((jackpot) => `${jackpot.name.toUpperCase()} JACKPOT${jackpot.hitCount > 1 ? ` ×${jackpot.hitCount}` : ""}: ${fmtUSD(jackpot.amountUSD)}`))
            .concat(bonusWinUSD ? [`BONUS PLAYS: ${fmtUSD(bonusWinUSD)}`] : [])
            .concat(freeSpinsTriggered ? [`${freeSpinsAwarded} FREE SPINS AWARDED`] : [])
            .join(" • ");
        setMessage(`WIN ${fmtUSD(totalWinUSD)} — ${linesText}`);
    } else {
        let creditHint = "";
        const status = getCreditStatusMessage(options.totalBetOverrideUSD);
        if (status) creditHint = ` ${status}`;
        if (!options.silentNoWin) {
            const featureOutcome = [
                bonusResult?.count === 6 ? "BONUS PLAYS COMPLETED" : "",
                freeSpinsTriggered ? `${freeSpinsAwarded} FREE SPINS AWARDED` : "",
            ].filter(Boolean).join(" • ");
            setMessage(`${featureOutcome ? `${featureOutcome}!` : (isFreeSpin ? "Free spin — no win." : "No win — try again!")}${creditHint}`);
        }
    }
    if (!options.silentNoWin || totalWinUSD > 0) {
        animateSpinOutcome(totalWinUSD, totalBetUSD, jackpotWins, {
            freeSpinsTriggered,
            isFreeSpin,
            bonusCompleted: bonusResult?.count === 6,
        });
    } else {
        window.bigMoneyMotion?.celebrate(reelsEl, "loss");
    }

    if (isFreeSpin) freeSpinWinTotalUSD = roundUSD(freeSpinWinTotalUSD + totalWinUSD);
    const freeSpinsComplete = isFreeSpin && freeSpinsRemaining === 0;
    const featureAwards = freeSpinsComplete
        ? [{ label: "Free spins total", amountUSD: freeSpinWinTotalUSD }]
        : [
            ...jackpotWins.map((jackpot) => ({ label: `${jackpot.name} Jackpot${jackpot.hitCount > 1 ? ` ×${jackpot.hitCount}` : ""}`, amountUSD: jackpot.amountUSD })),
            { label: "Bonus game", amountUSD: bonusWinUSD },
        ];
    updateTotals();
    updateAllSessionDisplays();
    pauseSpinElapsedTimer();
    window.slotExperience?.recordSpin({wagerUSD:isFreeSpin?0:totalBetUSD,payoutUSD:totalWinUSD,balanceUSD:balance,free:isFreeSpin,kind:isFreeSpin?"Free spin":"Spin"});
    if (revealMode) showRevealedWinnings({ wagerUSD: isFreeSpin ? 0 : totalBetUSD, payoutUSD: totalWinUSD, free: isFreeSpin, freeSpinsAwarded: freeSpinsTriggered ? freeSpinsAwarded : 0 });
    else await window.slotExperience?.showFeatureWin({ title: freeSpinsComplete ? "Free Spins Complete!" : "Feature Win!", entries: featureAwards });

    isSpinning = false;
    pauseSpinElapsedTimer();
    totalBetDisplayOverrideUSD = null;
    if (freeSpinsRemaining === 0) freeSpinWagerConfig = null;
    lowerBetIfNeeded();
    updateTotals();
    syncLastChanceOverlayState();

    updateAllSessionDisplays();
    if (options.offerLastChance && !Number.isFinite(options.totalBetOverrideUSD) && shouldOfferLastChanceSpin()) {
        openLastChanceOverlay();
    }
    return { completed: true, totalWinUSD };
}

async function doMaxBet() {
    if (maxBetUsesAvailableCreditsEl?.checked) {
        const availableCreditsBetUSD = getAvailableCreditsBetUSD();
        if (!availableCreditsBetUSD) {
            totalBetDisplayOverrideUSD = null;
            updateTotals();
            updateRealtimeCreditMessage();
            return;
        }
        totalBetDisplayOverrideUSD = availableCreditsBetUSD;
        updateTotals();
        if (lastChanceOverlayEl && !lastChanceOverlayEl.hidden) {
            closeLastChanceOverlay();
        }
        updateRealtimeCreditMessage();
        return;
    }

    totalBetDisplayOverrideUSD = null;
    const highestBetValue = getHighestBetOptionValue();
    if (highestBetValue != null) betEl.value = highestBetValue;
    linesEl.value = "10";
    onConfigChange();
}

function bindSpinHold() {
    if (!spinBtn) return;

    const clearHoldTimer = () => {
        if (!spinHoldTimer) return;
        clearTimeout(spinHoldTimer);
        spinHoldTimer = 0;
    };

    spinBtn.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        suppressSpinClick = false;
        if (isSpinning || autoSpinRunning || shouldOfferLastChanceSpin()) return;
        clearHoldTimer();
        spinHoldTimer = setTimeout(() => {
            suppressSpinClick = true;
            runAutoSpin();
        }, 420);
    });

    ["pointerup", "pointercancel", "pointerleave"].forEach((evt) => {
        spinBtn.addEventListener(evt, clearHoldTimer);
    });

    spinBtn.addEventListener("keydown", (event) => {
        if (event.repeat && (event.key === "Enter" || event.code === "Space")) event.preventDefault();
    });
    spinBtn.addEventListener("click", (event) => {
        clearHoldTimer();
        const wasHeld = suppressSpinClick && event.detail > 0;
        suppressSpinClick = false;
        if (!wasHeld) {
            playGameSound("click", { volume: 0.24 });
            handleSpinAction();
        }
    });
}


function onConfigChange() {
    totalBetDisplayOverrideUSD = null;
    updateTotals();
    renderLinesPreview();
    updateGameOddsDisplay();
    updateJackpotDisplay();
    updateAutoSpinControls();
    updateCreditStepEffect();
    updateRealtimeCreditMessage();
    syncLastChanceOverlayState();
}

maxBtn.addEventListener("click", doMaxBet);
denomEl.addEventListener("change", onConfigChange);
linesEl.addEventListener("change", onConfigChange);
betEl.addEventListener("change", onConfigChange);
winOddsEl?.addEventListener("change", onConfigChange);
JACKPOT_TIERS.forEach((tier) => {
    document.getElementById(tier.oddsElementId)?.addEventListener("change", () => {
        syncCustomJackpotOdds(tier);
        onConfigChange();
    });
    document.getElementById(tier.winInputId)?.addEventListener("change", () => syncCustomJackpotOdds(tier, "win"));
    document.getElementById(tier.lossInputId)?.addEventListener("change", () => syncCustomJackpotOdds(tier, "loss"));
});
maxBetUsesAvailableCreditsEl?.addEventListener("change", onConfigChange);
skipWinAnimationDelayEl?.addEventListener("change", updateAutoSpinHint);
sessionStatDisplayEl?.addEventListener("change", updateSessionStatsVisibility);
resetSessionBtn?.addEventListener("click", resetSessionState);

bindRapidPress(creditUpBtn, () => adjustBalanceByCredits(1), { immediate: true });
bindRapidPress(creditDownBtn, () => adjustBalanceByCredits(-1), { immediate: true });

syncCreditStepFieldMode();
creditStepEl.dataset.lastValidValue = formatCreditStepValue(creditStepEl.value);
updateCreditStepEffect();

creditStepEl.addEventListener("beforeinput", (e) => {
    if (e.inputType.startsWith("delete")) return;
    if (e.inputType === "insertFromPaste" && !isPotentialCreditStepValue(getNextInputValue(creditStepEl, e.data ?? ""))) {
        e.preventDefault();
        return;
    }
    if (e.data == null) return;
    if (!isPotentialCreditStepValue(getNextInputValue(creditStepEl, e.data))) {
        e.preventDefault();
    }
});

creditStepEl.addEventListener("input", () => {
    const cleanedValue = cleanupCreditStepWhileTyping(creditStepEl.value);
    if (cleanedValue !== creditStepEl.value) {
        creditStepEl.value = cleanedValue;
    }
    if (isPotentialCreditStepValue(creditStepEl.value)) return;
    syncCreditStepInput(creditStepEl.value);
});

creditStepEl.addEventListener("blur", () => {
    syncCreditStepInput(creditStepEl.value);
});

creditStepEl.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp") {
        e.preventDefault();
        creditUpBtn.click();
        return;
    }
    if (e.key === "ArrowDown") {
        e.preventDefault();
        creditDownBtn.click();
        return;
    }
    if (e.key === "Enter") {
        e.preventDefault();
        creditStepEl.value = formatCreditStepValue(creditStepEl.value);
        creditUpBtn.click();
    }
});

payInfoBtn?.addEventListener("click", () => {
    applyOverlayPage(0);
    togglePreviewOverlay(true);
});
document.addEventListener("keydown", handleEsc);
window.addEventListener("slot-experience-settings-change", () => {
    updateTotals();
    updateAllSessionDisplays();
    updateCreditStepEffect();
    updateJackpotDisplay();
    updateGameOddsDisplay();
    updateFeatureRules();
});
previewOverlayCloseBtn?.addEventListener("click", () => togglePreviewOverlay(false));
lastChanceCloseBtn?.addEventListener("click", () => closeLastChanceOverlay({ restoreFocus: true }));
lastChanceCancelBtn?.addEventListener("click", () => closeLastChanceOverlay({ restoreFocus: true }));
lastChanceConfirmBtn?.addEventListener("click", () => {
    tryLastChanceSpin();
});
bindRapidPress(overlayPrevBtn, () => stepOverlayPage(-1));
bindRapidPress(overlayNextBtn, () => stepOverlayPage(1));


document.addEventListener("keydown", (e) => {
    const target = e.target;
    const isTypingField = target && (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable
    );
    if (isTypingField) return;

    const overlayOpen =
        (previewOverlayEl && !previewOverlayEl.hidden) ||
        (settingsOverlayEl && !settingsOverlayEl.hidden) ||
        (bonusOverlayEl && !bonusOverlayEl.hidden);
    const lastChanceOpen = lastChanceOverlayEl && !lastChanceOverlayEl.hidden;
    const isDesktop = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const isInteractiveControl = target?.closest?.("button, a, [role='button']");
    if (isDesktop && e.code === "Space" && !isInteractiveControl) {
        e.preventDefault();
        if (e.repeat || overlayOpen || lastChanceOpen) return;
        if (autoSpinRunning || isSpinning) {
            handleSpinAction();
            return;
        }
        clearTimeout(spaceSpinHoldTimer);
        spaceSpinHoldTimer = setTimeout(() => {
            spaceSpinHoldTimer = 0;
            if (!isSpinning) runAutoSpin();
        }, 420);
    } else if (overlayOpen && e.key === "ArrowLeft") {
        e.preventDefault();
        stepOverlayPage(-1);
    } else if (overlayOpen && e.key === "ArrowRight") {
        e.preventDefault();
        stepOverlayPage(1);
    } else if (e.key === "ArrowUp") {
        e.preventDefault();
        creditUpBtn.click();
    } else if (e.key === "ArrowDown") {
        e.preventDefault();
        creditDownBtn.click();
    }
});

document.addEventListener("keyup", (e) => {
    const isDesktop = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (!isDesktop || e.code !== "Space" || !spaceSpinHoldTimer) return;
    e.preventDefault();
    clearTimeout(spaceSpinHoldTimer);
    spaceSpinHoldTimer = 0;
    handleSpinAction();
});


(function init() {
    bonusPrizeSelectEls.forEach((select, index) => {
        select?.querySelectorAll('option:not([value="custom"])').forEach((option) => {
            option.value = String(Number(option.value) * 5);
            option.textContent = `${option.value}x Bet`;
        });
        if (bonusPrizeCustomEls[index]) bonusPrizeCustomEls[index].value = String(Number(bonusPrizeCustomEls[index].value) * 5);
    });
    setupSettingsOverlay();
    setupFeatureUI();
    [freeSpinsOddsEl, freeSpinsAwardEl, bonusGameOddsEl].forEach((select) => select?.addEventListener("change", () => {
        updateFeatureRules();
        updateFeatureStatus();
    }));
    bonusPrizeSelectEls.forEach((select, index) => select?.addEventListener("change", () => {
        syncBonusPrizeCustomInput(index);
        updateFeatureRules();
    }));
    bonusPrizeCustomEls.forEach((input) => input?.addEventListener("input", updateFeatureRules));
    bonusPrizeSelectEls.forEach((select, index) => syncBonusPrizeCustomInput(index));
    updateFeatureRules();
    if (skipWinAnimationDelayEl) skipWinAnimationDelayEl.checked = true;
    renderBlankGrid();
    updateTotals();
    renderLinesPreview();
    updateGameOddsDisplay();
    updateJackpotDisplay();
    updateAutoSpinControls();


    payInfoBtn?.setAttribute("aria-expanded", "false");
    if (previewOverlayEl) previewOverlayEl.hidden = true;
    if (lastChanceOverlayEl) lastChanceOverlayEl.hidden = true;
    applyOverlayPage(0);

    ensureSessionStatsUI();
    creditStepEl.value = formatCreditStepValue(creditStepEl.value);
    updateAllSessionDisplays();
    updateSessionStatsVisibility();
    updateRealtimeCreditMessage();
    bindSpinHold();
    window.slotExperience?.configureBonusBuy({ getCost: () => 40, getOptions: () => [40, 80, 120].map((cost) => ({ wager: roundUSD(cost / 100), cost })), canBuy: (option = {}) => !isSpinning && !autoSpinRunning && freeSpinsRemaining === 0 && balance >= (Number(option.cost) || 40), buy: buyInstantBonus });
})();
