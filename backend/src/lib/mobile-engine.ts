import { isValidSolanaAddress, parseScanInput, ParsedScanInput } from "./security";

const SOL_MINT = "So11111111111111111111111111111111111111112";
const LAMPORTS_0_1_SOL = BigInt("100000000"); // 0.1 SOL

const CANONICAL_TICKER_MINTS: Record<string, string> = {
  BONK: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  JUP: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  WIF: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
  TRUMP: "6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN",
  RAY: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R",
  PYTH: "HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3",
  PENGU: "2zMMhcVQEXDtdEjfvsFS7oL7H3oGuDXb9728759Fpump",
  POPCAT: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr",
  FARTCOIN: "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump",
  USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
};

export type VerdictLevel = "SAFE" | "CAUTION" | "DANGER";

export interface SafetyCheckItem {
  id: string;
  label: string;
  status: VerdictLevel;
  value: string;
  explanation: string;
}

export interface MobileScanResult {
  verdict: VerdictLevel;
  safetyScore: number;
  headline: string;
  summary: string;
  token: {
    name: string;
    symbol: string;
    mint: string;
    poolAddress: string;
    dex: string;
    imageUrl: string | null;
    priceUsd: number;
    priceChange1h: number;
    priceChange24h: number;
    volume24hUsd: number;
    liquidityUsd: number;
    fdvUsd: number | null;
    buys24h: number;
    sells24h: number;
    poolCreatedAt: string | null;
    poolAgeHours: number | null;
  };
  onchain: {
    mintAuthorityRevoked: boolean | null;
    freezeAuthorityRevoked: boolean | null;
    tokenProgram: string | null;
    decimals: number | null;
    top10HolderPct: number | null;
    top1HolderPct: number | null;
    holdersSource: "coingecko_analyst_pro" | "unavailable";
  };
  jupiterQuote: {
    inputSol: number;
    estimatedOutTokens: string | null;
    priceImpactPct: number | null;
    routeLabel: string | null;
    swapUrl: string;
    available: boolean;
  };
  sparkline24h: number[];
  checks: SafetyCheckItem[];
  parsedInput: ParsedScanInput;
  meta: {
    fetchedAt: string;
    stale: boolean;
    dataTier: "CoinGecko Analyst Pro" | "CoinGecko Demo";
    attribution: string;
  };
}

export interface MobileTrendingItem {
  name: string;
  symbol: string;
  mint: string;
  poolAddress: string;
  dex: string;
  priceUsd: number;
  priceChange24h: number;
  volume24hUsd: number;
  liquidityUsd: number;
  buys24h: number;
  sells24h: number;
  poolAgeHours: number | null;
  quickVerdict: VerdictLevel;
  quickScore: number;
  riskTag: string;
}

export interface MobileTrendingResponse {
  items: MobileTrendingItem[];
  meta: {
    fetchedAt: string;
    stale: boolean;
    dataTier: "CoinGecko Analyst Pro" | "CoinGecko Demo";
    attribution: string;
  };
}

export interface AlertRuleInput {
  id: string;
  mint: string;
  symbol: string;
  targetPriceAboveUsd?: number | null;
  targetPriceBelowUsd?: number | null;
  minLiquidityUsd?: number | null;
}

export interface AlertEvaluationItem {
  id: string;
  mint: string;
  symbol: string;
  currentPriceUsd: number | null;
  currentLiquidityUsd: number | null;
  triggered: boolean;
  severity: "INFO" | "WARNING" | "CRITICAL";
  reason: string;
}

export interface WalletTokenHolding {
  mint: string;
  program: "SPL Token" | "Token-2022";
  balanceUi: number;
  symbol: string;
  name: string;
  priceUsd: number | null;
  valueUsd: number | null;
  reserveUsd: number | null;
  status: "VERIFIED" | "THIN_RISK" | "DUST_OR_UNLISTED";
  note: string;
}

export interface MobileWalletXrayResult {
  walletAddress: string;
  solBalance: number;
  solPriceUsd: number;
  splAccountCount: number;
  token2022AccountCount: number;
  emptyAccountCount: number;
  reclaimableSolRent: number;
  reclaimableRentUsd: number;
  dustOrRiskCount: number;
  verifiedCount: number;
  holdings: WalletTokenHolding[];
  meta: {
    fetchedAt: string;
    stale: boolean;
    dataTier: "CoinGecko Analyst Pro" | "CoinGecko Demo";
    attribution: string;
  };
}

// Bounded LRU Cache (Cloudflare-hardened: 200 entries max, 5-min MAX_STALE_MS)
interface CacheEntry<T> {
  data: T;
  fetchedAtMs: number;
  expiresAtMs: number;
}

const MAX_CACHE_ENTRIES = 200;
const MAX_STALE_MS = 5 * 60 * 1000;
const cache = new Map<string, CacheEntry<unknown>>();

function cacheGet<T>(key: string): { hit: T; stale: boolean; fetchedAtMs: number } | null {
  const entry = cache.get(key) as CacheEntry<T> | undefined;
  if (!entry) return null;
  const now = Date.now();
  if (now - entry.fetchedAtMs > MAX_STALE_MS) {
    cache.delete(key);
    return null;
  }
  // Refresh LRU recency
  cache.delete(key);
  cache.set(key, entry);
  return {
    hit: entry.data,
    stale: now > entry.expiresAtMs,
    fetchedAtMs: entry.fetchedAtMs,
  };
}

function cacheSet<T>(key: string, data: T, ttlMs: number): void {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  const now = Date.now();
  cache.set(key, { data, fetchedAtMs: now, expiresAtMs: now + ttlMs });
}

