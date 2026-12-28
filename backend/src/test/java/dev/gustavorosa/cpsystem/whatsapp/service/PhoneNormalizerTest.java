package dev.gustavorosa.cpsystem.whatsapp.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class PhoneNormalizerTest {

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "5511987654321|5511987654321",
            "+55 11 98765-4321|5511987654321",
            "(11) 98765-4321|5511987654321",
            "11987654321|5511987654321",
            "011987654321|5511987654321",
            "0 11 98765-4321|5511987654321",
            "0055 11 98765 4321|5511987654321",
            "1187654321|5511987654321",
            "(11) 8765-4321|5511987654321",
            "551187654321|5511987654321",
            "5511987654321@s.whatsapp.net|5511987654321",
            "551187654321@s.whatsapp.net|5511987654321",
            "5511987654321:12@s.whatsapp.net|5511987654321",
            "1133334444|551133334444",
            "(11) 3333-4444|551133334444",
            "551133334444|551133334444",
            "(55) 99123-4567|5555991234567",
            "5555991234567|5555991234567"
    })
    void normalize_validInputs(String input, String expected) {
        assertEquals(Optional.of(expected), PhoneNormalizer.normalize(input));
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"   ", "abc", "123", "98765-4321", "0", "00", "5511", "551198765432100",
            "11187654321", "1111987654321", "1112345678", "11 1234-5678", "+1 415 555 2671"})
    void normalize_invalidInputs(String input) {
        assertTrue(PhoneNormalizer.normalize(input).isEmpty());
    }

    @Test
    void variants_mobileHasBothForms() {
        assertEquals(Set.of("5511987654321", "551187654321"), PhoneNormalizer.variants("5511987654321"));
        assertEquals(Set.of("5511987654321", "551187654321"), PhoneNormalizer.variants("551187654321@s.whatsapp.net"));
    }

    @Test
    void variants_landlineHasSingleForm() {
        assertEquals(Set.of("551133334444"), PhoneNormalizer.variants("(11) 3333-4444"));
    }

    @Test
    void variants_invalidIsEmpty() {
        assertTrue(PhoneNormalizer.variants("abc").isEmpty());
        assertTrue(PhoneNormalizer.variants(null).isEmpty());
    }

    @Test
    void sameLine_ignoresNinthDigit() {
        assertTrue(PhoneNormalizer.sameLine("(11) 98765-4321", "551187654321@s.whatsapp.net"));
        assertFalse(PhoneNormalizer.sameLine("(11) 98765-4321", "(11) 98765-4322"));
        assertFalse(PhoneNormalizer.sameLine("(11) 98765-4321", "(21) 98765-4321"));
        assertFalse(PhoneNormalizer.sameLine(null, "11987654321"));
    }
}
