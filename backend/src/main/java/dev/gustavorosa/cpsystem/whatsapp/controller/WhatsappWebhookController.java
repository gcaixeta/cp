package dev.gustavorosa.cpsystem.whatsapp.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.gustavorosa.cpsystem.whatsapp.config.WhatsappProperties;
import dev.gustavorosa.cpsystem.whatsapp.service.WhatsappEventService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

@Slf4j
@RestController
@RequestMapping("/v1/whatsapp")
@RequiredArgsConstructor
public class WhatsappWebhookController {

    private final WhatsappProperties properties;
    private final WhatsappEventService eventService;
    private final ObjectMapper objectMapper;

    @PostMapping("/webhook")
    public ResponseEntity<Void> receive(
            @RequestHeader(value = "X-Webhook-Token", required = false) String token,
            @RequestBody(required = false) String body) {

        if (!isValidToken(token)) {
            return ResponseEntity.status(401).build();
        }

        JsonNode payload;
        try {
            payload = body == null || body.isBlank() ? null : objectMapper.readTree(body);
        } catch (Exception e) {
            log.debug("Unparseable WhatsApp webhook body ignored: {}", e.getMessage());
            return ResponseEntity.ok().build();
        }
        if (payload != null) {
            eventService.handle(payload);
        }
        return ResponseEntity.ok().build();
    }

    private boolean isValidToken(String provided) {
        String expected = properties.getWebhookToken();
        if (expected == null || expected.isBlank() || provided == null) {
            return false; // fail closed when no token is configured
        }
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                provided.getBytes(StandardCharsets.UTF_8));
    }
}
