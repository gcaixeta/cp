package dev.gustavorosa.cpsystem.model;

public enum PaymentStatus {
    PAID,
    PAID_LATE,
    OVERDUE,
    PENDING,
    CANCELED,
    /** Replaced by the installments of an agreement, which point to it. */
    RENEGOTIATED
}
