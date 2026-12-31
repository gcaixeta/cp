package dev.gustavorosa.cpsystem.portal.service;

/** Who is signed in to the client area. The client id always comes from here, never from the request. */
public record ClientPrincipal(Long accessId, Long clientId) {
}
