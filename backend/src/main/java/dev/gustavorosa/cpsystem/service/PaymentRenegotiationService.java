package dev.gustavorosa.cpsystem.service;

import dev.gustavorosa.cpsystem.api.request.RenegotiateRequest;
import dev.gustavorosa.cpsystem.api.response.PaymentResponse;
import dev.gustavorosa.cpsystem.boleto.service.BoletoService;
import dev.gustavorosa.cpsystem.exception.PaymentNotFoundException;
import dev.gustavorosa.cpsystem.exception.PaymentOperationException;
import dev.gustavorosa.cpsystem.model.Payment;
import dev.gustavorosa.cpsystem.model.PaymentStatus;
import dev.gustavorosa.cpsystem.model.Renegotiation;
import dev.gustavorosa.cpsystem.repository.PaymentRepository;
import dev.gustavorosa.cpsystem.repository.RenegotiationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * Renegotiation of contracts and cancellation. The original payments are never overwritten nor deleted: they are
 * closed, and the agreed installments are new payments linked to the same {@link Renegotiation}. Open boletos are cancelled at the bank first: if it
 * refuses, nothing changes.
 */
@Service
@RequiredArgsConstructor
public class PaymentRenegotiationService {

    private final PaymentRepository paymentRepository;
    private final RenegotiationRepository renegotiationRepository;
    private final BoletoService boletoService;

    /**
     * Replaces everything open in the contract: what is late, with late fee and interest up to today, plus what is
     * still to fall due, at its original value. The agreed total may differ from that
     * balance; both are recorded.
     */
    @Transactional
    public List<PaymentResponse> renegotiate(Long paymentGroupId, RenegotiateRequest request) {
        List<Payment> open = findOpenPayments(paymentGroupId);
        if (open.isEmpty()) {
            throw new PaymentOperationException("Este contrato não tem parcelas em aberto.");
        }

        LocalDate today = LocalDate.now();
        if (request.installments().stream().anyMatch(i -> i.dueDate().isBefore(today))) {
            throw new PaymentOperationException("Os novos vencimentos não podem ser anteriores a hoje.");
        }
        BigDecimal agreed = request.installments().stream()
                .map(RenegotiateRequest.Installment::value)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        if (agreed.compareTo(request.totalValue()) != 0) {
            throw new PaymentOperationException("A soma das parcelas (R$ " + format(agreed)
                    + ") deve ser igual ao total do acordo (R$ " + format(request.totalValue()) + ").");
        }

        BigDecimal balance = open.stream().map(p -> p.amountDueOn(today)).reduce(BigDecimal.ZERO, BigDecimal::add);

        open.forEach(p -> boletoService.cancelBoletoOfPayment(p.getId()));

        Payment first = open.get(0);
        Renegotiation renegotiation = renegotiationRepository.save(Renegotiation.builder()
                .paymentGroup(first.getPaymentGroup())
                .agreementDate(today)
                .balanceValue(balance)
                .totalValue(agreed)
                .lateFeeRate(request.lateFeeRate() != null ? request.lateFeeRate() : first.getLateFeeRate())
                .monthlyInterestRate(request.monthlyInterestRate() != null
                        ? request.monthlyInterestRate() : first.getMonthlyInterestRate())
                .reason(normalize(request.reason()))
                .build());
        open.forEach(p -> {
            close(p, PaymentStatus.RENEGOTIATED, request.reason());
            p.setClosedByRenegotiation(renegotiation);
        });
        paymentRepository.saveAll(open);

        List<RenegotiateRequest.Installment> agreedInstallments = request.installments().stream()
                .sorted(Comparator.comparing(RenegotiateRequest.Installment::dueDate))
                .toList();
        List<Payment> installments = new ArrayList<>();
        for (RenegotiateRequest.Installment installment : agreedInstallments) {
            installments.add(Payment.builder()
                    .client(first.getClient())
                    .paymentGroup(first.getPaymentGroup())
                    .createdByRenegotiation(renegotiation)
                    .payerName(first.getPayerName())
                    .payerDocument(first.getPayerDocument())
                    .installmentNumber(installments.size() + 1)
                    .totalInstallments(agreedInstallments.size())
                    .originalValue(installment.value())
                    .dueDate(installment.dueDate())
                    .paymentStatus(PaymentStatus.PENDING)
                    .build());
        }
        return paymentRepository.saveAll(installments).stream().map(Payment::toResponse).toList();
    }

