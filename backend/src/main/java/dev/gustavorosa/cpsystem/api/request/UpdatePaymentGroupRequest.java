package dev.gustavorosa.cpsystem.api.request;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Null fields are kept as they are; an empty phone or observation clears it. */
public record UpdatePaymentGroupRequest(
    @Pattern(regexp = "(?s).*\\S.*", message = "payer name must not be blank.")
    @Size(max = 100, message = "payer name must have at most 100 characters.") String payerName,
    @Size(max = 20, message = "payer phone must have at most 20 characters.") String payerPhone,
    @Size(max = 400, message = "observation must have at most 400 characters.") String observation
) {
}
