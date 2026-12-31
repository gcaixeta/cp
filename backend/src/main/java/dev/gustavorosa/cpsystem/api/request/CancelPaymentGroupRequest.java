package dev.gustavorosa.cpsystem.api.request;

import jakarta.validation.constraints.Size;

public record CancelPaymentGroupRequest(
    @Size(max = 400, message = "reason must have at most 400 characters.") String reason,
    /** Also cancels what is late, which is otherwise still owed. */
    boolean includeOverdue
) {
}
