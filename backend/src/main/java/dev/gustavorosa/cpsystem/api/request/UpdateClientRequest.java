package dev.gustavorosa.cpsystem.api.request;

import java.math.BigDecimal;
import java.time.LocalDate;

public record UpdateClientRequest(
    String clientName,
    String address,
    String phone,
    String document,
    String bank,
    BigDecimal lateFeeRate,
    BigDecimal monthlyInterestRate,
    LocalDate contractEndDate,
    /** Null fields are left as they are, so removing the date must be explicit. */
    Boolean clearContractEndDate
) {
}

