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
        /** The agreement that replaced this installment or, if it was not replaced, the one that created it. */
        Agreement agreement,
        /** This is the fee for cancelling the contract, and not one of its installments. */
        boolean terminationFee,
        /** The cancellation with a fee that closed this installment or, in the fee itself, the one that created it. */
        Termination termination
) {
    /** The difference between the total and the balance is the increase or discount agreed. */
    public record Agreement(LocalDate date, BigDecimal balanceValue, BigDecimal totalValue) {
    }

    /** The fee is the rate applied to the base: the installments that were still to fall due. */
    public record Termination(LocalDate date, BigDecimal baseValue, BigDecimal feeRate, BigDecimal feeValue) {
    }
}
