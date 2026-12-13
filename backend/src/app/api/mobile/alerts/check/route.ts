import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, isValidSolanaAddress, sanitizePublicError } from "@/lib/security";
import { AlertRuleInput, evaluateMobileAlerts } from "@/lib/mobile-engine";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function POST(req: NextRequest) {
  const rate = checkRateLimit(req, 8, 60_000, "alerts-check");
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  let body: { rules?: unknown };
  try {
    const cl = Number(req.headers.get("content-length") || 0);
    if (Number.isFinite(cl) && cl > 16_384) {
      return NextResponse.json({ error: "Payload too large." }, { status: 413 });
    }
    const text = await req.text();
    if (text.length > 16_384) {
      return NextResponse.json({ error: "Payload too large." }, { status: 413 });
    }
    body = JSON.parse(text) as { rules?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!Array.isArray(body.rules) || body.rules.length === 0) {
    return NextResponse.json(
      { error: "Provide a non-empty rules array." },
      { status: 400 }
    );
  }

  const sanitizedRules: AlertRuleInput[] = [];
  for (const item of body.rules.slice(0, 10)) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === "string" ? rec.id.slice(0, 64) : "";
    const mint = typeof rec.mint === "string" ? rec.mint.trim() : "";
    const symbol = typeof rec.symbol === "string" ? rec.symbol.slice(0, 24) : "TOKEN";
    if (!id || !isValidSolanaAddress(mint)) continue;

    sanitizedRules.push({
      id,
      mint,
      symbol,
      targetPriceAboveUsd:
        typeof rec.targetPriceAboveUsd === "number" && Number.isFinite(rec.targetPriceAboveUsd)
          ? rec.targetPriceAboveUsd
          : null,
      targetPriceBelowUsd:
        typeof rec.targetPriceBelowUsd === "number" && Number.isFinite(rec.targetPriceBelowUsd)
          ? rec.targetPriceBelowUsd
          : null,
      minLiquidityUsd:
        typeof rec.minLiquidityUsd === "number" && Number.isFinite(rec.minLiquidityUsd)
          ? rec.minLiquidityUsd
          : null,
    });
  }

  if (sanitizedRules.length === 0) {
    return NextResponse.json(
      { error: "No valid Solana mint alert rules found." },
      { status: 400 }
    );
  }

  try {
    const report = await evaluateMobileAlerts(sanitizedRules);
    return NextResponse.json(report, { status: 200 });
  } catch (err) {
    return NextResponse.json({ error: sanitizePublicError(err) }, { status: 502 });
  }
}
