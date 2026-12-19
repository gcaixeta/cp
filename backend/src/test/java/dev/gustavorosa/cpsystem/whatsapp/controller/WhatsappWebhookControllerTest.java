package dev.gustavorosa.cpsystem.whatsapp.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.gustavorosa.cpsystem.whatsapp.config.WhatsappProperties;
import dev.gustavorosa.cpsystem.whatsapp.service.WhatsappEventService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.ResponseEntity;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class WhatsappWebhookControllerTest {

    @Mock
    private WhatsappEventService eventService;

    private WhatsappProperties properties;
    private WhatsappWebhookController controller;

    @BeforeEach
    void setUp() {
        properties = new WhatsappProperties();
        properties.setWebhookToken("secret-token");
        controller = new WhatsappWebhookController(properties, eventService, new ObjectMapper());
    }

    @Test
    void validToken_returns200AndDelegates() {
        ResponseEntity<Void> response = controller.receive("secret-token", "{\"event\":\"messages.upsert\"}");

        assertEquals(200, response.getStatusCode().value());
        verify(eventService).handle(any(JsonNode.class));
    }

    @Test
    void wrongOrMissingToken_returns401() {
        assertEquals(401, controller.receive("nope", "{}").getStatusCode().value());
        assertEquals(401, controller.receive(null, "{}").getStatusCode().value());
        assertEquals(401, controller.receive("secret-token ", "{}").getStatusCode().value());
        verifyNoInteractions(eventService);
    }

    @Test
    void unconfiguredToken_failsClosed() {
        properties.setWebhookToken("");

        assertEquals(401, controller.receive("", "{}").getStatusCode().value());
        assertEquals(401, controller.receive(null, "{}").getStatusCode().value());
        verifyNoInteractions(eventService);
    }

    @Test
    void malformedBody_stillReturns200() {
        assertEquals(200, controller.receive("secret-token", "{not json").getStatusCode().value());
        assertEquals(200, controller.receive("secret-token", null).getStatusCode().value());
        verifyNoInteractions(eventService);
    }
}
