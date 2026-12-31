package dev.gustavorosa.cpsystem.api.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/** The new installments of the whole open balance of a contract. */
public record RenegotiateRequest(
    /** Agreed total; may differ from the balance, but the installments must add up to it. */
    @NotNull(message = "total value must not be null.")
    @Positive(message = "total value must be positive.") BigDecimal totalValue,
    @NotEmpty(message = "installments must not be empty.")
    @Size(max = 60, message = "installments must have at most 60 items.")
    List<@NotNull(message = "installment must not be null.") @Valid Installment> installments,
    /** Rates of the new installments, as fractions (0.02 = 2%). Null keeps the ones in force. */
    @DecimalMin(value = "0", message = "late fee rate must not be negative.")
    @DecimalMax(value = "1", message = "late fee rate must be at most 1.")
    @Digits(integer = 1, fraction = 4, message = "late fee rate must have at most 4 decimal places.") BigDecimal lateFeeRate,
    @DecimalMin(value = "0", message = "monthly interest rate must not be negative.")
    @DecimalMax(value = "1", message = "monthly interest rate must be at most 1.")
    @Digits(integer = 1, fraction = 4, message = "monthly interest rate must have at most 4 decimal places.") BigDecimal monthlyInterestRate,
    @Size(max = 400, message = "reason must have at most 400 characters.") String reason
) {
    public record Installment(
        @NotNull(message = "due date must not be null.") LocalDate dueDate,
        @NotNull(message = "value must not be null.")
        @Positive(message = "value must be positive.")
        @Digits(integer = 8, fraction = 2, message = "value must have at most 2 decimal places.") BigDecimal value
    ) {
    }
}
