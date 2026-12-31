package dev.gustavorosa.cpsystem.api.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/** One installment changes the date; two or more split the payment. */
public record RenegotiatePaymentRequest(
    @NotEmpty(message = "installments must not be empty.")
    @Size(max = 60, message = "installments must have at most 60 items.")
    List<@NotNull(message = "installment must not be null.") @Valid Installment> installments,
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
