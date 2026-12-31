package dev.gustavorosa.cpsystem.whatsapp.repository;

import dev.gustavorosa.cpsystem.whatsapp.model.MessageDirection;
import dev.gustavorosa.cpsystem.whatsapp.model.MessageStatus;
import dev.gustavorosa.cpsystem.whatsapp.model.WhatsappMessage;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface WhatsappMessageRepository extends JpaRepository<WhatsappMessage, Long> {

    Optional<WhatsappMessage> findByExternalId(String externalId);

    List<WhatsappMessage> findByPaymentGroupIdAndSentAtBetweenOrderBySentAtAsc(Long paymentGroupId, Instant from, Instant to);

    List<WhatsappMessage> findByPaymentGroupIdInAndSentAtBetweenOrderBySentAtAsc(Collection<Long> paymentGroupIds, Instant from, Instant to);

    long countByPaymentGroupIdAndDirectionAndSentAtBetween(Long paymentGroupId, MessageDirection direction, Instant from, Instant to);

    long countByPaymentGroupIdAndDirectionAndStatusAndSentAtBetween(Long paymentGroupId, MessageDirection direction, MessageStatus status, Instant from, Instant to);

    /** Messages (with their payment group) of a client's contracts in [from, to), oldest first. Messages without group are ignored. */
    @Query("SELECT m FROM WhatsappMessage m JOIN FETCH m.paymentGroup g " +
           "WHERE g.client.id = :clientId AND m.sentAt >= :from AND m.sentAt < :to ORDER BY m.sentAt ASC, m.id ASC")
    List<WhatsappMessage> findByClientAndPeriod(@Param("clientId") Long clientId,
                                                @Param("from") Instant from, @Param("to") Instant to);

    /** Per group: [groupId, latest OUT sentAt before {@code before}] for the client's contracts. */
    @Query("SELECT m.paymentGroup.id, MAX(m.sentAt) FROM WhatsappMessage m " +
           "WHERE m.paymentGroup.client.id = :clientId AND m.direction = dev.gustavorosa.cpsystem.whatsapp.model.MessageDirection.OUT " +
           "AND m.sentAt < :before GROUP BY m.paymentGroup.id")
    List<Object[]> findLastOutBefore(@Param("clientId") Long clientId, @Param("before") Instant before);

    /**
     * Page of messages of a client's contracts in [from, to), newest first (sentAt DESC, id DESC).
     * {@code groupId} and {@code direction} are optional filters (null = any). Messages without group are ignored.
     * A groupId that does not belong to the client yields an empty page.
     */
    @Query(value = "SELECT m FROM WhatsappMessage m JOIN FETCH m.paymentGroup g " +
           "WHERE g.client.id = :clientId AND m.sentAt >= :from AND m.sentAt < :to " +
           "AND (:groupId IS NULL OR g.id = :groupId) AND (:direction IS NULL OR m.direction = :direction) " +
           "ORDER BY m.sentAt DESC, m.id DESC",
           countQuery = "SELECT COUNT(m) FROM WhatsappMessage m JOIN m.paymentGroup g " +
           "WHERE g.client.id = :clientId AND m.sentAt >= :from AND m.sentAt < :to " +
           "AND (:groupId IS NULL OR g.id = :groupId) AND (:direction IS NULL OR m.direction = :direction)")
    Page<WhatsappMessage> findPageByClient(@Param("clientId") Long clientId,
                                           @Param("from") Instant from, @Param("to") Instant to,
                                           @Param("groupId") Long groupId,
                                           @Param("direction") MessageDirection direction,
                                           Pageable pageable);

    /**
     * Contacts a client may see, newest first. A message is linked to a single contract, chosen by phone, so when the
     * same phone also owes another client there is no telling which debt it was about: those are left out.
     */
    @Query(value = "SELECT m FROM WhatsappMessage m JOIN FETCH m.paymentGroup g " +
           "WHERE g.client.id = :clientId AND m.sentAt >= :from AND m.sentAt < :to " +
           "AND (:groupId IS NULL OR g.id = :groupId) " +
           "AND NOT EXISTS (SELECT 1 FROM PaymentGroup other WHERE other.payerPhoneE164 = m.phone AND other.client.id <> :clientId) " +
           "ORDER BY m.sentAt DESC, m.id DESC",
           countQuery = "SELECT COUNT(m) FROM WhatsappMessage m JOIN m.paymentGroup g " +
           "WHERE g.client.id = :clientId AND m.sentAt >= :from AND m.sentAt < :to " +
           "AND (:groupId IS NULL OR g.id = :groupId) " +
           "AND NOT EXISTS (SELECT 1 FROM PaymentGroup other WHERE other.payerPhoneE164 = m.phone AND other.client.id <> :clientId)")
    Page<WhatsappMessage> findPortalPage(@Param("clientId") Long clientId,
                                         @Param("from") Instant from, @Param("to") Instant to,
                                         @Param("groupId") Long groupId, Pageable pageable);

    /** Rows of [contract id, number of contacts], with the same rule as {@link #findPortalPage}. */
    @Query("SELECT g.id, COUNT(m) FROM WhatsappMessage m JOIN m.paymentGroup g " +
           "WHERE g.client.id = :clientId AND g.id IN :groupIds " +
           "AND NOT EXISTS (SELECT 1 FROM PaymentGroup other WHERE other.payerPhoneE164 = m.phone AND other.client.id <> :clientId) " +
           "GROUP BY g.id")
    List<Object[]> countPortalContacts(@Param("clientId") Long clientId, @Param("groupIds") Collection<Long> groupIds);
}
