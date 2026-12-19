package dev.gustavorosa.cpsystem.whatsapp.dto;

import java.time.LocalDate;
import java.util.List;

/** WhatsApp collection-contact statistics of a client for a period (both dates inclusive, America/Sao_Paulo). */
public record WhatsappStatsResponse(
        Long clientId,
        LocalDate from,
        LocalDate to,
        Summary summary,
        List<ContractStats> contracts
) {

    public record Summary(
            long messagesSent,
            long messagesDelivered,
            long messagesRead,
            long repliesReceived,
            int debtorsContacted,
            int debtorsOverdue,
            /** contacted / overdue, 0..100; null when there are no overdue debtors. */
            Double coveragePercent,
            /** Average seconds between an outbound message and the debtor's reply; null if no reply had a previous outbound. */
            Long averageResponseSeconds,
            int installmentsPaidAfterContact
    ) {
        public boolean hasMessages() {
            return messagesSent > 0 || repliesReceived > 0;
        }
    }

    public record ContractStats(
            Long paymentGroupId,
            String groupName,
            String payerName,
            long messagesSent,
            long messagesDelivered,
            long messagesRead,
            long repliesReceived,
            /** Date (America/Sao_Paulo) of the first / last outbound message in the period; null if none. */
            LocalDate firstContact,
            LocalDate lastContact,
            /** Days from lastContact to min(period end, today); null if none. */
            Long daysSinceLastContact,
            int installmentsPaidAfterContact
    ) {
    }

    public static WhatsappStatsResponse empty(Long clientId, LocalDate from, LocalDate to) {
        return new WhatsappStatsResponse(clientId, from, to,
                new Summary(0, 0, 0, 0, 0, 0, null, null, 0), List.of());
    }
}
