import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, sanitizePublicError } from "@/lib/security";
import { runMobileTrending } from "@/lib/mobile-engine";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204 });
}

export async function GET(req: NextRequest) {
  const rate = checkRateLimit(req, 45, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
    );
  }

  try {
    const data = await runMobileTrending();
    return NextResponse.json(data, {
      status: 200,
      headers: { "X-RateLimit-Remaining": String(rate.remaining) },
    });
  } catch (err) {
    return NextResponse.json(
      { error: sanitizePublicError(err) },
      { status: 502 }
    );
  }
}
