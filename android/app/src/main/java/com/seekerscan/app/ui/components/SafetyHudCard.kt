package com.seekerscan.app.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.seekerscan.app.data.ScanResult
import com.seekerscan.app.ui.theme.SeekerAmber
import com.seekerscan.app.ui.theme.SeekerCyan
import com.seekerscan.app.ui.theme.SeekerEmerald
import com.seekerscan.app.ui.theme.SeekerMuted
import com.seekerscan.app.ui.theme.SeekerRose
import com.seekerscan.app.ui.theme.SeekerSurface
import com.seekerscan.app.ui.theme.SeekerSurfaceAlt
import com.seekerscan.app.ui.theme.SeekerText
import java.util.Locale

fun formatCompactUsd(v: Double): String = when {
    v >= 1_000_000_000 -> String.format(Locale.US, "$%.2fB", v / 1_000_000_000)
    v >= 1_000_000 -> String.format(Locale.US, "$%.2fM", v / 1_000_000)
    v >= 1_000 -> String.format(Locale.US, "$%.1fK", v / 1_000)
    else -> String.format(Locale.US, "$%.0f", v)
}

fun formatPriceUsd(p: Double): String = when {
    p <= 0.0 -> "$0.00"
    p < 0.0001 -> String.format(Locale.US, "$%.8f", p)
    p < 0.01 -> String.format(Locale.US, "$%.6f", p)
    p < 1.0 -> String.format(Locale.US, "$%.4f", p)
    else -> String.format(Locale.US, "$%.2f", p)
}

@Composable
fun SparklineCanvas(points: List<Double>, positive: Boolean, modifier: Modifier = Modifier) {
    val lineColor = if (positive) SeekerEmerald else SeekerRose
    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(64.dp)
            .background(Color(0xFF071014), RoundedCornerShape(14.dp))
            .padding(horizontal = 10.dp, vertical = 8.dp),
        contentAlignment = Alignment.Center
    ) {
        if (points.size < 2) {
            Text("24h hourly sparkline loading...", color = SeekerMuted, fontSize = 11.sp)
        } else {
            Canvas(modifier = Modifier.fillMaxWidth().height(48.dp)) {
                val min = points.minOrNull() ?: 0.0
                val max = points.maxOrNull() ?: 1.0
                val span = (max - min).takeIf { it > 0.0 } ?: 1.0
                val path = Path()
                points.forEachIndexed { idx, value ->
                    val x = (idx.toFloat() / (points.size - 1).coerceAtLeast(1)) * size.width
                    val y = size.height - (((value - min) / span).toFloat() * size.height)
                    if (idx == 0) path.moveTo(x, y) else path.lineTo(x, y)
                }
                drawPath(
                    path = path,
                    color = lineColor,
                    style = Stroke(width = 5f, cap = StrokeCap.Round, join = StrokeJoin.Round)
                )
                val lastY = size.height - (((points.last() - min) / span).toFloat() * size.height)
                drawCircle(color = lineColor, radius = 7f, center = Offset(size.width, lastY))
            }
        }
    }
}

