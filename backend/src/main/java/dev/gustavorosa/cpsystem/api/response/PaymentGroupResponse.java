package dev.gustavorosa.cpsystem.api.response;

import java.math.BigDecimal;
import java.time.LocalDate;

public record PaymentGroupResponse(
        Long id,
        String groupName,
        String payerName,
        String clientName,
        Long clientId,
        String payerDocument,
        String payerPhone,
        int totalInstallments,
        int paidInstallments,
        int openInstallments,
        /** Open and not late, without the termination fee, as in the total and in the paid ones. */
        int futureInstallments,
        BigDecimal futureInstallmentsValue,
        /** Late, without the termination fee. */
        int overdueInstallments,
        /** With late fee and interest up to today. */
        BigDecimal overdueInstallmentsValue,
        /** No installment left to fall due and at least one installment cancelled. */
        boolean canceled,
        BigDecimal lateFeeRate,
        BigDecimal monthlyInterestRate,
        BigDecimal monthlyValue,
        BigDecimal totalPaid,
        /** Late installments, with late fee and interest up to today. */
        BigDecimal totalOverdue,
        /** Everything open: what is late plus what is still to fall due. */
        BigDecimal totalRemaining,
        LocalDate creationDate,
        String observation
) {
}
