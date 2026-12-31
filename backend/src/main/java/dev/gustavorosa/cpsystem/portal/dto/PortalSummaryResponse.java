package dev.gustavorosa.cpsystem.portal.dto;

import java.math.BigDecimal;

/** Totals of a month. There is no all-time overdue total: the client asked the CP to see only the month's. */
public record PortalSummaryResponse(
        String clientName,
        int month,
        int year,
        /** Paid during the month, whatever the due date. */
        Total received,
        /** Due in the month and not paid, late ones included, with late fee and interest. */
        Total receivable,
        /** The part of {@code receivable} that is already late. */
        Total overdue,
        /** Open installments due in the following month. */
        Total nextMonth
) {
    public record Total(int count, BigDecimal value) {
    }
}