@Composable
fun SafetyHudCard(
    scan: ScanResult,
    walletConnected: Boolean,
    onOpenJupiter: (String) -> Unit,
    onAddAlert: (ScanResult) -> Unit,
    onShareVerdict: (ScanResult) -> Unit,
    onAttestWithWallet: (ScanResult) -> Unit
) {
    var showDangerSwapConfirm by remember { mutableStateOf(false) }

    val verdictAccent = when (scan.verdict) {
        "SAFE" -> SeekerEmerald
        "CAUTION" -> SeekerAmber
        else -> SeekerRose
    }

    if (showDangerSwapConfirm) {
        AlertDialog(
            onDismissRequest = { showDangerSwapConfirm = false },
            containerColor = SeekerSurface,
            title = {
                Text("High-Risk Token Warning", color = SeekerRose, fontWeight = FontWeight.Bold)
            },
            text = {
                Text(
                    "${scan.token.symbol} scored ${scan.safetyScore}/100 (DANGER). " +
                        "SeekerScan detected critical liquidity, authority, or slippage risk. " +
                        "Are you sure you want to open Jupiter Swap?",
                    color = SeekerText,
                    fontSize = 13.sp
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        showDangerSwapConfirm = false
                        onOpenJupiter(scan.jupiterQuote.swapUrl)
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = SeekerRose)
                ) {
                    Text("Proceed Anyway", color = Color.White, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { showDangerSwapConfirm = false }) {
                    Text("Cancel", color = SeekerEmerald)
                }
            }
        )
    }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // Verdict Banner
        Card(
            colors = CardDefaults.cardColors(containerColor = verdictAccent.copy(alpha = 0.14f)),
            border = BorderStroke(1.5.dp, verdictAccent.copy(alpha = 0.55f)),
            shape = RoundedCornerShape(18.dp)
        ) {
            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "${scan.verdict} · ${scan.safetyScore}/100",
                        color = verdictAccent,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 13.sp
                    )
                    Text(
                        text = scan.token.dex,
                        color = SeekerMuted,
                        fontSize = 11.sp
                    )
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.Bottom
                ) {
                    Text(
                        text = "${scan.token.symbol} · ${formatPriceUsd(scan.token.priceUsd)}",
                        color = SeekerText,
                        fontWeight = FontWeight.Bold,
                        fontSize = 18.sp
                    )
                    val chg = scan.token.priceChange24h
                    Text(
                        text = String.format(Locale.US, "%+.1f%% (24h)", chg),
                        color = if (chg >= 0) SeekerEmerald else SeekerRose,
                        fontWeight = FontWeight.Bold,
                        fontSize = 13.sp
                    )
                }
                Text(
                    text = scan.summary,
                    color = SeekerText.copy(alpha = 0.9f),
                    fontSize = 12.sp,
                    lineHeight = 16.sp
                )
            }
        }

        // Native 24h Compose Canvas Sparkline
        SparklineCanvas(
            points = scan.sparkline24h,
            positive = scan.token.priceChange24h >= 0
        )

        // 3 Key Metric Tiles
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            MetricTile(
                label = "Liquidity",
                value = formatCompactUsd(scan.token.liquidityUsd),
                modifier = Modifier.weight(1f)
            )
            MetricTile(
                label = "Top 10 Hold",
                value = scan.onchain.top10HolderPct?.let {
                    String.format(Locale.US, "%.1f%%", it)
                } ?: "N/A",
                modifier = Modifier.weight(1f)
            )
            MetricTile(
                label = "0.1 SOL Impact",
                value = scan.jupiterQuote.priceImpactPct?.let {
                    String.format(Locale.US, "%.2f%%", it)
                } ?: "N/A",
                modifier = Modifier.weight(1f)
            )
        }

        // 5 Safety Forensics Checks
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            scan.checks.forEach { check ->
                val badgeColor = when (check.status) {
                    "SAFE" -> SeekerEmerald
                    "CAUTION" -> SeekerAmber
                    else -> SeekerRose
                }
                Card(
                    colors = CardDefaults.cardColors(containerColor = SeekerSurface),
                    border = BorderStroke(1.dp, Color.White.copy(alpha = 0.08f)),
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                            Text(
                                text = check.label,
                                color = SeekerText,
                                fontWeight = FontWeight.SemiBold,
                                fontSize = 13.sp
                            )
                            Text(
                                text = check.explanation,
                                color = SeekerMuted,
                                fontSize = 11.sp,
                                lineHeight = 14.sp
                            )
                        }
                        Box(
                            modifier = Modifier
                                .background(badgeColor.copy(alpha = 0.18f), RoundedCornerShape(8.dp))
                                .padding(horizontal = 8.dp, vertical = 4.dp)
                        ) {
                            Text(
                                text = check.value,
                                color = badgeColor,
                                fontWeight = FontWeight.Bold,
                                fontSize = 11.sp
                            )
                        }
                    }
                }
            }
        }

        // Action Buttons Row
        Button(
            onClick = {
                if (scan.verdict == "DANGER") {
                    showDangerSwapConfirm = true
                } else {
                    onOpenJupiter(scan.jupiterQuote.swapUrl)
                }
            },
            modifier = Modifier.fillMaxWidth(),
            colors = ButtonDefaults.buttonColors(
                containerColor = if (scan.verdict == "DANGER") SeekerRose else SeekerEmerald
            ),
            shape = RoundedCornerShape(14.dp)
        ) {
            Text(
                text = if (scan.verdict == "DANGER") {
                    "High Risk — Review Before Jupiter Swap"
                } else {
                    "1-Tap Swap ${scan.token.symbol} on Jupiter"
                },
                color = if (scan.verdict == "DANGER") Color.White else Color(0xFF04130D),
                fontWeight = FontWeight.ExtraBold,
                fontSize = 13.sp
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            OutlinedButton(
                onClick = { onAddAlert(scan) },
                modifier = Modifier.weight(1f),
                border = BorderStroke(1.dp, SeekerCyan.copy(alpha = 0.5f)),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text("+ Rug Alert", color = SeekerCyan, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            }
            OutlinedButton(
                onClick = { onShareVerdict(scan) },
                modifier = Modifier.weight(1f),
                border = BorderStroke(1.dp, Color.White.copy(alpha = 0.2f)),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text("Share Receipt", color = SeekerText, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            }
        }

        OutlinedButton(
            onClick = { onAttestWithWallet(scan) },
            modifier = Modifier.fillMaxWidth(),
            border = BorderStroke(1.dp, SeekerEmerald.copy(alpha = 0.45f)),
            shape = RoundedCornerShape(12.dp)
        ) {
            Text(
                text = if (walletConnected) {
                    "Sign Safety Receipt via Seeker Seed Vault (MWA 2.0)"
                } else {
                    "Connect Seeker Wallet (MWA 2.0) & Sign Receipt"
                },
                color = SeekerEmerald,
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold
            )
        }

        Spacer(modifier = Modifier.height(2.dp))
        Text(
            text = "${scan.dataTier} · Powered by CoinGecko API · Solana Mainnet RPC",
            color = SeekerMuted,
            fontSize = 10.sp
        )
    }
}

@Composable
private fun MetricTile(label: String, value: String, modifier: Modifier = Modifier) {
    Card(
        modifier = modifier,
        colors = CardDefaults.cardColors(containerColor = SeekerSurfaceAlt),
        shape = RoundedCornerShape(12.dp)
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(10.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(label, color = SeekerMuted, fontSize = 10.sp)
            Text(value, color = SeekerText, fontWeight = FontWeight.Bold, fontSize = 13.sp)
        }
    }
}
