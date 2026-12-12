import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, sanitizePublicError } from "@/lib/security";
import { runMobileScan } from "@/lib/mobile-engine";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function GET(req: NextRequest) {
  const rate = checkRateLimit(req, 60, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before scanning again." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  const query = req.nextUrl.searchParams.get("query")?.trim() || "";
  if (!query || query.length > 512) {
    return NextResponse.json(
      { error: "Provide a valid Solana mint, pool address, ticker, or solana: QR URI in ?query=." },
      { status: 400 }
    );
  }

  try {
    const result = await runMobileScan(query);
    return NextResponse.json(result, {
      status: 200,
      headers: { "X-RateLimit-Remaining": String(rate.remaining) },
    });
  } catch (err) {
    const message = sanitizePublicError(err);
    const isNotFound = message.toLowerCase().includes("no active solana pool") ||
      message.toLowerCase().includes("invalid qr");
    return NextResponse.json(
      { error: message },
      { status: isNotFound ? 404 : 502 }
    );
  }
}