function getCoinGeckoConfig() {
  const apiKey = process.env.COINGECKO_API_KEY?.trim() || "";
  const tier = (process.env.COINGECKO_API_TIER || "pro").toLowerCase();
  const isPro = tier === "pro" && apiKey.length > 0;
  return {
    apiKey,
    isPro,
    baseUrl: isPro ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3",
    headerName: isPro ? "x-cg-pro-api-key" : "x-cg-demo-api-key",
    dataTier: (isPro ? "CoinGecko Analyst Pro" : "CoinGecko Demo") as
      | "CoinGecko Analyst Pro"
      | "CoinGecko Demo",
  };
}

async function fetchCgJson<T>(path: string, timeoutMs = 8000): Promise<T> {
  const cfg = getCoinGeckoConfig();
  const headers: Record<string, string> = { Accept: "application/json" };
  if (cfg.apiKey) headers[cfg.headerName] = cfg.apiKey;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${cfg.baseUrl}${path}`, {
      headers,
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`CoinGecko upstream HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function toNum(v: unknown, fallback = 0): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const parsed = Number.parseFloat(v);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function extractMintFromRelId(relId?: string): string {
  if (!relId) return "";
  return relId.startsWith("solana_") ? relId.slice("solana_".length) : relId;
}

interface RawCgPool {
  id: string;
  attributes: {
    name?: string;
    address?: string;
    base_token_price_usd?: string;
    fdv_usd?: string | null;
    reserve_in_usd?: string;
    pool_created_at?: string | null;
    price_change_percentage?: { m5?: string; h1?: string; h6?: string; h24?: string };
    volume_usd?: { h24?: string };
    transactions?: {
      h24?: { buys?: number; sells?: number };
    };
  };
  relationships?: {
    base_token?: { data?: { id?: string } };
    dex?: { data?: { id?: string } };
  };
}

interface RawCgIncluded {
  id: string;
  type: string;
  attributes?: {
    address?: string;
    name?: string;
    symbol?: string;
    image_url?: string | null;
    decimals?: number;
  };
}

function parsePoolMeta(
  pool: RawCgPool,
  included: RawCgIncluded[] = []
): {
  name: string;
  symbol: string;
  mint: string;
  poolAddress: string;
  dex: string;
  imageUrl: string | null;
  priceUsd: number;
  priceChange1h: number;
  priceChange24h: number;
  volume24hUsd: number;
  liquidityUsd: number;
  fdvUsd: number | null;
  buys24h: number;
  sells24h: number;
  poolCreatedAt: string | null;
  poolAgeHours: number | null;
} {
  const attrs = pool.attributes || {};
  const baseRelId = pool.relationships?.base_token?.data?.id || "";
  const mint = extractMintFromRelId(baseRelId);
  const tokenInc = included.find((i) => i.type === "token" && i.id === baseRelId);
  const cleanInline = (s: string, max = 40) =>
    s.replace(/[\r\n\t\x00-\x1f\x7f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  const rawName = cleanInline(attrs.name || "Unknown Pool", 48) || "Unknown Pool";
  const slashSymbol = cleanInline(rawName.split("/")[0]?.trim() || "TOKEN", 20) || "TOKEN";
  const symbol = cleanInline(tokenInc?.attributes?.symbol || slashSymbol, 20) || "TOKEN";
  const name = cleanInline(tokenInc?.attributes?.name || symbol, 48) || symbol;
  const poolAddress = attrs.address || extractMintFromRelId(pool.id);
  const dex = cleanInline(
    (pool.relationships?.dex?.data?.id || "solana-dex")
      .replace(/-/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase()),
    32
  ) || "Solana Dex";

  const createdAt = attrs.pool_created_at || null;
  let poolAgeHours: number | null = null;
  if (createdAt) {
    const ms = Date.parse(createdAt);
    if (Number.isFinite(ms)) {
      poolAgeHours = Math.max(0, (Date.now() - ms) / 3_600_000);
    }
  }

  return {
    name,
    symbol,
    mint,
    poolAddress,
    dex,
    imageUrl: tokenInc?.attributes?.image_url || null,
    priceUsd: toNum(attrs.base_token_price_usd),
    priceChange1h: toNum(attrs.price_change_percentage?.h1),
    priceChange24h: toNum(attrs.price_change_percentage?.h24),
    volume24hUsd: toNum(attrs.volume_usd?.h24),
    liquidityUsd: toNum(attrs.reserve_in_usd),
    fdvUsd: attrs.fdv_usd ? toNum(attrs.fdv_usd) : null,
    buys24h: attrs.transactions?.h24?.buys ?? 0,
    sells24h: attrs.transactions?.h24?.sells ?? 0,
    poolCreatedAt: createdAt,
    poolAgeHours,
  };
}

async function resolvePoolForQuery(tokenQuery: string): Promise<{
  pool: RawCgPool;
  included: RawCgIncluded[];
}> {
  const upper = tokenQuery.toUpperCase();
  const canonicalMint = CANONICAL_TICKER_MINTS[upper];
  const candidate = canonicalMint || tokenQuery;

  if (isValidSolanaAddress(candidate)) {
    // Try as SPL Token Mint first (most common in QR codes & Solana Pay URIs)
    try {
      const tokenPools = await fetchCgJson<{
        data?: RawCgPool[];
        included?: RawCgIncluded[];
      }>(`/onchain/networks/solana/tokens/${candidate}/pools?include=base_token&page=1`);
      const pools = tokenPools.data || [];
      if (pools.length > 0) {
        // Pick deepest-liquidity pool
        const sorted = [...pools].sort(
          (a, b) => toNum(b.attributes?.reserve_in_usd) - toNum(a.attributes?.reserve_in_usd)
        );
        return { pool: sorted[0], included: tokenPools.included || [] };
      }
    } catch {
      // Fall through to pool address lookup
    }

    // Try directly as a Solana Pool Address
    try {
      const poolResp = await fetchCgJson<{
        data?: RawCgPool;
        included?: RawCgIncluded[];
      }>(`/onchain/networks/solana/pools/${candidate}?include=base_token`);
      if (poolResp.data) {
        return { pool: poolResp.data, included: poolResp.included || [] };
      }
    } catch {
      // Fall through to search
    }
  }

  // Fallback: Search Solana pools by ticker/name
  const encoded = encodeURIComponent(candidate);
  const searchResp = await fetchCgJson<{
    data?: RawCgPool[];
    included?: RawCgIncluded[];
  }>(`/onchain/search/pools?query=${encoded}&network=solana&include=base_token&page=1`);

  const matches = searchResp.data || [];
  if (matches.length === 0) {
    throw new Error(`No active Solana pool found for "${tokenQuery}"`);
  }

  // Prefer exact symbol match with highest liquidity
  const exact = matches.filter((p) => {
    const baseSym = (p.attributes?.name || "").split("/")[0]?.trim().toUpperCase();
    return baseSym === upper;
  });
  const candidates = exact.length > 0 ? exact : matches;
  const best = [...candidates].sort(
    (a, b) => toNum(b.attributes?.reserve_in_usd) - toNum(a.attributes?.reserve_in_usd)
  )[0];
  return { pool: best, included: searchResp.included || [] };
}

async function fetchTopHolders(mint: string): Promise<{
  top10HolderPct: number | null;
  top1HolderPct: number | null;
  holdersSource: "coingecko_analyst_pro" | "unavailable";
}> {
  if (!isValidSolanaAddress(mint)) {
    return { top10HolderPct: null, top1HolderPct: null, holdersSource: "unavailable" };
  }
  try {
    const res = await fetchCgJson<{
      data?: {
        attributes?: {
          holders?: Array<{ percentage?: string | number }>;
        };
      };
    }>(`/onchain/networks/solana/tokens/${mint}/top_holders?holders=10`, 6000);

    const holders = res.data?.attributes?.holders || [];
    if (holders.length === 0) {
      return { top10HolderPct: null, top1HolderPct: null, holdersSource: "unavailable" };
    }
    const pcts = holders.map((h) => toNum(h.percentage)).filter((n) => n >= 0);
    const top1 = pcts[0] ?? 0;
    const top10 = pcts.slice(0, 10).reduce((acc, v) => acc + v, 0);
    return {
      top10HolderPct: Math.min(100, Number(top10.toFixed(2))),
      top1HolderPct: Math.min(100, Number(top1.toFixed(2))),
      holdersSource: "coingecko_analyst_pro",
    };
  } catch {
    return { top10HolderPct: null, top1HolderPct: null, holdersSource: "unavailable" };
  }
}

async function fetchSparkline24h(poolAddress: string): Promise<number[]> {
  if (!isValidSolanaAddress(poolAddress)) return [];
  try {
    const res = await fetchCgJson<{
      data?: { attributes?: { ohlcv_list?: number[][] } };
    }>(
      `/onchain/networks/solana/pools/${poolAddress}/ohlcv/hour?aggregate=1&limit=24&currency=usd`,
      6000
    );
    const rows = res.data?.attributes?.ohlcv_list || [];
    // CoinGecko returns newest first -> reverse to chronological order and take close price [4]
    return rows
      .slice(0, 24)
      .reverse()
      .map((r) => toNum(r[4]))
      .filter((n) => n > 0);
  } catch {
    return [];
  }
}

async function fetchSolanaMintAuthorities(mint: string): Promise<{
  mintAuthorityRevoked: boolean | null;
  freezeAuthorityRevoked: boolean | null;
  tokenProgram: string | null;
  decimals: number | null;
}> {
  if (!isValidSolanaAddress(mint)) {
    return {
      mintAuthorityRevoked: null,
      freezeAuthorityRevoked: null,
      tokenProgram: null,
      decimals: null,
    };
  }

  const rpcUrl = process.env.SOLANA_RPC_URL?.trim() || "https://api.mainnet-beta.solana.com";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getAccountInfo",
        params: [mint, { encoding: "jsonParsed" }],
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`RPC ${res.status}`);
    const json = (await res.json()) as {
      result?: {
        value?: {
          owner?: string;
          data?: {
            program?: string;
            parsed?: {
              info?: {
                mintAuthority?: string | null;
                freezeAuthority?: string | null;
                decimals?: number;
              };
            };
          };
        };
      };
    };

    const info = json.result?.value?.data?.parsed?.info;
    const owner = json.result?.value?.owner || null;
    if (!info) {
      return {
        mintAuthorityRevoked: null,
        freezeAuthorityRevoked: null,
        tokenProgram: owner,
        decimals: null,
      };
    }

    const programLabel =
      owner === "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
        ? "Token-2022"
        : owner === "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        ? "SPL Token"
        : json.result?.value?.data?.program || "SPL";

    return {
      mintAuthorityRevoked: info.mintAuthority === null,
      freezeAuthorityRevoked: info.freezeAuthority === null,
      tokenProgram: programLabel,
      decimals: typeof info.decimals === "number" ? info.decimals : null,
    };
  } catch {
    return {
      mintAuthorityRevoked: null,
      freezeAuthorityRevoked: null,
      tokenProgram: null,
      decimals: null,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJupiterQuote(
  outputMint: string,
  decimals: number | null
): Promise<MobileScanResult["jupiterQuote"]> {
  const swapUrl = `https://jup.ag/swap/SOL-${outputMint}`;
  if (!isValidSolanaAddress(outputMint) || outputMint === SOL_MINT) {
    return {
      inputSol: 0.1,
      estimatedOutTokens: null,
      priceImpactPct: null,
      routeLabel: null,
      swapUrl,
      available: false,
    };
  }

  const endpoints = [
    `https://lite-api.jup.ag/swap/v1/quote?inputMint=${SOL_MINT}&outputMint=${outputMint}&amount=${LAMPORTS_0_1_SOL.toString()}&slippageBps=100`,
    `https://api.jup.ag/swap/v1/quote?inputMint=${SOL_MINT}&outputMint=${outputMint}&amount=${LAMPORTS_0_1_SOL.toString()}&slippageBps=100`,
  ];

  for (const url of endpoints) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        outAmount?: string;
        priceImpactPct?: string | number;
        routePlan?: Array<{ swapInfo?: { label?: string } }>;
      };
      if (!data.outAmount) continue;

      const dec = decimals ?? 6;
      const rawBig = BigInt(data.outAmount);
      const divisor = BigInt(10) ** BigInt(Math.min(12, Math.max(0, dec)));
      const whole = rawBig / divisor;
      const frac = rawBig % divisor;
      const fracStr = frac.toString().padStart(Math.min(12, Math.max(0, dec)), "0").slice(0, 2);
      const formatted = whole >= BigInt(1000) ? whole.toLocaleString("en-US") : `${whole.toString()}.${fracStr}`;

      const impactRaw = Math.abs(toNum(data.priceImpactPct) * 100);
      const routeLabel = data.routePlan?.[0]?.swapInfo?.label || "Jupiter Aggregated Route";

      return {
        inputSol: 0.1,
        estimatedOutTokens: formatted,
        priceImpactPct: Number(impactRaw.toFixed(3)),
        routeLabel,
        swapUrl,
        available: true,
      };
    } catch {
      continue;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    inputSol: 0.1,
    estimatedOutTokens: null,
    priceImpactPct: null,
    routeLabel: null,
    swapUrl,
    available: false,
  };
}

function formatCompactUsd(n: number): string {
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

function formatPriceUsd(p: number): string {
  if (!Number.isFinite(p) || p <= 0) return "$0.00";
  if (p < 0.0001) return `$${p.toFixed(8)}`;
  if (p < 0.01) return `$${p.toFixed(6)}`;
  if (p < 1) return `$${p.toFixed(4)}`;
  return `$${p.toFixed(2)}`;
}

function buildSafetyEvaluation(
  token: MobileScanResult["token"],
  onchain: MobileScanResult["onchain"],
  jupiter: MobileScanResult["jupiterQuote"]
): {
  verdict: VerdictLevel;
  safetyScore: number;
  headline: string;
  summary: string;
  checks: SafetyCheckItem[];
} {
  let score = 100;
  let hardDanger = false;
  const checks: SafetyCheckItem[] = [];

  // 1. Liquidity Depth Check
  if (token.liquidityUsd >= 250_000) {
    checks.push({
      id: "liquidity",
      label: "Pool Liquidity Depth",
      status: "SAFE",
      value: formatCompactUsd(token.liquidityUsd),
      explanation: "Deep on-chain liquidity; low risk of sudden rug pull or exit trap.",
    });
  } else if (token.liquidityUsd >= 25_000) {
    score -= 18;
    checks.push({
      id: "liquidity",
      label: "Pool Liquidity Depth",
      status: "CAUTION",
      value: formatCompactUsd(token.liquidityUsd),
      explanation: "Mid-tier long-tail liquidity; keep swap sizes small to avoid slippage.",
    });
  } else {
    score -= 42;
    hardDanger = true;
    checks.push({
      id: "liquidity",
      label: "Pool Liquidity Depth",
      status: "DANGER",
      value: formatCompactUsd(token.liquidityUsd),
      explanation: "Critically thin liquidity (<$25K). High rug-pull or exit-trap hazard.",
    });
  }

  // 2. Solana RPC Freeze & Mint Authority Check
  if (onchain.freezeAuthorityRevoked === false) {
    score -= 35;
    hardDanger = true;
    checks.push({
      id: "authorities",
      label: "Mint & Freeze Authority",
      status: "DANGER",
      value: "Freeze Active",
      explanation: "Creator can freeze holder wallets on Solana Mainnet (honeypot risk).",
    });
  } else if (onchain.mintAuthorityRevoked === false) {
    score -= 20;
    checks.push({
      id: "authorities",
      label: "Mint & Freeze Authority",
      status: "CAUTION",
      value: "Mint Active / Freeze Revoked",
      explanation: "Supply is not capped; creator can mint additional tokens.",
    });
  } else if (onchain.mintAuthorityRevoked === true && onchain.freezeAuthorityRevoked === true) {
    checks.push({
      id: "authorities",
      label: "Mint & Freeze Authority",
      status: "SAFE",
      value: "Both Revoked",
      explanation: `Verified on Solana Mainnet RPC (${onchain.tokenProgram || "SPL"}): fixed supply & non-freezable.`,
    });
  } else {
    score -= 8;
    checks.push({
      id: "authorities",
      label: "Mint & Freeze Authority",
      status: "CAUTION",
      value: "Unverified",
      explanation: "RPC metadata unavailable; verify mint authority before large swaps.",
    });
  }

  // 3. CoinGecko Analyst Pro Top 10 Whale Concentration
  if (onchain.top10HolderPct !== null) {
    if (onchain.top10HolderPct <= 35) {
      checks.push({
        id: "whales",
        label: "Top 10 Holder Control",
        status: "SAFE",
        value: `${onchain.top10HolderPct.toFixed(1)}%`,
        explanation: "Well-distributed holder base verified via CoinGecko Analyst Pro top_holders.",
      });
    } else if (onchain.top10HolderPct <= 60) {
      score -= 14;
      checks.push({
        id: "whales",
        label: "Top 10 Holder Control",
        status: "CAUTION",
        value: `${onchain.top10HolderPct.toFixed(1)}%`,
        explanation: "Moderate whale/LP concentration; watch for large single-wallet dumps.",
      });
    } else {
      score -= token.liquidityUsd >= 1_000_000 ? 16 : 28;
      if (onchain.top10HolderPct > 80 && token.liquidityUsd < 1_000_000) hardDanger = true;
      checks.push({
        id: "whales",
        label: "Top 10 Holder Control",
        status: token.liquidityUsd >= 1_000_000 ? "CAUTION" : "DANGER",
        value: `${onchain.top10HolderPct.toFixed(1)}%`,
        explanation:
          token.liquidityUsd >= 1_000_000
            ? "Top 10 wallets hold >60% (often DAO treasury or CEX vaults on large-cap tokens)."
            : "Heavy insider/whale control (>60% held by top 10 wallets).",
      });
    }
  } else {
    score -= 5;
    checks.push({
      id: "whales",
      label: "Top 10 Holder Control",
      status: "CAUTION",
      value: "Pending Index",
      explanation: "Newly indexed long-tail mint; holder distribution not yet populated.",
    });
  }

  // 4. Live Jupiter 0.1 SOL Execution Slippage
  if (jupiter.available && jupiter.priceImpactPct !== null) {
    if (jupiter.priceImpactPct <= 1.0) {
      checks.push({
        id: "jupiter",
        label: "0.1 SOL Swap Impact",
        status: "SAFE",
        value: `${jupiter.priceImpactPct.toFixed(2)}% via ${jupiter.routeLabel}`,
        explanation: "Clean Jupiter exit route confirmed with minimal slippage.",
      });
    } else if (jupiter.priceImpactPct <= 4.0) {
      score -= 12;
      checks.push({
        id: "jupiter",
        label: "0.1 SOL Swap Impact",
        status: "CAUTION",
        value: `${jupiter.priceImpactPct.toFixed(2)}%`,
        explanation: "Noticeable price impact even for a 0.1 SOL trade.",
      });
    } else {
      score -= 25;
      hardDanger = true;
      checks.push({
        id: "jupiter",
        label: "0.1 SOL Swap Impact",
        status: "DANGER",
        value: `${jupiter.priceImpactPct.toFixed(2)}%`,
        explanation: "Severe slippage (>4% on 0.1 SOL); exiting position will be costly.",
      });
    }
  } else {
    score -= 10;
    checks.push({
      id: "jupiter",
      label: "0.1 SOL Swap Impact",
      status: "CAUTION",
      value: "No Direct Route",
      explanation: "Jupiter could not simulate a 0.1 SOL swap route right now.",
    });
  }

  // 5. Trading Balance & Pool Maturity
  const totalTx = token.buys24h + token.sells24h;
  const sellRatio = totalTx > 0 ? token.sells24h / totalTx : 0.5;
  const ageHrs = token.poolAgeHours;

  if (totalTx >= 50 && sellRatio >= 0.15 && (ageHrs === null || ageHrs >= 24)) {
    checks.push({
      id: "activity",
      label: "Organic Flow & Pool Age",
      status: "SAFE",
      value: `${token.buys24h}B / ${token.sells24h}S (24h)`,
      explanation:
        ageHrs !== null
          ? `Active two-way market; pool live for ${Math.round(ageHrs / 24)}d.`
          : "Healthy two-way buy/sell activity on Solana DEX.",
    });
  } else if (totalTx >= 10 && sellRatio >= 0.05) {
    score -= 10;
    checks.push({
      id: "activity",
      label: "Organic Flow & Pool Age",
      status: "CAUTION",
      value: `${token.buys24h}B / ${token.sells24h}S`,
      explanation:
        ageHrs !== null && ageHrs < 24
          ? `Very fresh pool (${ageHrs.toFixed(1)}h old) — peak long-tail mortality window.`
          : "Thin or skewed order flow over the last 24h.",
    });
  } else {
    score -= 20;
    checks.push({
      id: "activity",
      label: "Organic Flow & Pool Age",
      status: "DANGER",
      value: `${token.buys24h}B / ${token.sells24h}S`,
      explanation: "Near-zero sells or dead pool — possible honeypot or abandoned pair.",
    });
  }

  const clampedScore = Math.max(0, Math.min(100, score));
  let verdict: VerdictLevel = "SAFE";
  if (hardDanger || clampedScore < 50) {
    verdict = "DANGER";
  } else if (clampedScore < 78) {
    verdict = "CAUTION";
  }

  const headline =
    verdict === "SAFE"
      ? `${token.symbol} Passed Pre-Swap Shield`
      : verdict === "CAUTION"
      ? `${token.symbol} Needs Caution Before Swap`
      : `High Risk Detected on ${token.symbol}`;

  const summary =
    verdict === "SAFE"
      ? `Deep liquidity (${formatCompactUsd(token.liquidityUsd)}), clean Solana authorities, and verified Jupiter route.`
      : verdict === "CAUTION"
      ? `Review whale concentration, pool age, or authority flags before signing on Seeker.`
      : `Critical rug/honeypot/liquidity risk detected. Double-check before approving any transaction.`;

  return { verdict, safetyScore: clampedScore, headline, summary, checks };
}

export async function runMobileScan(rawQuery: string): Promise<MobileScanResult> {
  const parsed = parseScanInput(rawQuery);
  if (!parsed) {
    throw new Error("Invalid QR code, Solana address, or token symbol.");
  }

  const cacheKey = `scan:${parsed.tokenQuery.toLowerCase()}`;
  const cached = cacheGet<MobileScanResult>(cacheKey);
  if (cached && !cached.stale) {
    return {
      ...cached.hit,
      parsedInput: parsed,
      meta: { ...cached.hit.meta, stale: false },
    };
  }

  const cfg = getCoinGeckoConfig();
  try {
    const { pool, included } = await resolvePoolForQuery(parsed.tokenQuery);
    const token = parsePoolMeta(pool, included);

    // Parallel forensic fan-out: Analyst Pro top_holders + 24h OHLCV sparkline + Solana Mainnet RPC
    const [holders, sparkline24h, rpcAuth] = await Promise.all([
      fetchTopHolders(token.mint),
      fetchSparkline24h(token.poolAddress),
      fetchSolanaMintAuthorities(token.mint),
    ]);

    const jupiterQuote = await fetchJupiterQuote(token.mint, rpcAuth.decimals);

    const onchain: MobileScanResult["onchain"] = {
      ...rpcAuth,
      ...holders,
    };

    const evaluation = buildSafetyEvaluation(token, onchain, jupiterQuote);
    const result: MobileScanResult = {
      ...evaluation,
      token,
      onchain,
      jupiterQuote,
      sparkline24h,
      parsedInput: parsed,
      meta: {
        fetchedAt: new Date().toISOString(),
        stale: false,
        dataTier: cfg.dataTier,
        attribution: "Powered by CoinGecko API",
      },
    };

    cacheSet(cacheKey, result, 45_000);
    return result;
  } catch (err) {
    if (cached) {
      return {
        ...cached.hit,
        parsedInput: parsed,
        meta: {
          ...cached.hit.meta,
          stale: true,
        },
      };
    }
    throw err;
  }
}

export async function runMobileTrending(): Promise<MobileTrendingResponse> {
  const cacheKey = "trending:solana:v1";
  const cached = cacheGet<MobileTrendingResponse>(cacheKey);
  if (cached && !cached.stale) {
    return cached.hit;
  }

  const cfg = getCoinGeckoConfig();
  try {
    const [trendingRes, megaRes] = await Promise.all([
      fetchCgJson<{ data?: RawCgPool[]; included?: RawCgIncluded[] }>(
        "/onchain/networks/solana/trending_pools?include=base_token&page=1"
      ),
      fetchCgJson<{ data?: RawCgPool[]; included?: RawCgIncluded[] }>(
        "/onchain/pools/megafilter?networks=solana&sort=h24_volume_usd_desc&page=1"
      ).catch(() => ({ data: [], included: [] })),
    ]);

    const included = [...(trendingRes.included || []), ...(megaRes.included || [])];
    const combined = [...(trendingRes.data || []), ...(megaRes.data || [])];
    const seenMints = new Set<string>();
    const items: MobileTrendingItem[] = [];

    for (const pool of combined) {
      const t = parsePoolMeta(pool, included);
      if (!t.mint || seenMints.has(t.mint)) continue;
      if (["USDC", "USDT", "SOL", "WSOL", "USDS", "USD1", "USDG"].includes(t.symbol.toUpperCase())) {
        continue;
      }
      seenMints.add(t.mint);

      let quickScore = 88;
      let riskTag = "Verified Depth";
      if (t.liquidityUsd < 25_000) {
        quickScore -= 48;
        riskTag = "Thin Liquidity";
      } else if (t.liquidityUsd < 150_000) {
        quickScore -= 18;
        riskTag = "Long-Tail Mid";
      }
      if (t.poolAgeHours !== null && t.poolAgeHours < 24) {
        quickScore -= 15;
        riskTag = "Fresh <24h";
      }
      if (t.priceChange24h < -35) {
        quickScore -= 14;
        riskTag = "Sharp Dump";
      }

      const clamped = Math.max(10, Math.min(98, quickScore));
      const quickVerdict: VerdictLevel =
        clamped < 50 ? "DANGER" : clamped < 75 ? "CAUTION" : "SAFE";

      items.push({
        name: t.name,
        symbol: t.symbol,
        mint: t.mint,
        poolAddress: t.poolAddress,
        dex: t.dex,
        priceUsd: t.priceUsd,
        priceChange24h: t.priceChange24h,
        volume24hUsd: t.volume24hUsd,
        liquidityUsd: t.liquidityUsd,
        buys24h: t.buys24h,
        sells24h: t.sells24h,
        poolAgeHours: t.poolAgeHours,
        quickVerdict,
        quickScore: clamped,
        riskTag,
      });

      if (items.length >= 16) break;
    }

    const payload: MobileTrendingResponse = {
      items,
      meta: {
        fetchedAt: new Date().toISOString(),
        stale: false,
        dataTier: cfg.dataTier,
        attribution: "Powered by CoinGecko API",
      },
    };
    cacheSet(cacheKey, payload, 60_000);
    return payload;
  } catch (err) {
    if (cached) {
      return {
        ...cached.hit,
        meta: { ...cached.hit.meta, stale: true },
      };
    }
    throw err;
  }
}

export async function evaluateMobileAlerts(
  rules: AlertRuleInput[]
): Promise<{
  evaluatedAt: string;
  triggeredCount: number;
  results: AlertEvaluationItem[];
}> {
  const capped = rules.slice(0, 10);
  const uniqueMints = Array.from(
    new Set(capped.map((r) => r.mint.trim()).filter((m) => isValidSolanaAddress(m)))
  );

  const batchQuotes = new Map<
    string,
    { symbol: string; priceUsd: number; liquidityUsd: number }
  >();

  if (uniqueMints.length > 0) {
    const joined = uniqueMints.join(",");
    const cacheKey = `alerts-multi:${joined}`;
    const hit = cacheGet<Array<[string, { symbol: string; priceUsd: number; liquidityUsd: number }]>>(cacheKey);
    if (hit && !hit.stale) {
      for (const [k, v] of hit.hit) batchQuotes.set(k, v);
    } else {
      try {
        const multiRes = await fetchCgJson<{
          data?: Array<{
            attributes?: {
              address?: string;
              symbol?: string;
              price_usd?: string | null;
              total_reserve_in_usd?: string | null;
            };
          }>;
        }>(`/onchain/networks/solana/tokens/multi/${encodeURIComponent(joined)}`, 7000);

        for (const item of multiRes.data || []) {
          const addr = item.attributes?.address;
          if (!addr) continue;
          const cleanSym = (item.attributes?.symbol || "TOKEN")
            .replace(/[\r\n\t\x00-\x1f\x7f]/g, " ")
            .trim()
            .slice(0, 20);
          batchQuotes.set(addr, {
            symbol: cleanSym || "TOKEN",
            priceUsd: toNum(item.attributes?.price_usd),
            liquidityUsd: toNum(item.attributes?.total_reserve_in_usd),
          });
        }
        cacheSet(cacheKey, Array.from(batchQuotes.entries()), 30_000);
      } catch {
        // Fallback: individual rules without batch data report gracefully below
      }
    }
  }

  const results: AlertEvaluationItem[] = capped.map((rule): AlertEvaluationItem => {
    const quote = batchQuotes.get(rule.mint.trim());
    const safeRuleSymbol = (rule.symbol || "TOKEN")
      .replace(/[\r\n\t\x00-\x1f\x7f]/g, " ")
      .trim()
      .slice(0, 20) || "TOKEN";

    if (!quote || quote.priceUsd <= 0) {
      return {
        id: rule.id,
        mint: rule.mint,
        symbol: quote?.symbol || safeRuleSymbol,
        currentPriceUsd: null,
        currentLiquidityUsd: null,
        triggered: false,
        severity: "INFO",
        reason: "Unable to refresh quote right now.",
      };
    }

    const price = quote.priceUsd;
    const liq = quote.liquidityUsd;
    const sym = quote.symbol || safeRuleSymbol;

    if (
      typeof rule.minLiquidityUsd === "number" &&
      rule.minLiquidityUsd > 0 &&
      liq < rule.minLiquidityUsd
    ) {
      return {
        id: rule.id,
        mint: rule.mint,
        symbol: sym,
        currentPriceUsd: price,
        currentLiquidityUsd: liq,
        triggered: true,
        severity: "CRITICAL",
        reason: `RUG-DROP ALERT: ${sym} liquidity fell to ${formatCompactUsd(liq)} (below ${formatCompactUsd(rule.minLiquidityUsd)} floor)!`,
      };
    }

    if (
      typeof rule.targetPriceAboveUsd === "number" &&
      rule.targetPriceAboveUsd > 0 &&
      price >= rule.targetPriceAboveUsd
    ) {
      return {
        id: rule.id,
        mint: rule.mint,
        symbol: sym,
        currentPriceUsd: price,
        currentLiquidityUsd: liq,
        triggered: true,
        severity: "INFO",
        reason: `TARGET HIT: ${sym} broke above ${formatPriceUsd(rule.targetPriceAboveUsd)} (now ${formatPriceUsd(price)}).`,
      };
    }

    if (
      typeof rule.targetPriceBelowUsd === "number" &&
      rule.targetPriceBelowUsd > 0 &&
      price <= rule.targetPriceBelowUsd
    ) {
      return {
        id: rule.id,
        mint: rule.mint,
        symbol: sym,
        currentPriceUsd: price,
        currentLiquidityUsd: liq,
        triggered: true,
        severity: "WARNING",
        reason: `PRICE DROP: ${sym} fell below ${formatPriceUsd(rule.targetPriceBelowUsd)} (now ${formatPriceUsd(price)}).`,
      };
    }

    return {
      id: rule.id,
      mint: rule.mint,
      symbol: sym,
      currentPriceUsd: price,
      currentLiquidityUsd: liq,
      triggered: false,
      severity: "INFO",
      reason: `Monitoring ${sym} at ${formatPriceUsd(price)} (Liq ${formatCompactUsd(liq)}).`,
    };
  });

  return {
    evaluatedAt: new Date().toISOString(),
    triggeredCount: results.filter((r) => r.triggered).length,
    results,
  };
}

const SPL_TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM_ID = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const RENT_EXEMPT_TOKEN_ACCOUNT_SOL = 0.00203928;

interface RpcTokenAccountValue {
  account?: {
    data?: {
      parsed?: {
        info?: {
          mint?: string;
          tokenAmount?: {
            uiAmount?: number | null;
            amount?: string;
          };
        };
      };
    };
  };
}

async function solanaRpcCall<T>(method: string, params: unknown[]): Promise<T | null> {
  const rpcUrl = process.env.SOLANA_RPC_URL?.trim() || "https://api.mainnet-beta.solana.com";
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const res = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: ctrl.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: T };
    return json.result ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function runMobileWalletXray(
  walletAddress: string
): Promise<MobileWalletXrayResult> {
  if (!isValidSolanaAddress(walletAddress)) {
    throw new Error("Invalid Base58 Solana wallet address.");
  }

  const cacheKey = `wallet:${walletAddress}`;
  const cached = cacheGet<MobileWalletXrayResult>(cacheKey);
  if (cached && !cached.stale) {
    return cached.hit;
  }

  const cfg = getCoinGeckoConfig();
  try {
    const [balRes, splRes, t22Res, solPriceRes] = await Promise.all([
      solanaRpcCall<{ value?: number }>("getBalance", [walletAddress]),
      solanaRpcCall<{ value?: RpcTokenAccountValue[] }>("getTokenAccountsByOwner", [
        walletAddress,
        { programId: SPL_TOKEN_PROGRAM_ID },
        { encoding: "jsonParsed" },
      ]),
      solanaRpcCall<{ value?: RpcTokenAccountValue[] }>("getTokenAccountsByOwner", [
        walletAddress,
        { programId: TOKEN_2022_PROGRAM_ID },
        { encoding: "jsonParsed" },
      ]),
      fetchCgJson<{ solana?: { usd?: number } }>("/simple/price?ids=solana&vs_currencies=usd", 5000).catch(
        () => ({ solana: { usd: 0 } })
      ),
    ]);

    const solBalance = Number(((balRes?.value ?? 0) / 1_000_000_000).toFixed(4));
    const solPriceUsd = toNum(solPriceRes?.solana?.usd, 0);

    const splAccounts = splRes?.value || [];
    const t22Accounts = t22Res?.value || [];

    let emptyAccountCount = 0;
    const activeMap = new Map<
      string,
      { mint: string; program: "SPL Token" | "Token-2022"; balanceUi: number }
    >();

    const ingest = (list: RpcTokenAccountValue[], program: "SPL Token" | "Token-2022") => {
      for (const item of list) {
        const info = item.account?.data?.parsed?.info;
        const mint = info?.mint;
        if (!mint) continue;
        const rawAmt = info?.tokenAmount?.amount || "0";
        const uiAmt = info?.tokenAmount?.uiAmount ?? 0;
        if (rawAmt === "0" || uiAmt <= 0) {
          emptyAccountCount += 1;
          continue;
        }
        const prev = activeMap.get(mint);
        if (prev) {
          prev.balanceUi += uiAmt;
        } else {
          activeMap.set(mint, { mint, program, balanceUi: uiAmt });
        }
      }
    };

    ingest(splAccounts, "SPL Token");
    ingest(t22Accounts, "Token-2022");

    const activeList = Array.from(activeMap.values()).slice(0, 18);

    // Batch CoinGecko Analyst Pro lookup for up to 18 active mints in 1 call!
    const cgTokenMap = new Map<
      string,
      { symbol: string; name: string; priceUsd: number; reserveUsd: number }
    >();

    if (activeList.length > 0) {
      const joined = activeList.map((a) => a.mint).join(",");
      try {
        const multiRes = await fetchCgJson<{
          data?: Array<{
            attributes?: {
              address?: string;
              symbol?: string;
              name?: string;
              price_usd?: string | null;
              total_reserve_in_usd?: string | null;
            };
          }>;
        }>(`/onchain/networks/solana/tokens/multi/${encodeURIComponent(joined)}`, 7000);

        for (const t of multiRes.data || []) {
          const addr = t.attributes?.address;
          if (!addr) continue;
          cgTokenMap.set(addr, {
            symbol: t.attributes?.symbol || "TOKEN",
            name: t.attributes?.name || "Unknown Token",
            priceUsd: toNum(t.attributes?.price_usd),
            reserveUsd: toNum(t.attributes?.total_reserve_in_usd),
          });
        }
      } catch {
        // Proceed gracefully; unindexed tokens show as DUST_OR_UNLISTED
      }
    }

    const holdings: WalletTokenHolding[] = activeList
      .map((a): WalletTokenHolding => {
        const cg = cgTokenMap.get(a.mint);
        if (!cg || cg.priceUsd <= 0 || cg.reserveUsd < 1000) {
          return {
            mint: a.mint,
            program: a.program,
            balanceUi: Number(a.balanceUi.toPrecision(6)),
            symbol: cg?.symbol || `${a.mint.slice(0, 4)}...`,
            name: cg?.name || (a.program === "Token-2022" ? "Token-2022 / Seeker Asset" : "Unlisted / Dust Token"),
            priceUsd: cg && cg.priceUsd > 0 ? cg.priceUsd : null,
            valueUsd: cg && cg.priceUsd > 0 ? Number((a.balanceUi * cg.priceUsd).toFixed(4)) : null,
            reserveUsd: cg ? cg.reserveUsd : 0,
            status: "DUST_OR_UNLISTED",
            note:
              a.program === "Token-2022"
                ? "Token-2022 asset (could be Seeker SGT/NFT or unindexed mint — verify before closing)."
                : "No liquid Solana DEX pool (<$1K reserve) — likely airdrop spam or dead dust.",
          };
        }

        const valUsd = Number((a.balanceUi * cg.priceUsd).toFixed(2));
        if (cg.reserveUsd < 50_000) {
          return {
            mint: a.mint,
            program: a.program,
            balanceUi: Number(a.balanceUi.toPrecision(6)),
            symbol: cg.symbol,
            name: cg.name,
            priceUsd: cg.priceUsd,
            valueUsd: valUsd,
            reserveUsd: cg.reserveUsd,
            status: "THIN_RISK",
            note: `Thin DEX liquidity (${formatCompactUsd(cg.reserveUsd)}) — check slippage before swapping.`,
          };
        }

        return {
          mint: a.mint,
          program: a.program,
          balanceUi: Number(a.balanceUi.toPrecision(6)),
          symbol: cg.symbol,
          name: cg.name,
          priceUsd: cg.priceUsd,
          valueUsd: valUsd,
          reserveUsd: cg.reserveUsd,
          status: "VERIFIED",
          note: `Liquid Solana market (${formatCompactUsd(cg.reserveUsd)} total DEX reserve).`,
        };
      })
      .sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1));

    const reclaimableSolRent = Number((emptyAccountCount * RENT_EXEMPT_TOKEN_ACCOUNT_SOL).toFixed(5));
    const reclaimableRentUsd = Number((reclaimableSolRent * solPriceUsd).toFixed(2));

    const result: MobileWalletXrayResult = {
      walletAddress,
      solBalance,
      solPriceUsd,
      splAccountCount: splAccounts.length,
      token2022AccountCount: t22Accounts.length,
      emptyAccountCount,
      reclaimableSolRent,
      reclaimableRentUsd,
      dustOrRiskCount: holdings.filter((h) => h.status !== "VERIFIED").length,
      verifiedCount: holdings.filter((h) => h.status === "VERIFIED").length,
      holdings,
      meta: {
        fetchedAt: new Date().toISOString(),
        stale: false,
        dataTier: cfg.dataTier,
        attribution: "Powered by CoinGecko API",
      },
    };

    cacheSet(cacheKey, result, 60_000);
    return result;
  } catch (err) {
    if (cached) {
      return {
        ...cached.hit,
        meta: { ...cached.hit.meta, stale: true },
      };
    }
    throw err;
  }
}
