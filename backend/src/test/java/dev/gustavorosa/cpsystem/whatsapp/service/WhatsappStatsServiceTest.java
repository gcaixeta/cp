package dev.gustavorosa.cpsystem.whatsapp.service;

import dev.gustavorosa.cpsystem.model.Client;
import dev.gustavorosa.cpsystem.model.Payment;
import dev.gustavorosa.cpsystem.model.PaymentGroup;
import dev.gustavorosa.cpsystem.model.PaymentStatus;
import dev.gustavorosa.cpsystem.repository.PaymentRepository;
import dev.gustavorosa.cpsystem.service.ClientService;
import dev.gustavorosa.cpsystem.whatsapp.dto.WhatsappStatsResponse;
import dev.gustavorosa.cpsystem.whatsapp.model.MessageDirection;
import dev.gustavorosa.cpsystem.whatsapp.model.MessageStatus;
import dev.gustavorosa.cpsystem.whatsapp.model.WhatsappMessage;
import dev.gustavorosa.cpsystem.whatsapp.repository.WhatsappMessageRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class WhatsappStatsServiceTest {

    private static final LocalDate FROM = LocalDate.of(2026, 3, 1);
    private static final LocalDate TO = LocalDate.of(2026, 3, 31);

    @Mock private ClientService clientService;
    @Mock private WhatsappMessageRepository messageRepository;
    @Mock private PaymentRepository paymentRepository;
    @InjectMocks private WhatsappStatsService service;

    private static Instant at(int day, int hour) {
        return LocalDateTime.of(2026, 3, day, hour, 0).atZone(WhatsappStatsService.ZONE).toInstant();
    }

    private static PaymentGroup group(long id) {
        return PaymentGroup.builder().id(id).groupName("Contrato " + id).build();
    }

    private static WhatsappMessage msg(PaymentGroup g, MessageDirection d, MessageStatus s, Instant sentAt) {
        return WhatsappMessage.builder().paymentGroup(g).direction(d).status(s).sentAt(sentAt).build();
    }

    private static Payment payment(PaymentGroup g, PaymentStatus st, LocalDate due, LocalDate paid) {
        return Payment.builder().paymentGroup(g).paymentStatus(st).dueDate(due).paymentDate(paid).build();
    }

    private WhatsappStatsResponse run(List<WhatsappMessage> msgs, Map<Long, Instant> before, List<Payment> pays) {
        return service.aggregate(1L, FROM, TO, TO, msgs, before, pays);
    }

    @Test
    void noMessages_returnsZeroedSummaryAndNoRows() {
        WhatsappStatsResponse r = run(List.of(), Map.of(),
                List.of(payment(group(1), PaymentStatus.OVERDUE, LocalDate.of(2026, 2, 10), null)));

        assertEquals(0, r.summary().messagesSent());
        assertFalse(r.summary().hasMessages());
        assertEquals(0, r.summary().debtorsContacted());
        assertEquals(1, r.summary().debtorsOverdue());
        assertEquals(0.0, r.summary().coveragePercent());
        assertNull(r.summary().averageResponseSeconds());
        assertTrue(r.contracts().isEmpty());
    }

    @Test
    void coverageResponseTimeAndConversion() {
        PaymentGroup g1 = group(1), g2 = group(2);
        when(paymentRepository.findPayerNamesByGroupIds(any())).thenReturn(List.<Object[]>of(new Object[]{1L, "Maria"}));
        List<WhatsappMessage> msgs = List.of(
                msg(g1, MessageDirection.OUT, MessageStatus.READ, at(5, 10)),
                msg(g1, MessageDirection.IN, MessageStatus.READ, at(5, 12)),      // 2h
                msg(g1, MessageDirection.OUT, MessageStatus.DELIVERED, at(8, 10)),
                msg(g1, MessageDirection.OUT, MessageStatus.SENT, at(9, 10)),
                msg(g1, MessageDirection.IN, MessageStatus.READ, at(9, 14)));    // 4h
        List<Payment> pays = List.of(
                payment(g1, PaymentStatus.PAID_LATE, LocalDate.of(2026, 2, 1), LocalDate.of(2026, 3, 6)), // after contact
                payment(g1, PaymentStatus.PAID_LATE, LocalDate.of(2026, 2, 1), LocalDate.of(2026, 3, 4)), // before contact
                payment(g2, PaymentStatus.OVERDUE, LocalDate.of(2026, 1, 1), null));

        WhatsappStatsResponse r = run(msgs, Map.of(), pays);
        var s = r.summary();
        assertEquals(3, s.messagesSent());
        assertEquals(2, s.messagesDelivered());
        assertEquals(1, s.messagesRead());
        assertEquals(2, s.repliesReceived());
        assertEquals(1, s.debtorsContacted());
        assertEquals(2, s.debtorsOverdue());
        assertEquals(50.0, s.coveragePercent(), 0.001);
        assertEquals(3 * 3600, s.averageResponseSeconds());
        assertEquals(1, s.installmentsPaidAfterContact());

        var row = r.contracts().get(0);
        assertEquals("Maria", row.payerName());
        assertEquals(LocalDate.of(2026, 3, 5), row.firstContact());
        assertEquals(LocalDate.of(2026, 3, 9), row.lastContact());
        assertEquals(22, row.daysSinceLastContact());
        assertEquals(1, row.installmentsPaidAfterContact());
    }

    @Test
    void replyWithoutPreviousOut_isIgnoredForResponseTime() {
        PaymentGroup g = group(1);
        when(paymentRepository.findPayerNamesByGroupIds(any())).thenReturn(List.of());
        WhatsappStatsResponse r = run(List.of(msg(g, MessageDirection.IN, MessageStatus.READ, at(3, 9))), Map.of(), List.of());

        assertEquals(1, r.summary().repliesReceived());
        assertNull(r.summary().averageResponseSeconds());
        assertTrue(r.summary().hasMessages());
        assertNull(r.contracts().get(0).firstContact());
        assertNull(r.contracts().get(0).daysSinceLastContact());
    }

    @Test
    void replyUsesOutFromBeforeThePeriod() {
        PaymentGroup g = group(1);
        when(paymentRepository.findPayerNamesByGroupIds(any())).thenReturn(List.of());
        WhatsappStatsResponse r = run(
                List.of(msg(g, MessageDirection.IN, MessageStatus.READ, at(1, 10))),
                Map.of(1L, at(1, 8)), List.of());
        assertEquals(2 * 3600, r.summary().averageResponseSeconds());
    }

    @Test
    void readWithoutDeliveredAt_countsAsDeliveredAndRead() {
        PaymentGroup g = group(1);
        when(paymentRepository.findPayerNamesByGroupIds(any())).thenReturn(List.of());
        WhatsappMessage m = msg(g, MessageDirection.OUT, MessageStatus.READ, at(2, 10));
        m.setDeliveredAt(null);
        m.setReadAt(at(2, 11));
        var s = run(List.of(m), Map.of(), List.of()).summary();
        assertEquals(1, s.messagesDelivered());
        assertEquals(1, s.messagesRead());
    }

    @Test
    void overdueDefinition_ignoresCanceledEarlyAndPaidBeforePeriod() {
        PaymentGroup g = group(1);
        assertTrue(WhatsappStatsService.wasLateInPeriod(
                payment(g, PaymentStatus.PAID_LATE, LocalDate.of(2026, 2, 1), LocalDate.of(2026, 3, 10)), FROM, TO));
        assertFalse(WhatsappStatsService.wasLateInPeriod(
                payment(g, PaymentStatus.PAID_LATE, LocalDate.of(2026, 1, 1), LocalDate.of(2026, 2, 10)), FROM, TO));
        assertFalse(WhatsappStatsService.wasLateInPeriod(
                payment(g, PaymentStatus.PAID, LocalDate.of(2026, 3, 10), LocalDate.of(2026, 3, 9)), FROM, TO));
        assertFalse(WhatsappStatsService.wasLateInPeriod(
                payment(g, PaymentStatus.CANCELED, LocalDate.of(2026, 1, 1), null), FROM, TO));
        assertFalse(WhatsappStatsService.wasLateInPeriod(
                payment(g, PaymentStatus.PENDING, LocalDate.of(2026, 3, 31), null), FROM, TO));
        assertTrue(WhatsappStatsService.wasLateInPeriod(
                payment(g, PaymentStatus.OVERDUE, LocalDate.of(2026, 3, 30), null), FROM, TO));
    }

    @Test
    void overdueDefinition_countsRenegotiatedOnlyUntilTheAgreement() {
        Payment p = payment(group(1), PaymentStatus.RENEGOTIATED, LocalDate.of(2026, 2, 2), null);
        p.setClosedAt(LocalDate.of(2026, 3, 5));
        assertTrue(WhatsappStatsService.wasLateInPeriod(p, FROM, TO));
        p.setClosedAt(LocalDate.of(2026, 2, 20));
        assertFalse(WhatsappStatsService.wasLateInPeriod(p, FROM, TO));
    }

    @Test
    void getStats_rejectsInvertedPeriod() {
        assertThrows(IllegalArgumentException.class, () -> service.getStats(1L, TO, FROM));
    }

    @Test
    void getStats_wiresRepositories() {
        when(clientService.findClientById(1L)).thenReturn(new Client());
        when(messageRepository.findByClientAndPeriod(anyLong(), any(), any())).thenReturn(List.of());
        when(messageRepository.findLastOutBefore(anyLong(), any())).thenReturn(List.of());
        when(paymentRepository.findForCollectionStats(anyLong(), any(), any())).thenReturn(List.of());
        WhatsappStatsResponse r = service.getStats(1L, FROM, TO);
        assertEquals(0, r.summary().messagesSent());
        assertNull(r.summary().coveragePercent());
    }
}
