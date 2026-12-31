package dev.gustavorosa.cpsystem.service;

import dev.gustavorosa.cpsystem.api.request.RenegotiatePaymentRequest;
import dev.gustavorosa.cpsystem.api.response.PaymentResponse;
import dev.gustavorosa.cpsystem.boleto.service.BoletoService;
import dev.gustavorosa.cpsystem.exception.PaymentNotFoundException;
import dev.gustavorosa.cpsystem.exception.PaymentOperationException;
import dev.gustavorosa.cpsystem.model.Payment;
import dev.gustavorosa.cpsystem.model.PaymentStatus;
import dev.gustavorosa.cpsystem.repository.PaymentRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * Renegotiation and cancellation. The original payment is never overwritten nor deleted: it is closed, and the
 * agreed installments are new payments that point to it. Open boletos are cancelled at the bank first: if it
 * refuses, nothing changes.
 */
@Service
@RequiredArgsConstructor
public class PaymentRenegotiationService {

    private final PaymentRepository paymentRepository;
    private final BoletoService boletoService;

    /** The installments must add up to the amount due today, late fee and interest included. */
    @Transactional
    public List<PaymentResponse> renegotiate(Long id, RenegotiatePaymentRequest request) {
        Payment original = findPayment(id);
        requireOpen(original);

        LocalDate today = LocalDate.now();
        if (request.installments().stream().anyMatch(i -> i.dueDate().isBefore(today))) {
            throw new PaymentOperationException("Os novos vencimentos não podem ser anteriores a hoje.");
        }
        BigDecimal agreed = request.installments().stream()
                .map(RenegotiatePaymentRequest.Installment::value)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal due = original.amountDueOn(today);
        if (agreed.compareTo(due) != 0) {
            throw new PaymentOperationException("A soma das parcelas (R$ " + format(agreed)
                    + ") deve ser igual ao valor devido hoje (R$ " + format(due) + ").");
        }

        boletoService.cancelBoletoOfPayment(id);
        close(original, PaymentStatus.RENEGOTIATED, request.reason());
        paymentRepository.save(original);

        List<Payment> installments = request.installments().stream()
                .map(i -> Payment.builder()
                        .client(original.getClient())
                        .paymentGroup(original.getPaymentGroup())
                        .renegotiatedFrom(original)
                        .payerName(original.getPayerName())
                        .payerDocument(original.getPayerDocument())
                        .installmentNumber(original.getInstallmentNumber())
                        .totalInstallments(original.getTotalInstallments())
                        .originalValue(i.value())
                        .dueDate(i.dueDate())
                        .paymentStatus(PaymentStatus.PENDING)
                        .observation(original.getObservation())
                        .build())
                .toList();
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

    /** Cancels what is still open in the contract; what was paid or renegotiated stays as it is. */
    @Transactional
    public void cancelPaymentGroup(Long paymentGroupId, String reason) {
        List<Payment> open = paymentRepository.findByPaymentGroupId(paymentGroupId).stream()
                .filter(Payment::isOpen)
                .toList();
        if (open.isEmpty()) {
            throw new PaymentOperationException("Este contrato não tem parcelas em aberto.");
        }
        open.forEach(p -> boletoService.cancelBoletoOfPayment(p.getId()));
        open.forEach(p -> close(p, PaymentStatus.CANCELED, reason));
        paymentRepository.saveAll(open);
    }

    /** Undoes a cancellation, or a renegotiation whose installments are all still open. */
    @Transactional
    public PaymentResponse reopen(Long id) {
        Payment payment = findPayment(id);
        if (!payment.isClosed()) {
            throw new PaymentOperationException("Esta parcela não está cancelada nem renegociada.");
        }

        if (payment.getPaymentStatus() == PaymentStatus.RENEGOTIATED) {
            List<Payment> installments = paymentRepository.findByRenegotiatedFromId(id);
            if (!installments.stream().allMatch(Payment::isOpen)) {
                throw new PaymentOperationException(
                        "Não é possível desfazer: há parcelas do acordo pagas, canceladas ou renegociadas de novo.");
            }
            installments.forEach(p -> boletoService.cancelBoletoOfPayment(p.getId()));
            paymentRepository.deleteAll(installments);
        }

        LocalDate today = LocalDate.now();
        boolean late = payment.isLateOn(today);
        payment.setClosedAt(null);
        payment.setClosedReason(null);
        payment.setPaymentStatus(late ? PaymentStatus.OVERDUE : PaymentStatus.PENDING);
        payment.setOverdueValue(late ? payment.amountDueOn(today) : null);
        payment.setOverdueValueDate(late ? today : null);
        return paymentRepository.save(payment).toResponse();
    }

    private void close(Payment payment, PaymentStatus status, String reason) {
        LocalDate today = LocalDate.now();
        boolean late = payment.isLateOn(today);
        // Keeps the amount due on the day it was closed
        payment.setOverdueValue(late ? payment.amountDueOn(today) : null);
        payment.setOverdueValueDate(late ? today : null);
        payment.setPaymentStatus(status);
        payment.setClosedAt(today);
        payment.setClosedReason(reason == null || reason.isBlank() ? null : reason.trim());
    }

    private Payment findPayment(Long id) {
        return paymentRepository.findById(id)
                .orElseThrow(() -> new PaymentNotFoundException("Payment with id " + id + " not found"));
    }

    private static void requireOpen(Payment payment) {
        if (!payment.isOpen()) {
            throw new PaymentOperationException("Só é possível renegociar ou cancelar uma parcela em aberto.");
        }
    }

    private static String format(BigDecimal value) {
        return String.format(java.util.Locale.of("pt", "BR"), "%,.2f", value);
    }
}
