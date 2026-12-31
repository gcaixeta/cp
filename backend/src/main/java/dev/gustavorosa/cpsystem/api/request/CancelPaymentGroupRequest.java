package dev.gustavorosa.cpsystem.api.request;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

public record CancelPaymentGroupRequest(
    @Size(max = 400, message = "reason must have at most 400 characters.") String reason,
    /** Whether the late installments are cancelled too. Required when there are any. */
    Boolean cancelOverdue,
    /** Fraction (0.10 = 10%) of the installments still to fall due. Null or zero charges no fee. */
    @DecimalMin(value = "0", message = "termination fee rate must not be negative.")
    @DecimalMax(value = "1", message = "termination fee rate must be at most 1.")
    @Digits(integer = 1, fraction = 4, message = "termination fee rate must have at most 4 decimal places.") BigDecimal terminationFeeRate,
    /** Required when there is a fee. */
    LocalDate terminationFeeDueDate
) {
    public boolean hasTerminationFee() {
        return terminationFeeRate != null && terminationFeeRate.signum() > 0;
    }
}
