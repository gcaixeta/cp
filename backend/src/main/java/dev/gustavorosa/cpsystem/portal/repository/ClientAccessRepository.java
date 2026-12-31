package dev.gustavorosa.cpsystem.portal.repository;

import dev.gustavorosa.cpsystem.portal.model.ClientAccess;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ClientAccessRepository extends JpaRepository<ClientAccess, Long> {

    List<ClientAccess> findByClientIdOrderByIdAsc(Long clientId);

    Optional<ClientAccess> findByIdAndClientId(Long id, Long clientId);

    boolean existsByEmail(String email);

    /** Locked so that simultaneous attempts are counted one by one. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM ClientAccess a WHERE a.email = :email")
    Optional<ClientAccess> lockByEmail(@Param("email") String email);

    /** Locked so that an invite cannot be used twice at the same time. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM ClientAccess a WHERE a.inviteTokenHash = :hash")
    Optional<ClientAccess> lockByInviteTokenHash(@Param("hash") String hash);
}
