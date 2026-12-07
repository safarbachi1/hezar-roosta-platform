package ir.hezarroosta.field

import ir.hezarroosta.field.domain.FieldReportInput
import ir.hezarroosta.field.domain.FieldReportValidator
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class FieldReportValidatorTest {

    private fun validInput() = FieldReportInput(
        projectId = 201L,
        villageId = 101L,
        physicalProgress = 65.0,
        financialSpent = 1_200_000_000L,
        notes = "پیشرفت طبق برنامه زمان‌بندی",
        gpsLat = 35.6892,
        gpsLng = 51.3890
    )

    @Test
    fun `valid report inside Iran bounds passes with zero errors or warnings`() {
        val result = FieldReportValidator.validate(validInput())
        assertTrue(result.isValid)
        assertTrue(result.errors.isEmpty())
        assertTrue(result.warnings.isEmpty())
    }

    @Test
    fun `progress outside 0 to 100 fails validation`() {
        val negative = FieldReportValidator.validate(validInput().copy(physicalProgress = -0.1))
        val over100 = FieldReportValidator.validate(validInput().copy(physicalProgress = 100.5))
        val nan = FieldReportValidator.validate(validInput().copy(physicalProgress = Double.NaN))

        assertFalse(negative.isValid)
        assertFalse(over100.isValid)
        assertFalse(nan.isValid)
    }

    @Test
    fun `boundary progress values 0 and 100 are valid`() {
        assertTrue(FieldReportValidator.validate(validInput().copy(physicalProgress = 0.0)).isValid)
        assertTrue(FieldReportValidator.validate(validInput().copy(physicalProgress = 100.0)).isValid)
    }

    @Test
    fun `negative financial spend fails validation`() {
        val result = FieldReportValidator.validate(validInput().copy(financialSpent = -500L))
        assertFalse(result.isValid)
        assertTrue(result.errors.any { it.contains("منفی") })
    }

    @Test
    fun `invalid GPS bounds or partial coordinates fail validation`() {
        val badLat = FieldReportValidator.validate(validInput().copy(gpsLat = 95.0, gpsLng = 51.0))
        val badLng = FieldReportValidator.validate(validInput().copy(gpsLat = 35.0, gpsLng = -185.0))
        val partial = FieldReportValidator.validate(validInput().copy(gpsLat = 35.0, gpsLng = null))

        assertFalse(badLat.isValid)
        assertFalse(badLng.isValid)
        assertFalse(partial.isValid)
    }

    @Test
    fun `globally valid GPS outside Iran produces warning but stays valid`() {
        val result = FieldReportValidator.validate(validInput().copy(gpsLat = 48.8566, gpsLng = 2.3522))
        assertTrue(result.isValid)
        assertEquals(1, result.warnings.size)
    }

    @Test
    fun `blank notes fail validation`() {
        val result = FieldReportValidator.validate(validInput().copy(notes = "   "))
        assertFalse(result.isValid)
    }
}
