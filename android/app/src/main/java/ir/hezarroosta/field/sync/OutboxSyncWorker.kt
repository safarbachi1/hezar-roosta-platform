package ir.hezarroosta.field.sync

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import ir.hezarroosta.field.data.local.AppDatabase
import ir.hezarroosta.field.data.remote.OkHttpHezarRoostaApi
import ir.hezarroosta.field.domain.OutboxSyncEngine
import ir.hezarroosta.field.domain.OutboxSyncResult
import ir.hezarroosta.field.security.KeystoreManager
import java.util.concurrent.TimeUnit

/**
 * Background WorkManager worker responsible for draining the offline Room outbox
 * whenever network connectivity is available, using exponential backoff on transient failures.
 */
class OutboxSyncWorker(
    appContext: Context,
    workerParams: WorkerParameters
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result {
        val keystore = KeystoreManager.create(applicationContext)
        if (keystore.getAuthToken().isNullOrBlank()) {
            // Do not hammer the server if user is signed out; retry once session is restored.
            return Result.failure()
        }

        val db = AppDatabase.getInstance(applicationContext, keystore)
        val api = OkHttpHezarRoostaApi.create(keystore)
        val engine = OutboxSyncEngine(
            draftDao = db.fieldReportDraftDao(),
            projectDao = db.projectDao(),
            conflictDao = db.syncConflictDao(),
            auditDao = db.syncAuditDao(),
            api = api
        )

        return when (engine.syncPendingOutbox()) {
            is OutboxSyncResult.Completed -> Result.success()
            is OutboxSyncResult.RetryNeeded -> Result.retry()
        }
    }

    companion object {
        private const val UNIQUE_OUTBOX_WORK = "hezar_roosta_outbox_sync"
        private const val UNIQUE_PERIODIC_WORK = "hezar_roosta_periodic_outbox_sync"
        private const val INITIAL_BACKOFF_SECONDS = 30L

        private fun connectedConstraints(): Constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()

        fun enqueueImmediateSync(context: Context) {
            val request = OneTimeWorkRequestBuilder<OutboxSyncWorker>()
                .setConstraints(connectedConstraints())
                .setBackoffCriteria(
                    BackoffPolicy.EXPONENTIAL,
                    INITIAL_BACKOFF_SECONDS,
                    TimeUnit.SECONDS
                )
                .build()

            WorkManager.getInstance(context.applicationContext).enqueueUniqueWork(
                UNIQUE_OUTBOX_WORK,
                ExistingWorkPolicy.REPLACE,
                request
            )
        }

        fun schedulePeriodicSync(context: Context) {
            val request = PeriodicWorkRequestBuilder<OutboxSyncWorker>(15, TimeUnit.MINUTES)
                .setConstraints(connectedConstraints())
                .setBackoffCriteria(
                    BackoffPolicy.EXPONENTIAL,
                    INITIAL_BACKOFF_SECONDS,
                    TimeUnit.SECONDS
                )
                .build()

            WorkManager.getInstance(context.applicationContext).enqueueUniquePeriodicWork(
                UNIQUE_PERIODIC_WORK,
                ExistingPeriodicWorkPolicy.KEEP,
                request
            )
        }
    }
}
