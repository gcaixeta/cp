package dev.gustavorosa.cpsystem.whatsapp.service;

import java.util.LinkedHashSet;
import java.util.Optional;
import java.util.Set;

/**
 * Normalizes Brazilian phone numbers to digits-only E.164 (no '+'), e.g. 5511987654321.
 * <p>
 * Canonical form: mobiles always carry the 9th digit (55 + DDD + 9 + 8 digits = 13 digits);
 * landlines have 12 digits (55 + DDD + 8 digits starting with 2-5).
 * WhatsApp JIDs of mobiles may come with or without the 9; use {@link #variants(String)} to match both.
 */
public final class PhoneNormalizer {

    private static final String COUNTRY = "55";

    private PhoneNormalizer() {
    }

    /**
     * Accepts masked numbers ("(11) 98765-4321"), "+55...", leading zeros, missing country code,
     * missing 9th digit and WhatsApp JIDs ("5511987654321:12@s.whatsapp.net").
     *
     * @return canonical number, or empty when it cannot be interpreted as a Brazilian number
     */
    public static Optional<String> normalize(String raw) {
        if (raw == null) {
            return Optional.empty();
        }
        String value = raw.trim();
        int at = value.indexOf('@');
        if (at >= 0) {
            value = value.substring(0, at);
        }
        int colon = value.indexOf(':');
        if (colon >= 0) {
            value = value.substring(0, colon);
        }
        String digits = value.replaceAll("\\D", "");
        // strip international (00) / trunk (0) prefixes
        digits = digits.replaceFirst("^0+", "");
        if (digits.isEmpty()) {
            return Optional.empty();
        }

        String national;
        if ((digits.length() == 12 || digits.length() == 13) && digits.startsWith(COUNTRY)) {
            national = digits.substring(2);
        } else if (digits.length() == 10 || digits.length() == 11) {
            national = digits;
        } else {
            return Optional.empty();
        }

        char ddd1 = national.charAt(0);
        char ddd2 = national.charAt(1);
        if (ddd1 < '1' || ddd1 > '9' || ddd2 < '1' || ddd2 > '9') {
            return Optional.empty();
        }
        String subscriber = national.substring(2);
        char first = subscriber.charAt(0);

        if (subscriber.length() == 9) {
            if (first != '9') {
                return Optional.empty();
            }
        } else { // 8 digits
            if (first >= '6' && first <= '9') {
                subscriber = "9" + subscriber; // mobile without the 9th digit
            } else if (first < '2' || first > '5') {
                return Optional.empty();
            }
        }
        return Optional.of(COUNTRY + national.substring(0, 2) + subscriber);
    }

    /**
     * All spellings under which the same line may appear: the canonical number and, for mobiles,
     * the legacy form without the 9th digit. Empty set if the input is not a valid number.
     */
    public static Set<String> variants(String raw) {
        Set<String> result = new LinkedHashSet<>();
        normalize(raw).ifPresent(canonical -> {
            result.add(canonical);
            if (canonical.length() == 13) {
                result.add(canonical.substring(0, 4) + canonical.substring(5));
            }
        });
        return result;
    }

    /** True when both inputs refer to the same line, ignoring the 9th digit difference. */
    public static boolean sameLine(String a, String b) {
        Set<String> va = variants(a);
        if (va.isEmpty()) {
            return false;
        }
        return variants(b).stream().anyMatch(va::contains);
    }
}