    @Transactional
    public PaymentResponse cancel(Long id, String reason) {
        Payment payment = findPayment(id);
        requireOpen(payment);
        boletoService.cancelBoletoOfPayment(id);
        close(payment, PaymentStatus.CANCELED, reason);
        return paymentRepository.save(payment).toResponse();
    }

    /** Cancels the installments still to fall due. What was paid stays, and what is late is still owed unless asked. */
    @Transactional
    public void cancelPaymentGroup(Long paymentGroupId, String reason, boolean includeOverdue) {
        LocalDate today = LocalDate.now();
        List<Payment> toCancel = findOpenPayments(paymentGroupId).stream()
                .filter(p -> includeOverdue || !p.isLateOn(today))
                .toList();
        if (toCancel.isEmpty()) {
            throw new PaymentOperationException("Este contrato não tem parcelas a cancelar.");
        }
        toCancel.forEach(p -> boletoService.cancelBoletoOfPayment(p.getId()));
        toCancel.forEach(p -> close(p, PaymentStatus.CANCELED, reason));
        paymentRepository.saveAll(toCancel);
    }

    /** Undoes the cancellation of a payment, or the whole agreement that replaced it. */
    @Transactional
    public PaymentResponse reopen(Long id) {
        Payment payment = findPayment(id);
        if (!payment.isClosed()) {
            throw new PaymentOperationException("Esta parcela não está cancelada nem renegociada.");
        }
        if (payment.getPaymentStatus() == PaymentStatus.RENEGOTIATED) {
            undo(payment.getClosedByRenegotiation());
        } else {
            reopen(payment);
            paymentRepository.save(payment);
        }
        return payment.toResponse();
    }

    private void undo(Renegotiation renegotiation) {
        List<Payment> installments = paymentRepository.findByCreatedByRenegotiationId(renegotiation.getId());
        if (!installments.stream().allMatch(Payment::isOpen)) {
            throw new PaymentOperationException(
                    "Não é possível desfazer: há parcelas do acordo pagas, canceladas ou renegociadas de novo.");
        }
        installments.forEach(p -> boletoService.cancelBoletoOfPayment(p.getId()));

        List<Payment> replaced = paymentRepository.findByClosedByRenegotiationId(renegotiation.getId());
        replaced.forEach(this::reopen);
        paymentRepository.saveAll(replaced);
        paymentRepository.deleteAll(installments);
        renegotiationRepository.delete(renegotiation);
    }

    private void reopen(Payment payment) {
        LocalDate today = LocalDate.now();
        boolean late = payment.isLateOn(today);
        payment.setClosedAt(null);
        payment.setClosedReason(null);
        payment.setClosedByRenegotiation(null);
        payment.setPaymentStatus(late ? PaymentStatus.OVERDUE : PaymentStatus.PENDING);
        payment.setOverdueValue(late ? payment.amountDueOn(today) : null);
        payment.setOverdueValueDate(late ? today : null);
    }

    private void close(Payment payment, PaymentStatus status, String reason) {
        LocalDate today = LocalDate.now();
        boolean late = payment.isLateOn(today);
        // Keeps the amount due on the day it was closed
        payment.setOverdueValue(late ? payment.amountDueOn(today) : null);
        payment.setOverdueValueDate(late ? today : null);
        payment.setPaymentStatus(status);
        payment.setClosedAt(today);
        payment.setClosedReason(normalize(reason));
    }

    private static String normalize(String reason) {
        return reason == null || reason.isBlank() ? null : reason.trim();
    }

    private List<Payment> findOpenPayments(Long paymentGroupId) {
        return paymentRepository.findByPaymentGroupId(paymentGroupId).stream()
                .filter(Payment::isOpen)
                .sorted(Comparator.comparing(Payment::getDueDate))
                .toList();
    }

    private Payment findPayment(Long id) {
        return paymentRepository.findById(id)
                .orElseThrow(() -> new PaymentNotFoundException("Payment with id " + id + " not found"));
    }

    private static void requireOpen(Payment payment) {
        if (!payment.isOpen()) {
            throw new PaymentOperationException("Só é possível cancelar uma parcela em aberto.");
        }
    }

    private static String format(BigDecimal value) {
        return String.format(java.util.Locale.of("pt", "BR"), "%,.2f", value);
    }
}
