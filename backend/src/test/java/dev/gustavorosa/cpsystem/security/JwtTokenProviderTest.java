package dev.gustavorosa.cpsystem.security;

import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class JwtTokenProviderTest {

    private static String emailOfTokenExpiredFor(long expiredForMs, long refreshWindowMs) {
        JwtTokenProvider provider = new JwtTokenProvider();
        ReflectionTestUtils.setField(provider, "jwtSecret", "test_secret_key_minimum_32_characters_long");
        ReflectionTestUtils.setField(provider, "jwtExpirationMs", -expiredForMs);
        ReflectionTestUtils.setField(provider, "jwtRefreshWindowMs", refreshWindowMs);
        return provider.getEmailFromExpiredToken(provider.generateToken("user@test.com"));
    }

    @Test
    void expiredToken_canBeRefreshedOnlyWithinTheWindow() {
        assertEquals("user@test.com", emailOfTokenExpiredFor(60_000, 600_000));
        assertNull(emailOfTokenExpiredFor(600_000, 60_000));
    }
}
