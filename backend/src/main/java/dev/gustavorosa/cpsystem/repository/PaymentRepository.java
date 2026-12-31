package dev.gustavorosa.cpsystem.repository;

import dev.gustavorosa.cpsystem.model.Payment;
import dev.gustavorosa.cpsystem.model.PaymentStatus;

import java.time.LocalDate;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface PaymentRepository extends JpaRepository<Payment, Long> {
    
    /** Unpaid payments whose contractual due date has passed; whether they are late depends on business days. */
    @Query("SELECT p FROM Payment p WHERE p.dueDate < :today " +
           "AND p.paymentStatus IN (dev.gustavorosa.cpsystem.model.PaymentStatus.PENDING, " +
           "dev.gustavorosa.cpsystem.model.PaymentStatus.OVERDUE)")
    List<Payment> findUnpaidDueBefore(@org.springframework.data.repository.query.Param("today") LocalDate today);

    /** Also fetches the agreement, because the job reads its rates outside of a session. */
    @Query("SELECT p FROM Payment p JOIN FETCH p.paymentGroup LEFT JOIN FETCH p.createdByRenegotiation " +
           "WHERE p.paymentStatus = dev.gustavorosa.cpsystem.model.PaymentStatus.OVERDUE")
    List<Payment> findAllOverdueWithGroup();

    List<Payment> findByPaymentStatus(PaymentStatus paymentStatus);

    List<Payment> findByPaymentGroupId(Long paymentGroupId);

    List<Payment> findByCreatedByRenegotiationId(Long renegotiationId);

    List<Payment> findByClosedByRenegotiationId(Long renegotiationId);

    /** The PAID filter means "received", so it also brings the payments received late. */
    @Query(value = "SELECT * FROM payments p WHERE (CAST(:clientId AS TEXT) IS NULL OR p.client_id = :clientId) " +
           "AND (CAST(:status AS TEXT) IS NULL OR p.payment_status = :status " +
           "OR (CAST(:status AS TEXT) = 'PAID' AND p.payment_status = 'PAID_LATE')) " +
           "AND (p.due_date BETWEEN :startDate AND :endDate)", nativeQuery = true)
    List<Payment> findFilteredPayments(
            @org.springframework.data.repository.query.Param("clientId") Long clientId,
            @org.springframework.data.repository.query.Param("status") String status,
            @org.springframework.data.repository.query.Param("startDate") LocalDate startDate,
            @org.springframework.data.repository.query.Param("endDate") LocalDate endDate);

    @Query("SELECT p FROM Payment p WHERE p.paymentGroup.id IN :groupIds " +
           "AND p.paymentStatus = dev.gustavorosa.cpsystem.model.PaymentStatus.OVERDUE")
    List<Payment> findOverduePaymentsByGroups(@org.springframework.data.repository.query.Param("groupIds") List<Long> groupIds);

    @Query(value = "SELECT * FROM payments p WHERE (CAST(:clientId AS TEXT) IS NULL OR p.client_id = :clientId) " +
           "AND p.payment_status = 'OVERDUE'", nativeQuery = true)
    List<Payment> findOverduePayments(@org.springframework.data.repository.query.Param("clientId") Long clientId);

    @Query("SELECT p FROM Payment p JOIN FETCH p.paymentGroup WHERE p.client.id = :clientId AND p.dueDate BETWEEN :startDate AND :endDate")
    List<Payment> findByClientIdAndDueDateBetween(
            @org.springframework.data.repository.query.Param("clientId") Long clientId,
            @org.springframework.data.repository.query.Param("startDate") LocalDate startDate,
            @org.springframework.data.repository.query.Param("endDate") LocalDate endDate);

    @Query("SELECT p FROM Payment p JOIN FETCH p.paymentGroup WHERE p.client.id = :clientId AND p.paymentDate BETWEEN :startDate AND :endDate")
    List<Payment> findByClientIdAndPaymentDateBetween(
            @org.springframework.data.repository.query.Param("clientId") Long clientId,
            @org.springframework.data.repository.query.Param("startDate") LocalDate startDate,
            @org.springframework.data.repository.query.Param("endDate") LocalDate endDate);

    /** Group ids having an OVERDUE payment for the given phones, oldest overdue due date first (deterministic). */
    @Query("SELECT p.paymentGroup.id FROM Payment p WHERE p.paymentGroup.payerPhoneE164 IN :phones " +
           "AND p.paymentStatus = dev.gustavorosa.cpsystem.model.PaymentStatus.OVERDUE " +
           "ORDER BY p.dueDate ASC, p.paymentGroup.id ASC")
    List<Long> findOverdueGroupIdsByPhones(@org.springframework.data.repository.query.Param("phones") java.util.Collection<String> phones);

    /**
     * Non-canceled payments relevant to collection stats of a period: possibly late during [from, to]
     * (due before {@code to} and not paid before {@code from}) or paid within the period.
     */
    @Query("SELECT p FROM Payment p JOIN FETCH p.paymentGroup WHERE p.client.id = :clientId " +
           "AND p.paymentStatus <> dev.gustavorosa.cpsystem.model.PaymentStatus.CANCELED " +
           "AND ((p.dueDate < :to AND (p.paymentDate IS NULL OR p.paymentDate >= :from)) " +
           "OR (p.paymentDate BETWEEN :from AND :to))")
    List<Payment> findForCollectionStats(
            @org.springframework.data.repository.query.Param("clientId") Long clientId,
            @org.springframework.data.repository.query.Param("from") LocalDate from,
            @org.springframework.data.repository.query.Param("to") LocalDate to);

    /** [groupId, payerName] pairs for the given groups. */
    @Query("SELECT DISTINCT p.paymentGroup.id, p.payerName FROM Payment p WHERE p.paymentGroup.id IN :groupIds")
    List<Object[]> findPayerNamesByGroupIds(@org.springframework.data.repository.query.Param("groupIds") java.util.Collection<Long> groupIds);
}
