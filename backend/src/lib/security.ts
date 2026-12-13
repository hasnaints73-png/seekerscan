import { NextRequest } from "next/server";

const BASE58_REGEX = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SYMBOL_REGEX = /^[A-Za-z0-9$._\-\s]{1,48}$/;

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();
const MAX_BUCKETS = 1000;

export function getClientIp(req: NextRequest): string {
  const vercelIp = req.headers.get("x-vercel-forwarded-for");
  if (vercelIp) return vercelIp.split(",")[0].trim().slice(0, 64);
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim().slice(0, 64);
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  return "anonymous";
}

export function checkRateLimit(
  req: NextRequest,
  limit = 60,
  windowMs = 60_000,
  scope = "default"
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  const ip = `${scope}:${getClientIp(req)}`;

  if (rateBuckets.size > MAX_BUCKETS) {
    for (const [key, bucket] of rateBuckets.entries()) {
      if (bucket.resetAt <= now) rateBuckets.delete(key);
    }
    if (rateBuckets.size > MAX_BUCKETS) {
      const oldestKey = rateBuckets.keys().next().value;
      if (oldestKey) rateBuckets.delete(oldestKey);
    }
  }

  const existing = rateBuckets.get(ip);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1, retryAfterSec: 0 };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - existing.count),
    retryAfterSec: 0,
  };
}

export function isValidSolanaAddress(value: string): boolean {
  return BASE58_REGEX.test(value.trim());
}

export interface ParsedScanInput {
  rawInput: string;
  inputType: "solana_pay_uri" | "explorer_url" | "address" | "ticker";
  tokenQuery: string;
  solanaPayRecipient: string | null;
  solanaPayAmount: string | null;
  solanaPayLabel: string | null;
}

/**
 * Parses raw text scanned by the Seeker CameraX ML Kit QR scanner, NFC tag reader,
 * Android deep links, or manual search bar.
 */
export function parseScanInput(raw: string): ParsedScanInput | null {
  const trimmed = raw.trim().slice(0, 512);
  if (!trimmed) return null;

  // 1. Solana Pay URI: solana:<recipient>?amount=...&spl-token=<mint>&label=...
  if (trimmed.toLowerCase().startsWith("solana:")) {
    const withoutScheme = trimmed.slice(7).split("#")[0] || "";
    const qIdx = withoutScheme.indexOf("?");
    const pathPart = qIdx >= 0 ? withoutScheme.slice(0, qIdx) : withoutScheme;
    const queryPart = qIdx >= 0 ? withoutScheme.slice(qIdx + 1) : "";
    const recipient = pathPart.replace(/^\/+/, "").trim();
    const params = new URLSearchParams(queryPart);
    if (params.getAll("spl-token").length > 1 || params.getAll("amount").length > 1) {
      return null;
    }
    const splToken = params.get("spl-token")?.trim() || null;
    const amount = params.get("amount")?.trim() || null;
    const label = params.get("label")?.trim() || null;

    if (splToken !== null) {
      if (!isValidSolanaAddress(splToken)) return null;
      return {
        rawInput: trimmed,
        inputType: "solana_pay_uri",
        tokenQuery: splToken,
        solanaPayRecipient: isValidSolanaAddress(recipient) ? recipient : null,
        solanaPayAmount: amount,
        solanaPayLabel: label,
      };
    }

    if (isValidSolanaAddress(recipient)) {
      return {
        rawInput: trimmed,
        inputType: "solana_pay_uri",
        tokenQuery: recipient,
        solanaPayRecipient: recipient,
        solanaPayAmount: amount,
        solanaPayLabel: label,
      };
    }
    return null;
  }

  // 2. Custom deep link: seekerscan://token/<mint-or-ticker>
  if (trimmed.toLowerCase().startsWith("seekerscan://")) {
    const parts = trimmed.replace(/^seekerscan:\/\//i, "").split(/[/?#]+/).filter(Boolean);
    const candidate = parts[parts.length - 1] || "";
    if (candidate) {
      return {
        rawInput: trimmed,
        inputType: isValidSolanaAddress(candidate) ? "address" : "ticker",
        tokenQuery: candidate,
        solanaPayRecipient: null,
        solanaPayAmount: null,
        solanaPayLabel: null,
      };
    }
  }

  // 3. Common Solana URLs (DexScreener, Pump.fun, Birdeye, Solscan, Jupiter, CoinGecko)
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      // Jupiter swap URL e.g. /swap/SOL-<mint>
      const swapMatch = url.pathname.match(/\/swap\/[^/]+-([1-9A-HJ-NP-Za-km-z]{32,44})/);
      if (swapMatch?.[1] && isValidSolanaAddress(swapMatch[1])) {
        return {
          rawInput: trimmed,
          inputType: "explorer_url",
          tokenQuery: swapMatch[1],
          solanaPayRecipient: null,
          solanaPayAmount: null,
          solanaPayLabel: url.hostname,
        };
      }
      // Query parameter token / mint / address
      for (const key of ["spl-token", "mint", "token", "address", "outputMint"]) {
        const val = url.searchParams.get(key)?.trim();
        if (val && isValidSolanaAddress(val)) {
          return {
            rawInput: trimmed,
            inputType: "explorer_url",
            tokenQuery: val,
            solanaPayRecipient: null,
            solanaPayAmount: null,
            solanaPayLabel: url.hostname,
          };
        }
      }
      // Path segments containing a valid Base58 address
      const segments = url.pathname.split("/").filter(Boolean).reverse();
      for (const seg of segments) {
        if (isValidSolanaAddress(seg)) {
          return {
            rawInput: trimmed,
            inputType: "explorer_url",
            tokenQuery: seg,
            solanaPayRecipient: null,
            solanaPayAmount: null,
            solanaPayLabel: url.hostname,
          };
        }
      }
    } catch {
      return null;
    }
  }

  // 4. Direct Base58 mint or pool address
  if (isValidSolanaAddress(trimmed)) {
    return {
      rawInput: trimmed,
      inputType: "address",
      tokenQuery: trimmed,
      solanaPayRecipient: null,
      solanaPayAmount: null,
      solanaPayLabel: null,
    };
  }

  // 5. Ticker or token name (e.g. BONK, $WIF, JUP)
  const cleaned = trimmed.replace(/^\$+/, "").trim();
  if (cleaned && SYMBOL_REGEX.test(cleaned)) {
    return {
      rawInput: trimmed,
      inputType: "ticker",
      tokenQuery: cleaned,
      solanaPayRecipient: null,
      solanaPayAmount: null,
      solanaPayLabel: null,
    };
  }

  return null;
}

export function sanitizePublicError(err: unknown): string {
  if (err instanceof Error) {
    // Strip any accidental key patterns or URLs
    const msg = err.message
      .replace(/CG-[A-Za-z0-9_-]+/g, "[redacted]")
      .replace(/https?:\/\/\S+/g, "[endpoint]");
    if (msg.length > 0 && msg.length <= 160) return msg;
  }
  return "Live market scan temporarily unavailable. Please retry in a few seconds.";
}
