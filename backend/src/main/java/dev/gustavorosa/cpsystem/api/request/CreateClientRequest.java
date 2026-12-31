package dev.gustavorosa.cpsystem.api.request;

import dev.gustavorosa.cpsystem.model.Client;
import dev.gustavorosa.cpsystem.utils.NameUtils;

import java.math.BigDecimal;
import java.time.LocalDate;

public record CreateClientRequest(
    String clientName,
    String address,
    String phone,
    String document,
    String bank,
    BigDecimal lateFeeRate,
    BigDecimal monthlyInterestRate,
    LocalDate contractEndDate
) {

    public Client toModel() {
        return Client.builder()
                .name(NameUtils.toTitleCase(clientName))
                .address(address)
                .bank(bank)
                .document(document)
                .phone(phone)
                .lateFeeRate(lateFeeRate)
                .monthlyInterestRate(monthlyInterestRate)
                .contractEndDate(contractEndDate)
                .build();
    }
}
