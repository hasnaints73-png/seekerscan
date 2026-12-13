package com.seekerscan.app

import android.Manifest
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.nfc.NdefMessage
import android.nfc.NdefRecord
import android.nfc.NfcAdapter
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountBalanceWallet
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Explore
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.seekerscan.app.alerts.AlertNotificationHelper
import com.seekerscan.app.alerts.RugMonitorWorker
import com.seekerscan.app.data.AlertStorage
import com.seekerscan.app.data.ScanResult
import com.seekerscan.app.data.SeekerApiClient
import com.seekerscan.app.data.TrendingToken
import com.seekerscan.app.data.WalletXrayResult
import com.seekerscan.app.data.WatchAlertRule
import com.seekerscan.app.scanner.QrCameraView
import com.seekerscan.app.ui.components.SafetyHudCard
import com.seekerscan.app.ui.components.formatCompactUsd
import com.seekerscan.app.ui.components.formatPriceUsd
import com.seekerscan.app.ui.theme.SeekerAmber
import com.seekerscan.app.ui.theme.SeekerBg
import com.seekerscan.app.ui.theme.SeekerCyan
import com.seekerscan.app.ui.theme.SeekerEmerald
import com.seekerscan.app.ui.theme.SeekerMuted
import com.seekerscan.app.ui.theme.SeekerRose
import com.seekerscan.app.ui.theme.SeekerScanTheme
import com.seekerscan.app.ui.theme.SeekerSurface
import com.seekerscan.app.ui.theme.SeekerSurfaceAlt
import com.seekerscan.app.ui.theme.SeekerText
import com.seekerscan.app.util.Base58
import com.seekerscan.app.util.SolanaInputParser
import com.solana.mobilewalletadapter.clientlib.ActivityResultSender
import com.solana.mobilewalletadapter.clientlib.ConnectionIdentity
import com.solana.mobilewalletadapter.clientlib.MobileWalletAdapter
import com.solana.mobilewalletadapter.clientlib.Solana
import com.solana.mobilewalletadapter.clientlib.TransactionResult
import kotlinx.coroutines.launch
import java.nio.charset.Charset
import java.util.Locale

class MainActivity : ComponentActivity() {
    private lateinit var activityResultSender: ActivityResultSender
    private lateinit var walletAdapter: MobileWalletAdapter
    private var nfcAdapter: NfcAdapter? = null
    private val incomingPayloadState = mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // MWA 2.0 ActivityResultSender MUST be initialized in onCreate before STARTED
        activityResultSender = ActivityResultSender(this)
        walletAdapter = MobileWalletAdapter(
            connectionIdentity = ConnectionIdentity(
                identityUri = Uri.parse("https://seekerscan.vercel.app"),
                iconUri = Uri.parse("favicon.ico"),
                identityName = "SeekerScan"
            )
        ).apply {
            blockchain = Solana.Mainnet
        }

        nfcAdapter = NfcAdapter.getDefaultAdapter(this)
        AlertNotificationHelper.ensureChannel(this)
        RugMonitorWorker.schedulePeriodic(this)

        extractPayloadFromIntent(intent)?.let { incomingPayloadState.value = it }

