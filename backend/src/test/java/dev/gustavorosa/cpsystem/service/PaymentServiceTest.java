package dev.gustavorosa.cpsystem.service;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.never;
import dev.gustavorosa.cpsystem.api.request.UpdatePaymentRequest;
import dev.gustavorosa.cpsystem.api.response.PaymentResponse;
import dev.gustavorosa.cpsystem.exception.PaymentNotFoundException;
import dev.gustavorosa.cpsystem.exception.PaymentOperationException;
import dev.gustavorosa.cpsystem.model.Client;
import dev.gustavorosa.cpsystem.model.Payment;
import dev.gustavorosa.cpsystem.model.PaymentGroup;
import dev.gustavorosa.cpsystem.model.PaymentStatus;
import dev.gustavorosa.cpsystem.repository.PaymentRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PaymentServiceTest {

    @Mock
    private PaymentRepository paymentRepository;

    @InjectMocks
    private PaymentService paymentService;

    @Test
    void updatePayment_shouldSetStatusToPaid_whenPaymentDateIsProvided() {
        Payment existingPayment = createMockPayment();
        UpdatePaymentRequest request = new UpdatePaymentRequest(
                null, null, LocalDate.now(), "Paid now", null, null
        );

        when(paymentRepository.findById(1L)).thenReturn(Optional.of(existingPayment));
        when(paymentRepository.save(any(Payment.class))).thenAnswer(i -> i.getArguments()[0]);

        PaymentResponse response = paymentService.updatePayment(1L, request);

        assertEquals(PaymentStatus.PAID, response.paymentStatus());
        assertEquals("Paid now", response.observation());
    }

    @Test
    void updatePayment_shouldSetStatusToOverdue_whenPaymentDateIsNullAndDueDatePassed() {
        Payment existingPayment = createMockPayment();
        UpdatePaymentRequest request = new UpdatePaymentRequest(
                null, LocalDate.now().minusDays(15), null, "Overdue logic", null, null
        );

        when(paymentRepository.findById(1L)).thenReturn(Optional.of(existingPayment));
        when(paymentRepository.save(any(Payment.class))).thenAnswer(i -> i.getArguments()[0]);

        PaymentResponse response = paymentService.updatePayment(1L, request);

        assertEquals(PaymentStatus.OVERDUE, response.paymentStatus());
    }

    @Test
    void updatePayment_shouldSetStatusToPending_whenPaymentDateIsNullAndDueDateIsFuture() {
        Payment existingPayment = createMockPayment();
        UpdatePaymentRequest request = new UpdatePaymentRequest(
                null, LocalDate.now().plusDays(5), null, "Pending logic", null, null
        );

        when(paymentRepository.findById(1L)).thenReturn(Optional.of(existingPayment));
        when(paymentRepository.save(any(Payment.class))).thenAnswer(i -> i.getArguments()[0]);

        PaymentResponse response = paymentService.updatePayment(1L, request);

        assertEquals(PaymentStatus.PENDING, response.paymentStatus());
    }

    @Test
    void updatePayment_shouldThrowException_whenPaymentNotFound() {
        when(paymentRepository.findById(1L)).thenReturn(Optional.empty());

        assertThrows(PaymentNotFoundException.class, () ->
                paymentService.updatePayment(1L, new UpdatePaymentRequest(null, null, null, null, null, null)));
    }

    // ==========================================
    // CP-31: Recalcular overdueValue ao alterar paymentDate
    // ==========================================

    @Test
    void updatePayment_shouldRecalculateOverdueValue_whenPaymentDateIsAfterDueDate() {
        // Terça-feira, 30 dias antes do pagamento
        Payment payment = createMockPaymentWithRates();
        payment.setDueDate(LocalDate.of(2026, 3, 10));

        UpdatePaymentRequest request = new UpdatePaymentRequest(
                null, null, LocalDate.of(2026, 4, 9), null, null, null
        );

        when(paymentRepository.findById(1L)).thenReturn(Optional.of(payment));
        when(paymentRepository.save(any(Payment.class))).thenAnswer(i -> i.getArguments()[0]);

        PaymentResponse response = paymentService.updatePayment(1L, request);

        // original=1000, multa=2% (20), juros=10%/30*30dias=100, total=1120.00
        assertEquals(PaymentStatus.PAID_LATE, response.paymentStatus());
        assertNotNull(response.overdueValue());
        assertEquals(0, new BigDecimal("1120.00").compareTo(response.overdueValue()));
    }

    @Test
    void updatePayment_shouldClearOverdueValue_whenPaymentDateChangedToBeforeDueDate() {
        // Pagamento com vencimento futuro, pagando antes do vencimento
        Payment payment = createMockPaymentWithRates();
        payment.setDueDate(LocalDate.now().plusDays(5));
        payment.setOverdueValue(new BigDecimal("1120.00")); // valor antigo erroneamente definido

        UpdatePaymentRequest request = new UpdatePaymentRequest(
                null, null, LocalDate.now(), null, null, null
        );

        when(paymentRepository.findById(1L)).thenReturn(Optional.of(payment));
        when(paymentRepository.save(any(Payment.class))).thenAnswer(i -> i.getArguments()[0]);

        PaymentResponse response = paymentService.updatePayment(1L, request);

        assertEquals(PaymentStatus.PAID, response.paymentStatus());
        assertNull(response.overdueValue());
    }

    @Test
    void updatePayment_shouldRecalculateOverdueValue_whenPaymentDateIsChanged() {
        // Mudando data de pagamento para 15 dias depois do vencimento
        Payment payment = createMockPaymentWithRates();
        LocalDate dueDate = LocalDate.of(2026, 3, 10);
        payment.setDueDate(dueDate);
        LocalDate newPaymentDate = dueDate.plusDays(15);

        UpdatePaymentRequest request = new UpdatePaymentRequest(
                null, null, newPaymentDate, null, null, null
        );

        when(paymentRepository.findById(1L)).thenReturn(Optional.of(payment));
        when(paymentRepository.save(any(Payment.class))).thenAnswer(i -> i.getArguments()[0]);

        PaymentResponse response = paymentService.updatePayment(1L, request);

        // original=1000, multa=2% (20), juros=10%/30*15dias=50, total=1070.00
        assertEquals(PaymentStatus.PAID_LATE, response.paymentStatus());
        assertNotNull(response.overdueValue());
        assertEquals(0, new BigDecimal("1070.00").compareTo(response.overdueValue()));
    }

    @Test
    void updatePayment_shouldRecalculateWithZeroRates_whenGroupHasNoRates() {
        // Pagamento vencido, mas grupo sem taxas configuradas
        Payment payment = createMockPayment();
        payment.setDueDate(LocalDate.now().minusDays(10));

        UpdatePaymentRequest request = new UpdatePaymentRequest(
                null, null, LocalDate.now(), null, null, null
        );

        when(paymentRepository.findById(1L)).thenReturn(Optional.of(payment));
        when(paymentRepository.save(any(Payment.class))).thenAnswer(i -> i.getArguments()[0]);

        PaymentResponse response = paymentService.updatePayment(1L, request);

        // Sem taxas: overdueValue = originalValue (100) + 0 multa + 0 juros = 100.00
        assertEquals(PaymentStatus.PAID_LATE, response.paymentStatus());
        assertNotNull(response.overdueValue());
        assertEquals(0, new BigDecimal("100.00").compareTo(response.overdueValue()));
    }

    @Test
    void markAsPaid_shouldRecalculateOverdueValue_whenPaymentIsOverdue() {
        Payment payment = createMockPaymentWithRates();
        payment.setDueDate(LocalDate.now().minusDays(30));
        payment.setPaymentStatus(PaymentStatus.OVERDUE);

        when(paymentRepository.findById(1L)).thenReturn(Optional.of(payment));
        when(paymentRepository.save(any(Payment.class))).thenAnswer(i -> i.getArguments()[0]);

        PaymentResponse response = paymentService.markAsPaid(1L);

        assertEquals(PaymentStatus.PAID_LATE, response.paymentStatus());
        assertNotNull(response.overdueValue());
        assertTrue(response.overdueValue().compareTo(new BigDecimal("1000")) > 0);
    }

    @Test
    void markAsPaid_shouldNotSetOverdueValue_whenPaymentIsNotOverdue() {
        Payment payment = createMockPaymentWithRates();
        payment.setDueDate(LocalDate.now().plusDays(5));

        when(paymentRepository.findById(1L)).thenReturn(Optional.of(payment));
        when(paymentRepository.save(any(Payment.class))).thenAnswer(i -> i.getArguments()[0]);

        PaymentResponse response = paymentService.markAsPaid(1L);

        assertEquals(PaymentStatus.PAID, response.paymentStatus());
        assertNull(response.overdueValue());
    }

    @Test
    void updatePayment_shouldNotChargeLateFee_whenPaidOnNextBusinessDay() {
        // Vence no sábado 14/03/2026, pago na segunda 16/03
        PaymentResponse response = payOn(LocalDate.of(2026, 3, 14), LocalDate.of(2026, 3, 16));

        assertEquals(PaymentStatus.PAID, response.paymentStatus());
        assertNull(response.overdueValue());
        assertEquals(LocalDate.of(2026, 3, 14), response.dueDate());
        assertEquals(LocalDate.of(2026, 3, 16), response.effectiveDueDate());
    }

    @Test
    void updatePayment_shouldCountLateDaysFromNextBusinessDay() {
        // Vence no sábado 14/03/2026, pago na quarta 18/03: 2 dias de atraso desde a segunda
        PaymentResponse response = payOn(LocalDate.of(2026, 3, 14), LocalDate.of(2026, 3, 18));

        // original=1000, multa=2% (20), juros=10%/30*2dias=6.67
        assertEquals(PaymentStatus.PAID_LATE, response.paymentStatus());
        assertEquals(0, new BigDecimal("1026.67").compareTo(response.overdueValue()));
    }

    @Test
    void changes_shouldBeRefused_whenPaymentIsClosed() {
        for (PaymentStatus status : List.of(PaymentStatus.CANCELED, PaymentStatus.RENEGOTIATED)) {
            Payment payment = createMockPayment();
            payment.setPaymentStatus(status);
            when(paymentRepository.findById(1L)).thenReturn(Optional.of(payment));

            assertThrows(PaymentOperationException.class, () -> paymentService.markAsPaid(1L));
            assertThrows(PaymentOperationException.class, () -> paymentService.revertToPending(1L));
            assertThrows(PaymentOperationException.class, () -> paymentService.updatePayment(1L,
                    new UpdatePaymentRequest(null, null, null, "x", null, null)));
            assertEquals(status, payment.getPaymentStatus());
        }
    }

    @Test
    void updatePayment_shouldSetKeepAndClearExpectedPaymentDate() {
        Payment payment = createMockPayment();
        LocalDate expected = LocalDate.now().plusDays(3);
        when(paymentRepository.findById(1L)).thenReturn(Optional.of(payment));
        when(paymentRepository.save(any(Payment.class))).thenAnswer(i -> i.getArguments()[0]);

        paymentService.updatePayment(1L, new UpdatePaymentRequest(null, null, null, null, expected, null));
        paymentService.updatePayment(1L, new UpdatePaymentRequest(null, null, null, "x", null, null));
        assertEquals(expected, payment.getExpectedPaymentDate());

        paymentService.updatePayment(1L, new UpdatePaymentRequest(null, null, null, null, null, true));
        assertNull(payment.getExpectedPaymentDate());
    }

    private PaymentResponse payOn(LocalDate dueDate, LocalDate paymentDate) {
        Payment payment = createMockPaymentWithRates();
        payment.setDueDate(dueDate);
        when(paymentRepository.findById(1L)).thenReturn(Optional.of(payment));
        when(paymentRepository.save(any(Payment.class))).thenAnswer(i -> i.getArguments()[0]);
        return paymentService.updatePayment(1L, new UpdatePaymentRequest(null, null, paymentDate, null, null, null));
    }

    private Payment createMockPayment() {
        Client client = new Client();
        client.setId(10L);

        PaymentGroup group = new PaymentGroup();
        group.setId(20L);

        return Payment.builder()
                .id(1L)
                .client(client)
                .paymentGroup(group)
                .payerName("Payer")
                .installmentNumber(1)
                .totalInstallments(1)
                .originalValue(BigDecimal.valueOf(100.0))
                .dueDate(LocalDate.now().plusDays(1))
                .paymentStatus(PaymentStatus.PENDING)
                .build();
    }

    private Payment createMockPaymentWithRates() {
        Client client = new Client();
        client.setId(10L);

        PaymentGroup group = new PaymentGroup();
        group.setId(20L);
        group.setGroupName("Test Group");
        group.setLateFeeRate(new BigDecimal("0.02"));           // 2% multa
        group.setMonthlyInterestRate(new BigDecimal("0.10"));   // 10% a.m. juros

        return Payment.builder()
                .id(1L)
                .client(client)
                .paymentGroup(group)
                .payerName("Payer")
                .installmentNumber(1)
                .totalInstallments(1)
                .originalValue(new BigDecimal("1000.00"))
                .dueDate(LocalDate.now().plusDays(1))
                .paymentStatus(PaymentStatus.PENDING)
                .build();
    }

    @Test
    void findGroupedPayments_shouldNotAddOverdue_whenFilteringByAnotherStatus() {
        paymentService.findGroupedPayments(null, PaymentStatus.PAID, 1, 2026);

        verify(paymentRepository, never()).findOverduePayments(any());
    }

    @Test
    void findGroupedPayments_shouldAddOverdueOfAnyMonth_whenThereIsNoStatusFilter() {
        paymentService.findGroupedPayments(null, null, 1, 2026);

        verify(paymentRepository).findOverduePayments(null);
    }
}
