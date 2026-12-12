package com.seekerscan.app

import com.seekerscan.app.util.Base58
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Test

class Base58Test {
    @Test
    fun roundTripSolanaBonkMint() {
        val bonkMint = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"
        val decoded = Base58.decode(bonkMint)
        assertEquals(32, decoded.size)
        assertEquals(bonkMint, Base58.encode(decoded))
    }

    @Test
    fun preservesLeadingZeroBytes() {
        val raw = byteArrayOf(0, 0, 1, 2, 3, 4)
        val encoded = Base58.encode(raw)
        assert(encoded.startsWith("11"))
        assertArrayEquals(raw, Base58.decode(encoded))
    }
}
