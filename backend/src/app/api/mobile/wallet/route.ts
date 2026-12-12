import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, isValidSolanaAddress, sanitizePublicError } from "@/lib/security";
import { runMobileWalletXray } from "@/lib/mobile-engine";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function GET(req: NextRequest) {
  const rate = checkRateLimit(req, 35, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before scanning another wallet." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const address = req.nextUrl.searchParams.get("address")?.trim() || "";
  if (!isValidSolanaAddress(address)) {
    return NextResponse.json(
      { error: "Provide a valid Base58 Solana wallet address in ?address=." },
      { status: 400 }
    );
  }

  try {
    const report = await runMobileWalletXray(address);
    return NextResponse.json(report, {
      status: 200,
      headers: { "X-RateLimit-Remaining": String(rate.remaining) },
    });
  } catch (err) {
    return NextResponse.json({ error: sanitizePublicError(err) }, { status: 502 });
  }
}
