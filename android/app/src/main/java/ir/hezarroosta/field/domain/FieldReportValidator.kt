package ir.hezarroosta.field.domain

data class ValidationResult(
    val isValid: Boolean,
    val errors: List<String> = emptyList(),
    val warnings: List<String> = emptyList()
)

data class FieldReportInput(
    val projectId: Long,
    val villageId: Long,
    val physicalProgress: Double,
    val financialSpent: Long,
    val notes: String,
    val gpsLat: Double?,
    val gpsLng: Double?
)

/**
 * Validates field progress & financial reports prior to saving into the encrypted Room outbox.
 */
object FieldReportValidator {

    private const val IRAN_MIN_LAT = 25.0
    private const val IRAN_MAX_LAT = 40.0
    private const val IRAN_MIN_LNG = 44.0
    private const val IRAN_MAX_LNG = 63.5

    fun validate(input: FieldReportInput): ValidationResult {
        val errors = mutableListOf<String>()
        val warnings = mutableListOf<String>()

        if (input.projectId <= 0L) {
            errors += "انتخاب پروژه الزامی است"
        }
        if (input.villageId <= 0L) {
            errors += "شناسه روستا نامعتبر است"
        }
        if (input.physicalProgress.isNaN() || input.physicalProgress < 0.0 || input.physicalProgress > 100.0) {
            errors += "درصد پیشرفت فیزیکی باید بین ۰ تا ۱۰۰ باشد"
        }
        if (input.financialSpent < 0L) {
            errors += "مبلغ هزینه مالی نمی‌تواند منفی باشد"
        }
        if (input.notes.isBlank()) {
            errors += "توضیحات گزارش میدانی نباید خالی باشد"
        }

        val hasLat = input.gpsLat != null
        val hasLng = input.gpsLng != null
        if (hasLat != hasLng) {
            errors += "مختصات جغرافیایی (طول و عرض) باید به‌صورت کامل ثبت شود"
        } else if (input.gpsLat != null && input.gpsLng != null) {
            if (!isValidCoordinate(input.gpsLat, input.gpsLng)) {
                errors += "مختصات GPS خارج از بازه مجاز جهانی است"
            } else if (!isWithinIranBounds(input.gpsLat, input.gpsLng)) {
                warnings += "مختصات GPS خارج از محدوده جغرافیایی ایران به نظر می‌رسد"
            }
        }

        return ValidationResult(
            isValid = errors.isEmpty(),
            errors = errors,
            warnings = warnings
        )
    }

    fun isValidCoordinate(lat: Double, lng: Double): Boolean {
        if (lat.isNaN() || lng.isNaN()) return false
        return lat in -90.0..90.0 && lng in -180.0..180.0
    }

    fun isWithinIranBounds(lat: Double, lng: Double): Boolean {
        return isValidCoordinate(lat, lng) &&
            lat in IRAN_MIN_LAT..IRAN_MAX_LAT &&
            lng in IRAN_MIN_LNG..IRAN_MAX_LNG
    }
}
