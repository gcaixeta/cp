package dev.gustavorosa.cpsystem.portal.model;

import dev.gustavorosa.cpsystem.model.Client;
import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

/** One person's read-only access to the data of one client. */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "client_accesses")
public class ClientAccess {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "client_id", nullable = false)
    private Client client;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(length = 100, unique = true)
    private String email;

    @Column(name = "password_hash", length = 100)
    private String passwordHash;

    @Column(name = "invite_token_hash", length = 64, unique = true)
    private String inviteTokenHash;

    @Column(name = "invite_expires_at")
    private Instant inviteExpiresAt;

    @Column(nullable = false)
    private boolean blocked;

    /** Sessions opened with an older version are refused. */
    @Column(name = "session_version", nullable = false)
    private int sessionVersion;

    @Column(name = "failed_logins", nullable = false)
    private int failedLogins;

    @Column(name = "locked_until")
    private Instant lockedUntil;

    @Column(name = "last_login_at")
    private Instant lastLoginAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }

    public void endSessions() {
        sessionVersion++;
    }
}
