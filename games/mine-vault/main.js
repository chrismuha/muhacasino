import { cashOut, DEFAULT_RULES, MAX_WAGER, quote, revealTile, SAVE_KEY, startRound, STARTING_BALANCE, TILE_COUNT, validRules } from "./round.mjs";

const find = (id) => document.getElementById(id);
const balance = find("balance");
const board = find("board");
const status = find("status");
const error = find("error");
const wagerSettings = find("wager-settings");
const rulesDialog = find("rules");
const rulesForm = find("rules-form");
const payoutRate = find("payout-rate");
const rulesError = find("rules-error");
const wager = find("wager");
const mineCount = find("mine-count");
const play = find("play");
const collect = find("cash-out");
const refill = find("refill");
const notes = find("notes");
const credits = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const multiplier = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });
const percent = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 });
const showCredits = (cents) => credits.format(cents / 100);

let state = { balance: STARTING_BALANCE, round: null, rules: DEFAULT_RULES };
let saving = false;
let storageAvailable = true;

if (window.parent !== window) document.documentElement.classList.add("hosted");
for (let count = 1; count < TILE_COUNT; count++) {
  const firstChance = percent.format((TILE_COUNT - count) / TILE_COUNT);
  mineCount.add(new Option(`${count} ${count === 1 ? "mine" : "mines"} · ${firstChance}`, count));
}

const tiles = Array.from({ length: TILE_COUNT }, (_, index) => {
  const tile = document.createElement("button");
  tile.type = "button";
  tile.className = "tile";
  const symbol = document.createElement("span");
  symbol.className = "tile-symbol";
  symbol.setAttribute("aria-hidden", "true");
  tile.append(symbol);
  tile.addEventListener("click", () => {
    if (tile.getAttribute("aria-disabled") === "true") return;
    const operation = updateState((current) => revealTile(current, index));
    if (operation) void operation.then((changed) => {
      if (changed && state.round.outcome !== "playing" && document.activeElement === tile) {
        (state.balance ? play : refill).focus({ preventScroll: true });
      }
    });
  });
  board.append(tile);
  return tile;
});

function render() {
  const { round } = state;
  const playing = round?.outcome === "playing";
  const picks = round?.picks ?? [];
  const latest = round?.hit ?? picks.at(-1);
  const displayedMines = round?.mines.length ?? state.rules.mineCount;

  balance.textContent = showCredits(state.balance);
  find("gem-count").textContent = `${picks.length} ${picks.length === 1 ? "gem" : "gems"} found`;
  if (rulesDialog.open) renderRules();

  for (const [index, tile] of tiles.entries()) {
    const reveal = round?.hit === index ? "mine" : picks.includes(index) ? "gem" : "";
    tile.dataset.reveal = reveal;
    tile.classList.toggle("latest", index === latest);
    tile.setAttribute("aria-label", `Tile ${index + 1}, ${reveal || "unopened"}`);
    tile.setAttribute("aria-disabled", String(!playing || Boolean(reveal) || !storageAvailable));
    tile.tabIndex = playing ? 0 : -1;
  }

  wagerSettings.disabled = playing || !storageAvailable;
  play.hidden = playing;
  play.disabled = !storageAvailable || state.balance === 0;
  collect.hidden = !playing;
  collect.disabled = !playing || !picks.length || !storageAvailable;
  refill.hidden = playing || state.balance !== 0 || !storageAvailable;

  if (round?.outcome === "lost") status.textContent = `Mine hit. You lost ${showCredits(round.wager)} credits.`;
  else if (round?.outcome === "paid") status.textContent = `Cashed out ${showCredits(quote(round.wager, displayedMines, picks.length, round.payoutRate).payout)} credits.`;
  else if (playing && picks.length) status.textContent = `Gem found. Pick again or cash out.`;
  else if (playing) status.textContent = "Pick any tile to look for a gem.";
  else status.textContent = "Set your wager and start a round.";
}

function readState() {
  const saved = localStorage.getItem(SAVE_KEY);
  if (saved === null) return { balance: STARTING_BALANCE, round: null, rules: DEFAULT_RULES };
  const { balance: savedBalance, round, rules = DEFAULT_RULES } = JSON.parse(saved);
  if (!Number.isSafeInteger(savedBalance) || savedBalance < 0 ||
      (round !== null && (!Array.isArray(round?.mines) || !Array.isArray(round?.picks)))) {
    throw new Error("Invalid Mine Vault save");
  }
  return { balance: savedBalance, round, rules: rules && validRules(rules) ? rules : DEFAULT_RULES };
}

function showError(message) {
  error.textContent = message;
  error.hidden = !message;
}

function restore() {
  try {
    state = readState();
    storageAvailable = true;
    if (state.round) {
      wager.value = (state.round.wager / 100).toFixed(2);
    }
  } catch {
    storageAvailable = false;
    showError("Play credits could not be loaded. Check browser storage and reload the game.");
  }
  if (rulesDialog.open) loadRules();
  render();
}

