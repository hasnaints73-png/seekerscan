package com.seekerscan.app

import com.seekerscan.app.util.SolanaInputParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class SolanaInputParserTest {
    @Test
    fun parsesSolanaPaySplUri() {
        val uri =
            "solana:7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU?amount=25&spl-token=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN&label=Seeker%20Cafe"
        val parsed = SolanaInputParser.parse(uri)
        assertNotNull(parsed)
        assertEquals("Solana Pay SPL", parsed?.kind)
        assertEquals("Seeker Cafe", parsed?.label)
    }

    @Test
    fun stripsFragmentSmugglingAndRejectsDuplicateSplTokenAndMalformedPercent() {
        // Fragment smuggling: `#&spl-token=...` must NOT spoof an SPL token check on a native SOL URI
        val smuggled =
            "solana:7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU?amount=10#&spl-token=DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"
        val parsedSmuggled = SolanaInputParser.parse(smuggled)
        assertNotNull(parsedSmuggled)
        assertEquals("Solana Pay URI", parsedSmuggled?.kind)

        // Duplicate spl-token desync must be rejected
        val dup =
            "solana:DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263?spl-token=DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263&spl-token=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN"
        assertNull(SolanaInputParser.parse(dup))

        // Malformed % escape must safely return null instead of crashing MainActivity
        val badPct = "solana:DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263?label=100%"
        assertNull(SolanaInputParser.parse(badPct))
    }

    @Test
    fun parsesSeekerDeepLink() {
        val parsed = SolanaInputParser.parse("seekerscan://token/EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm")
        assertNotNull(parsed)
        assertEquals("EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", parsed?.queryForApi)
    }

    @Test
    fun parsesJupiterSwapUrl() {
        val parsed = SolanaInputParser.parse("https://jup.ag/swap/SOL-DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263")
        assertNotNull(parsed)
        assertEquals("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", parsed?.queryForApi)
    }

    @Test
    fun parsesTickerAndRejectsBlank() {
        val parsed = SolanaInputParser.parse("\$BONK")
        assertNotNull(parsed)
        assertEquals("BONK", parsed?.queryForApi)
        assertNull(SolanaInputParser.parse("   "))
    }
}
