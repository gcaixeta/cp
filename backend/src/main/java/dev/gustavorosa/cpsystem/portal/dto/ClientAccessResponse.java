package dev.gustavorosa.cpsystem.portal.dto;

import dev.gustavorosa.cpsystem.portal.model.ClientAccess;

import java.time.Instant;

/** What the CP sees about an access. Never carries the password or the invite. */
public record ClientAccessResponse(
        Long id,
        String name,
        String email,
        Status status,
        /** Expiration of the link not used yet; null when there is none. */
        Instant inviteExpiresAt,
        Instant lastLoginAt,
        Instant createdAt
) {
    public enum Status { INVITED, ACTIVE, BLOCKED }

    public static ClientAccessResponse from(ClientAccess access) {
        Status status = access.isBlocked() ? Status.BLOCKED
                : access.getPasswordHash() == null ? Status.INVITED : Status.ACTIVE;
        return new ClientAccessResponse(access.getId(), access.getName(), access.getEmail(), status,
                access.getInviteExpiresAt(), access.getLastLoginAt(), access.getCreatedAt());
    }
}