function updateState(change, reportError = showError) {
  if (saving || !storageAvailable) return null;
  saving = true;
  reportError("");
  const expectedId = state.round?.id;
  const commit = () => {
    const current = readState();
    state = current;
    if (current.round?.id !== expectedId) {
      reportError("The round changed in another tab. Check the board and try again.");
      return false;
    }
    const next = change(current);
    if (!next) return false;
    localStorage.setItem(SAVE_KEY, JSON.stringify(next));
    state = next;
    return true;
  };
  return (async () => {
    try {
      return navigator.locks ? await navigator.locks.request(SAVE_KEY, commit) : commit();
    } catch {
      reportError("The change could not be saved. Check browser storage and try again.");
      return false;
    } finally {
      saving = false;
      render();
    }
  })();
}

function wagerInCents() {
  return Math.round(wager.valueAsNumber * 100);
}

wagerSettings.addEventListener("click", (event) => {
  const action = event.target.dataset.wager;
  if (!action) return;
  const limit = Math.min(state.balance, MAX_WAGER);
  if (!limit) return;
  const current = wagerInCents() || 100;
  const amount = { half: Math.floor(current / 2), double: current * 2, max: limit }[action];
  wager.value = (Math.max(1, Math.min(limit, amount)) / 100).toFixed(2);
});


play.addEventListener("click", async () => {
  if (!wager.reportValidity()) return;
  const amount = wagerInCents();
  if (!Number.isSafeInteger(amount) || amount < 1) return;
  const changed = await updateState((current) => {
    if (amount > current.balance) {
      showError("That wager exceeds your play credits. Enter a lower amount or use Max.");
      return null;
    }
    return startRound(current, amount);
  });
  if (changed) tiles[0].focus({ preventScroll: true });
});

collect.addEventListener("click", async () => {
  if (await updateState(cashOut)) (state.balance ? play : refill).focus({ preventScroll: true });
});

refill.addEventListener("click", async () => {
  const changed = await updateState((current) => current.balance === 0 && current.round?.outcome !== "playing"
    ? { ...current, balance: STARTING_BALANCE, round: null } : null);
  if (changed) play.focus({ preventScroll: true });
});

board.addEventListener("keydown", (event) => {
  if (state.round?.outcome !== "playing") return;
  const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -5, ArrowDown: 5 }[event.key];
  if (!offset) return;
  const index = tiles.indexOf(event.target);
  if (index < 0) return;
  event.preventDefault();
  event.stopPropagation();
  tiles[(index + offset + TILE_COUNT) % TILE_COUNT].focus();
});

function loadRules() {
  const { round, rules } = state;
  const playing = round?.outcome === "playing";
  mineCount.value = String(playing ? round.mines.length : rules.mineCount);
  payoutRate.value = String(playing ? round.payoutRate ?? DEFAULT_RULES.payoutRate : rules.payoutRate);
}

function renderRules() {
  const { round } = state;
  const playing = round?.outcome === "playing";
  if (playing) loadRules();
  const safePicks = playing ? round.picks.length : 0;
  const rules = { mineCount: Number(mineCount.value), payoutRate: payoutRate.valueAsNumber };
  const amount = playing ? round.wager : wagerInCents();
  const offer = validRules(rules) && Number.isSafeInteger(amount) && amount > 0 && (!playing || safePicks > 0)
    ? quote(amount, rules.mineCount, playing ? safePicks : 1, rules.payoutRate) : null;
  find("chance-label").textContent = playing ? "Next gem chance" : "First gem chance";
  find("chance").textContent = percent.format((TILE_COUNT - rules.mineCount - safePicks) / (TILE_COUNT - safePicks));
  find("cash-label").textContent = playing ? "Cash-out value" : "First gem payout";
  find("cash-value").textContent = offer ? `${showCredits(offer.payout)} credits` : "—";
  find("multiplier").textContent = offer ? `${multiplier.format(offer.multiplier)}× wager` : "";
  find("rules-locked").hidden = !playing;
  find("rule-inputs").disabled = playing || !storageAvailable;
  find("save-rules").hidden = playing || !storageAvailable;
}

function showRulesError(message) {
  rulesError.textContent = message;
  rulesError.hidden = !message;
}

find("open-settings").addEventListener("click", () => {
  loadRules();
  showRulesError("");
  rulesDialog.showModal();
  renderRules();
});
find("close-settings").addEventListener("click", () => rulesDialog.close());
rulesForm.addEventListener("input", renderRules);
rulesForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const rules = { mineCount: Number(mineCount.value), payoutRate: payoutRate.valueAsNumber };
  if (!validRules(rules)) return;
  const changed = await updateState((current) => {
    if (current.round?.outcome === "playing") {
      showRulesError("Finish the active round before changing its settings.");
      return null;
    }
    return { ...current, rules };
  }, showRulesError);
  if (changed) rulesDialog.close();
});

find("show-notes").addEventListener("click", () => notes.showModal());
window.addEventListener("storage", (event) => {
  if (event.key === SAVE_KEY || event.key === null) restore();
});
restore();
