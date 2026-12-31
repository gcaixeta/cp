package dev.gustavorosa.cpsystem.api.response;

import dev.gustavorosa.cpsystem.model.PaymentStatus;

import java.math.BigDecimal;
import java.time.LocalDate;

public record PaymentResponse(
        Long id,
        Long clientId,
        Long paymentGroupId,
        String groupName,
        String payerName,
        String payerPhone,
        int installmentNumber,
        int totalInstallments,
        BigDecimal originalValue,
        BigDecimal overdueValue,
        LocalDate dueDate,
        LocalDate effectiveDueDate,
        LocalDate paymentDate,
        PaymentStatus paymentStatus,
        String observation,
        /** Value to pay today, late fee and interest included; null when not open. */
        BigDecimal amountDue,
        LocalDate expectedPaymentDate,
        LocalDate closedAt,
        String closedReason,
        RenegotiationOrigin renegotiatedFrom
) {
    public record RenegotiationOrigin(Long id, LocalDate dueDate, BigDecimal originalValue) {
    }
}
