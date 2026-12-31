package dev.gustavorosa.cpsystem.api.response;

import java.math.BigDecimal;
import java.util.List;

public record PaymentGroupDetailsResponse(
        PaymentGroupResponse contract,
        /** Sum of the installments the contract was created with, before any agreement and without the termination fee. */
        BigDecimal initialBalance,
        /** Every installment, renegotiated and cancelled ones included, oldest due date first. */
        List<PaymentResponse> payments
) {
}
