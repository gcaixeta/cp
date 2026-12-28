package dev.gustavorosa.cpsystem.security.dto;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;

class LoginRequestTest {

    @Test
    void toString_shouldNotExposePassword() {
        assertFalse(new LoginRequest("a@example.com", "s3cret-value").toString().contains("s3cret-value"));
    }
}
