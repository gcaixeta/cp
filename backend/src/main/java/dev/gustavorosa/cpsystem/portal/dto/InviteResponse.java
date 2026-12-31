package dev.gustavorosa.cpsystem.portal.dto;

import java.time.Instant;

/** The token is shown only here: the database keeps just its hash. */
public record InviteResponse(ClientAccessResponse access, String inviteToken, Instant expiresAt) {
    @Override
    public String toString() { // never let the token reach the logs
        return "InviteResponse[access=" + access.id() + ", expiresAt=" + expiresAt + "]";
    }
}
