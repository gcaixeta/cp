package dev.gustavorosa.cpsystem.whatsapp.model;

/** Ordered by delivery progress; ordinal comparison is used for monotonic advancement. */
public enum MessageStatus {
    SENT,
    DELIVERED,
    READ
}
