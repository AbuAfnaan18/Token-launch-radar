// The token radar's model, version 2: one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and adds the
// early radar: the 160 pre-token protocols below the watchlist floor the MODEL rates highest —
// chosen by implied value, not by TVL. A protocol is pre-token when its index entry records no token
// (no market cap, no CoinGecko id, no symbol); the snapshot's live-token protocols are kept apart
// and shown as the market's own values, never mixed into the ranked board.
//
// Implied value follows only from the snapshot's own figures. Nothing here names a protocol: the
// same function scores every row, and the comparables are read out of the snapshot at run time.
//
//   comp      = the median market-cap-to-TVL of the tokens already trading in the protocol's own
//               category (at least 3 live comparables), else the median over every live token.
//               Clamped to [0.05, 2.00]. A category with no live comparables falls back openly.
//   base      = tvl_usd x comp x 0.50            (the 0.50 is the pre-token discount: a token that
//               does not exist yet is worth less than one that trades)
//   growth    = 1 + 0.45 x sign(g) x ln(1 + |g| / 20), g = change_7d in per cent, 0 when unreported.
//               A log curve, not a clamp: a protocol up 4,448% in a week scores above one up 120%,
//               and one down 73% scores below one down 20%. Floored at 0.15.
//   maturity  = 0.55 + 0.45 x sqrt(min(age_days, 1460) / 1460)
//               Age is the time since the protocol was first listed: how long it has run with no
//               token. An unlisted age uses the median age of the rankable pre-token set, read from
//               the snapshot at run time.
//   breadth   = 1 + 0.04 x min(chains, 5)        (more chains, more distribution)
//   implied   = max(1, round(base x growth x maturity x breadth))
//
// Farm plans are derived from the protocol's own record (category, chains, TVL, age): the action
// fits the category, the gas fits the chain, the capital fits the TVL, the hold fits the age.
// No protocol name is ever special-cased.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  pre_token_haircut: number;
  growth_weight: number;
  growth_scale: number;
  growth_min_factor: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  chain_step: number;
  chain_cap: number;
  comp_min: number;
  comp_max: number;
  comp_min_n: number;
}

export const MODEL: ModelConstants = {
  pre_token_haircut: 0.5,
  growth_weight: 0.45,
  growth_scale: 20,
  growth_min_factor: 0.15,
  maturity_floor: 0.55,
  maturity_range: 0.45,
  maturity_days: 1460,
  chain_step: 0.04,
  chain_cap: 5,
  comp_min: 0.05,
  comp_max: 2.0,
  comp_min_n: 3,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2';

/** How many pre-token protocols below the watchlist floor the early radar carries, by implied value. */
export const EARLY_ROWS = 160;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    comp_multiple: number;
    comp_source: string;
    growth_pct: number;
    growth_factor: number;
    maturity_factor: number;
    chain_factor: number;
    age_days: number | null;
  };
  why: {
    tvl_rank: number;
    growth_rank: number;
    age_rank: number;
  };
  on_watchlist: boolean;
  early: boolean;
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with its farm plan and its reasoning. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  comp_multiple: number;
  comp_source: string;
  growth_factor: number;
  maturity_factor: number;
  chain_factor: number;
  tvl_rank: number;
  growth_rank: number;
  age_rank: number;
  on_watchlist: boolean;
  early: boolean;
  farm_steps: string[];
}

