package dev.gustavorosa.cpsystem.utils;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.*;

class BusinessCalendarTest {

    @ParameterizedTest
    @CsvSource({
            "2026-03-11, 2026-03-11", // quarta comum
            "2026-03-14, 2026-03-16", // sábado
            "2026-03-15, 2026-03-16", // domingo
            "2027-01-01, 2027-01-04", // sexta, Ano Novo: pula o fim de semana
            "2026-04-03, 2026-04-06", // Sexta-feira Santa
            "2026-04-07, 2026-04-08", // municipal
            "2026-06-04, 2026-06-05", // Corpus Christi
            "2027-05-27, 2027-05-28", // Corpus Christi
            "2025-08-15, 2025-08-18", // municipal, sexta
            "2026-09-05, 2026-09-09", // sábado, domingo, 7 e 8 de setembro
            "2026-11-20, 2026-11-23", // Consciência Negra
            "2027-02-09, 2027-02-09"  // terça de Carnaval: ponto facultativo
    })
    void nextBusinessDayOrSame(LocalDate date, LocalDate expected) {
        assertEquals(expected, BusinessCalendar.nextBusinessDayOrSame(date));
    }

    @Test
    void blackAwarenessDay_isNationalHolidayOnlySince2024() {
        assertFalse(BusinessCalendar.isHoliday(LocalDate.of(2023, 11, 20)));
        assertTrue(BusinessCalendar.isHoliday(LocalDate.of(2024, 11, 20)));
    }

    @ParameterizedTest
    @CsvSource({"2024-03-31", "2025-04-20", "2026-04-05", "2027-03-28", "2028-04-16"})
    void easterSunday(LocalDate expected) {
        assertEquals(expected, BusinessCalendar.easterSunday(expected.getYear()));
    }
}
