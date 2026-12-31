package dev.gustavorosa.cpsystem.api.request;

import jakarta.validation.constraints.Size;

public record CancelRequest(
    @Size(max = 400, message = "reason must have at most 400 characters.") String reason
) {
}
