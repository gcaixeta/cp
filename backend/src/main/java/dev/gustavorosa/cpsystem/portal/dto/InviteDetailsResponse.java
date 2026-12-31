package dev.gustavorosa.cpsystem.portal.dto;

/** What the person sees before choosing a password. The email is null on the first access. */
public record InviteDetailsResponse(String clientName, String name, String email) {
}
