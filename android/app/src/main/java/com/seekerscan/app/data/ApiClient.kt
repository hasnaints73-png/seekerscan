package com.seekerscan.app.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

class SeekerApiClient(private val baseUrlProvider: () -> String) {
    private val http = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(18, TimeUnit.SECONDS)
        .writeTimeout(12, TimeUnit.SECONDS)
        .build()

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    private fun baseUrl(): String = baseUrlProvider().trim().trimEnd('/')

    suspend fun scanToken(query: String): Result<ScanResult> = withContext(Dispatchers.IO) {
        runCatching {
            val encoded = URLEncoder.encode(query.trim(), "UTF-8")
            val req = Request.Builder()
                .url("${baseUrl()}/api/mobile/scan?query=$encoded")
                .header("Accept", "application/json")
                .header("X-SeekerScan-Client", "android-native-1.0")
                .get()
                .build()

            http.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) {
                    val errMsg = runCatching { JSONObject(body).optString("error") }
                        .getOrNull()
                        ?.takeIf { it.isNotBlank() }
                        ?: "Scan failed (HTTP ${resp.code})"
                    throw IllegalStateException(errMsg)
                }
                parseScanResult(JSONObject(body))
            }
        }
    }

    suspend fun fetchTrending(): Result<List<TrendingToken>> = withContext(Dispatchers.IO) {
        runCatching {
            val req = Request.Builder()
                .url("${baseUrl()}/api/mobile/trending")
                .header("Accept", "application/json")
                .header("X-SeekerScan-Client", "android-native-1.0")
                .get()
                .build()

            http.newCall(req).execute().use { resp ->
                val body = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) {
                    throw IllegalStateException("Trending feed error (HTTP ${resp.code})")
                }
                val root = JSONObject(body)
                val arr = root.optJSONArray("items") ?: JSONArray()
                val items = mutableListOf<TrendingToken>()
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    items.add(
                        TrendingToken(
                            name = o.optString("name", "Unknown"),
                            symbol = o.optString("symbol", "TOKEN"),
                            mint = o.optString("mint", ""),
                            poolAddress = o.optString("poolAddress", ""),
                            dex = o.optString("dex", "Solana DEX"),
                            priceUsd = o.optDouble("priceUsd", 0.0),
                            priceChange24h = o.optDouble("priceChange24h", 0.0),
                            volume24hUsd = o.optDouble("volume24hUsd", 0.0),
                            liquidityUsd = o.optDouble("liquidityUsd", 0.0),
                            quickVerdict = o.optString("quickVerdict", "CAUTION"),
                            quickScore = o.optInt("quickScore", 50),
                            riskTag = o.optString("riskTag", "Long-Tail")
                        )
                    )
                }
                items
            }
        }
    }

    suspend fun checkAlerts(rules: List<WatchAlertRule>): Result<List<AlertEvalResult>> =
        withContext(Dispatchers.IO) {
            runCatching {
                if (rules.isEmpty()) return@runCatching emptyList()
                val rulesArr = JSONArray()
                for (r in rules.take(10)) {
                    val obj = JSONObject()
                    obj.put("id", r.id)
                    obj.put("mint", r.mint)
                    obj.put("symbol", r.symbol)
                    r.targetPriceAboveUsd?.let { obj.put("targetPriceAboveUsd", it) }
                    r.targetPriceBelowUsd?.let { obj.put("targetPriceBelowUsd", it) }
                    r.minLiquidityUsd?.let { obj.put("minLiquidityUsd", it) }
                    rulesArr.put(obj)
                }
                val payload = JSONObject().put("rules", rulesArr).toString()
                val req = Request.Builder()
                    .url("${baseUrl()}/api/mobile/alerts/check")
                    .header("Accept", "application/json")
                    .header("X-SeekerScan-Client", "android-native-1.0")
                    .post(payload.toRequestBody(jsonMediaType))
                    .build()

                http.newCall(req).execute().use { resp ->
                    val body = resp.body?.string().orEmpty()
                    if (!resp.isSuccessful) {
                        throw IllegalStateException("Alert check failed (HTTP ${resp.code})")
                    }
                    val root = JSONObject(body)
                    val arr = root.optJSONArray("results") ?: JSONArray()
                    val out = mutableListOf<AlertEvalResult>()
                    for (i in 0 until arr.length()) {
                        val o = arr.getJSONObject(i)
                        out.add(
                            AlertEvalResult(
                                id = o.optString("id"),
                                mint = o.optString("mint"),
                                symbol = o.optString("symbol"),
                                currentPriceUsd = o.optNullableDouble("currentPriceUsd"),
                                currentLiquidityUsd = o.optNullableDouble("currentLiquidityUsd"),
                                triggered = o.optBoolean("triggered", false),
                                severity = o.optString("severity", "INFO"),
                                reason = o.optString("reason", "")
                            )
                        )
                    }
                    out
                }
            }
        }

    suspend fun scanWalletXray(address: String): Result<WalletXrayResult> =
        withContext(Dispatchers.IO) {
            runCatching {
                val encoded = URLEncoder.encode(address.trim(), "UTF-8")
                val req = Request.Builder()
                    .url("${baseUrl()}/api/mobile/wallet?address=$encoded")
                    .header("Accept", "application/json")
                    .header("X-SeekerScan-Client", "android-native-1.0")
                    .get()
                    .build()

                http.newCall(req).execute().use { resp ->
                    val body = resp.body?.string().orEmpty()
                    if (!resp.isSuccessful) {
                        val errMsg = runCatching { JSONObject(body).optString("error") }
                            .getOrNull()
                            ?.takeIf { it.isNotBlank() }
                            ?: "Wallet X-Ray failed (HTTP ${resp.code})"
                        throw IllegalStateException(errMsg)
                    }
                    val root = JSONObject(body)
                    val arr = root.optJSONArray("holdings") ?: JSONArray()
                    val holdings = mutableListOf<WalletTokenHolding>()
                    for (i in 0 until arr.length()) {
                        val o = arr.getJSONObject(i)
                        holdings.add(
                            WalletTokenHolding(
                                mint = o.optString("mint"),
                                program = o.optString("program", "SPL Token"),
                                balanceUi = o.optDouble("balanceUi", 0.0),
                                symbol = o.optString("symbol", "TOKEN"),
                                name = o.optString("name", "Unknown"),
                                valueUsd = o.optNullableDouble("valueUsd"),
                                status = o.optString("status", "DUST_OR_UNLISTED"),
                                note = o.optString("note", "")
                            )
                        )
                    }
                    WalletXrayResult(
                        walletAddress = root.optString("walletAddress", address),
                        solBalance = root.optDouble("solBalance", 0.0),
                        splAccountCount = root.optInt("splAccountCount", 0),
                        token2022AccountCount = root.optInt("token2022AccountCount", 0),
                        emptyAccountCount = root.optInt("emptyAccountCount", 0),
                        reclaimableSolRent = root.optDouble("reclaimableSolRent", 0.0),
                        reclaimableRentUsd = root.optDouble("reclaimableRentUsd", 0.0),
                        dustOrRiskCount = root.optInt("dustOrRiskCount", 0),
                        verifiedCount = root.optInt("verifiedCount", 0),
                        holdings = holdings
                    )
                }
            }
        }

    private fun parseScanResult(root: JSONObject): ScanResult {
        val t = root.getJSONObject("token")
        val oc = root.getJSONObject("onchain")
        val jup = root.getJSONObject("jupiterQuote")
        val meta = root.optJSONObject("meta") ?: JSONObject()

        val sparkArr = root.optJSONArray("sparkline24h") ?: JSONArray()
        val spark = mutableListOf<Double>()
        for (i in 0 until sparkArr.length()) {
            val v = sparkArr.optDouble(i, Double.NaN)
            if (!v.isNaN()) spark.add(v)
        }

        val checksArr = root.optJSONArray("checks") ?: JSONArray()
        val checks = mutableListOf<SafetyCheck>()
        for (i in 0 until checksArr.length()) {
            val c = checksArr.getJSONObject(i)
            checks.add(
                SafetyCheck(
                    id = c.optString("id"),
                    label = c.optString("label"),
                    status = c.optString("status", "CAUTION"),
                    value = c.optString("value"),
                    explanation = c.optString("explanation")
                )
            )
        }

        return ScanResult(
            verdict = root.optString("verdict", "CAUTION"),
            safetyScore = root.optInt("safetyScore", 50),
            headline = root.optString("headline", ""),
            summary = root.optString("summary", ""),
            token = TokenInfo(
                name = t.optString("name", "Unknown"),
                symbol = t.optString("symbol", "TOKEN"),
                mint = t.optString("mint", ""),
                poolAddress = t.optString("poolAddress", ""),
                dex = t.optString("dex", "Solana DEX"),
                priceUsd = t.optDouble("priceUsd", 0.0),
                priceChange1h = t.optDouble("priceChange1h", 0.0),
                priceChange24h = t.optDouble("priceChange24h", 0.0),
                volume24hUsd = t.optDouble("volume24hUsd", 0.0),
                liquidityUsd = t.optDouble("liquidityUsd", 0.0),
                buys24h = t.optInt("buys24h", 0),
                sells24h = t.optInt("sells24h", 0),
                poolAgeHours = t.optNullableDouble("poolAgeHours")
            ),
            onchain = OnchainInfo(
                mintAuthorityRevoked = oc.optNullableBoolean("mintAuthorityRevoked"),
                freezeAuthorityRevoked = oc.optNullableBoolean("freezeAuthorityRevoked"),
                tokenProgram = oc.optNullableString("tokenProgram"),
                top10HolderPct = oc.optNullableDouble("top10HolderPct"),
                top1HolderPct = oc.optNullableDouble("top1HolderPct"),
                holdersSource = oc.optString("holdersSource", "unavailable")
            ),
            jupiterQuote = JupiterQuoteInfo(
                inputSol = jup.optDouble("inputSol", 0.1),
                estimatedOutTokens = jup.optNullableString("estimatedOutTokens"),
                priceImpactPct = jup.optNullableDouble("priceImpactPct"),
                routeLabel = jup.optNullableString("routeLabel"),
                swapUrl = jup.optString("swapUrl", "https://jup.ag"),
                available = jup.optBoolean("available", false)
            ),
            sparkline24h = spark,
            checks = checks,
            dataTier = meta.optString("dataTier", "CoinGecko API"),
            fetchedAt = meta.optString("fetchedAt", ""),
            stale = meta.optBoolean("stale", false)
        )
    }

    private fun JSONObject.optNullableDouble(key: String): Double? {
        if (!has(key) || isNull(key)) return null
        val v = optDouble(key, Double.NaN)
        return if (v.isNaN()) null else v
    }

    private fun JSONObject.optNullableBoolean(key: String): Boolean? {
        if (!has(key) || isNull(key)) return null
        return optBoolean(key)
    }

    private fun JSONObject.optNullableString(key: String): String? {
        if (!has(key) || isNull(key)) return null
        return optString(key).takeIf { it.isNotBlank() }
    }
}
