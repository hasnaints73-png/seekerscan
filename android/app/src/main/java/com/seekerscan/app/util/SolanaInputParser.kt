package com.seekerscan.app.util

import java.net.URI
import java.net.URLDecoder

data class ParsedMobileInput(
    val raw: String,
    val queryForApi: String,
    val kind: String,
    val label: String? = null
)

/**
 * Pure Kotlin parser (JVM unit-testable) for CameraX QR scans, NFC NDEF records,
 * Solana Pay URIs, deep links, and DEX explorer URLs.
 */
object SolanaInputParser {
    private val BASE58_REGEX = Regex("^[1-9A-HJ-NP-Za-km-z]{32,44}$")
    private val SWAP_REGEX = Regex("/swap/[^/]+-([1-9A-HJ-NP-Za-km-z]{32,44})")

    fun isValidSolanaAddress(value: String): Boolean = BASE58_REGEX.matches(value.trim())

    fun parse(rawInput: String): ParsedMobileInput? = runCatching {
        val trimmed = rawInput.trim().take(512)
        if (trimmed.isEmpty()) return null

        // 1. Solana Pay URI: solana:<recipient>?spl-token=<mint>&amount=...&label=...
        if (trimmed.lowercase().startsWith("solana:")) {
            val noFragment = trimmed.substring(7).substringBefore('#')
            val parts = noFragment.split("?", limit = 2)
            val recipient = parts[0].trimStart('/').trim()
            val queryParams = parseQueryParamsStrict(parts.getOrNull(1).orEmpty()) ?: return null
            val splToken = queryParams["spl-token"]
            val label = queryParams["label"]

            if (splToken != null) {
                if (!isValidSolanaAddress(splToken)) return null
                return ParsedMobileInput(
                    raw = trimmed,
                    queryForApi = trimmed.substringBefore('#'),
                    kind = "Solana Pay SPL",
                    label = label ?: "SPL Checkout"
                )
            }
            if (isValidSolanaAddress(recipient)) {
                return ParsedMobileInput(
                    raw = trimmed,
                    queryForApi = trimmed.substringBefore('#'),
                    kind = "Solana Pay URI",
                    label = label
                )
            }
            return null
        }

        // 2. Custom deep link: seekerscan://token/<mint-or-symbol>
        if (trimmed.lowercase().startsWith("seekerscan://")) {
            val clean = trimmed.substringAfter("://").trim('/')
            val last = clean.split("/", "?", "#").lastOrNull { it.isNotBlank() }
            if (!last.isNullOrBlank()) {
                return ParsedMobileInput(
                    raw = trimmed,
                    queryForApi = last,
                    kind = "SeekerScan Deep Link"
                )
            }
        }

        // 3. Explorer or DEX URL (DexScreener, Pump.fun, Birdeye, Jupiter, Solscan)
        if (trimmed.lowercase().startsWith("http://") || trimmed.lowercase().startsWith("https://")) {
            try {
                val uri = URI(trimmed)
                val path = uri.path.orEmpty()
                val swapMatch = SWAP_REGEX.find(path)
                if (swapMatch != null) {
                    return ParsedMobileInput(
                        raw = trimmed,
                        queryForApi = swapMatch.groupValues[1],
                        kind = "Jupiter Link",
                        label = uri.host
                    )
                }
                val params = parseQueryParamsLenient(uri.rawQuery.orEmpty())
                for (key in listOf("spl-token", "mint", "token", "address", "outputMint")) {
                    val v = params[key]
                    if (!v.isNullOrBlank() && isValidSolanaAddress(v)) {
                        return ParsedMobileInput(
                            raw = trimmed,
                            queryForApi = v,
                            kind = "Web Link",
                            label = uri.host
                        )
                    }
                }
                val segments = path.split("/").filter { it.isNotBlank() }.reversed()
                for (seg in segments) {
                    if (isValidSolanaAddress(seg)) {
                        return ParsedMobileInput(
                            raw = trimmed,
                            queryForApi = seg,
                            kind = "Explorer URL",
                            label = uri.host
                        )
                    }
                }
            } catch (_: Exception) {
                return null
            }
        }

        // 4. Raw Solana Base58 mint or pool address
        if (isValidSolanaAddress(trimmed)) {
            return ParsedMobileInput(
                raw = trimmed,
                queryForApi = trimmed,
                kind = "Solana Address"
            )
        }

        // 5. Ticker symbol (e.g., BONK, $JUP, WIF)
        val cleanedTicker = trimmed.trimStart('$').trim()
        if (cleanedTicker.length in 1..32) {
            return ParsedMobileInput(
                raw = trimmed,
                queryForApi = cleanedTicker,
                kind = "Ticker Search"
            )
        }

        null
    }.getOrNull()

    /**
     * Strict query parser for Solana Pay URIs:
     * - Rejects duplicate `spl-token` or `amount` parameters to prevent parser desync attacks
     * - Safely catches malformed `%` escapes instead of throwing IllegalArgumentException
     */
    private fun parseQueryParamsStrict(query: String): Map<String, String>? {
        if (query.isBlank()) return emptyMap()
        val result = mutableMapOf<String, String>()
        for (pair in query.split("&")) {
            if (pair.isBlank()) continue
            val idx = pair.indexOf('=')
            if (idx > 0) {
                val k = runCatching { URLDecoder.decode(pair.substring(0, idx), "UTF-8") }.getOrNull()
                    ?: return null
                val v = runCatching { URLDecoder.decode(pair.substring(idx + 1), "UTF-8") }.getOrNull()
                    ?: return null
                if ((k == "spl-token" || k == "amount") && result.containsKey(k)) {
                    return null
                }
                result[k] = v
            }
        }
        return result
    }

    private fun parseQueryParamsLenient(query: String): Map<String, String> {
        if (query.isBlank()) return emptyMap()
        val result = mutableMapOf<String, String>()
        for (pair in query.split("&")) {
            if (pair.isBlank()) continue
            val idx = pair.indexOf('=')
            if (idx > 0) {
                val k = runCatching { URLDecoder.decode(pair.substring(0, idx), "UTF-8") }.getOrNull()
                    ?: continue
                val v = runCatching { URLDecoder.decode(pair.substring(idx + 1), "UTF-8") }.getOrNull()
                    ?: continue
                if (!result.containsKey(k)) {
                    result[k] = v
                }
            }
        }
        return result
    }
}
