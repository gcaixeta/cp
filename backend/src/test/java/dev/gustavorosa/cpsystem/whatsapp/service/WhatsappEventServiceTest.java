package dev.gustavorosa.cpsystem.whatsapp.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.gustavorosa.cpsystem.model.PaymentGroup;
import dev.gustavorosa.cpsystem.repository.PaymentGroupRepository;
import dev.gustavorosa.cpsystem.repository.PaymentRepository;
import dev.gustavorosa.cpsystem.whatsapp.model.MessageDirection;
import dev.gustavorosa.cpsystem.whatsapp.model.MessageOrigin;
import dev.gustavorosa.cpsystem.whatsapp.model.MessageStatus;
import dev.gustavorosa.cpsystem.whatsapp.model.WhatsappMessage;
import dev.gustavorosa.cpsystem.whatsapp.repository.WhatsappMessageRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class WhatsappEventServiceTest {

    private static final String EXT_ID = "3EB0A1B2C3D4E5F60718";
    private static final Set<String> VARIANTS = Set.of("5511987654321", "551187654321");

    private final ObjectMapper mapper = new ObjectMapper();

    @Mock
    private WhatsappMessageRepository messageRepository;
    @Mock
    private PaymentRepository paymentRepository;
    @Mock
    private PaymentGroupRepository paymentGroupRepository;

    private WhatsappEventService service;

    @BeforeEach
    void setUp() {
        service = new WhatsappEventService(messageRepository, paymentRepository, paymentGroupRepository);
    }

    private JsonNode fixture(String name) throws IOException {
        try (var in = getClass().getResourceAsStream("/whatsapp/" + name)) {
            return mapper.readTree(in);
        }
    }

    private void overdueGroups(Long... ids) {
        when(paymentRepository.findOverdueGroupIdsByPhones(VARIANTS)).thenReturn(List.of(ids));
        when(paymentGroupRepository.getReferenceById(ids[0])).thenAnswer(i -> {
            PaymentGroup g = new PaymentGroup();
            g.setId(ids[0]);
            return g;
        });
    }

    private WhatsappMessage stored(MessageStatus status) {
        return WhatsappMessage.builder().externalId(EXT_ID).phone("5511987654321")
                .direction(MessageDirection.OUT).status(status).origin(MessageOrigin.MANUAL)
                .sentAt(Instant.ofEpochSecond(1717689097)).build();
    }

    @Test
    void upsertOut_toOverdueDebtor_isStored() throws IOException {
        overdueGroups(7L, 9L);

        service.handle(fixture("upsert-out.json"));

        ArgumentCaptor<WhatsappMessage> captor = ArgumentCaptor.forClass(WhatsappMessage.class);
        verify(messageRepository).save(captor.capture());
        WhatsappMessage m = captor.getValue();
        assertEquals(EXT_ID, m.getExternalId());
        assertEquals("5511987654321", m.getPhone());
        assertEquals(7L, m.getPaymentGroup().getId()); // first = oldest overdue
        assertEquals(MessageDirection.OUT, m.getDirection());
        assertEquals(MessageStatus.SENT, m.getStatus());
        assertEquals(MessageOrigin.MANUAL, m.getOrigin());
        assertEquals(Instant.ofEpochSecond(1717689097L), m.getSentAt());
        assertNull(m.getDeliveredAt());
    }

    @Test
    void upsertIn_isMappedAsIncoming() throws IOException {
        overdueGroups(7L);

        service.handle(fixture("upsert-in.json"));

        ArgumentCaptor<WhatsappMessage> captor = ArgumentCaptor.forClass(WhatsappMessage.class);
        verify(messageRepository).save(captor.capture());
        assertEquals(MessageDirection.IN, captor.getValue().getDirection());
        assertEquals("BAE5A1B2C3D4E5F6", captor.getValue().getExternalId());
    }

    @Test
    void upsert_withoutNinthDigit_matchesAndStoresCanonicalPhone() throws IOException {
        overdueGroups(7L);

        service.handle(fixture("upsert-out-no-ninth-digit.json"));

        ArgumentCaptor<WhatsappMessage> captor = ArgumentCaptor.forClass(WhatsappMessage.class);
        verify(messageRepository).save(captor.capture());
        assertEquals("5511987654321", captor.getValue().getPhone());
    }

    @Test
    void upsert_withoutOverdueGroup_isIgnored() throws IOException {
        when(paymentRepository.findOverdueGroupIdsByPhones(VARIANTS)).thenReturn(List.of());

        service.handle(fixture("upsert-out.json"));

        verify(messageRepository, never()).save(any());
    }

    @Test
    void groupsAndStatusBroadcasts_areIgnored() throws IOException {
        service.handle(fixture("upsert-group.json"));
        service.handle(fixture("upsert-status-broadcast.json"));

        verifyNoInteractions(paymentRepository);
        verify(messageRepository, never()).save(any());
    }

    @Test
    void nonMessageEvents_areIgnored() throws IOException {
        service.handle(fixture("connection-update.json"));
        service.handle(mapper.readTree("[]"));
        service.handle(null);

        verifyNoInteractions(messageRepository, paymentRepository);
    }

    @Test
    void upsert_isIdempotent_whenExternalIdAlreadyStored() throws IOException {
        WhatsappMessage existing = stored(MessageStatus.SENT);
        when(messageRepository.findByExternalId(EXT_ID)).thenReturn(Optional.of(existing));

        service.handle(fixture("upsert-out.json"));

        verify(messageRepository).save(existing);
        verifyNoInteractions(paymentRepository);
        verify(messageRepository, times(1)).save(any());
    }

    @Test
    void update_advancesToDeliveredThenRead() throws IOException {
        WhatsappMessage m = stored(MessageStatus.SENT);
        when(messageRepository.findByExternalId(EXT_ID)).thenReturn(Optional.of(m));

        service.handle(fixture("update-delivered.json"));
        assertEquals(MessageStatus.DELIVERED, m.getStatus());
        assertNotNull(m.getDeliveredAt());
        assertNull(m.getReadAt());

        service.handle(fixture("update-read.json"));
        assertEquals(MessageStatus.READ, m.getStatus());
        assertNotNull(m.getReadAt());
    }

    @Test
    void update_readDirectlyAlsoFillsDeliveredAt() throws IOException {
        WhatsappMessage m = stored(MessageStatus.SENT);
        when(messageRepository.findByExternalId(EXT_ID)).thenReturn(Optional.of(m));

        service.handle(fixture("update-read.json"));

        assertEquals(MessageStatus.READ, m.getStatus());
        assertNotNull(m.getDeliveredAt());
        assertNotNull(m.getReadAt());
    }

    @Test
    void update_neverRegressesStatus() throws IOException {
        WhatsappMessage m = stored(MessageStatus.READ);
        Instant readAt = Instant.ofEpochSecond(1717689200);
        m.setReadAt(readAt);
        when(messageRepository.findByExternalId(EXT_ID)).thenReturn(Optional.of(m));

        service.handle(fixture("update-delivered.json"));

        assertEquals(MessageStatus.READ, m.getStatus());
        assertEquals(readAt, m.getReadAt());
        assertNull(m.getDeliveredAt());
    }

    @Test
    void update_forUntrackedMessage_isIgnored() throws IOException {
        when(messageRepository.findByExternalId(EXT_ID)).thenReturn(Optional.empty());

        service.handle(fixture("update-delivered.json"));

        verify(messageRepository, never()).save(any());
    }

    @Test
    void update_withErrorStatus_isIgnored() throws IOException {
        service.handle(mapper.readTree(
                "{\"event\":\"messages.update\",\"data\":{\"keyId\":\"X\",\"status\":\"ERROR\"}}"));

        verifyNoInteractions(messageRepository);
    }

    @Test
    void eventName_isTolerantToUppercaseUnderscore() throws IOException {
        overdueGroups(7L);
        JsonNode node = fixture("upsert-out.json");
        ((com.fasterxml.jackson.databind.node.ObjectNode) node).put("event", "MESSAGES_UPSERT");

        service.handle(node);

        verify(messageRepository).save(any(WhatsappMessage.class));
    }

    @Test
    void timestamp_acceptsStringMillisAndProtobufLong() throws IOException {
        assertEquals(Optional.of(Instant.ofEpochSecond(1717689097L)),
                WhatsappEventService.parseTimestamp(mapper.readTree("\"1717689097\"")));
        assertEquals(Optional.of(Instant.ofEpochMilli(1717689097123L)),
                WhatsappEventService.parseTimestamp(mapper.readTree("1717689097123")));
        assertEquals(Optional.of(Instant.ofEpochSecond(1717689097L)),
                WhatsappEventService.parseTimestamp(mapper.readTree("{\"low\":1717689097,\"high\":0,\"unsigned\":true}")));
        assertTrue(WhatsappEventService.parseTimestamp(mapper.readTree("\"x\"")).isEmpty());
    }

    @Test
    void statusMapping() throws IOException {
        assertEquals(Optional.of(MessageStatus.SENT), WhatsappEventService.mapStatus(mapper.readTree("\"SERVER_ACK\"")));
        assertEquals(Optional.of(MessageStatus.SENT), WhatsappEventService.mapStatus(mapper.readTree("\"PENDING\"")));
        assertEquals(Optional.of(MessageStatus.DELIVERED), WhatsappEventService.mapStatus(mapper.readTree("\"DELIVERY_ACK\"")));
        assertEquals(Optional.of(MessageStatus.READ), WhatsappEventService.mapStatus(mapper.readTree("\"READ\"")));
        assertEquals(Optional.of(MessageStatus.READ), WhatsappEventService.mapStatus(mapper.readTree("\"PLAYED\"")));
        assertTrue(WhatsappEventService.mapStatus(mapper.readTree("\"ERROR\"")).isEmpty());
    }
}
