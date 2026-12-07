package ir.hezarroosta.field

import android.app.Application
import ir.hezarroosta.field.data.FieldRepository
import ir.hezarroosta.field.data.local.AppDatabase
import ir.hezarroosta.field.data.remote.OkHttpHezarRoostaApi
import ir.hezarroosta.field.security.KeystoreManager
import ir.hezarroosta.field.sync.OutboxSyncWorker

class HezarRoostaApp : Application() {

    lateinit var keystoreManager: KeystoreManager
        private set

    lateinit var database: AppDatabase
        private set

    lateinit var repository: FieldRepository
        private set

    override fun onCreate() {
        super.onCreate()
        keystoreManager = KeystoreManager.create(this)
        database = AppDatabase.getInstance(this, keystoreManager)
        val api = OkHttpHezarRoostaApi.create(keystoreManager)
        repository = FieldRepository(
            appContext = this,
            db = database,
            api = api,
            keystoreManager = keystoreManager
        )
        OutboxSyncWorker.schedulePeriodicSync(this)
    }
}
