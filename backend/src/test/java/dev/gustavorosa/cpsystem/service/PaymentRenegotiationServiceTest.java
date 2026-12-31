package dev.gustavorosa.cpsystem.service;

import dev.gustavorosa.cpsystem.api.request.RenegotiatePaymentRequest;
import dev.gustavorosa.cpsystem.api.request.RenegotiatePaymentRequest.Installment;
import dev.gustavorosa.cpsystem.api.response.PaymentResponse;
import dev.gustavorosa.cpsystem.boleto.exception.BoletoCancellationException;
import dev.gustavorosa.cpsystem.boleto.service.BoletoService;
import dev.gustavorosa.cpsystem.exception.PaymentOperationException;
import dev.gustavorosa.cpsystem.model.Client;
import dev.gustavorosa.cpsystem.model.Payment;
import dev.gustavorosa.cpsystem.model.PaymentGroup;
import dev.gustavorosa.cpsystem.model.PaymentStatus;
import dev.gustavorosa.cpsystem.repository.PaymentRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class PaymentRenegotiationServiceTest {

    private static final LocalDate TODAY = LocalDate.now();

    private final PaymentRepository repository = mock(PaymentRepository.class);
    private final BoletoService boletoService = mock(BoletoService.class);
    private final PaymentRenegotiationService service = new PaymentRenegotiationService(repository, boletoService);

    @BeforeEach
    void setUp() {
        when(repository.save(any())).thenAnswer(i -> i.getArgument(0));
        when(repository.saveAll(anyList())).thenAnswer(i -> i.getArgument(0));
    }

    /** 2% de multa e nenhum juro: atrasada, deve sempre R$ 102,00, qualquer que seja o dia do teste. */
    private Payment payment(long id, PaymentStatus status, LocalDate dueDate) {
        Client client = new Client();
        client.setId(10L);
        Payment payment = Payment.builder()
                .id(id).client(client)
                .paymentGroup(PaymentGroup.builder().id(20L).lateFeeRate(new BigDecimal("0.02")).build())
                .payerName("Pagador").payerDocument("12345678901")
                .installmentNumber(3).totalInstallments(12)
                .originalValue(new BigDecimal("100.00"))
                .dueDate(dueDate).paymentStatus(status)
                .build();
        when(repository.findById(id)).thenReturn(Optional.of(payment));
        return payment;
    }

    private Payment overdue() {
        return payment(1L, PaymentStatus.OVERDUE, TODAY.minusDays(15));
    }

    private static RenegotiatePaymentRequest split(String... values) {
        List<Installment> installments = new java.util.ArrayList<>();
        for (int i = 0; i < values.length; i++) {
            installments.add(new Installment(TODAY.plusMonths(i), new BigDecimal(values[i])));
        }
        return new RenegotiatePaymentRequest(installments, " combinado por telefone ");
    }

    @Test
    void renegotiate_shouldSplitAmountWithLateFee_andKeepOriginal() {
        Payment original = overdue();

        List<PaymentResponse> created = service.renegotiate(1L, split("60.00", "42.00"));

        assertEquals(PaymentStatus.RENEGOTIATED, original.getPaymentStatus());
        assertEquals(new BigDecimal("100.00"), original.getOriginalValue());
        assertEquals(TODAY.minusDays(15), original.getDueDate());
        assertEquals(new BigDecimal("102.00"), original.getOverdueValue());
        assertEquals(TODAY, original.getClosedAt());
        assertEquals("combinado por telefone", original.getClosedReason());

        assertEquals(2, created.size());
        assertEquals(new BigDecimal("60.00"), created.get(0).originalValue());
        assertEquals(TODAY.plusMonths(1), created.get(1).dueDate());
        assertTrue(created.stream().allMatch(p -> p.paymentStatus() == PaymentStatus.PENDING));
        assertTrue(created.stream().allMatch(p -> p.installmentNumber() == 3 && p.renegotiatedFrom().id() == 1L));
        verify(boletoService).cancelBoletoOfPayment(1L);
    }

    @Test
    void renegotiate_shouldRefuse_whenSumDiffersFromAmountDue() {
        Payment original = overdue();

        PaymentOperationException e = assertThrows(PaymentOperationException.class,
                () -> service.renegotiate(1L, split("100.00")));

        assertTrue(e.getMessage().contains("102,00"));
        assertEquals(PaymentStatus.OVERDUE, original.getPaymentStatus());
        verifyNoInteractions(boletoService);
    }

    @Test
    void renegotiate_shouldRefuse_whenNewDueDateIsPast() {
        overdue();
        var request = new RenegotiatePaymentRequest(
                List.of(new Installment(TODAY.minusDays(1), new BigDecimal("102.00"))), null);

        assertThrows(PaymentOperationException.class, () -> service.renegotiate(1L, request));
    }

    @Test
    void renegotiate_shouldChangeNothing_whenBankRefusesToCancelBoleto() {
        Payment original = overdue();
        doThrow(new BoletoCancellationException("banco")).when(boletoService).cancelBoletoOfPayment(1L);

        assertThrows(BoletoCancellationException.class, () -> service.renegotiate(1L, split("102.00")));

        assertEquals(PaymentStatus.OVERDUE, original.getPaymentStatus());
        verify(repository, never()).save(any());
        verify(repository, never()).saveAll(anyList());
    }

    @ParameterizedTest
    @EnumSource(value = PaymentStatus.class, names = {"PAID", "PAID_LATE", "CANCELED", "RENEGOTIATED"})
    void renegotiateAndCancel_shouldRefuse_whenNotOpen(PaymentStatus status) {
        payment(1L, status, TODAY);

        assertThrows(PaymentOperationException.class, () -> service.renegotiate(1L, split("100.00")));
        assertThrows(PaymentOperationException.class, () -> service.cancel(1L, null));
    }

    @Test
    void cancelPaymentGroup_shouldCancelOnlyOpenPayments() {
        Payment paid = payment(1L, PaymentStatus.PAID, TODAY.minusDays(40));
        Payment late = payment(2L, PaymentStatus.OVERDUE, TODAY.minusDays(15));
        Payment pending = payment(3L, PaymentStatus.PENDING, TODAY.plusDays(20));
        when(repository.findByPaymentGroupId(20L)).thenReturn(List.of(paid, late, pending));

        service.cancelPaymentGroup(20L, "desistiu");

        assertEquals(PaymentStatus.PAID, paid.getPaymentStatus());
        assertEquals(PaymentStatus.CANCELED, late.getPaymentStatus());
        assertEquals(PaymentStatus.CANCELED, pending.getPaymentStatus());
        assertEquals("desistiu", pending.getClosedReason());
        verify(boletoService, never()).cancelBoletoOfPayment(1L);
    }

    @Test
    void reopen_shouldRestoreCancelledPayment() {
        Payment payment = payment(1L, PaymentStatus.CANCELED, TODAY.minusDays(15));
        payment.setClosedAt(TODAY);
        payment.setClosedReason("engano");

        service.reopen(1L);

        assertEquals(PaymentStatus.OVERDUE, payment.getPaymentStatus());
        assertEquals(new BigDecimal("102.00"), payment.getOverdueValue());
        assertNull(payment.getClosedAt());
        assertNull(payment.getClosedReason());
    }

    @Test
    void reopen_shouldUndoRenegotiation_removingItsInstallments() {
        Payment original = payment(1L, PaymentStatus.RENEGOTIATED, TODAY.minusDays(15));
        List<Payment> installments = List.of(payment(2L, PaymentStatus.PENDING, TODAY));
        when(repository.findByRenegotiatedFromId(1L)).thenReturn(installments);

        service.reopen(1L);

        assertEquals(PaymentStatus.OVERDUE, original.getPaymentStatus());
        verify(boletoService).cancelBoletoOfPayment(2L);
        verify(repository).deleteAll(installments);
    }

    @Test
    void reopen_shouldRefuse_whenAnInstallmentWasPaid() {
        Payment original = payment(1L, PaymentStatus.RENEGOTIATED, TODAY.minusDays(15));
        List<Payment> installments = List.of(
                payment(2L, PaymentStatus.PAID, TODAY), payment(3L, PaymentStatus.PENDING, TODAY.plusDays(20)));
        when(repository.findByRenegotiatedFromId(1L)).thenReturn(installments);

        assertThrows(PaymentOperationException.class, () -> service.reopen(1L));

        assertEquals(PaymentStatus.RENEGOTIATED, original.getPaymentStatus());
        verify(repository, never()).deleteAll(anyList());
    }
}
