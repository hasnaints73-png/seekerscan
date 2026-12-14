# SeekerScan — Native Solana Seeker QR & NFC Pre-Swap Safety Scanner

**Track 5: Seeker Mobile Apps with CoinGecko Data** (*Long Tail: a CoinGecko API Hackathon on Solana*)

- **Download Signed Native Android APK (`v1.0.0`, 34 MB):** https://github.com/hasnaints73-png/seekerscan/releases/latest/download/SeekerScan-v1.0.apk
- **Live Companion Portal, Judge QR Test Bench & Proxy:** https://seekerscan.vercel.app/
- **Data Attribution:** Powered by [CoinGecko API](https://www.coingecko.com/en/api) (Analyst Pro on-chain endpoints) + Solana Mainnet RPC + Jupiter Quote API
- **Security:** Zero CoinGecko API keys in APK (`classes.dex` CI-verified), Cloudflare `security-audit` hardened (strict Solana Pay `#fragment`/duplicate-param/NDEF parsing with JUnit 4 tests, batched `/tokens/multi` alerts, HTTPS-only proxy, persistent CI release keystore)

SeekerScan is a **100% native Kotlin + Jetpack Compose Android app** built specifically for **Solana Seeker** hardware, paired with a hardened Next.js mobile API proxy so **zero CoinGecko API keys are ever shipped inside the `.apk`**.

---

## Why Native Seeker Mobile (Not a Web Wrapper)

| Native Hardware / OS Capability | How SeekerScan Uses It |
|---|---|
| **CameraX 1.4 + ML Kit Barcode Scanning** | Live back-camera QR viewfinder scanning SPL mints, `solana:` Pay checkout QRs, `seekerscan://` deep links, and DexScreener/Jupiter/Pump.fun URLs with haptic buzz (`VibrationEffect`). |
| **NFC Tap-to-Scan (`NfcAdapter`)** | Foreground NDEF dispatch reads any Solana token or `solana:` URI NFC card/sticker and opens the Safety HUD in 1 second. |
| **Solana Mobile Wallet Adapter 2.0** | Native `com.solanamobile:mobile-wallet-adapter-clientlib-ktx:2.0.5` targeting `Solana.Mainnet` for Seeker Seed Vault / Phantom Mobile / Solflare Mobile authorization & Ed25519 signed Safety Receipts (`signMessagesDetached`). |
| **WorkManager 15-Min Rug-Drop Push Alerts** | Periodic background `CoroutineWorker` polls `/api/mobile/alerts/check` and fires high-priority Android status-bar `NotificationCompat` alerts that deep-link straight back to the alerted token. |
| **SPL + Token-2022 Wallet Dust & SOL Rent X-Ray** | Read-only watch mode or MWA 2.0 wallet audit (`/api/mobile/wallet`) counting empty zero-balance token accounts with **Reclaimable SOL Rent (`0.00203928 SOL`/account)** and classifying active holdings via CoinGecko Analyst Pro `/tokens/multi` into liquid vs. unsolicited dust/scam drops. |
| **Native Jetpack Compose `Canvas` Sparkline** | Renders CoinGecko 24h hourly OHLCV candles directly on GPU canvas with zero WebView overhead. |

---

## Architecture (Zero API Keys in APK)

```text
[Solana Seeker Native Kotlin APK]
  ├── CameraX + ML Kit QR / NFC / Deep Links (solana:, seekerscan://)
  ├── Mobile Wallet Adapter 2.0 (Seed Vault / Phantom / Solflare)
  ├── WorkManager 15-Min Background Rug-Drop Push Monitor
  └── HTTPS Only (No API Keys) ──▶ [SeekerScan Next.js Proxy on Vercel]
                                     ├── CoinGecko Analyst Pro:
                                     │   ├── /onchain/networks/solana/tokens/{mint}/top_holders
                                     │   ├── /onchain/networks/solana/pools/{pool}/ohlcv/hour
                                     │   ├── /onchain/networks/solana/trending_pools
                                     │   └── /onchain/pools/megafilter?networks=solana
                                     ├── Solana Mainnet RPC (Mint & Freeze Authority check)
                                     └── Jupiter Quote API (Live 0.1 SOL Price Impact)
```

---

## Repository Layout

- `android/` — Native Kotlin + Jetpack Compose Android app (`com.seekerscan.app`, `minSdk 26`, `targetSdk 35`) + JUnit 4 unit tests (`Base58Test`, `SolanaInputParserTest`)
- `backend/` — Hardened Next.js 16 Mobile API proxy + Interactive Seeker Companion Portal & Judge Live Camera QR Test Bench
- `.github/workflows/build-apk.yml` — Automated CI that runs JVM unit tests, compiles & signs `SeekerScan-v1.0.apk`, verifies `apksigner` + zero-API-key-in-APK security assertion, and publishes to GitHub Releases

---

## Install on Solana Seeker / Android

1. Download the CI-signed APK from **GitHub Releases**:  
   `https://github.com/hasnaints73-png/seekerscan/releases/latest/download/SeekerScan-v1.0.apk`
2. Sideload onto your Solana Seeker phone (or drag-and-drop onto an Android Studio emulator).
3. Open our live Companion Portal and point SeekerScan's CameraX scanner at the **Judge Live Camera Test Bench** QR codes!

---

## Local Development

### Backend Proxy
```bash
cd backend
cp .env.example .env.local   # add your COINGECKO_API_KEY
npm install
npm run dev
```

### Android App
```bash
cd android
gradle testDebugUnitTest
gradle assembleDebug
```

---

## Attribution

Market pricing, pool reserves, 24h hourly OHLCV sparklines, trending long-tail feeds, and Top 10 holder distribution are **Powered by CoinGecko API** (`https://www.coingecko.com/en/api`).
