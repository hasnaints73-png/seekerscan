package com.seekerscan.app.scanner

import android.annotation.SuppressLint
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.common.InputImage
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicLong

@SuppressLint("UnsafeOptInUsageError")
@Composable
fun QrCameraView(
    modifier: Modifier = Modifier,
    onQrDetected: (String) -> Unit
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val analyzerExecutor = remember { Executors.newSingleThreadExecutor() }
    val barcodeScanner = remember { BarcodeScanning.getClient() }
    val lastEmitMs = remember { AtomicLong(0L) }

    DisposableEffect(Unit) {
        onDispose {
            runCatching { barcodeScanner.close() }
            runCatching { analyzerExecutor.shutdown() }
        }
    }

    Box(
        modifier = modifier
            .clip(RoundedCornerShape(22.dp))
            .background(Color(0xFF040A0D))
    ) {
        AndroidView(
            modifier = Modifier.fillMaxSize(),
            factory = { ctx ->
                val previewView = PreviewView(ctx).apply {
                    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
                    scaleType = PreviewView.ScaleType.FILL_CENTER
                }

                val cameraProviderFuture = ProcessCameraProvider.getInstance(ctx)
                cameraProviderFuture.addListener({
                    val cameraProvider = runCatching { cameraProviderFuture.get() }.getOrNull()
                        ?: return@addListener

                    val preview = Preview.Builder().build().also {
                        it.surfaceProvider = previewView.surfaceProvider
                    }

                    val imageAnalysis = ImageAnalysis.Builder()
                        .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                        .build()

                    imageAnalysis.setAnalyzer(analyzerExecutor) { imageProxy ->
                        val mediaImage = imageProxy.image
                        if (mediaImage != null) {
                            val inputImage = InputImage.fromMediaImage(
                                mediaImage,
                                imageProxy.imageInfo.rotationDegrees
                            )
                            barcodeScanner.process(inputImage)
                                .addOnSuccessListener { barcodes ->
                                    val rawValue = barcodes.firstOrNull()?.rawValue?.trim()
                                    if (!rawValue.isNullOrEmpty()) {
                                        val now = System.currentTimeMillis()
                                        val prev = lastEmitMs.get()
                                        if (now - prev > 2200L && lastEmitMs.compareAndSet(prev, now)) {
                                            previewView.post { onQrDetected(rawValue) }
                                        }
                                    }
                                }
                                .addOnCompleteListener {
                                    imageProxy.close()
                                }
                        } else {
                            imageProxy.close()
                        }
                    }

                    runCatching {
                        cameraProvider.unbindAll()
                        cameraProvider.bindToLifecycle(
                            lifecycleOwner,
                            CameraSelector.DEFAULT_BACK_CAMERA,
                            preview,
                            imageAnalysis
                        )
                    }
                }, ContextCompat.getMainExecutor(ctx))

                previewView
            }
        )

        // Emerald viewfinder reticle overlay
        Canvas(modifier = Modifier.fillMaxSize()) {
            val padX = size.width * 0.16f
            val padY = size.height * 0.16f
            val len = minOf(size.width, size.height) * 0.14f
            val stroke = 7f
            val emerald = Color(0xFF14F195)
            val cyan = Color(0xFF00C2FF)

            // Top-left
            drawLine(emerald, Offset(padX, padY), Offset(padX + len, padY), stroke, StrokeCap.Round)
            drawLine(emerald, Offset(padX, padY), Offset(padX, padY + len), stroke, StrokeCap.Round)
            // Top-right
            drawLine(emerald, Offset(size.width - padX, padY), Offset(size.width - padX - len, padY), stroke, StrokeCap.Round)
            drawLine(emerald, Offset(size.width - padX, padY), Offset(size.width - padX, padY + len), stroke, StrokeCap.Round)
            // Bottom-left
            drawLine(cyan, Offset(padX, size.height - padY), Offset(padX + len, size.height - padY), stroke, StrokeCap.Round)
            drawLine(cyan, Offset(padX, size.height - padY), Offset(padX, size.height - padY - len), stroke, StrokeCap.Round)
            // Bottom-right
            drawLine(cyan, Offset(size.width - padX, size.height - padY), Offset(size.width - padX - len, size.height - padY), stroke, StrokeCap.Round)
            drawLine(cyan, Offset(size.width - padX, size.height - padY), Offset(size.width - padX, size.height - padY - len), stroke, StrokeCap.Round)
        }

        Text(
            text = "Aim at any Solana QR, mint, or Solana Pay code",
            color = Color.White,
            fontSize = 11.sp,
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(bottom = 10.dp)
                .background(Color(0xAA060B0E), RoundedCornerShape(999.dp))
                .padding(horizontal = 12.dp, vertical = 4.dp)
        )
    }
}
