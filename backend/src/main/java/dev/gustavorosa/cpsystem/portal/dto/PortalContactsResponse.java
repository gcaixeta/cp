package dev.gustavorosa.cpsystem.portal.dto;

import dev.gustavorosa.cpsystem.whatsapp.model.MessageDirection;
import dev.gustavorosa.cpsystem.whatsapp.model.MessageStatus;

import java.time.Instant;
import java.util.List;

/** Page of WhatsApp contacts, newest first. */
public record PortalContactsResponse(int page, int totalPages, long totalElements, List<Contact> items) {
    public record Contact(
            Long id,
            Long contractId,
            String payerName,
            /** OUT: sent by the CP. IN: answered by the payer. */
            MessageDirection direction,
            MessageStatus status,
            Instant sentAt,
            Instant deliveredAt,
            Instant readAt
    ) {
    }
}
