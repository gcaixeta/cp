package dev.gustavorosa.cpsystem.whatsapp.dto;

import dev.gustavorosa.cpsystem.whatsapp.model.MessageDirection;
import dev.gustavorosa.cpsystem.whatsapp.model.MessageStatus;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/** Page of WhatsApp message metadata of a client's contracts (period dates inclusive, America/Sao_Paulo). */
public record WhatsappMessagesResponse(
        Long clientId,
        LocalDate from,
        LocalDate to,
        int page,
        int size,
        long totalElements,
        int totalPages,
        List<Item> items
) {

    public record Item(
            Long id,
            Long paymentGroupId,
            String groupName,
            String payerName,
            String phone,
            MessageDirection direction,
            MessageStatus status,
            Instant sentAt,
            Instant deliveredAt,
            Instant readAt
    ) {
    }
}
