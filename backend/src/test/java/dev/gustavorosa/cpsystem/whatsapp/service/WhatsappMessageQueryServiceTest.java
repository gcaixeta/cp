package dev.gustavorosa.cpsystem.whatsapp.service;

import dev.gustavorosa.cpsystem.model.PaymentGroup;
import dev.gustavorosa.cpsystem.repository.PaymentRepository;
import dev.gustavorosa.cpsystem.service.ClientService;
import dev.gustavorosa.cpsystem.whatsapp.dto.WhatsappMessagesResponse;
import dev.gustavorosa.cpsystem.whatsapp.model.MessageDirection;
import dev.gustavorosa.cpsystem.whatsapp.model.MessageStatus;
import dev.gustavorosa.cpsystem.whatsapp.model.WhatsappMessage;
import dev.gustavorosa.cpsystem.whatsapp.repository.WhatsappMessageRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Collections;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class WhatsappMessageQueryServiceTest {

    private static final LocalDate FROM = LocalDate.of(2026, 12, 1);
    private static final LocalDate TO = LocalDate.of(2026, 12, 31);

    @Mock private ClientService clientService;
    @Mock private WhatsappMessageRepository messageRepository;
    @Mock private PaymentRepository paymentRepository;
    @InjectMocks private WhatsappMessageQueryService service;

    private static WhatsappMessage msg(long id, PaymentGroup g, MessageDirection d) {
        return WhatsappMessage.builder().id(id).paymentGroup(g).phone("5534999040411").direction(d)
                .status(MessageStatus.READ).sentAt(Instant.parse("2026-12-19T16:57:58Z"))
                .deliveredAt(Instant.parse("2026-12-19T16:58:29.670Z")).build();
    }

    @Test
    void mapsItemsAndPassesFiltersAndPeriodBoundaries() {
        PaymentGroup g = PaymentGroup.builder().id(1L).groupName("Contrato Teste").build();
        when(messageRepository.findPageByClient(eq(1L), any(), any(), eq(1L), eq(MessageDirection.OUT), any()))
                .thenReturn(new PageImpl<>(List.of(msg(10, g, MessageDirection.OUT)), PageRequest.of(0, 1), 4));
        when(paymentRepository.findPayerNamesByGroupIds(any(Collection.class)))
                .thenReturn(Collections.singletonList(new Object[]{1L, "Devedor Teste"}));

        WhatsappMessagesResponse r = service.list(1L, FROM, TO, 1L, MessageDirection.OUT, 0, 50);

        assertEquals(4, r.totalElements());
        assertEquals(4, r.totalPages());
        assertEquals(0, r.page());
        assertEquals(50, r.size());
        var item = r.items().get(0);
        assertEquals(10L, item.id());
        assertEquals("Contrato Teste", item.groupName());
        assertEquals("Devedor Teste", item.payerName());
        assertEquals("5534999040411", item.phone());
        assertEquals(MessageStatus.READ, item.status());
        assertNull(item.readAt());

        ArgumentCaptor<Instant> from = ArgumentCaptor.forClass(Instant.class);
        ArgumentCaptor<Instant> to = ArgumentCaptor.forClass(Instant.class);
        verify(messageRepository).findPageByClient(eq(1L), from.capture(), to.capture(), any(), any(), any());
        assertEquals(Instant.parse("2026-12-01T03:00:00Z"), from.getValue());
        assertEquals(Instant.parse("2027-01-01T03:00:00Z"), to.getValue());
    }

    @Test
    void sizeIsCappedAt500AndPageForwarded() {
        when(messageRepository.findPageByClient(any(), any(), any(), any(), any(), any()))
                .thenReturn(new PageImpl<>(List.of()));
        WhatsappMessagesResponse r = service.list(1L, FROM, TO, null, null, 2, 10_000);

        ArgumentCaptor<Pageable> p = ArgumentCaptor.forClass(Pageable.class);
        verify(messageRepository).findPageByClient(any(), any(), any(), isNull(), isNull(), p.capture());
        assertEquals(500, p.getValue().getPageSize());
        assertEquals(2, p.getValue().getPageNumber());
        assertEquals(500, r.size());
        assertTrue(r.items().isEmpty());
        verifyNoInteractions(paymentRepository);
    }

    @Test
    void messagesWithoutGroupAreSkipped() {
        when(messageRepository.findPageByClient(any(), any(), any(), any(), any(), any()))
                .thenReturn(new PageImpl<>(List.of(msg(1, null, MessageDirection.IN))));
        assertTrue(service.list(1L, FROM, TO, null, null, 0, 50).items().isEmpty());
    }

    @Test
    void invalidArgumentsAreRejected() {
        assertThrows(IllegalArgumentException.class, () -> service.list(1L, TO, FROM, null, null, 0, 50));
        assertThrows(IllegalArgumentException.class, () -> service.list(1L, FROM, TO, null, null, -1, 50));
        assertThrows(IllegalArgumentException.class, () -> service.list(1L, FROM, TO, null, null, 0, 0));
        verifyNoInteractions(messageRepository);
    }

    @Test
    void unknownClientPropagatesException() {
        when(clientService.findClientById(99L)).thenThrow(new IllegalStateException("not found"));
        assertThrows(IllegalStateException.class, () -> service.list(99L, FROM, TO, null, null, 0, 50));
        verifyNoInteractions(messageRepository);
    }

    @Test
    void chronologicalListUsesAscendingQuery() {
        PaymentGroup g = PaymentGroup.builder().id(1L).groupName("A").build();
        when(messageRepository.findByClientAndPeriod(eq(1L), any(), any()))
                .thenReturn(List.of(msg(1, g, MessageDirection.OUT), msg(2, g, MessageDirection.IN)));
        List<WhatsappMessagesResponse.Item> items = service.listAllChronological(1L, FROM, TO);
        assertEquals(List.of(1L, 2L), items.stream().map(WhatsappMessagesResponse.Item::id).toList());
    }
}
