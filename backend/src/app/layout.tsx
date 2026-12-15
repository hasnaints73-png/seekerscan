import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://seekerscan.vercel.app"),
  title: "SeekerScan — Native Solana Seeker QR & NFC Token Safety Scanner",
  description:
    "Native Kotlin + Jetpack Compose mobile app for Solana Seeker with CameraX ML Kit QR scanning, NFC tap-to-scan, MWA 2.0 Seed Vault auth, WorkManager rug-drop push alerts, and CoinGecko Analyst Pro data.",
  openGraph: {
    title: "SeekerScan — Native Solana Seeker QR & NFC Token Safety Scanner",
    description: "Native Kotlin + Jetpack Compose mobile app for Solana Seeker with CameraX ML Kit QR scanning, NFC tap-to-scan, MWA 2.0 Seed Vault auth, WorkManager rug-drop push alerts, and CoinGecko Analyst Pro data.",
    url: "https://seekerscan.vercel.app",
    siteName: "SeekerScan",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "SeekerScan — Native Solana Seeker QR & NFC Token Safety Scanner",
    description: "Native Kotlin + Jetpack Compose mobile app for Solana Seeker with CameraX ML Kit QR scanning, NFC tap-to-scan, MWA 2.0 Seed Vault auth, WorkManager rug-drop push alerts, and CoinGecko Analyst Pro data.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full bg-[#060B0E] text-[#F1F7F6] font-sans selection:bg-[#14F195]/30 selection:text-[#14F195]">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
