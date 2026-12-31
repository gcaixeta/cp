package dev.gustavorosa.cpsystem.portal.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** The email is required only on the first access; a new link for an existing access keeps the current one. */
public record AcceptInviteRequest(
        @NotBlank(message = "Convite não informado.") String token,
        @Email(message = "E-mail inválido.") @Size(max = 100, message = "O e-mail pode ter até 100 letras.") String email,
        @NotBlank(message = "Escolha uma senha.") String password
) {
    @Override
    public String toString() {
        return "AcceptInviteRequest[***]";
    }
}