        setContent {
            SeekerScanTheme {
                SeekerScanApp(
                    incomingPayload = incomingPayloadState.value,
                    onConsumeIncomingPayload = { incomingPayloadState.value = null },
                    hasNfcHardware = nfcAdapter != null,
                    isNfcEnabled = nfcAdapter?.isEnabled == true,
                    onHapticPulse = { triggerHapticPulse() },
                    onConnectWallet = { connectSeekerWallet() },
                    onDisconnectWallet = { disconnectSeekerWallet() },
                    onSignAttestation = { msg -> signSafetyAttestation(msg) }
                )
            }
        }
    }

    override fun onResume() {
        super.onResume()
        val adapter = nfcAdapter ?: return
        if (!adapter.isEnabled) return
        val nfcIntent = Intent(this, javaClass).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
        val pendingFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            PendingIntent.FLAG_MUTABLE
        } else {
            0
        }
        val pendingIntent = PendingIntent.getActivity(this, 0, nfcIntent, pendingFlags)
        runCatching { adapter.enableForegroundDispatch(this, pendingIntent, null, null) }
    }

    override fun onPause() {
        super.onPause()
        runCatching { nfcAdapter?.disableForegroundDispatch(this) }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        extractPayloadFromIntent(intent)?.let { payload ->
            triggerHapticPulse()
            incomingPayloadState.value = payload
        }
    }

    @Suppress("DEPRECATION")
    private fun extractPayloadFromIntent(intent: Intent?): String? {
        if (intent == null) return null
        if (intent.action == Intent.ACTION_VIEW) {
            return intent.dataString
        }
        if (intent.action == NfcAdapter.ACTION_NDEF_DISCOVERED ||
            intent.action == NfcAdapter.ACTION_TAG_DISCOVERED
        ) {
            val rawMsgs = intent.getParcelableArrayExtra(NfcAdapter.EXTRA_NDEF_MESSAGES)
            val firstMsg = rawMsgs?.firstOrNull() as? NdefMessage ?: return null
            for (record in firstMsg.records) {
                val uri = record.toUri()
                if (uri != null) return uri.toString()
                val payload = record.payload
                if (payload.isEmpty()) continue
                if (record.tnf == NdefRecord.TNF_WELL_KNOWN && record.type.contentEquals(NdefRecord.RTD_TEXT)) {
                    val status = payload[0].toInt()
                    val langLen = status and 0x3F
                    if (payload.size > langLen + 1) {
                        val encoding = if ((status and 0x80) == 0) Charsets.UTF_8 else Charset.forName("UTF-16")
                        return String(payload, langLen + 1, payload.size - langLen - 1, encoding)
                    }
                } else if (record.tnf == NdefRecord.TNF_MIME_MEDIA && record.toMimeType() == "text/plain") {
                    return String(payload, Charsets.UTF_8)
                }
            }
        }
        return null
    }

    @Suppress("DEPRECATION")
    private fun triggerHapticPulse() {
        runCatching {
            val effect = VibrationEffect.createOneShot(45L, VibrationEffect.DEFAULT_AMPLITUDE)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vm = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
                vm.defaultVibrator.vibrate(effect)
            } else {
                val v = getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
                v.vibrate(effect)
            }
        }
    }

    private suspend fun connectSeekerWallet(): Result<String> {
        return when (val result = walletAdapter.connect(activityResultSender)) {
            is TransactionResult.Success -> {
                val pubkeyBytes = result.authResult.accounts.firstOrNull()?.publicKey
                if (pubkeyBytes != null) {
                    Result.success(Base58.encode(pubkeyBytes))
                } else {
                    Result.failure(IllegalStateException("Wallet authorized without returning an account."))
                }
            }
            is TransactionResult.NoWalletFound -> {
                Result.failure(
                    IllegalStateException(
                        "No MWA 2.0 wallet found. Install Phantom/Solflare Mobile or run on Solana Seeker Seed Vault."
                    )
                )
            }
            is TransactionResult.Failure -> {
                Result.failure(IllegalStateException(result.message))
            }
        }
    }

    private suspend fun disconnectSeekerWallet(): Result<Unit> {
        return when (val result = walletAdapter.disconnect(activityResultSender)) {
            is TransactionResult.Success -> Result.success(Unit)
            is TransactionResult.NoWalletFound -> Result.success(Unit)
            is TransactionResult.Failure -> Result.failure(IllegalStateException(result.message))
        }
    }

    private suspend fun signSafetyAttestation(message: String): Result<Pair<String, String>> {
        return runCatching {
            val result = walletAdapter.transact(activityResultSender) { authResult ->
                val accountBytes = authResult.accounts.firstOrNull()?.publicKey
                    ?: throw IllegalStateException("Wallet returned no authorized account.")
                val signRes = signMessagesDetached(
                    messages = arrayOf(message.encodeToByteArray()),
                    addresses = arrayOf(accountBytes)
                )
                val sigBytes = signRes.messages.firstOrNull()?.signatures?.firstOrNull()
                    ?: throw IllegalStateException("Wallet returned no message signature.")
                Pair(Base58.encode(accountBytes), Base58.encode(sigBytes))
            }
            when (result) {
                is TransactionResult.Success -> result.payload
                is TransactionResult.NoWalletFound -> throw IllegalStateException(
                    "No MWA 2.0 wallet detected. Open on Solana Seeker or install Phantom/Solflare."
                )
                is TransactionResult.Failure -> throw IllegalStateException(result.message)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SeekerScanApp(
    incomingPayload: String?,
    onConsumeIncomingPayload: () -> Unit,
    hasNfcHardware: Boolean,
    isNfcEnabled: Boolean,
    onHapticPulse: () -> Unit,
    onConnectWallet: suspend () -> Result<String>,
    onDisconnectWallet: suspend () -> Result<Unit>,
    onSignAttestation: suspend (String) -> Result<Pair<String, String>>
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val storage = remember { AlertStorage(context) }
    val apiClient = remember { SeekerApiClient { storage.getApiBaseUrl() } }
    val snackbarHostState = remember { SnackbarHostState() }

    var selectedTab by remember { mutableIntStateOf(0) }
    var cameraEnabled by remember { mutableStateOf(false) }
    var hasCameraPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED
        )
    }

    var queryInput by remember { mutableStateOf("BONK") }
    var scanResult by remember { mutableStateOf<ScanResult?>(null) }
    var scanLoading by remember { mutableStateOf(false) }
    var scanError by remember { mutableStateOf<String?>(null) }

    var trendingList by remember { mutableStateOf<List<TrendingToken>>(emptyList()) }
    var trendingLoading by remember { mutableStateOf(false) }

    var alertRules by remember { mutableStateOf(storage.getRules()) }
    var monitorEnabled by remember { mutableStateOf(true) }
    var lastAlertSummary by remember { mutableStateOf<String?>(null) }

    var walletAddress by remember { mutableStateOf(storage.getWalletAddress()) }
    var lastAttestation by remember { mutableStateOf(storage.getLastAttestation()) }
    var apiBaseUrlInput by remember { mutableStateOf(storage.getApiBaseUrl()) }
    var watchWalletInput by remember {
        mutableStateOf(storage.getWalletAddress() ?: "86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY")
    }
    var walletXray by remember { mutableStateOf<WalletXrayResult?>(null) }
    var walletXrayLoading by remember { mutableStateOf(false) }

    val cameraPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        hasCameraPermission = granted
        cameraEnabled = granted
        if (!granted) {
            scope.launch { snackbarHostState.showSnackbar("Camera permission denied — use paste or quick chips.") }
        }
    }

    val notifPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        scope.launch {
            snackbarHostState.showSnackbar(
                if (granted) "Push notifications enabled for Rug-Drop alerts."
                else "Notification permission denied — alerts stay visible in-app."
            )
        }
    }

    fun performScan(raw: String, vibrate: Boolean = false) {
        val parsed = SolanaInputParser.parse(raw) ?: return
        if (vibrate) onHapticPulse()
        queryInput = parsed.queryForApi
        selectedTab = 0
        scope.launch {
            scanLoading = true
            scanError = null
            val res = apiClient.scanToken(parsed.queryForApi)
            res.onSuccess { scanResult = it }
                .onFailure { scanError = it.message ?: "Scan failed." }
            scanLoading = false
        }
    }

    fun loadTrending() {
        scope.launch {
            trendingLoading = true
            apiClient.fetchTrending()
                .onSuccess { trendingList = it }
                .onFailure { snackbarHostState.showSnackbar(it.message ?: "Trending fetch failed") }
            trendingLoading = false
        }
    }

    // Handle initial launch scan + Discover preload
    LaunchedEffect(Unit) {
        if (incomingPayload != null) {
            performScan(incomingPayload, vibrate = true)
            onConsumeIncomingPayload()
        } else {
            performScan("BONK")
        }
        loadTrending()
    }

    // React to incoming NFC tag or deep link while app is open
    LaunchedEffect(incomingPayload) {
        if (incomingPayload != null) {
            performScan(incomingPayload, vibrate = true)
            snackbarHostState.showSnackbar("Scanned via NFC / Deep Link!")
            onConsumeIncomingPayload()
        }
    }

    Scaffold(
        containerColor = SeekerBg,
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(containerColor = SeekerSurface),
                title = {
                    Column {
                        Text(
                            text = "SeekerScan",
                            color = SeekerText,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 18.sp
                        )
                        Text(
                            text = "Solana Seeker Pre-Swap Shield · Powered by CoinGecko API",
                            color = SeekerEmerald,
                            fontSize = 10.sp
                        )
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar(containerColor = SeekerSurface) {
                NavigationBarItem(
                    selected = selectedTab == 0,
                    onClick = { selectedTab = 0 },
                    icon = { Icon(Icons.Default.QrCodeScanner, contentDescription = "Scan") },
                    label = { Text("Scan", fontSize = 11.sp) }
                )
                NavigationBarItem(
                    selected = selectedTab == 1,
                    onClick = { selectedTab = 1 },
                    icon = { Icon(Icons.Default.Explore, contentDescription = "Discover") },
                    label = { Text("Discover", fontSize = 11.sp) }
                )
                NavigationBarItem(
                    selected = selectedTab == 2,
                    onClick = { selectedTab = 2 },
                    icon = { Icon(Icons.Default.Notifications, contentDescription = "Alerts") },
                    label = { Text("Alerts", fontSize = 11.sp) }
                )
                NavigationBarItem(
                    selected = selectedTab == 3,
                    onClick = { selectedTab = 3 },
                    icon = { Icon(Icons.Default.AccountBalanceWallet, contentDescription = "Seeker") },
                    label = { Text("Seeker", fontSize = 11.sp) }
                )
            }
        }
    ) { innerPadding ->
        when (selectedTab) {
            0 -> {
                // TAB 1: LIVE CAMERAX QR SCANNER + SAFETY HUD
                LazyColumn(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(innerPadding)
                        .padding(horizontal = 14.dp),
                    contentPadding = PaddingValues(vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    item {
                        if (cameraEnabled && hasCameraPermission) {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                QrCameraView(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(220.dp),
                                    onQrDetected = { rawQr ->
                                        cameraEnabled = false
                                        performScan(rawQr, vibrate = true)
                                    }
                                )
                                OutlinedButton(
                                    onClick = { cameraEnabled = false },
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Text("Hide Camera Viewfinder", color = SeekerMuted, fontSize = 12.sp)
                                }
                            }
                        } else {
                            Button(
                                onClick = {
                                    if (hasCameraPermission) {
                                        cameraEnabled = true
                                    } else {
                                        cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                                    }
                                },
                                modifier = Modifier.fillMaxWidth(),
                                colors = ButtonDefaults.buttonColors(containerColor = SeekerEmerald),
                                shape = RoundedCornerShape(14.dp)
                            ) {
                                Icon(
                                    Icons.Default.QrCodeScanner,
                                    contentDescription = null,
                                    tint = Color(0xFF04130D)
                                )
                                Spacer(modifier = Modifier.padding(4.dp))
                                Text(
                                    "Open Live CameraX QR Scanner",
                                    color = Color(0xFF04130D),
                                    fontWeight = FontWeight.ExtraBold,
                                    fontSize = 13.sp
                                )
                            }
                        }
                    }

                    item {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            OutlinedTextField(
                                value = queryInput,
                                onValueChange = { queryInput = it },
                                modifier = Modifier.weight(1f),
                                singleLine = true,
                                label = { Text("Mint, ticker, or solana: QR URI", fontSize = 11.sp) }
                            )
                            Button(
                                onClick = { performScan(queryInput) },
                                colors = ButtonDefaults.buttonColors(containerColor = SeekerCyan),
                                shape = RoundedCornerShape(12.dp)
                            ) {
                                Text("Scan", color = Color(0xFF04130D), fontWeight = FontWeight.Bold)
                            }
                        }
                    }

                    item {
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(listOf("BONK", "JUP", "WIF", "TRUMP", "PENGU", "RAY")) { sym ->
                                FilterChip(
                                    selected = scanResult?.token?.symbol?.equals(sym, ignoreCase = true) == true,
                                    onClick = { performScan(sym) },
                                    label = { Text("\$$sym", fontSize = 12.sp) }
                                )
                            }
                        }
                    }

                    if (scanLoading) {
                        item {
                            Box(
                                modifier = Modifier.fillMaxWidth().padding(24.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                CircularProgressIndicator(color = SeekerEmerald)
                            }
                        }
                    }

                    scanError?.let { err ->
                        item {
                            Card(
                                colors = CardDefaults.cardColors(containerColor = SeekerRose.copy(alpha = 0.14f)),
                                border = BorderStroke(1.dp, SeekerRose.copy(alpha = 0.4f))
                            ) {
                                Text(
                                    text = err,
                                    color = SeekerRose,
                                    fontSize = 12.sp,
                                    modifier = Modifier.padding(12.dp)
                                )
                            }
                        }
                    }

                    scanResult?.let { result ->
                        item {
                            SafetyHudCard(
                                scan = result,
                                walletConnected = walletAddress != null,
                                onOpenJupiter = { url ->
                                    runCatching {
                                        val parsedUri = Uri.parse(url)
                                        if (parsedUri.scheme == "https" && parsedUri.host == "jup.ag") {
                                            context.startActivity(Intent(Intent.ACTION_VIEW, parsedUri))
                                        }
                                    }
                                },
                                onAddAlert = { scanned ->
                                    val newRule = WatchAlertRule(
                                        id = "rule-${System.currentTimeMillis()}",
                                        mint = scanned.token.mint,
                                        symbol = scanned.token.symbol,
                                        targetPriceBelowUsd = scanned.token.priceUsd * 0.85,
                                        minLiquidityUsd = 25000.0
                                    )
                                    val updated = (listOf(newRule) + alertRules.filterNot { it.mint == scanned.token.mint }).take(10)
                                    alertRules = updated
                                    storage.saveRules(updated)
                                    RugMonitorWorker.schedulePeriodic(context)
                                    scope.launch {
                                        snackbarHostState.showSnackbar(
                                            "Added Rug-Drop (<\$25K liq) & -15% alert for ${scanned.token.symbol}."
                                        )
                                    }
                                },
                                onShareVerdict = { scanned ->
                                    val shareText = buildString {
                                        append("SeekerScan Pre-Swap Verdict: ${scanned.token.symbol}\n")
                                        append("Verdict: ${scanned.verdict} (${scanned.safetyScore}/100)\n")
                                        append("Price: ${formatPriceUsd(scanned.token.priceUsd)} | Liq: ${formatCompactUsd(scanned.token.liquidityUsd)}\n")
                                        append("Mint: ${scanned.token.mint}\n")
                                        append("Verified via SeekerScan · Powered by CoinGecko API")
                                    }
                                    val sendIntent = Intent(Intent.ACTION_SEND).apply {
                                        type = "text/plain"
                                        putExtra(Intent.EXTRA_TEXT, shareText)
                                    }
                                    context.startActivity(Intent.createChooser(sendIntent, "Share SeekerScan Receipt"))
                                },
                                onAttestWithWallet = { scanned ->
                                    scope.launch {
                                        val cleanSym = scanned.token.symbol.replace(Regex("[\\r\\n\\t]"), " ").trim().take(20)
                                        val cleanTs = scanned.fetchedAt.replace(Regex("[\\r\\n\\t]"), " ").trim().take(36)
                                        val msg = "SeekerScan Safety Attestation\n" +
                                            "Token: $cleanSym (${scanned.token.mint})\n" +
                                            "Verdict: ${scanned.verdict} (${scanned.safetyScore}/100)\n" +
                                            "Liquidity: ${formatCompactUsd(scanned.token.liquidityUsd)}\n" +
                                            "Timestamp: $cleanTs"
                                        onSignAttestation(msg)
                                            .onSuccess { (addr, sig) ->
                                                walletAddress = addr
                                                storage.setWalletAddress(addr)
                                                lastAttestation = "${scanned.token.symbol}: ${sig.take(18)}..."
                                                storage.setLastAttestation(lastAttestation)
                                                snackbarHostState.showSnackbar(
                                                    "Signed Ed25519 receipt via Seeker Wallet!"
                                                )
                                            }
                                            .onFailure {
                                                snackbarHostState.showSnackbar(
                                                    it.message ?: "Wallet signing cancelled."
                                                )
                                            }
                                    }
                                }
                            )
                        }
                    }
                }
            }

            1 -> {
                // TAB 2: LIVE SOLANA LONG-TAIL DISCOVER FEED
                LazyColumn(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(innerPadding)
                        .padding(horizontal = 14.dp),
                    contentPadding = PaddingValues(vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    item {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column {
                                Text(
                                    "Live Long-Tail Discover",
                                    color = SeekerText,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 16.sp
                                )
                                Text(
                                    "Tap any Solana pool to run full Analyst Pro Safety HUD",
                                    color = SeekerMuted,
                                    fontSize = 11.sp
                                )
                            }
                            IconButton(onClick = { loadTrending() }) {
                                Icon(Icons.Default.Refresh, contentDescription = "Refresh", tint = SeekerEmerald)
                            }
                        }
                    }

                    if (trendingLoading && trendingList.isEmpty()) {
                        item {
                            Box(Modifier.fillMaxWidth().padding(32.dp), Alignment.Center) {
                                CircularProgressIndicator(color = SeekerEmerald)
                            }
                        }
                    }

                    items(trendingList, key = { it.mint }) { token ->
                        val pillColor = when (token.quickVerdict) {
                            "SAFE" -> SeekerEmerald
                            "CAUTION" -> SeekerAmber
                            else -> SeekerRose
                        }
                        Card(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { performScan(token.mint, vibrate = true) },
                            colors = CardDefaults.cardColors(containerColor = SeekerSurface),
                            border = BorderStroke(1.dp, Color.White.copy(alpha = 0.08f)),
                            shape = RoundedCornerShape(14.dp)
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Text(
                                            token.symbol,
                                            color = SeekerText,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 14.sp,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        Box(
                                            modifier = Modifier
                                                .background(pillColor.copy(alpha = 0.18f), RoundedCornerShape(6.dp))
                                                .padding(horizontal = 6.dp, vertical = 2.dp)
                                        ) {
                                            Text(
                                                token.riskTag,
                                                color = pillColor,
                                                fontSize = 10.sp,
                                                fontWeight = FontWeight.Bold
                                            )
                                        }
                                    }
                                    Text(
                                        "Liq ${formatCompactUsd(token.liquidityUsd)} · Vol ${formatCompactUsd(token.volume24hUsd)} · ${token.dex}",
                                        color = SeekerMuted,
                                        fontSize = 11.sp
                                    )
                                }
                                Column(horizontalAlignment = Alignment.End) {
                                    Text(
                                        formatPriceUsd(token.priceUsd),
                                        color = SeekerText,
                                        fontWeight = FontWeight.SemiBold,
                                        fontSize = 13.sp
                                    )
                                    Text(
                                        String.format(Locale.US, "%+.1f%%", token.priceChange24h),
                                        color = if (token.priceChange24h >= 0) SeekerEmerald else SeekerRose,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 11.sp
                                    )
                                }
                            }
                        }
                    }
                }
            }

            2 -> {
                // TAB 3: NATIVE WORKMANAGER PUSH ALERTS & RUG-DROP GUARD
                LazyColumn(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(innerPadding)
                        .padding(horizontal = 14.dp),
                    contentPadding = PaddingValues(vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    item {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = SeekerSurface),
                            border = BorderStroke(1.dp, SeekerEmerald.copy(alpha = 0.35f)),
                            shape = RoundedCornerShape(16.dp)
                        ) {
                            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            "15-Min WorkManager Rug Monitor",
                                            color = SeekerText,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 14.sp
                                        )
                                        Text(
                                            "Background Android worker checking liquidity floors & price targets.",
                                            color = SeekerMuted,
                                            fontSize = 11.sp
                                        )
                                    }
                                    Switch(
                                        checked = monitorEnabled,
                                        onCheckedChange = { enabled ->
                                            monitorEnabled = enabled
                                            if (enabled) RugMonitorWorker.schedulePeriodic(context)
                                            else RugMonitorWorker.cancelPeriodic(context)
                                        }
                                    )
                                }

                                Button(
                                    onClick = {
                                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                                            ContextCompat.checkSelfPermission(
                                                context,
                                                Manifest.permission.POST_NOTIFICATIONS
                                            ) != PackageManager.PERMISSION_GRANTED
                                        ) {
                                            notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                                        }
                                        scope.launch {
                                            val res = apiClient.checkAlerts(alertRules)
                                            res.onSuccess { evals ->
                                                val first = evals.firstOrNull()
                                                lastAlertSummary = first?.reason
                                                    ?: "Evaluated ${evals.size} watched Solana tokens."
                                                if (first != null) {
                                                    val posted = AlertNotificationHelper.postAlertNotification(
                                                        context = context,
                                                        notificationId = 4201,
                                                        title = "SeekerScan · ${first.symbol} Live Check",
                                                        body = first.reason,
                                                        mint = first.mint
                                                    )
                                                    snackbarHostState.showSnackbar(
                                                        if (posted) "Push notification delivered to status bar!"
                                                        else "Checked live! Grant notification permission to see status-bar push."
                                                    )
                                                }
                                            }.onFailure {
                                                snackbarHostState.showSnackbar(it.message ?: "Alert check failed")
                                            }
                                        }
                                    },
                                    modifier = Modifier.fillMaxWidth(),
                                    colors = ButtonDefaults.buttonColors(containerColor = SeekerEmerald),
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Text(
                                        "Run Live Alert Check & Test Push Now",
                                        color = Color(0xFF04130D),
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 12.sp
                                    )
                                }

                                lastAlertSummary?.let { msg ->
                                    Text(msg, color = SeekerEmerald, fontSize = 12.sp)
                                }
                            }
                        }
                    }

                    item {
                        Text(
                            "Watched Tokens (${alertRules.size}/10)",
                            color = SeekerText,
                            fontWeight = FontWeight.Bold,
                            fontSize = 14.sp
                        )
                    }

                    items(alertRules, key = { it.id }) { rule ->
                        Card(
                            colors = CardDefaults.cardColors(containerColor = SeekerSurfaceAlt),
                            shape = RoundedCornerShape(14.dp)
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(rule.symbol, color = SeekerText, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                    Text(
                                        "Min Liq Floor: ${formatCompactUsd(rule.minLiquidityUsd ?: 25000.0)}" +
                                            (rule.targetPriceBelowUsd?.let { " · Drop < ${formatPriceUsd(it)}" } ?: ""),
                                        color = SeekerMuted,
                                        fontSize = 11.sp
                                    )
                                    Text(
                                        rule.mint.take(18) + "...",
                                        color = SeekerMuted,
                                        fontSize = 10.sp
                                    )
                                }
                                IconButton(
                                    onClick = {
                                        val next = alertRules.filterNot { it.id == rule.id }
                                        alertRules = next
                                        storage.saveRules(next)
                                    }
                                ) {
                                    Icon(Icons.Default.Delete, contentDescription = "Remove", tint = SeekerRose)
                                }
                            }
                        }
                    }
                }
            }

            else -> {
                // TAB 4: SOLANA SEEKER MWA 2.0 WALLET + NFC HARDWARE + PROXY SETTINGS
                LazyColumn(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(innerPadding)
                        .padding(horizontal = 14.dp),
                    contentPadding = PaddingValues(vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    item {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = SeekerSurface),
                            border = BorderStroke(1.dp, SeekerEmerald.copy(alpha = 0.4f)),
                            shape = RoundedCornerShape(16.dp)
                        ) {
                            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                Text(
                                    "Solana Mobile Wallet Adapter 2.0",
                                    color = SeekerText,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 15.sp
                                )
                                Text(
                                    if (walletAddress != null) {
                                        "Connected (Solana Mainnet):\n$walletAddress"
                                    } else {
                                        "Connect your Solana Seeker Seed Vault, Phantom Mobile, or Solflare Mobile to cryptographically attest safety scans."
                                    },
                                    color = if (walletAddress != null) SeekerEmerald else SeekerMuted,
                                    fontSize = 12.sp
                                )
                                lastAttestation?.let { att ->
                                    Text(
                                        "Last Ed25519 Safety Receipt: $att",
                                        color = SeekerCyan,
                                        fontSize = 11.sp
                                    )
                                }
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Button(
                                        onClick = {
                                            scope.launch {
                                                onConnectWallet()
                                                    .onSuccess { addr ->
                                                        walletAddress = addr
                                                        watchWalletInput = addr
                                                        storage.setWalletAddress(addr)
                                                        snackbarHostState.showSnackbar("Connected Seeker Wallet!")
                                                    }
                                                    .onFailure {
                                                        snackbarHostState.showSnackbar(it.message ?: "Connection failed")
                                                    }
                                            }
                                        },
                                        modifier = Modifier.weight(1f),
                                        colors = ButtonDefaults.buttonColors(containerColor = SeekerEmerald),
                                        shape = RoundedCornerShape(12.dp)
                                    ) {
                                        Text(
                                            if (walletAddress == null) "Connect MWA 2.0" else "Reauthorize",
                                            color = Color(0xFF04130D),
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                    if (walletAddress != null) {
                                        OutlinedButton(
                                            onClick = {
                                                scope.launch {
                                                    onDisconnectWallet()
                                                    walletAddress = null
                                                    storage.setWalletAddress(null)
                                                    snackbarHostState.showSnackbar("Disconnected wallet.")
                                                }
                                            },
                                            shape = RoundedCornerShape(12.dp)
                                        ) {
                                            Text("Disconnect", color = SeekerRose)
                                        }
                                    }
                                }
                            }
                        }
                    }

                    item {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = SeekerSurface),
                            border = BorderStroke(1.dp, SeekerCyan.copy(alpha = 0.4f)),
                            shape = RoundedCornerShape(16.dp)
                        ) {
                            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                Text(
                                    "Wallet Dust & Reclaimable SOL Rent X-Ray",
                                    color = SeekerText,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 15.sp
                                )
                                Text(
                                    "Read-only SPL + Token-2022 audit: counts empty token accounts with reclaimable SOL rent and flags CoinGecko-unlisted dust/scam drops without blind signing.",
                                    color = SeekerMuted,
                                    fontSize = 11.sp
                                )
                                OutlinedTextField(
                                    value = watchWalletInput,
                                    onValueChange = { watchWalletInput = it },
                                    modifier = Modifier.fillMaxWidth(),
                                    singleLine = true,
                                    label = { Text("Solana Wallet (Watch Mode or MWA)", fontSize = 11.sp) }
                                )
                                Button(
                                    onClick = {
                                        val target = watchWalletInput.trim()
                                        if (target.isNotEmpty()) {
                                            scope.launch {
                                                walletXrayLoading = true
                                                apiClient.scanWalletXray(target)
                                                    .onSuccess { walletXray = it }
                                                    .onFailure {
                                                        snackbarHostState.showSnackbar(
                                                            it.message ?: "Wallet X-Ray failed"
                                                        )
                                                    }
                                                walletXrayLoading = false
                                            }
                                        }
                                    },
                                    modifier = Modifier.fillMaxWidth(),
                                    colors = ButtonDefaults.buttonColors(containerColor = SeekerCyan),
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Text(
                                        if (walletXrayLoading) "Scanning SPL & Token-2022..." else "Run Live Wallet Dust & Rent X-Ray",
                                        color = Color(0xFF04130D),
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 12.sp
                                    )
                                }

                                walletXray?.let { xray ->
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Card(
                                            modifier = Modifier.weight(1f),
                                            colors = CardDefaults.cardColors(containerColor = SeekerSurfaceAlt)
                                        ) {
                                            Column(
                                                modifier = Modifier.padding(8.dp),
                                                horizontalAlignment = Alignment.CenterHorizontally
                                            ) {
                                                Text("Reclaim Rent", color = SeekerMuted, fontSize = 10.sp)
                                                Text(
                                                    String.format(Locale.US, "+%.4f SOL", xray.reclaimableSolRent),
                                                    color = SeekerEmerald,
                                                    fontWeight = FontWeight.Bold,
                                                    fontSize = 12.sp
                                                )
                                                Text("${xray.emptyAccountCount} empty", color = SeekerMuted, fontSize = 9.sp)
                                            }
                                        }
                                        Card(
                                            modifier = Modifier.weight(1f),
                                            colors = CardDefaults.cardColors(containerColor = SeekerSurfaceAlt)
                                        ) {
                                            Column(
                                                modifier = Modifier.padding(8.dp),
                                                horizontalAlignment = Alignment.CenterHorizontally
                                            ) {
                                                Text("SPL / T-2022", color = SeekerMuted, fontSize = 10.sp)
                                                Text(
                                                    "${xray.splAccountCount} / ${xray.token2022AccountCount}",
                                                    color = SeekerText,
                                                    fontWeight = FontWeight.Bold,
                                                    fontSize = 12.sp
                                                )
                                                Text(
                                                    String.format(Locale.US, "%.2f SOL", xray.solBalance),
                                                    color = SeekerMuted,
                                                    fontSize = 9.sp
                                                )
                                            }
                                        }
                                        Card(
                                            modifier = Modifier.weight(1f),
                                            colors = CardDefaults.cardColors(containerColor = SeekerSurfaceAlt)
                                        ) {
                                            Column(
                                                modifier = Modifier.padding(8.dp),
                                                horizontalAlignment = Alignment.CenterHorizontally
                                            ) {
                                                Text("Dust / Risk", color = SeekerMuted, fontSize = 10.sp)
                                                Text(
                                                    "${xray.dustOrRiskCount} flagged",
                                                    color = SeekerAmber,
                                                    fontWeight = FontWeight.Bold,
                                                    fontSize = 12.sp
                                                )
                                                Text("${xray.verifiedCount} liquid", color = SeekerEmerald, fontSize = 9.sp)
                                            }
                                        }
                                    }

                                    xray.holdings.take(6).forEach { h ->
                                        val statusColor = when (h.status) {
                                            "VERIFIED" -> SeekerEmerald
                                            "THIN_RISK" -> SeekerAmber
                                            else -> SeekerRose
                                        }
                                        Card(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clickable { performScan(h.mint, vibrate = true) },
                                            colors = CardDefaults.cardColors(containerColor = SeekerSurfaceAlt),
                                            shape = RoundedCornerShape(10.dp)
                                        ) {
                                            Row(
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .padding(10.dp),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                                    Text(
                                                        "${h.symbol} · ${h.program}",
                                                        color = SeekerText,
                                                        fontWeight = FontWeight.Bold,
                                                        fontSize = 12.sp
                                                    )
                                                    Text(
                                                        h.note,
                                                        color = SeekerMuted,
                                                        fontSize = 10.sp,
                                                        maxLines = 2,
                                                        overflow = TextOverflow.Ellipsis
                                                    )
                                                }
                                                Text(
                                                    h.status.replace("_", " "),
                                                    color = statusColor,
                                                    fontWeight = FontWeight.Bold,
                                                    fontSize = 10.sp
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    item {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = SeekerSurface),
                            shape = RoundedCornerShape(16.dp)
                        ) {
                            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(
                                    "NFC Tap-to-Scan Hardware",
                                    color = SeekerText,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 14.sp
                                )
                                val statusText = when {
                                    !hasNfcHardware -> "No NFC radio detected on this device/emulator — QR & Deep Links remain active."
                                    isNfcEnabled -> "NFC Ready! Hold your Seeker phone near any NDEF Solana mint or solana: URI tag."
                                    else -> "NFC hardware present, but disabled in Android Settings."
                                }
                                Text(
                                    statusText,
                                    color = if (isNfcEnabled) SeekerEmerald else SeekerMuted,
                                    fontSize = 12.sp
                                )
                            }
                        }
                    }

                    item {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = SeekerSurface),
                            shape = RoundedCornerShape(16.dp)
                        ) {
                            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text(
                                    "Zero-Key-in-APK Backend Proxy",
                                    color = SeekerText,
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 14.sp
                                )
                                Text(
                                    "No CoinGecko API keys are embedded in this APK. All Analyst Pro requests route through your HTTPS proxy:",
                                    color = SeekerMuted,
                                    fontSize = 11.sp
                                )
                                OutlinedTextField(
                                    value = apiBaseUrlInput,
                                    onValueChange = { apiBaseUrlInput = it },
                                    modifier = Modifier.fillMaxWidth(),
                                    singleLine = true,
                                    label = { Text("SeekerScan Proxy URL", fontSize = 11.sp) }
                                )
                                Button(
                                    onClick = {
                                        storage.setApiBaseUrl(apiBaseUrlInput)
                                        scope.launch {
                                            snackbarHostState.showSnackbar("Saved proxy URL: ${storage.getApiBaseUrl()}")
                                        }
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = SeekerCyan),
                                    shape = RoundedCornerShape(10.dp)
                                ) {
                                    Text("Save Proxy URL", color = Color(0xFF04130D), fontWeight = FontWeight.Bold)
                                }
                                Text(
                                    "SeekerScan v${BuildConfig.VERSION_NAME} · Powered by CoinGecko API",
                                    color = SeekerMuted,
                                    fontSize = 11.sp
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
