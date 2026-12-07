package ir.hezarroosta.field.data.remote

import ir.hezarroosta.field.BuildConfig
import ir.hezarroosta.field.security.KeystoreManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.CertificatePinner
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import java.io.IOException
import java.util.concurrent.TimeUnit

data class TlsPinningConfig(
    val host: String,
    val sha256Pin: String,
    val enabled: Boolean
)

sealed class SyncPushApiOutcome {
    data class Success(val data: SyncPushDataDto) : SyncPushApiOutcome()
    data class ConflictHttp409(val conflicts: List<SyncConflictItemDto>, val message: String) : SyncPushApiOutcome()
    data class HttpError(val code: Int, val errorCode: String, val message: String, val retryable: Boolean) : SyncPushApiOutcome()
}

/**
 * Typed API contract matching Documentation/API_CONTRACT_V1.md (`/api/v1` endpoints).
 * Interface abstraction enables deterministic unit testing without a live backend.
 */
interface HezarRoostaApi {
    suspend fun login(request: LoginRequestDto): Result<LoginDataDto>
    suspend fun bootstrap(): Result<BootstrapDataDto>
    suspend fun pushSyncBatch(idempotencyKey: String, request: SyncPushRequestDto): SyncPushApiOutcome
    suspend fun getConflicts(): Result<List<SyncConflictItemDto>>
    suspend fun resolveConflict(conflictId: Long, request: ResolveConflictRequestDto): Result<Unit>
}

class AuthInterceptor(
    private val tokenProvider: () -> String?
) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val original = chain.request()
        val builder = original.newBuilder()
            .header("Accept", "application/json")
            .header("X-Client-Platform", "android-offline")

        val token = tokenProvider()
        if (!token.isNullOrBlank() && original.header("Authorization") == null) {
            builder.header("Authorization", "Bearer $token")
        }
        return chain.proceed(builder.build())
    }
}

