package dev.gustavorosa.cpsystem.api.response;

import java.time.LocalDate;

/** A client whose contract with the CP is about to end, or already ended. */
public record ContractExpirationResponse(
        Long clientId,
        String clientName,
        LocalDate contractEndDate,
        /** Since when it is shown. */
        LocalDate noticeDate,
        boolean expired
) {
}
