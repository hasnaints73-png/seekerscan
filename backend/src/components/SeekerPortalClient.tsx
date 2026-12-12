"use client";

import React, { useEffect, useState } from "react";
import {
  Bell,
  Camera,
  CheckCircle2,
  Download,
  ExternalLink,
  Nfc,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Smartphone,
  Sparkles,
  Wallet,
  Zap,
} from "lucide-react";
import type {
  MobileScanResult,
  MobileTrendingItem,
  MobileWalletXrayResult,
} from "@/lib/mobile-engine";

interface TestQrCard {
  title: string;
  subtitle: string;
  payload: string;
  qrDataUrl: string;
}

interface Props {
  apkDownloadUrl: string;
  repoUrl: string;
  apkQrDataUrl: string;
  testQrs: TestQrCard[];
  initialScan: MobileScanResult | null;
  initialTrending: MobileTrendingItem[];
  dataTier: string;
}

function fmtUsd(n: number): string {
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(2)}`;
}

function fmtPrice(p: number): string {
  if (p <= 0) return "$0.00";
  if (p < 0.0001) return `$${p.toFixed(8)}`;
  if (p < 0.01) return `$${p.toFixed(6)}`;
  if (p < 1) return `$${p.toFixed(4)}`;
  return `$${p.toFixed(2)}`;
}

function MiniSparkline({ points, positive }: { points: number[]; positive: boolean }) {
  if (!points || points.length < 2) {
    return (
      <div className="h-14 flex items-center justify-center text-[11px] text-slate-500 border border-white/5 rounded-xl bg-black/30">
        24h hourly sparkline warming up
      </div>
    );
  }
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const width = 260;
  const height = 52;
  const coords = points
    .map((v, i) => {
      const x = (i / (points.length - 1)) * (width - 8) + 4;
      const y = height - 6 - ((v - min) / span) * (height - 12);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const stroke = positive ? "#14F195" : "#FB7185";
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-14 rounded-xl bg-black/40 border border-white/10"
      aria-label="24h price sparkline"
    >
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
}

export default function SeekerPortalClient({
  apkDownloadUrl,
  repoUrl,
  apkQrDataUrl,
  testQrs,
  initialScan,
  initialTrending,
  dataTier,
}: Props) {
  const [phoneTab, setPhoneTab] = useState<"scan" | "discover" | "alerts" | "wallet">("scan");
  const [queryInput, setQueryInput] = useState("BONK");
  const [scanResult, setScanResult] = useState<MobileScanResult | null>(initialScan);
  const [trending, setTrending] = useState<MobileTrendingItem[]>(initialTrending);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alertCheckMsg, setAlertCheckMsg] = useState<string | null>(null);
  const [walletInput, setWalletInput] = useState(
    "86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY"
  );
  const [walletXray, setWalletXray] = useState<MobileWalletXrayResult | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);

  async function runWalletAudit(addr: string) {
    const clean = addr.trim();
    if (!clean) return;
    setLoading(true);
    setWalletError(null);
    try {
      const res = await fetch(`/api/mobile/wallet?address=${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) {
        setWalletError(data.error || "Wallet scan failed.");
      } else {
        setWalletXray(data as MobileWalletXrayResult);
      }
    } catch {
      setWalletError("Network error while scanning Solana wallet.");
    } finally {
      setLoading(false);
    }
  }

  async function triggerScan(target: string) {
    const clean = target.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    setPhoneTab("scan");
    try {
      const res = await fetch(`/api/mobile/scan?query=${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Scan failed.");
      } else {
        setScanResult(data as MobileScanResult);
      }
    } catch {
      setError("Network error while calling SeekerScan proxy.");
    } finally {
      setLoading(false);
    }
  }

  async function refreshTrending() {
    setLoading(true);
    try {
      const res = await fetch("/api/mobile/trending");
      const data = await res.json();
      if (res.ok && Array.isArray(data.items)) {
        setTrending(data.items);
      }
    } finally {
      setLoading(false);
    }
  }

  async function simulateWorkManagerAlert() {
    if (!scanResult) return;
    setLoading(true);
    setAlertCheckMsg(null);
    try {
      const res = await fetch("/api/mobile/alerts/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rules: [
            {
              id: "demo-rug-guard",
              mint: scanResult.token.mint,
              symbol: scanResult.token.symbol,
              minLiquidityUsd: 25000,
              targetPriceBelowUsd: scanResult.token.priceUsd * 1.05,
            },
          ],
        }),
      });
      const data = await res.json();
      const first = data?.results?.[0];
      setAlertCheckMsg(
        first?.reason || "WorkManager check completed against live CoinGecko Analyst Pro data."
      );
    } catch {
      setAlertCheckMsg("Unable to simulate background alert right now.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!scanResult) {
      void triggerScan("BONK");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const verdictColor =
    scanResult?.verdict === "SAFE"
      ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/40"
      : scanResult?.verdict === "CAUTION"
      ? "bg-amber-500/15 text-amber-300 border-amber-400/40"
      : "bg-rose-500/15 text-rose-300 border-rose-400/40";

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_rgba(20,241,149,0.12),_transparent_55%),linear-gradient(180deg,_#060B0E_0%,_#091318_100%)]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#060B0E]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#14F195] to-[#00C2FF] text-[#04130D] shadow-lg shadow-[#14F195]/20">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-white">SeekerScan</span>
                <span className="rounded-full border border-[#14F195]/30 bg-[#14F195]/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#14F195]">
                  Native Android · Solana Seeker
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Scan Any QR, NFC Tag, or Solana Pay Link Before Signing · {dataTier}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <a
              href={repoUrl}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 transition"
            >
              GitHub Source <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href={apkDownloadUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#14F195] px-3.5 py-1.5 text-xs font-bold text-[#04130D] hover:bg-[#32f7a5] transition shadow-md shadow-[#14F195]/20"
            >
              <Download className="h-3.5 w-3.5" /> Download APK
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        {/* Hero + Live Seeker Phone Simulator */}
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          {/* Left column: Value prop + APK Install Card */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#14F195]/25 bg-[#14F195]/10 px-3 py-1 text-xs font-medium text-[#14F195]">
              <Sparkles className="h-3.5 w-3.5" />
              Track 5: Seeker Mobile Apps · Built in 100% Native Kotlin + Jetpack Compose
            </div>

            <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl leading-[1.1]">
              Point your <span className="text-[#14F195]">Solana Seeker</span> camera at any QR or NFC tag. Know if it’s a rug in 1 second.
            </h1>

            <p className="text-base text-slate-300 leading-relaxed max-w-2xl">
              SeekerScan is a native Android companion for Solana Seeker combining{" "}
              <strong className="text-white">CameraX + ML Kit live QR scanning</strong>,{" "}
              <strong className="text-white">NFC tap-to-scan</strong>,{" "}
              <strong className="text-white">Mobile Wallet Adapter 2.0 (Seed Vault)</strong>, and{" "}
              <strong className="text-white">WorkManager background rug-drop push alerts</strong> — powered
              by a zero-key-in-APK CoinGecko Analyst Pro backend proxy.
            </p>

            {/* Hardware Primitives Grid */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { icon: Camera, title: "CameraX + ML Kit", desc: "Real-time QR HUD + haptics" },
                { icon: Nfc, title: "NFC Tap-to-Scan", desc: "NDEF token tag reader" },
                { icon: Wallet, title: "MWA 2.0 Native", desc: "Seeker Seed Vault auth" },
                { icon: Bell, title: "WorkManager Push", desc: "15-min rug-drop monitor" },
              ].map((item) => (
                <div
                  key={item.title}
                  className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5"
                >
                  <item.icon className="h-4 w-4 text-[#14F195] mb-2" />
                  <div className="text-xs font-bold text-white">{item.title}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{item.desc}</div>
                </div>
              ))}
            </div>

            {/* Sideload APK Card with Scannable QR */}
            <div className="rounded-2xl border border-[#14F195]/30 bg-gradient-to-br from-[#0B1D1B] to-[#081217] p-5 flex flex-col sm:flex-row items-center gap-5">
              <div className="shrink-0 rounded-xl bg-white p-2.5 shadow-xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={apkQrDataUrl}
                  alt="Scan to download SeekerScan APK on Solana Seeker"
                  className="h-32 w-32"
                />
              </div>
              <div className="space-y-2.5 text-center sm:text-left">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#14F195]">
                  <Smartphone className="h-3.5 w-3.5" /> Install on Solana Seeker / Android 8.0+
                </div>
                <h2 className="text-lg font-bold text-white">
                  Scan QR with your Seeker phone to sideload signed{" "}
                  <code className="font-mono text-[#14F195]">SeekerScan-v1.0.apk</code>
                </h2>
                <p className="text-xs text-slate-300">
                  Compiled &amp; signed automatically via GitHub Actions CI (
                  <code className="font-mono text-white">assembleRelease</code> + unit tests). Zero
                  API keys inside the APK — all Analyst Pro calls route securely through this Vercel
                  proxy.
                </p>
                <div className="flex flex-wrap justify-center sm:justify-start gap-2 pt-1">
                  <a
                    href={apkDownloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#14F195] px-4 py-2 text-xs font-bold text-[#04130D] hover:bg-[#32f7a5] transition"
                  >
                    <Download className="h-4 w-4" /> Download SeekerScan-v1.0.apk
                  </a>
                  <a
                    href={repoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10 transition"
                  >
                    Inspect Kotlin Source & CI
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Right column: Interactive Seeker Device Simulator */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="w-full max-w-[390px] rounded-[42px] border-[6px] border-[#1F2D33] bg-[#070E12] p-4 shadow-2xl shadow-black/70 ring-1 ring-white/10">
              {/* Phone status bar */}
              <div className="flex items-center justify-between px-3 pb-3 text-[11px] font-medium text-slate-400">
                <span>Seeker OS · Live Proxy</span>
                <div className="h-4 w-20 rounded-full bg-black border border-white/10" />
                <span className="text-[#14F195]">5G · Pro</span>
              </div>

              {/* Phone Screen */}
              <div className="rounded-[28px] bg-[#0B1419] border border-white/10 overflow-hidden flex flex-col min-h-[590px]">
                {/* App Bar */}
                <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between bg-[#081014]">
                  <div>
                    <div className="text-sm font-bold text-white">SeekerScan HUD</div>
                    <div className="text-[10px] text-[#14F195]">Live /api/mobile/* Preview</div>
                  </div>
                  <div className="flex gap-1 rounded-lg bg-white/5 p-0.5 text-[10px]">
                    {(["scan", "discover", "alerts", "wallet"] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => {
                          setPhoneTab(tab);
                          if (tab === "wallet" && !walletXray && !loading) {
                            void runWalletAudit(walletInput);
                          }
                        }}
                        className={`rounded-md px-2 py-1 font-semibold capitalize transition ${
                          phoneTab === tab
                            ? "bg-[#14F195] text-[#04130D]"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Screen Content */}
                <div className="p-3.5 flex-1 overflow-y-auto space-y-3">
                  {phoneTab === "scan" && (
                    <>
                      {/* Search / QR paste bar */}
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void triggerScan(queryInput);
                        }}
                        className="flex gap-1.5"
                      >
                        <div className="relative flex-1">
                          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                          <input
                            value={queryInput}
                            onChange={(e) => setQueryInput(e.target.value)}
                            placeholder="Mint, ticker, or solana: URI"
                            className="w-full rounded-xl border border-white/15 bg-black/40 pl-8 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#14F195] focus:outline-none"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={loading}
                          className="rounded-xl bg-[#14F195] px-3 py-2 text-xs font-bold text-[#04130D] hover:bg-[#32f7a5] disabled:opacity-50"
                        >
                          {loading ? "..." : "Scan"}
                        </button>
                      </form>

                      {/* Quick Chips */}
                      <div className="flex flex-wrap gap-1.5">
                        {["BONK", "JUP", "WIF", "TRUMP", "PENGU"].map((sym) => (
                          <button
                            key={sym}
                            type="button"
                            onClick={() => {
                              setQueryInput(sym);
                              void triggerScan(sym);
                            }}
                            className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-slate-200 hover:border-[#14F195]/50 hover:text-[#14F195]"
                          >
                            ${sym}
                          </button>
                        ))}
                      </div>

                      {error && (
                        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                          {error}
                        </div>
                      )}

                      {scanResult && (
                        <div className="space-y-3">
                          {/* Traffic-Light Verdict Banner */}
                          <div className={`rounded-2xl border p-3.5 ${verdictColor}`}>
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                {scanResult.verdict === "SAFE" ? (
                                  <ShieldCheck className="h-5 w-5" />
                                ) : scanResult.verdict === "CAUTION" ? (
                                  <ShieldQuestion className="h-5 w-5" />
                                ) : (
                                  <ShieldAlert className="h-5 w-5" />
                                )}
                                <div>
                                  <div className="text-xs font-extrabold tracking-wider uppercase">
                                    {scanResult.verdict} · {scanResult.safetyScore}/100
                                  </div>
                                  <div className="text-sm font-bold text-white">
                                    {scanResult.token.symbol} · {fmtPrice(scanResult.token.priceUsd)}
                                  </div>
                                </div>
                              </div>
                              <div
                                className={`text-xs font-bold ${
                                  scanResult.token.priceChange24h >= 0
                                    ? "text-emerald-300"
                                    : "text-rose-300"
                                }`}
                              >
                                {scanResult.token.priceChange24h >= 0 ? "+" : ""}
                                {scanResult.token.priceChange24h.toFixed(1)}%
                              </div>
                            </div>
                            <p className="mt-1.5 text-[11px] text-slate-200/90 leading-snug">
                              {scanResult.summary}
                            </p>
                          </div>

                          {/* 24h Sparkline */}
                          <MiniSparkline
                            points={scanResult.sparkline24h}
                            positive={scanResult.token.priceChange24h >= 0}
                          />

                          {/* Key Stats Row */}
                          <div className="grid grid-cols-3 gap-2 text-center">
                            <div className="rounded-xl border border-white/10 bg-black/30 p-2">
                              <div className="text-[10px] text-slate-400">Liquidity</div>
                              <div className="text-xs font-bold text-white">
                                {fmtUsd(scanResult.token.liquidityUsd)}
                              </div>
                            </div>
                            <div className="rounded-xl border border-white/10 bg-black/30 p-2">
                              <div className="text-[10px] text-slate-400">Top 10 Hold</div>
                              <div className="text-xs font-bold text-white">
                                {scanResult.onchain.top10HolderPct !== null
                                  ? `${scanResult.onchain.top10HolderPct.toFixed(1)}%`
                                  : "N/A"}
                              </div>
                            </div>
                            <div className="rounded-xl border border-white/10 bg-black/30 p-2">
                              <div className="text-[10px] text-slate-400">0.1 SOL Impact</div>
                              <div className="text-xs font-bold text-white">
                                {scanResult.jupiterQuote.priceImpactPct !== null
                                  ? `${scanResult.jupiterQuote.priceImpactPct.toFixed(2)}%`
                                  : "N/A"}
                              </div>
                            </div>
                          </div>

                          {/* 5 Safety Checks */}
                          <div className="space-y-1.5">
                            {scanResult.checks.map((c) => (
                              <div
                                key={c.id}
                                className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 flex items-start justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <div className="text-[11px] font-semibold text-white">
                                    {c.label}
                                  </div>
                                  <div className="text-[10px] text-slate-400 leading-tight">
                                    {c.explanation}
                                  </div>
                                </div>
                                <span
                                  className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                    c.status === "SAFE"
                                      ? "bg-emerald-500/20 text-emerald-300"
                                      : c.status === "CAUTION"
                                      ? "bg-amber-500/20 text-amber-300"
                                      : "bg-rose-500/20 text-rose-300"
                                  }`}
                                >
                                  {c.value}
                                </span>
                              </div>
                            ))}
                          </div>

                          {/* 1-Tap Jupiter Swap CTA */}
                          <a
                            href={scanResult.jupiterQuote.swapUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#14F195] to-[#00C2FF] py-2.5 text-xs font-extrabold text-[#04130D] hover:opacity-95 transition"
                          >
                            <Zap className="h-3.5 w-3.5" /> Open in Jupiter Swap (
                            {scanResult.token.symbol})
                          </a>
                        </div>
                      )}
                    </>
                  )}

                  {phoneTab === "discover" && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-300">
                          Live Solana Long-Tail Feed
                        </span>
                        <button
                          type="button"
                          onClick={refreshTrending}
                          className="inline-flex items-center gap-1 text-[11px] text-[#14F195] hover:underline"
                        >
                          <RefreshCw className="h-3 w-3" /> Refresh
                        </button>
                      </div>
                      {trending.map((item) => (
                        <button
                          key={item.mint}
                          type="button"
                          onClick={() => {
                            setQueryInput(item.mint);
                            void triggerScan(item.mint);
                          }}
                          className="w-full text-left rounded-xl border border-white/10 bg-white/[0.03] hover:border-[#14F195]/40 p-2.5 flex items-center justify-between transition"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-white truncate">
                                {item.symbol}
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                                  item.quickVerdict === "SAFE"
                                    ? "bg-emerald-500/20 text-emerald-300"
                                    : item.quickVerdict === "CAUTION"
                                    ? "bg-amber-500/20 text-amber-300"
                                    : "bg-rose-500/20 text-rose-300"
                                }`}
                              >
                                {item.riskTag}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400">
                              Liq {fmtUsd(item.liquidityUsd)} · Vol {fmtUsd(item.volume24hUsd)} ·{" "}
                              {item.dex}
                            </div>
                          </div>
                          <div className="text-right shrink-0 ml-2">
                            <div className="text-xs font-mono font-semibold text-white">
                              {fmtPrice(item.priceUsd)}
                            </div>
                            <div
                              className={`text-[10px] font-bold ${
                                item.priceChange24h >= 0 ? "text-emerald-300" : "text-rose-300"
                              }`}
                            >
                              {item.priceChange24h >= 0 ? "+" : ""}
                              {item.priceChange24h.toFixed(1)}%
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {phoneTab === "alerts" && (
                    <div className="space-y-3">
                      <div className="rounded-2xl border border-[#14F195]/30 bg-[#14F195]/10 p-3.5 space-y-1.5">
                        <div className="flex items-center gap-2 text-xs font-bold text-[#14F195]">
                          <Bell className="h-4 w-4" /> Native WorkManager Rug-Drop Monitor
                        </div>
                        <p className="text-[11px] text-slate-200 leading-relaxed">
                          On Android / Seeker, SeekerScan schedules a periodic{" "}
                          <code className="text-[#14F195]">WorkManager</code> worker every 15 minutes
                          posting your local watchlist to{" "}
                          <code className="text-white">/api/mobile/alerts/check</code> and firing a
                          high-priority status-bar push notification if liquidity drops below your
                          floor or price hits target.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={simulateWorkManagerAlert}
                        disabled={loading || !scanResult}
                        className="w-full rounded-xl bg-[#14F195] py-2.5 text-xs font-extrabold text-[#04130D] hover:bg-[#32f7a5] disabled:opacity-50"
                      >
                        Run Live /api/mobile/alerts/check Test
                      </button>
                      {alertCheckMsg && (
                        <div className="rounded-xl border border-white/15 bg-black/40 p-3 text-xs text-emerald-200 flex items-start gap-2">
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#14F195] mt-0.5" />
                          <span>{alertCheckMsg}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {phoneTab === "wallet" && (
                    <div className="space-y-3">
                      <div className="rounded-xl border border-[#14F195]/30 bg-[#14F195]/10 p-3 space-y-1">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#14F195]">
                          <Wallet className="h-3.5 w-3.5" /> Seeker Wallet Dust &amp; SOL Rent X-Ray
                        </div>
                        <p className="text-[10px] text-slate-300 leading-snug">
                          Read-only SPL + Token-2022 audit: detects empty accounts with reclaimable
                          SOL rent &amp; CoinGecko-verified vs. unlisted dust tokens.
                        </p>
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void runWalletAudit(walletInput);
                        }}
                        className="flex gap-1.5"
                      >
                        <input
                          value={walletInput}
                          onChange={(e) => setWalletInput(e.target.value)}
                          placeholder="Paste Solana wallet address"
                          className="flex-1 rounded-xl border border-white/15 bg-black/40 px-2.5 py-2 font-mono text-[10px] text-white focus:border-[#14F195] focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={loading}
                          className="rounded-xl bg-[#14F195] px-3 py-2 text-[11px] font-bold text-[#04130D] hover:bg-[#32f7a5] disabled:opacity-50"
                        >
                          {loading ? "..." : "X-Ray"}
                        </button>
                      </form>

                      {walletError && (
                        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-2.5 text-[11px] text-rose-200">
                          {walletError}
                        </div>
                      )}

                      {walletXray && (
                        <div className="space-y-2.5">
                          <div className="grid grid-cols-3 gap-1.5 text-center">
                            <div className="rounded-xl border border-white/10 bg-black/35 p-2">
                              <div className="text-[9px] text-slate-400">Reclaim Rent</div>
                              <div className="text-xs font-bold text-[#14F195]">
                                +{walletXray.reclaimableSolRent.toFixed(4)} SOL
                              </div>
                              <div className="text-[9px] text-slate-400">
                                {walletXray.emptyAccountCount} empty
                              </div>
                            </div>
                            <div className="rounded-xl border border-white/10 bg-black/35 p-2">
                              <div className="text-[9px] text-slate-400">SPL / T-2022</div>
                              <div className="text-xs font-bold text-white">
                                {walletXray.splAccountCount} / {walletXray.token2022AccountCount}
                              </div>
                              <div className="text-[9px] text-slate-400">
                                {walletXray.solBalance.toFixed(2)} SOL
                              </div>
                            </div>
                            <div className="rounded-xl border border-white/10 bg-black/35 p-2">
                              <div className="text-[9px] text-slate-400">Dust / Risk</div>
                              <div className="text-xs font-bold text-amber-300">
                                {walletXray.dustOrRiskCount} flagged
                              </div>
                              <div className="text-[9px] text-emerald-300">
                                {walletXray.verifiedCount} liquid
                              </div>
                            </div>
                          </div>

                          <div className="space-y-1.5 max-h-[260px] overflow-y-auto">
                            {walletXray.holdings.slice(0, 8).map((h) => (
                              <button
                                key={h.mint}
                                type="button"
                                onClick={() => {
                                  setQueryInput(h.mint);
                                  void triggerScan(h.mint);
                                }}
                                className="w-full text-left rounded-xl border border-white/10 bg-white/[0.03] hover:border-[#14F195]/40 p-2 flex items-center justify-between gap-2 transition"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-[11px] font-bold text-white truncate">
                                      {h.symbol}
                                    </span>
                                    <span className="rounded bg-white/10 px-1 py-0.5 text-[8px] text-slate-300">
                                      {h.program}
                                    </span>
                                  </div>
                                  <div className="text-[9px] text-slate-400 truncate">{h.note}</div>
                                </div>
                                <span
                                  className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold ${
                                    h.status === "VERIFIED"
                                      ? "bg-emerald-500/20 text-emerald-300"
                                      : h.status === "THIN_RISK"
                                      ? "bg-amber-500/20 text-amber-300"
                                      : "bg-rose-500/20 text-rose-300"
                                  }`}
                                >
                                  {h.status === "VERIFIED"
                                    ? h.valueUsd !== null
                                      ? fmtUsd(h.valueUsd)
                                      : "LIQUID"
                                    : h.status === "THIN_RISK"
                                    ? "THIN"
                                    : "DUST"}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Attribution Footer inside phone */}
                <div className="border-t border-white/10 bg-[#081014] px-4 py-2 text-center text-[10px] text-slate-400">
                  Powered by CoinGecko API · Solana Mainnet RPC · Jupiter
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Judge Live Camera QR Test Bench */}
        <section className="mt-14 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-white">
                Judge Live Camera Test Bench — Point SeekerScan Here!
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Open SeekerScan on your Solana Seeker phone and aim the CameraX scanner at any QR
                code below, or click &ldquo;Simulate Scan&rdquo; to test it right in the browser simulator.
              </p>
            </div>
            <span className="text-[11px] font-mono text-[#14F195]">
              Supports SPL Mints · Solana Pay URIs · seekerscan:// · DexScreener URLs
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {testQrs.map((card) => (
              <div
                key={card.title}
                className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 flex flex-col items-center text-center gap-3"
              >
                <div className="rounded-xl bg-white p-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={card.qrDataUrl} alt={card.title} className="h-36 w-36" />
                </div>
                <div>
                  <div className="text-sm font-bold text-white">{card.title}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{card.subtitle}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setQueryInput(card.payload);
                    void triggerScan(card.payload);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="mt-auto w-full rounded-xl border border-[#14F195]/30 bg-[#14F195]/10 py-2 text-xs font-semibold text-[#14F195] hover:bg-[#14F195]/20 transition"
                >
                  Simulate Scan Above
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Footer with Mandatory CoinGecko Attribution */}
        <footer className="mt-16 border-t border-white/10 pt-6 pb-10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
          <div>
            <strong className="text-white">SeekerScan</strong> — Native Solana Seeker Mobile App
            (Kotlin + Jetpack Compose + MWA 2.0 + CameraX + NFC + WorkManager)
          </div>
          <div className="flex items-center gap-3">
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-[#14F195] hover:underline"
            >
              Powered by CoinGecko API
            </a>
            <span>·</span>
            <a href="/api/health" className="hover:text-white">
              API Health
            </a>
          </div>
        </footer>
      </main>
    </div>
  );
}
