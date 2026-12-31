package dev.gustavorosa.cpsystem.portal.dto;

import jakarta.validation.constraints.NotBlank;

public record InviteTokenRequest(@NotBlank(message = "Convite não informado.") String token) {
    @Override
    public String toString() {
        return "InviteTokenRequest[***]";
    }
}