class OkHttpHezarRoostaApi(
    private val baseUrl: String = BuildConfig.API_BASE_URL,
    private val client: OkHttpClient,
    private val json: Json = defaultJson
) : HezarRoostaApi {

    override suspend fun login(request: LoginRequestDto): Result<LoginDataDto> =
        withContext(Dispatchers.IO) {
            runCatching {
                val body = json.encodeToString(request).toRequestBody(JSON_MEDIA_TYPE)
                val httpRequest = Request.Builder()
                    .url("$baseUrl/auth/login")
                    .post(body)
                    .build()
                executeEnvelope<LoginDataDto>(httpRequest)
            }
        }

    override suspend fun bootstrap(): Result<BootstrapDataDto> =
        withContext(Dispatchers.IO) {
            runCatching {
                val httpRequest = Request.Builder()
                    .url("$baseUrl/sync/bootstrap")
                    .get()
                    .build()
                executeEnvelope<BootstrapDataDto>(httpRequest)
            }
        }

    override suspend fun pushSyncBatch(
        idempotencyKey: String,
        request: SyncPushRequestDto
    ): SyncPushApiOutcome = withContext(Dispatchers.IO) {
        val payloadJson = json.encodeToString(request)
        val httpRequest = Request.Builder()
            .url("$baseUrl/sync/push")
            .header("Idempotency-Key", idempotencyKey)
            .post(payloadJson.toRequestBody(JSON_MEDIA_TYPE))
            .build()

        client.newCall(httpRequest).execute().use { response ->
            val rawBody = response.body?.string().orEmpty()
            if (response.code == 409) {
                val envelope = runCatching {
                    json.decodeFromString<ApiEnvelope<SyncPushDataDto>>(rawBody)
                }.getOrNull()
                val conflicts = envelope?.data?.conflicts.orEmpty()
                return@withContext SyncPushApiOutcome.ConflictHttp409(
                    conflicts = conflicts,
                    message = envelope?.error?.message ?: "تعارض نسخه در سرور رخ داد"
                )
            }
            if (!response.isSuccessful) {
                val err = runCatching {
                    json.decodeFromString<ApiEnvelope<SyncPushDataDto>>(rawBody).error
                }.getOrNull()
                return@withContext SyncPushApiOutcome.HttpError(
                    code = response.code,
                    errorCode = err?.code ?: "HTTP_${response.code}",
                    message = err?.message ?: response.message,
                    retryable = response.code >= 500 || response.code == 429
                )
            }

            val envelope = json.decodeFromString<ApiEnvelope<SyncPushDataDto>>(rawBody)
            if (!envelope.success || envelope.data == null) {
                return@withContext SyncPushApiOutcome.HttpError(
                    code = response.code,
                    errorCode = envelope.error?.code ?: "API_ERROR",
                    message = envelope.error?.message ?: "خطای نامشخص در پاسخ همگام‌سازی",
                    retryable = false
                )
            }
            SyncPushApiOutcome.Success(envelope.data)
        }
    }

    override suspend fun getConflicts(): Result<List<SyncConflictItemDto>> =
        withContext(Dispatchers.IO) {
            runCatching {
                val httpRequest = Request.Builder()
                    .url("$baseUrl/sync/conflicts")
                    .get()
                    .build()
                executeEnvelope<SyncConflictsListDto>(httpRequest).conflicts
            }
        }

    override suspend fun resolveConflict(
        conflictId: Long,
        request: ResolveConflictRequestDto
    ): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val body = json.encodeToString(request).toRequestBody(JSON_MEDIA_TYPE)
            val httpRequest = Request.Builder()
                .url("$baseUrl/sync/conflicts/$conflictId/resolve")
                .post(body)
                .build()
            client.newCall(httpRequest).execute().use { response ->
                if (!response.isSuccessful) {
                    throw IOException("Conflict resolve failed: HTTP ${response.code}")
                }
            }
        }
    }

    private inline fun <reified T> executeEnvelope(request: Request): T {
        client.newCall(request).execute().use { response ->
            val rawBody = response.body?.string().orEmpty()
            val envelope = runCatching {
                json.decodeFromString<ApiEnvelope<T>>(rawBody)
            }.getOrNull()

            if (!response.isSuccessful) {
                val errMsg = envelope?.error?.message?.takeIf { it.isNotBlank() }
                    ?: "HTTP ${response.code}: ${response.message}"
                throw IOException(errMsg)
            }
            if (envelope == null || !envelope.success || envelope.data == null) {
                throw IOException(envelope?.error?.message ?: "Invalid API envelope")
            }
            return envelope.data
        }
    }

    companion object {
        private val JSON_MEDIA_TYPE = "application/json; charset=utf-8".toMediaType()

        val defaultJson: Json = Json {
            ignoreUnknownKeys = true
            isLenient = true
            encodeDefaults = true
        }

        fun create(
            keystoreManager: KeystoreManager,
            baseUrl: String = BuildConfig.API_BASE_URL,
            pinningConfig: TlsPinningConfig = TlsPinningConfig(
                host = BuildConfig.TLS_PIN_HOST,
                sha256Pin = BuildConfig.TLS_PIN_SHA256,
                enabled = !baseUrl.startsWith("http://10.0.2.2") &&
                    !baseUrl.startsWith("http://localhost") &&
                    !baseUrl.startsWith("http://127.0.0.1")
            )
        ): OkHttpHezarRoostaApi {
            val builder = OkHttpClient.Builder()
                .connectTimeout(15, TimeUnit.SECONDS)
                .readTimeout(25, TimeUnit.SECONDS)
                .writeTimeout(25, TimeUnit.SECONDS)
                .addInterceptor(AuthInterceptor { keystoreManager.getAuthToken() })

            if (pinningConfig.enabled && pinningConfig.host.isNotBlank()) {
                val pinner = CertificatePinner.Builder()
                    .add(pinningConfig.host, pinningConfig.sha256Pin)
                    .build()
                builder.certificatePinner(pinner)
            }

            return OkHttpHezarRoostaApi(
                baseUrl = baseUrl.trimEnd('/'),
                client = builder.build()
            )
        }
    }
}
