package com.seekerscan.app.data

import android.content.Context
import com.seekerscan.app.BuildConfig
import org.json.JSONArray
import org.json.JSONObject
import java.net.URI

class AlertStorage(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences(
        "seekerscan_prefs",
        Context.MODE_PRIVATE
    )

    private fun isValidHttpsProxyUrl(candidate: String): Boolean = runCatching {
        val u = URI(candidate)
        u.scheme?.lowercase() == "https" && !u.host.isNullOrBlank()
    }.getOrDefault(false)

    fun getApiBaseUrl(): String =
        prefs.getString(KEY_API_URL, BuildConfig.API_BASE_URL)
            ?.takeIf { isValidHttpsProxyUrl(it) }
            ?: BuildConfig.API_BASE_URL

    fun setApiBaseUrl(url: String) {
        val cleaned = url.trim().trimEnd('/')
        if (isValidHttpsProxyUrl(cleaned)) {
            prefs.edit().putString(KEY_API_URL, cleaned).apply()
        }
    }

    fun getWalletAddress(): String? = prefs.getString(KEY_WALLET_ADDR, null)

    fun setWalletAddress(address: String?) {
        prefs.edit().putString(KEY_WALLET_ADDR, address).apply()
    }

    fun getLastAttestation(): String? = prefs.getString(KEY_LAST_ATTESTATION, null)

    fun setLastAttestation(sig: String?) {
        prefs.edit().putString(KEY_LAST_ATTESTATION, sig).apply()
    }

    fun getRules(): List<WatchAlertRule> {
        val raw = prefs.getString(KEY_ALERT_RULES, null) ?: return defaultSeedRules()
        return runCatching {
            val arr = JSONArray(raw)
            val list = mutableListOf<WatchAlertRule>()
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                list.add(
                    WatchAlertRule(
                        id = o.optString("id"),
                        mint = o.optString("mint"),
                        symbol = o.optString("symbol"),
                        targetPriceAboveUsd = if (o.has("above") && !o.isNull("above")) o.optDouble("above") else null,
                        targetPriceBelowUsd = if (o.has("below") && !o.isNull("below")) o.optDouble("below") else null,
                        minLiquidityUsd = if (o.has("minLiq") && !o.isNull("minLiq")) o.optDouble("minLiq") else 25000.0
                    )
                )
            }
            list
        }.getOrElse { defaultSeedRules() }
    }

    fun saveRules(rules: List<WatchAlertRule>) {
        val arr = JSONArray()
        for (r in rules.take(10)) {
            val o = JSONObject()
            o.put("id", r.id)
            o.put("mint", r.mint)
            o.put("symbol", r.symbol)
            r.targetPriceAboveUsd?.let { o.put("above", it) }
            r.targetPriceBelowUsd?.let { o.put("below", it) }
            r.minLiquidityUsd?.let { o.put("minLiq", it) }
            arr.put(o)
        }
        prefs.edit().putString(KEY_ALERT_RULES, arr.toString()).apply()
    }

    private fun defaultSeedRules(): List<WatchAlertRule> = listOf(
        WatchAlertRule(
            id = "seed-bonk-rug-guard",
            mint = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
            symbol = "BONK",
            targetPriceAboveUsd = null,
            targetPriceBelowUsd = null,
            minLiquidityUsd = 50000.0
        )
    )

    companion object {
        private const val KEY_API_URL = "api_base_url"
        private const val KEY_WALLET_ADDR = "wallet_addr"
        private const val KEY_LAST_ATTESTATION = "last_attestation"
        private const val KEY_ALERT_RULES = "alert_rules_v1"
    }
}
