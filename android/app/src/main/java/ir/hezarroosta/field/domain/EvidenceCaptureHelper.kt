package ir.hezarroosta.field.domain

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.net.Uri
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import java.io.File
import java.security.MessageDigest
import java.time.Instant

data class GpsEvidence(
    val latitude: Double,
    val longitude: Double,
    val accuracyMeters: Float,
    val capturedAt: String,
    val source: String
)

data class PhotoEvidence(
    val localPath: String,
    val contentUri: Uri,
    val sha256Hex: String?,
    val sizeBytes: Long
)

/**
 * Handles GPS coordinate acquisition and tamper-evident photo evidence storage
 * (private app storage + FileProvider URI + SHA-256 checksum + extension/size guard).
 */
object EvidenceCaptureHelper {

    private const val EVIDENCE_DIR = "evidence"
    private const val MAX_PHOTO_BYTES = 10L * 1024L * 1024L // 10 MB
    private val ALLOWED_EXTENSIONS = setOf("jpg", "jpeg", "png", "webp")

    fun hasLocationPermission(context: Context): Boolean {
        val fine = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        return fine || coarse
    }

    fun hasCameraPermission(context: Context): Boolean {
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.CAMERA
        ) == PackageManager.PERMISSION_GRANTED
    }

    @SuppressLint("MissingPermission")
    fun captureBestLastKnownLocation(context: Context): GpsEvidence? {
        if (!hasLocationPermission(context)) return null
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
            ?: return null

        val providers = listOf(
            LocationManager.GPS_PROVIDER,
            LocationManager.NETWORK_PROVIDER,
            LocationManager.PASSIVE_PROVIDER
        )

        var best: Location? = null
        for (provider in providers) {
            val loc = runCatching {
                if (manager.isProviderEnabled(provider)) manager.getLastKnownLocation(provider) else null
            }.getOrNull() ?: continue
            if (best == null || loc.accuracy < best.accuracy) {
                best = loc
            }
        }

        return best?.let {
            GpsEvidence(
                latitude = it.latitude,
                longitude = it.longitude,
                accuracyMeters = it.accuracy,
                capturedAt = Instant.now().toString(),
                source = it.provider ?: "gps"
            )
        }
    }

    fun preparePhotoFileAndUri(context: Context, clientUuid: String): Pair<File, Uri> {
        val dir = File(context.filesDir, EVIDENCE_DIR).apply { mkdirs() }
        val safeId = clientUuid.replace(Regex("[^a-zA-Z0-9_-]"), "")
        val file = File(dir, "evidence_${safeId}_${System.currentTimeMillis()}.jpg")
        val uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            file
        )
        return file to uri
    }

    fun finalizePhotoEvidence(file: File, uri: Uri): Result<PhotoEvidence> = runCatching {
        require(file.exists() && file.isFile) { "فایل تصویر شواهد یافت نشد" }
        val ext = file.extension.lowercase()
        require(ext in ALLOWED_EXTENSIONS) { "پسوند فایل مجاز نیست: $ext" }
        val size = file.length()
        require(size in 1L..MAX_PHOTO_BYTES) { "حجم تصویر نامعتبر است ($size بایت)" }
        val sha256 = computeSha256(file)
        PhotoEvidence(
            localPath = file.absolutePath,
            contentUri = uri,
            sha256Hex = sha256,
            sizeBytes = size
        )
    }

    fun computeSha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buffer = ByteArray(8192)
            while (true) {
                val read = input.read(buffer)
                if (read <= 0) break
                digest.update(buffer, 0, read)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }
}
