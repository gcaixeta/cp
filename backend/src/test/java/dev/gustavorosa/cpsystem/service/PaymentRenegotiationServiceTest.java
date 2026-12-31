package dev.gustavorosa.cpsystem.service;

import dev.gustavorosa.cpsystem.api.request.CancelPaymentGroupRequest;
import dev.gustavorosa.cpsystem.api.request.RenegotiateRequest;
import dev.gustavorosa.cpsystem.api.request.RenegotiateRequest.Installment;
import dev.gustavorosa.cpsystem.api.response.PaymentResponse;
import dev.gustavorosa.cpsystem.boleto.exception.BoletoCancellationException;
import dev.gustavorosa.cpsystem.boleto.service.BoletoService;
import dev.gustavorosa.cpsystem.exception.PaymentOperationException;
import dev.gustavorosa.cpsystem.model.Client;
import dev.gustavorosa.cpsystem.model.ContractTermination;
import dev.gustavorosa.cpsystem.model.Payment;
import dev.gustavorosa.cpsystem.model.PaymentGroup;
import dev.gustavorosa.cpsystem.model.PaymentStatus;
import dev.gustavorosa.cpsystem.model.Renegotiation;
import dev.gustavorosa.cpsystem.repository.ContractTerminationRepository;
import dev.gustavorosa.cpsystem.repository.PaymentRepository;
import dev.gustavorosa.cpsystem.repository.RenegotiationRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;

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
    private final RenegotiationRepository renegotiations = mock(RenegotiationRepository.class);
    private final ContractTerminationRepository terminations = mock(ContractTerminationRepository.class);
    private final BoletoService boletoService = mock(BoletoService.class);
    private final PaymentRenegotiationService service = new PaymentRenegotiationService(
            repository, renegotiations, terminations, boletoService);

    @BeforeEach
    void setUp() {
        when(repository.save(any())).thenAnswer(i -> i.getArgument(0));
        when(renegotiations.save(any())).thenAnswer(i -> i.getArgument(0));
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

    /** Uma paga, uma atrasada (deve 102,00) e uma a vencer (100,00): saldo de 202,00. */
    private List<Payment> contract() {
        List<Payment> payments = List.of(
                payment(1L, PaymentStatus.PAID, TODAY.minusDays(45)),
                payment(2L, PaymentStatus.OVERDUE, TODAY.minusDays(15)),
                payment(3L, PaymentStatus.PENDING, TODAY.plusDays(15)));
        when(repository.findByPaymentGroupId(20L)).thenReturn(payments);
        return payments;
    }

    private static RenegotiateRequest split(String... values) {
        List<Installment> installments = new java.util.ArrayList<>();
        for (int i = 0; i < values.length; i++) {
            installments.add(new Installment(TODAY.plusMonths(i), new BigDecimal(values[i])));
        }
        BigDecimal total = installments.stream().map(Installment::value).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new RenegotiateRequest(total, installments, " combinado por telefone ");
    }

    @Test
    void renegotiate_shouldReplaceWholeBalance_andKeepHistory() {
        List<Payment> contract = contract();

        List<PaymentResponse> created = service.renegotiate(20L, split("100.00", "52.00", "50.00"));

        assertEquals(PaymentStatus.PAID, contract.get(0).getPaymentStatus());
        Payment late = contract.get(1);
        assertEquals(PaymentStatus.RENEGOTIATED, late.getPaymentStatus());
        assertEquals(new BigDecimal("100.00"), late.getOriginalValue());
        assertEquals(new BigDecimal("102.00"), late.getOverdueValue());
        assertEquals(TODAY, late.getClosedAt());
        assertEquals("combinado por telefone", late.getClosedReason());
        Payment future = contract.get(2);
        assertEquals(PaymentStatus.RENEGOTIATED, future.getPaymentStatus());
        assertNull(future.getOverdueValue());
        assertSame(late.getClosedByRenegotiation(), future.getClosedByRenegotiation());
        assertEquals(new BigDecimal("202.00"), late.getClosedByRenegotiation().getBalanceValue());
        assertEquals(new BigDecimal("202.00"), late.getClosedByRenegotiation().getTotalValue());

        assertEquals(List.of(1, 2, 3), created.stream().map(PaymentResponse::installmentNumber).toList());
        assertTrue(created.stream().allMatch(p -> p.totalInstallments() == 3
                && p.paymentStatus() == PaymentStatus.PENDING && TODAY.equals(p.agreement().date())));
        verify(boletoService, never()).cancelBoletoOfPayment(1L);
        verify(boletoService).cancelBoletoOfPayment(2L);
        verify(boletoService).cancelBoletoOfPayment(3L);
    }

    @ParameterizedTest
    @ValueSource(strings = {"180.00", "250.00"})
    void renegotiate_shouldAcceptTotalDifferentFromBalance_andRecordBoth(String total) {
        List<Payment> contract = contract();

        List<PaymentResponse> created = service.renegotiate(20L, split(total));

        assertEquals(new BigDecimal(total), created.get(0).originalValue());
        assertEquals(new BigDecimal("202.00"), created.get(0).agreement().balanceValue());
        assertEquals(new BigDecimal(total), created.get(0).agreement().totalValue());
        assertEquals(created.get(0).agreement(), contract.get(1).toResponse().agreement());
    }

    @Test
    void renegotiate_shouldRefuse_whenInstallmentsDoNotAddUpToTheAgreedTotal() {
        List<Payment> contract = contract();
        var request = new RenegotiateRequest(new BigDecimal("180.00"),
                List.of(new Installment(TODAY, new BigDecimal("18.00"))), null);

        PaymentOperationException e = assertThrows(PaymentOperationException.class,
                () -> service.renegotiate(20L, request));

        assertTrue(e.getMessage().contains("180,00"));
        assertEquals(PaymentStatus.OVERDUE, contract.get(1).getPaymentStatus());
        verifyNoInteractions(boletoService);
    }

    @Test
    void renegotiate_shouldRefuse_whenNewDueDateIsPast() {
        contract();
        var request = new RenegotiateRequest(new BigDecimal("202.00"),
                List.of(new Installment(TODAY.minusDays(1), new BigDecimal("202.00"))), null);

        assertThrows(PaymentOperationException.class, () -> service.renegotiate(20L, request));
    }

    @Test
    void renegotiate_shouldRefuse_whenNothingIsOpen() {
        when(repository.findByPaymentGroupId(20L)).thenReturn(List.of());

        assertThrows(PaymentOperationException.class, () -> service.renegotiate(20L, split("100.00")));
    }

    @Test
    void renegotiate_shouldChangeNothing_whenBankRefusesToCancelBoleto() {
        List<Payment> contract = contract();
        doThrow(new BoletoCancellationException("banco")).when(boletoService).cancelBoletoOfPayment(3L);

        assertThrows(BoletoCancellationException.class, () -> service.renegotiate(20L, split("202.00")));

        assertEquals(PaymentStatus.OVERDUE, contract.get(1).getPaymentStatus());
        verify(repository, never()).saveAll(anyList());
        verifyNoInteractions(renegotiations);
    }

    @ParameterizedTest
    @EnumSource(value = PaymentStatus.class, names = {"PAID", "PAID_LATE", "CANCELED", "RENEGOTIATED"})
    void cancel_shouldRefuse_whenNotOpen(PaymentStatus status) {
        payment(1L, status, TODAY);

        assertThrows(PaymentOperationException.class, () -> service.cancel(1L, null));
    }

    @Test
    void cancelPaymentGroup_shouldCancelOnlyFuturePayments() {
        List<Payment> contract = contract();

        service.cancelPaymentGroup(20L, cancelRequest("desistiu", false, null, null));

        assertEquals(PaymentStatus.PAID, contract.get(0).getPaymentStatus());
        assertEquals(PaymentStatus.OVERDUE, contract.get(1).getPaymentStatus());
        assertEquals(PaymentStatus.CANCELED, contract.get(2).getPaymentStatus());
        assertEquals("desistiu", contract.get(2).getClosedReason());
        verify(boletoService).cancelBoletoOfPayment(3L);
        verifyNoMoreInteractions(boletoService);
    }

    @Test
    void cancelPaymentGroup_shouldAlsoCancelOverdue_whenChosen() {
        List<Payment> contract = contract();

        service.cancelPaymentGroup(20L, cancelRequest(null, true, null, null));

        assertEquals(PaymentStatus.PAID, contract.get(0).getPaymentStatus());
        assertEquals(PaymentStatus.CANCELED, contract.get(1).getPaymentStatus());
        assertEquals(PaymentStatus.CANCELED, contract.get(2).getPaymentStatus());
    }

    @Test
    void cancelPaymentGroup_shouldAskForDecision_whenThereAreOverduePayments() {
        List<Payment> contract = contract();

        assertThrows(PaymentOperationException.class, () -> service.cancelPaymentGroup(20L, cancelRequest(null, null, null, null)));

        assertEquals(PaymentStatus.OVERDUE, contract.get(1).getPaymentStatus());
        assertEquals(PaymentStatus.PENDING, contract.get(2).getPaymentStatus());
        verifyNoInteractions(boletoService);
    }

    private static CancelPaymentGroupRequest cancelRequest(String reason, Boolean overdue, String rate, LocalDate dueDate) {
        return new CancelPaymentGroupRequest(reason, overdue, rate == null ? null : new BigDecimal(rate), dueDate);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void cancelPaymentGroup_shouldChargeFeeOnlyOnFuturePayments(boolean cancelOverdue) {
        List<Payment> contract = contract();
        ArgumentCaptor<Payment> saved = ArgumentCaptor.forClass(Payment.class);

        service.cancelPaymentGroup(20L, cancelRequest(null, cancelOverdue, "0.10", TODAY.plusDays(10)));

        verify(repository).save(saved.capture());
        PaymentResponse fee = saved.getValue().toResponse();
        assertEquals(new BigDecimal("10.00"), fee.originalValue());
        assertEquals(TODAY.plusDays(10), fee.dueDate());
        assertEquals(PaymentStatus.PENDING, fee.paymentStatus());
        assertTrue(fee.terminationFee());
        assertEquals(new BigDecimal("100.00"), fee.termination().baseValue());
        PaymentResponse canceled = contract.get(2).toResponse();
        assertFalse(canceled.terminationFee());
        assertEquals(fee.termination(), canceled.termination());
    }

    @Test
    void cancelPaymentGroup_shouldRefuseFee_withoutDueDateOrBase() {
        contract();
        assertThrows(PaymentOperationException.class,
                () -> service.cancelPaymentGroup(20L, cancelRequest(null, false, "0.10", null)));
        assertThrows(PaymentOperationException.class,
                () -> service.cancelPaymentGroup(20L, cancelRequest(null, false, "0.10", TODAY.minusDays(1))));

        List<Payment> onlyLate = List.of(payment(2L, PaymentStatus.OVERDUE, TODAY.minusDays(15)));
        when(repository.findByPaymentGroupId(20L)).thenReturn(onlyLate);
        assertThrows(PaymentOperationException.class,
                () -> service.cancelPaymentGroup(20L, cancelRequest(null, true, "0.10", TODAY)));
        verifyNoInteractions(boletoService);
    }

    /** Parcela 1 cancelada com multa de rescisão, que é a parcela 2, na situação dada. */
    private Payment terminationFee(PaymentStatus status) {
        ContractTermination termination = ContractTermination.builder().id(9L).build();
        Payment canceled = payment(1L, PaymentStatus.CANCELED, TODAY.plusDays(15));
        canceled.setClosedByTermination(termination);
        Payment fee = payment(2L, status, TODAY.plusDays(5));
        fee.setCreatedByTermination(termination);
        when(repository.findByClosedByTerminationId(9L)).thenReturn(List.of(canceled));
        when(repository.findByCreatedByTerminationId(9L)).thenReturn(List.of(fee));
        return fee;
    }

    @ParameterizedTest
    @EnumSource(value = PaymentStatus.class, names = {"PENDING", "CANCELED"})
    void reopen_shouldUndoTerminationAndItsFee(PaymentStatus feeStatus) {
        Payment fee = terminationFee(feeStatus);

        service.reopen(1L);

        Payment reopened = repository.findById(1L).orElseThrow();
        assertEquals(PaymentStatus.PENDING, reopened.getPaymentStatus());
        assertNull(reopened.getClosedByTermination());
        verify(repository).deleteAll(List.of(fee));
        verify(terminations).delete(any());
    }

    @ParameterizedTest
    @EnumSource(value = PaymentStatus.class, names = {"PAID", "PAID_LATE", "RENEGOTIATED"})
    void reopen_shouldRefuse_whenTerminationFeeWasPaidOrRenegotiated(PaymentStatus feeStatus) {
        terminationFee(feeStatus);

        assertThrows(PaymentOperationException.class, () -> service.reopen(1L));

        assertEquals(PaymentStatus.CANCELED, repository.findById(1L).orElseThrow().getPaymentStatus());
        verify(repository, never()).deleteAll(anyList());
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

    /** Parcelas 1 e 2 trocadas por um acordo; devolve as do acordo, com a situação dada na primeira. */
    private List<Payment> agreement(PaymentStatus firstStatus) {
        Renegotiation renegotiation = Renegotiation.builder().id(7L).build();
        List<Payment> replaced = List.of(
                payment(1L, PaymentStatus.RENEGOTIATED, TODAY.minusDays(15)),
                payment(2L, PaymentStatus.RENEGOTIATED, TODAY.plusDays(15)));
        replaced.forEach(p -> p.setClosedByRenegotiation(renegotiation));
        List<Payment> created = List.of(
                payment(3L, firstStatus, TODAY), payment(4L, PaymentStatus.PENDING, TODAY.plusDays(30)));
        when(repository.findByClosedByRenegotiationId(7L)).thenReturn(replaced);
        when(repository.findByCreatedByRenegotiationId(7L)).thenReturn(created);
        return created;
    }

    @Test
    void reopen_shouldUndoWholeAgreement() {
        List<Payment> created = agreement(PaymentStatus.PENDING);

        service.reopen(1L);

        assertEquals(PaymentStatus.OVERDUE, repository.findById(1L).orElseThrow().getPaymentStatus());
        assertEquals(PaymentStatus.PENDING, repository.findById(2L).orElseThrow().getPaymentStatus());
        assertNull(repository.findById(2L).orElseThrow().getClosedByRenegotiation());
        verify(boletoService).cancelBoletoOfPayment(3L);
        verify(repository).deleteAll(created);
        verify(renegotiations).delete(any());
    }

    @Test
    void reopen_shouldRefuse_whenAnInstallmentWasPaid() {
        agreement(PaymentStatus.PAID);

        assertThrows(PaymentOperationException.class, () -> service.reopen(1L));

        assertEquals(PaymentStatus.RENEGOTIATED, repository.findById(1L).orElseThrow().getPaymentStatus());
        verify(repository, never()).deleteAll(anyList());
    }
}
