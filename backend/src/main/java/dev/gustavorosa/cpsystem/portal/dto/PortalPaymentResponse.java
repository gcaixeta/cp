package dev.gustavorosa.cpsystem.portal.dto;

import dev.gustavorosa.cpsystem.model.Payment;
import dev.gustavorosa.cpsystem.model.PaymentStatus;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * An installment as the client sees it. Internal notes, reasons and the payer's document and phone are left out
 * on purpose: do not reuse PaymentResponse here.
 */
public record PortalPaymentResponse(
        Long id,
        Long contractId,
        String contractName,
        String payerName,
        int installmentNumber,
        int totalInstallments,
        LocalDate dueDate,
        /** Last day to pay without late fee, when the due date is not a business day. */
        LocalDate effectiveDueDate,
        PaymentStatus status,
        long daysLate,
        BigDecimal originalValue,
        /** Received, when paid; to pay today with late fee and interest, when open; null when closed. */
        BigDecimal currentValue,
        LocalDate paymentDate,
        LocalDate expectedPaymentDate,
        LocalDate closedAt,
        /** Date of the agreement that created this installment. */
        LocalDate agreementDate,
        /** A termination fee, charged when the contract was cancelled: not one of its installments. */
        boolean terminationFee,
        /** WhatsApp contacts of the whole contract, not only about this installment. */
        long contactCount
) {
    public static PortalPaymentResponse from(Payment p, LocalDate today, long contactCount) {
        boolean late = p.isOpen() && p.isLateOn(today);
        // The stored status only changes in the nightly job
        PaymentStatus status = !p.isOpen() ? p.getPaymentStatus() : late ? PaymentStatus.OVERDUE : PaymentStatus.PENDING;
        return new PortalPaymentResponse(
                p.getId(), p.getPaymentGroup().getId(), p.getPaymentGroup().getGroupName(), p.getPayerName(),
                p.getInstallmentNumber(), p.getTotalInstallments(), p.getDueDate(), p.getEffectiveDueDate(),
                status, late ? p.daysLateOn(today) : 0, p.getOriginalValue(), currentValue(p, today),
                p.getPaymentDate(), p.isOpen() ? p.getExpectedPaymentDate() : null, p.getClosedAt(),
                p.getCreatedByRenegotiation() == null ? null : p.getCreatedByRenegotiation().getAgreementDate(),
                p.isTerminationFee(), contactCount);
    }

    public static BigDecimal currentValue(Payment p, LocalDate today) {
        if (p.isOpen()) {
            return p.amountDueOn(today);
        }
        if (p.isClosed()) {
            return null;
        }
        return p.getOverdueValue() != null ? p.getOverdueValue() : p.getOriginalValue();
    }
}
