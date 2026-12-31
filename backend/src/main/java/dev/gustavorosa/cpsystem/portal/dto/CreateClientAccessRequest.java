package dev.gustavorosa.cpsystem.portal.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateClientAccessRequest(
        @NotBlank(message = "Informe o nome de quem vai acessar.")
        @Size(max = 100, message = "O nome pode ter até 100 letras.")
        String name
) {
}
