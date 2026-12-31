package dev.gustavorosa.cpsystem.api.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

public record CreatePaymentGroupRequest(
    @NotNull(message = "client id must not be null.") Long clientId,
    @NotBlank(message = "payer name must not be blank.")
    @Size(max = 100, message = "payer name must have at most 100 characters.") String payerName,
    @NotBlank(message = "payer document must not be blank.")
    @Size(max = 14, message = "payer document must have at most 14 characters.") String payerDocument,
    @Size(max = 20, message = "payer phone must have at most 20 characters.") String payerPhone,
    @NotNull(message = "monthly value must not be null.")
    @Positive(message = "monthly value must be positive.") BigDecimal monthlyValue,
    @NotNull(message = "total installments must not be null.")
    @Positive(message = "total installments must be positive.") Integer totalInstallments,
    BigDecimal lateFeeRate,
    BigDecimal monthlyInterestRate,
    @NotNull(message = "first installment due date must not be null") LocalDate firstInstallmentDueDate,
    @Size(max = 400, message = "observation must have at most 400 characters.") String observation,
    Boolean generateBoletos
) {

}
