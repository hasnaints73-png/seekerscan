package com.seekerscan.app.data

data class SafetyCheck(
    val id: String,
    val label: String,
    val status: String, // SAFE | CAUTION | DANGER
    val value: String,
    val explanation: String
)

data class TokenInfo(
    val name: String,
    val symbol: String,
    val mint: String,
    val poolAddress: String,
    val dex: String,
    val priceUsd: Double,
    val priceChange1h: Double,
    val priceChange24h: Double,
    val volume24hUsd: Double,
    val liquidityUsd: Double,
    val buys24h: Int,
    val sells24h: Int,
    val poolAgeHours: Double?
)

data class OnchainInfo(
    val mintAuthorityRevoked: Boolean?,
    val freezeAuthorityRevoked: Boolean?,
    val tokenProgram: String?,
    val top10HolderPct: Double?,
    val top1HolderPct: Double?,
    val holdersSource: String
)

data class JupiterQuoteInfo(
    val inputSol: Double,
    val estimatedOutTokens: String?,
    val priceImpactPct: Double?,
    val routeLabel: String?,
    val swapUrl: String,
    val available: Boolean
)

data class ScanResult(
    val verdict: String, // SAFE | CAUTION | DANGER
    val safetyScore: Int,
    val headline: String,
    val summary: String,
    val token: TokenInfo,
    val onchain: OnchainInfo,
    val jupiterQuote: JupiterQuoteInfo,
    val sparkline24h: List<Double>,
    val checks: List<SafetyCheck>,
    val dataTier: String,
    val fetchedAt: String,
    val stale: Boolean
)

data class TrendingToken(
    val name: String,
    val symbol: String,
    val mint: String,
    val poolAddress: String,
    val dex: String,
    val priceUsd: Double,
    val priceChange24h: Double,
    val volume24hUsd: Double,
    val liquidityUsd: Double,
    val quickVerdict: String,
    val quickScore: Int,
    val riskTag: String
)

data class WatchAlertRule(
    val id: String,
    val mint: String,
    val symbol: String,
    val targetPriceAboveUsd: Double? = null,
    val targetPriceBelowUsd: Double? = null,
    val minLiquidityUsd: Double? = 25000.0
)

data class AlertEvalResult(
    val id: String,
    val mint: String,
    val symbol: String,
    val currentPriceUsd: Double?,
    val currentLiquidityUsd: Double?,
    val triggered: Boolean,
    val severity: String,
    val reason: String
)

data class WalletTokenHolding(
    val mint: String,
    val program: String,
    val balanceUi: Double,
    val symbol: String,
    val name: String,
    val valueUsd: Double?,
    val status: String, // VERIFIED | THIN_RISK | DUST_OR_UNLISTED
    val note: String
)

data class WalletXrayResult(
    val walletAddress: String,
    val solBalance: Double,
    val splAccountCount: Int,
    val token2022AccountCount: Int,
    val emptyAccountCount: Int,
    val reclaimableSolRent: Double,
    val reclaimableRentUsd: Double,
    val dustOrRiskCount: Int,
    val verifiedCount: Int,
    val holdings: List<WalletTokenHolding>
)