/** One row of the comparables table the dashboard shows: how a category is priced. */
export interface CompRow {
  category: string;
  multiple: number;
  live_n: number;
  source: 'category' | 'global';
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, the comparables and the model. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  median_age_days: number;
  comps: CompRow[];
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The median of a non-empty list of numbers. */
export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The four factors and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  comps: { byCategory: Map<string, number>; global: number },
  medianAge: number,
  model: ModelConstants,
): {
  implied: number;
  compMultiple: number;
  compSource: string;
  growthPct: number;
  growthFactor: number;
  maturityFactor: number;
  chainFactor: number;
  age: number | null;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const cat = protocol.category ?? 'Other';
  const catMultiple = comps.byCategory.get(cat);
  const compMultiple = catMultiple !== undefined ? catMultiple : comps.global;
  const compSource = catMultiple !== undefined ? cat : 'global';
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.max(-90, Math.min(5000, rawGrowth));
  const growthFactor = Math.max(
    model.growth_min_factor,
    1 + model.growth_weight * Math.sign(growthPct) * Math.log1p(Math.abs(growthPct) / model.growth_scale),
  );
  const ageForModel = age ?? medianAge;
  const maturityFactor =
    model.maturity_floor +
    model.maturity_range * Math.sqrt(Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days);
  const chainFactor = 1 + model.chain_step * Math.min(protocol.chains.length, model.chain_cap);
  const base = protocol.tvl_usd * compMultiple * model.pre_token_haircut;
  const implied = Math.max(1, Math.round(base * growthFactor * maturityFactor * chainFactor));
  return { implied, compMultiple, compSource, growthPct, growthFactor, maturityFactor, chainFactor, age };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/**
 * The live comparables, read out of the snapshot at run time: for every category with at least
 * `comp_min_n` live tokens, the median market-cap-to-TVL of those tokens; and the global median
 * over every live token, the fallback for a category with too few comparables. Both clamped.
 */
export function compMultiples(snapshot: Snapshot, model: ModelConstants): { byCategory: Map<string, number>; global: number } {
  const live = snapshot.protocols.filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const clamp = (n: number): number => Math.min(model.comp_max, Math.max(model.comp_min, n));
  const global = live.length > 0 ? clamp(median(live.map((p) => p.mcap_usd! / p.tvl_usd))) : 0.2;
  const byCategory = new Map<string, number>();
  const grouped = new Map<string, number[]>();
  for (const p of live) {
    const key = p.category ?? 'Other';
    const list = grouped.get(key) ?? [];
    list.push(p.mcap_usd! / p.tvl_usd);
    grouped.set(key, list);
  }
  for (const [key, values] of grouped) {
    if (values.length >= model.comp_min_n) byCategory.set(key, clamp(median(values)));
  }
  return { byCategory, global };
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const comps = compMultiples(snapshot, model);
  const rankable = snapshot.protocols.filter(isRankable);
  const ages = rankable.map((p) => ageDays(snapshot.as_of, p.listed_at)).filter((a): a is number => a !== null);
  const medianAge = ages.length > 0 ? Math.round(median(ages)) : 365;

  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but
  // the board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: pre-token protocols below the watchlist floor, chosen by implied value — the
  // model's own picks, not the biggest TVLs. Never a replacement for a watchlist row.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .map((p) => ({ p, score: impliedValue(p, snapshot.as_of, comps, medianAge, model).implied }))
    .sort((a, b) => b.score - a.score || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0))
    .slice(0, EARLY_ROWS)
    .map((s) => s.p);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, comps, medianAge, model);
    return { p, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));

  // The "why this rank" figures: each row's standing on TVL, 7-day growth and age among the board.
  const byTvl = [...scored].sort((a, b) => b.p.tvl_usd - a.p.tvl_usd).map((s) => s.p.slug);
  const byGrowth = [...scored]
    .sort((a, b) => (b.p.change_7d ?? -Infinity) - (a.p.change_7d ?? -Infinity))
    .map((s) => s.p.slug);
  const byAge = [...scored]
    .sort((a, b) => (b.age ?? -1) - (a.age ?? -1))
    .map((s) => s.p.slug);
  const tvlRank = new Map(byTvl.map((slug, i) => [slug, i + 1]));
  const growthRank = new Map(byGrowth.map((slug, i) => [slug, i + 1]));
  const ageRank = new Map(byAge.map((slug, i) => [slug, i + 1]));

  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      // Full precision, not rounded: the dashboard recomputes this row from the same figure,
      // and a rounded multiple would make its check disagree with board.json by a few dollars.
      comp_multiple: s.compMultiple,
      comp_source: s.compSource,
      growth_pct: round4(s.growthPct),
      growth_factor: round4(s.growthFactor),
      maturity_factor: round4(s.maturityFactor),
      chain_factor: round4(s.chainFactor),
      age_days: s.age,
    },
    why: {
      tvl_rank: tvlRank.get(s.p.slug) ?? 0,
      growth_rank: growthRank.get(s.p.slug) ?? 0,
      age_rank: ageRank.get(s.p.slug) ?? 0,
    },
    on_watchlist: snapshot.watchlist.includes(s.p.slug),
    early: !snapshot.watchlist.includes(s.p.slug),
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** Gas for one transaction on a chain, in USD — an estimate, stated on the dashboard. */
const GAS_USD: Record<string, number> = {
  ethereum: 4.5,
  bitcoin: 2.0,
  arbitrum: 0.25,
  optimism: 0.2,
  base: 0.08,
  solana: 0.02,
  avalanche: 0.3,
  polygon: 0.05,
  binance: 0.15,
  'hyperliquid l1': 0.05,
  monad: 0.1,
  plasma: 0.1,
  'robinhood chain': 0.1,
  zksync: 0.1,
  linea: 0.08,
  scroll: 0.1,
  blast: 0.08,
  mantle: 0.08,
  sei: 0.05,
  sui: 0.02,
  aptos: 0.02,
  near: 0.02,
  cosmos: 0.05,
  tron: 0.1,
  ton: 0.05,
};

