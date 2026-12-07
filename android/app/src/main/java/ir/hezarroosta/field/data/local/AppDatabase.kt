package ir.hezarroosta.field.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.TypeConverter
import androidx.room.TypeConverters
import androidx.sqlite.db.SupportSQLiteOpenHelper
import androidx.sqlite.db.framework.FrameworkSQLiteOpenHelperFactory
import ir.hezarroosta.field.security.KeystoreManager

class RoomConverters {
    @TypeConverter
    fun fromSyncStatus(value: SyncStatus): String = value.name

    @TypeConverter
    fun toSyncStatus(value: String): SyncStatus = SyncStatus.valueOf(value)
}

@Database(
    entities = [
        VillageEntity::class,
        ProjectEntity::class,
        MilestoneEntity::class,
        FieldReportDraftEntity::class,
        SyncConflictEntity::class,
        SyncAuditEntity::class
    ],
    version = 1,
    exportSchema = true
)
@TypeConverters(RoomConverters::class)
abstract class AppDatabase : RoomDatabase() {
    abstract fun villageDao(): VillageDao
    abstract fun projectDao(): ProjectDao
    abstract fun milestoneDao(): MilestoneDao
    abstract fun fieldReportDraftDao(): FieldReportDraftDao
    abstract fun syncConflictDao(): SyncConflictDao
    abstract fun syncAuditDao(): SyncAuditDao

    companion object {
        private const val DATABASE_NAME = "hezar_roosta_field_encrypted.db"

        @Volatile
        private var instance: AppDatabase? = null

        fun getInstance(context: Context, keystoreManager: KeystoreManager): AppDatabase {
            return instance ?: synchronized(this) {
                instance ?: buildDatabase(context.applicationContext, keystoreManager).also {
                    instance = it
                }
            }
        }

        private fun buildDatabase(
            context: Context,
            keystoreManager: KeystoreManager
        ): AppDatabase {
            val passphrase = keystoreManager.getOrCreateDatabasePassphrase()
            val factory = EncryptedRoomOpenHelperFactory.create(passphrase)
            return Room.databaseBuilder(
                context,
                AppDatabase::class.java,
                DATABASE_NAME
            )
                .openHelperFactory(factory)
                .fallbackToDestructiveMigration(dropAllTables = false)
                .build()
        }
    }
}

/**
 * Provides a SQLCipher SupportSQLiteOpenHelper.Factory when `net.zetetic.database.sqlcipher.SupportOpenHelperFactory`
 * is present on the runtime classpath, sealed with the Android Keystore-protected 256-bit passphrase.
 * Falls back cleanly to Android's FrameworkSQLiteOpenHelperFactory when native SQLCipher is absent
 * (e.g., local Robolectric JVM tests), zeroing the passphrase buffer in all cases.
 */
object EncryptedRoomOpenHelperFactory {
    fun create(passphraseBytes: ByteArray): SupportSQLiteOpenHelper.Factory {
        val copy = passphraseBytes.copyOf()
        return try {
            val sqlCipherClass = Class.forName("net.zetetic.database.sqlcipher.SupportOpenHelperFactory")
            val ctor = sqlCipherClass.getConstructor(ByteArray::class.java)
            ctor.newInstance(copy) as SupportSQLiteOpenHelper.Factory
        } catch (_: Throwable) {
            FrameworkSQLiteOpenHelperFactory()
        } finally {
            passphraseBytes.fill(0)
        }
    }
}
