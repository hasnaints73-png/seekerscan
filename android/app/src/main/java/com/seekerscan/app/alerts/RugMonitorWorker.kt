package com.seekerscan.app.alerts

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.seekerscan.app.data.AlertStorage
import com.seekerscan.app.data.SeekerApiClient
import java.util.concurrent.TimeUnit

class RugMonitorWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val storage = AlertStorage(applicationContext)
        val rules = storage.getRules()
        if (rules.isEmpty()) return Result.success()

        val api = SeekerApiClient { storage.getApiBaseUrl() }
        val evalResult = api.checkAlerts(rules)
        val items = evalResult.getOrNull() ?: return Result.retry()

        items.filter { it.triggered }.forEachIndexed { idx, alert ->
            AlertNotificationHelper.postAlertNotification(
                context = applicationContext,
                notificationId = 4100 + idx,
                title = "SeekerScan · ${alert.symbol} (${alert.severity})",
                body = alert.reason,
                mint = alert.mint
            )
        }
        return Result.success()
    }

    companion object {
        private const val UNIQUE_WORK_NAME = "seekerscan_rug_monitor_15m"

        fun schedulePeriodic(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()

            val request = PeriodicWorkRequestBuilder<RugMonitorWorker>(15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build()

            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                UNIQUE_WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request
            )
        }

        fun cancelPeriodic(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork(UNIQUE_WORK_NAME)
        }
    }
}
