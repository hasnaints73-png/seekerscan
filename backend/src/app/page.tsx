import QRCode from "qrcode";
import SeekerPortalClient from "@/components/SeekerPortalClient";
import { runMobileScan, runMobileTrending } from "@/lib/mobile-engine";

export const dynamic = "force-dynamic";

const REPO_URL = "https://github.com/hasnaints73-png/seekerscan";
const APK_DOWNLOAD_URL =
  "https://github.com/hasnaints73-png/seekerscan/releases/latest/download/SeekerScan-v1.0.apk";

const TEST_QR_SPECS = [
  {
    title: "1. BONK SPL Mint QR",
    subtitle: "Direct Base58 Solana mint address · Verified SAFE",
    payload: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  },
  {
    title: "2. Solana Pay Checkout QR",
    subtitle: "solana:<merchant>?spl-token=<JUP> URI parser test",
    payload:
      "solana:7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU?amount=25&spl-token=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN&label=Seeker%20Demo%20Cafe",
  },
  {
    title: "3. WIF Deep-Link QR",
    subtitle: "seekerscan://token/<mint> native Android intent test",
    payload: "seekerscan://token/EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
  },
];

export default async function HomePage() {
  const [apkQrDataUrl, testQrs, initialScan, trendingRes] = await Promise.all([
    QRCode.toDataURL(APK_DOWNLOAD_URL, { width: 220, margin: 1 }),
    Promise.all(
      TEST_QR_SPECS.map(async (spec) => ({
        ...spec,
        qrDataUrl: await QRCode.toDataURL(spec.payload, { width: 220, margin: 1 }),
      }))
    ),
    runMobileScan("BONK").catch(() => null),
    runMobileTrending().catch(() => ({
      items: [],
      meta: {
        fetchedAt: new Date().toISOString(),
        stale: false,
        dataTier: "CoinGecko Analyst Pro" as const,
        attribution: "Powered by CoinGecko API",
      },
    })),
  ]);

  return (
    <SeekerPortalClient
      apkDownloadUrl={APK_DOWNLOAD_URL}
      repoUrl={REPO_URL}
      apkQrDataUrl={apkQrDataUrl}
      testQrs={testQrs}
      initialScan={initialScan}
      initialTrending={trendingRes.items}
      dataTier={initialScan?.meta.dataTier || trendingRes.meta.dataTier}
    />
  );
}
