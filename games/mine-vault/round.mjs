export const TILE_COUNT = 25;
export const STARTING_BALANCE = 10_000;
export const MAX_WAGER = 10_000;
export const DEFAULT_RULES = { mineCount: 3, payoutRate: 99 };
export const SAVE_KEY = "muhaCasino.mineVault.v1";

function combinations(total, count) {
  let result = 1;
  for (let i = 1; i <= count; i++) result = result * (total - i + 1) / i;
  return result;
}

export function validRules({ mineCount, payoutRate }) {
  return Number.isInteger(mineCount) && mineCount >= 1 && mineCount < TILE_COUNT
    && Number.isInteger(payoutRate) && payoutRate >= 1 && payoutRate <= 200;
}

export function quote(wager, mines, gems, payoutRate = DEFAULT_RULES.payoutRate) {
  if (gems === 0) return { multiplier: 1, payout: 0 };
  const numerator = payoutRate * combinations(TILE_COUNT, gems);
  const denominator = 100 * combinations(TILE_COUNT - mines, gems);
  return {
    multiplier: numerator / denominator,
    payout: Math.floor(wager * numerator / denominator),
  };
}

function randomBelow(limit) {
  const sample = new Uint32Array(1);
  const cutoff = 2 ** 32 - (2 ** 32 % limit);
  do {
    crypto.getRandomValues(sample);
  } while (sample[0] >= cutoff);
  return sample[0] % limit;
}

export function startRound(state, wager) {
  const rules = state.rules ?? DEFAULT_RULES;
  const { mineCount, payoutRate } = rules;
  if (state.round?.outcome === "playing") return null;
  if (!Number.isSafeInteger(wager) || wager < 1 || wager > Math.min(state.balance, MAX_WAGER)) return null;
  if (!validRules(rules)) return null;

  const positions = Array.from({ length: TILE_COUNT }, (_, index) => index);
  for (let i = 0; i < mineCount; i++) {
    const swap = i + randomBelow(TILE_COUNT - i);
    [positions[i], positions[swap]] = [positions[swap], positions[i]];
  }
  return {
    ...state,
    balance: state.balance - wager,
    round: {
      id: crypto.getRandomValues(new Uint32Array(4)).join("-"),
      wager,
      payoutRate,
      mines: positions.slice(0, mineCount),
      picks: [],
      hit: null,
      outcome: "playing",
    },
  };
}

export function cashOut(state) {
  const { round } = state;
  if (round?.outcome !== "playing" || round.picks.length === 0) return null;
  const { payout } = quote(round.wager, round.mines.length, round.picks.length, round.payoutRate);
  return { ...state, balance: state.balance + payout, round: { ...round, outcome: "paid" } };
}

export function revealTile(state, index) {
  const { round } = state;
  if (round?.outcome !== "playing" || !Number.isInteger(index) || index < 0 || index >= TILE_COUNT || round.picks.includes(index)) return null;
  if (round.mines.includes(index)) {
    return { ...state, round: { ...round, hit: index, outcome: "lost" } };
  }
  const next = { ...state, round: { ...round, picks: [...round.picks, index] } };
  return next.round.picks.length === TILE_COUNT - round.mines.length ? cashOut(next) : next;
}