function gasFor(chain: string): number {
  return GAS_USD[chain.toLowerCase()] ?? 0.5;
}

function money(n: number): string {
  return n >= 1 ? `$${n.toFixed(2)}` : `$${n.toFixed(2)}`;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** A second chain for a bridge or a cross-chain step, or the main chain's usual counterpart. */
function otherChainOf(p: SnapshotProtocol): string {
  return p.chains.length > 1 ? p.chains[1]! : 'Ethereum';
}

/** The staking asset of a chain, for a staking step. */
function stakeAsset(p: SnapshotProtocol): string {
  const chains = p.chains.map((c) => c.toLowerCase());
  if (chains.includes('ethereum')) return 'ETH';
  if (chains.includes('solana')) return 'SOL';
  if (chains.includes('binance')) return 'BNB';
  if (chains.includes('avalanche')) return 'AVAX';
  if (chains.includes('polygon')) return 'POL';
  if (chains.includes('sui')) return 'SUI';
  if (chains.includes('near')) return 'NEAR';
  if (chains.includes('cosmos')) return 'ATOM';
  return "the chain's staking asset";
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 1_000_000_000) return 250;
  if (p.tvl_usd >= 100_000_000) return 150;
  if (p.tvl_usd >= 10_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** One category's plan: the core position, the second qualifying action, the weekly rhythm, the exit. */
interface PlanKind {
  main: (name: string, capital: number, chain: string, p: SnapshotProtocol) => string;
  second: (name: string, capital: number, chain: string, p: SnapshotProtocol) => string;
  weekly: string;
  exit: (name: string, chain: string, p: SnapshotProtocol) => string;
}

const KIND_DEFAULT: PlanKind = {
  main: (name, capital, chain) => `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`,
  second: (name, capital, chain) => `Make a second qualifying action on ${name} — a deposit, a swap or a vote — in a later week, from the same wallet.`,
  weekly: 'a deposit, a swap or a vote',
  exit: (name) => `Withdraw the position from ${name} to your wallet, in one transaction, and keep the receipt.`,
};

const KINDS: Array<{ test: (c: string) => boolean; kind: PlanKind }> = [
  {
    test: (c) => c.includes('lend') || c.includes('cdp') || c.includes('collateral'),
    kind: {
      main: (name, capital, chain) => `Supply $${capital} of USDC to ${name} on ${chain}, then borrow $${Math.round(capital / 4)} of a stable asset against it and hold both sides open.`,
      second: (name, capital, chain) => `Repay a quarter of the borrow on ${name}, then re-supply the repaid USDC so the position shows fresh activity.`,
      weekly: 'a supply, a borrow or a repayment',
      exit: (name) => `Repay the borrow on ${name} in full first, then withdraw the supplied USDC to your wallet.`,
    },
  },
  {
    test: (c) => c.includes('dex') || c.includes('liquidity manager') || c.includes('amm'),
    kind: {
      main: (name, capital, chain) => `Provide $${capital} of liquidity to ${name}'s highest-volume pool on ${chain} — half USDC, half the paired asset — and hold the LP position.`,
      second: (name, capital, chain) => `Swap $25 of USDC for the paired asset through ${name} on ${chain}, in a separate week from the deposit.`,
      weekly: 'a swap or a liquidity top-up',
      exit: (name) => `Remove the liquidity from ${name}, collect the fees, and convert both tokens back to USDC.`,
    },
  },
  {
    test: (c) => c.includes('bridge'),
    kind: {
      main: (name, capital, chain, p) => `Bridge $${capital} of USDC into ${chain} through ${name}, starting from ${otherChainOf(p)}, and use the bridged funds in an app on ${chain}.`,
      second: (name, capital, chain, p) => `Bridge $25 of USDC back the other way through ${name}, so the wallet shows volume in both directions.`,
      weekly: 'a bridge in either direction',
      exit: (name, chain, p) => `Bridge the remaining funds back to ${otherChainOf(p)} through ${name} and confirm they arrive.`,
    },
  },
  {
    test: (c) => c.includes('staking') || c.includes('restak'),
    kind: {
      main: (name, capital, chain, p) => `Stake $${capital} of ${stakeAsset(p)} through ${name} on ${chain} and hold the liquid staking receipt it issues.`,
      second: (name, capital, chain, p) => `Use the staking receipt from ${name} as collateral or in a liquidity pool on ${chain}, so the stake touches a second app.`,
      weekly: 'a top-up stake or a receipt move',
      exit: (name) => `Unstake through ${name} — or swap the receipt back to the staking asset — and withdraw to your wallet.`,
    },
  },
  {
    test: (c) => c.includes('curator') || c.includes('allocator'),
    kind: {
      main: (name, capital, chain) => `Deposit $${capital} of USDC into a ${name} vault on ${chain} and hold the vault shares it issues.`,
      second: (name, capital, chain) => `Allocate $25 to a second vault run by a different curator on ${name}, so the wallet shows two allocations.`,
      weekly: 'an allocation or a reallocation',
      exit: (name) => `Redeem the vault shares on ${name} for USDC and withdraw to your wallet.`,
    },
  },
  {
    test: (c) => c.includes('yield') || c.includes('farm') || c.includes('leveraged farm'),
    kind: {
      main: (name, capital, chain) => `Deposit $${capital} of USDC into ${name}'s highest-yield vault on ${chain} and let the yield compound in the vault.`,
      second: (name, capital, chain) => `Claim the vault's rewards on ${name} once and restake them into the same vault.`,
      weekly: 'a deposit or a reward claim',
      exit: (name) => `Withdraw the deposit and the compounded rewards from ${name} to your wallet.`,
    },
  },
  {
    test: (c) => c.includes('rwa'),
    kind: {
      main: (name, capital, chain) => `Mint $${capital} of ${name}'s tokenised yield asset on ${chain} and hold it in your wallet.`,
      second: (name, capital, chain) => `Reinvest one distribution from the ${name} asset back into the same asset, so the holding grows.`,
      weekly: 'a mint or a reinvestment',
      exit: (name) => `Redeem the ${name} asset for USDC through the protocol and withdraw to your wallet.`,
    },
  },
  {
    test: (c) => c.includes('derivative') || c.includes('perpetual') || c.includes('basis'),
    kind: {
      main: (name, capital, chain) => `Deposit $${capital} of USDC as margin on ${name} on ${chain} and open one small hedged position — long the spot asset, short the perp — at 2x or less.`,
      second: (name, capital, chain) => `Close the hedge on ${name} and open a second small one on a different market, in another week.`,
      weekly: 'a hedge open or close',
      exit: (name) => `Close the position on ${name}, settle the funding, and withdraw the margin to your wallet.`,
    },
  },
  {
    test: (c) => c.includes('stable'),
    kind: {
      main: (name, capital, chain) => `Mint $${capital} of the stable asset through ${name} on ${chain} against USDC collateral and hold it.`,
      second: (name, capital, chain) => `Use the minted stable asset in a liquidity pool on ${chain}, so it moves beyond the mint.`,
      weekly: 'a mint or a pool deposit',
      exit: (name) => `Burn the stable asset on ${name}, reclaim the USDC collateral, and withdraw to your wallet.`,
    },
  },
  {
    test: (c) => c.includes('payment'),
    kind: {
      main: (name, capital, chain) => `Top up $${capital} through ${name} on ${chain} and pay a real invoice or bill with it.`,
      second: (name, capital, chain) => `Make a second payment through ${name} in another week, from the same wallet.`,
      weekly: 'a payment or a top-up',
      exit: (name) => `Withdraw the remaining balance from ${name} to your wallet.`,
    },
  },
  {
    test: (c) => c.includes('insurance'),
    kind: {
      main: (name, capital, chain) => `Buy $${capital} of cover from ${name} on ${chain} for a position you already hold.`,
      second: (name, capital, chain) => `Extend the cover on ${name} by one more period, or cover a second position.`,
      weekly: 'a cover check or an extension',
      exit: (name) => `Let the policy run its course on ${name}, claim only if a covered event happens, and withdraw any refund.`,
    },
  },
  {
    test: (c) => c.includes('prediction'),
    kind: {
      main: (name, capital, chain) => `Fund $${capital} on ${name} and place one position on a market that settles within the month.`,
      second: (name, capital, chain) => `Place a second position on a different ${name} market, in another week.`,
      weekly: 'a market position',
      exit: (name) => `Let the markets settle on ${name} and withdraw the balance to your wallet.`,
    },
  },
  {
    test: (c) => c.includes('governance'),
    kind: {
      main: (name, capital, chain) => `Lock $${capital} of USDC in ${name}'s governance vault on ${chain} and hold the voting position.`,
      second: (name, capital, chain) => `Vote on one live proposal on ${name} from the same wallet.`,
      weekly: 'a vote or a lock top-up',
      exit: (name) => `Unlock the position on ${name} once the lock ends and withdraw to your wallet.`,
    },
  },
  {
    test: (c) => c === 'chain',
    kind: {
      main: (name, capital, chain) => `Move $${capital} of USDC onto ${name} and deploy it in the chain's largest app, then hold the position there.`,
      second: (name, capital, chain) => `Use a second app on ${name} with $25, so the wallet shows activity beyond one app.`,
      weekly: 'a transaction in any app on the chain',
      exit: (name) => `Bridge the funds off ${name} to your home chain and confirm they arrive.`,
    },
  },
];

function kindFor(p: SnapshotProtocol): PlanKind {
  const c = (p.category ?? '').toLowerCase();
  for (const entry of KINDS) if (entry.test(c)) return entry.kind;
  return KIND_DEFAULT;
}

/**
 * A protocol's farm plan: eight steps, each an action with a cost and a time. The plan is derived
 * from the protocol's own record (category, chains, TVL, age), never from a hand-written list of
 * names. Gas is priced on the protocol's own first chain.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const gas = gasFor(chain);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const kind = kindFor(p);
  const secondCapital = capital >= 150 ? 50 : 25;
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: `about ${money(gas)} of gas for the first transaction on ${chain}`,
      time: '5 minutes',
    },
    {
      text: kind.main(p.name, capital, chain, p),
      cost: `$${capital} of capital and about ${money(gas * 2)} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: kind.second(p.name, secondCapital, chain, p),
      cost: `$${secondCapital} of capital and about ${money(gas)} of gas`,
      time: '15 minutes',
    },
    {
      text: `Make one qualifying action each week on ${p.name} — ${kind.weekly} — so your address stays active in every snapshot window.`,
      cost: `about ${money(gas)} of gas a week`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open ${p.name}'s own points or rewards page from the link the protocol itself publishes and claim only there — never pay anyone to claim for you.`,
      cost: 'no fee to check',
      time: '10 minutes',
    },
    {
      text: kind.exit(p.name, chain, p),
      cost: `about ${money(gas)} of gas to unwind`,
      time: '15 minutes',
    },
    {
      text: `Write the wallet address, the dates and every transaction hash in a farm log so you can repeat the position or prove it later.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with its farm plan and its reasoning. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    comp_multiple: row.model.comp_multiple,
    comp_source: row.model.comp_source,
    growth_factor: row.model.growth_factor,
    maturity_factor: row.model.maturity_factor,
    chain_factor: row.model.chain_factor,
    tvl_rank: row.why.tvl_rank,
    growth_rank: row.why.growth_rank,
    age_rank: row.why.age_rank,
    on_watchlist: row.on_watchlist,
    early: row.early,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(
  snapshot: Snapshot,
  model: ModelConstants = MODEL,
): { board: BoardRow[]; radar: RadarData; medianAge: number } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => r.early).length;
  const comps = compMultiples(snapshot, model);
  const rankable = snapshot.protocols.filter(isRankable);
  const ages = rankable.map((p) => ageDays(snapshot.as_of, p.listed_at)).filter((a): a is number => a !== null);
  const medianAge = ages.length > 0 ? Math.round(median(ages)) : 365;
  const compRows: CompRow[] = [...comps.byCategory.entries()]
    .map(([category, multiple]) => ({
      category,
      multiple: round4(multiple),
      live_n: snapshot.protocols.filter((p) => !isPreToken(p) && (p.category ?? 'Other') === category && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0).length,
      source: 'category' as const,
    }))
    .sort((a, b) => b.multiple - a.multiple);
  compRows.push({
    category: 'All other categories',
    multiple: round4(comps.global),
    live_n: snapshot.protocols.filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0).length,
    source: 'global',
  });
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    median_age_days: medianAge,
    comps: compRows,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar, medianAge };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
