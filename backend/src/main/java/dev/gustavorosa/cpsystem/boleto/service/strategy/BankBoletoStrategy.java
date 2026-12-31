package dev.gustavorosa.cpsystem.boleto.service.strategy;

import dev.gustavorosa.cpsystem.boleto.dto.BankApiResponse;
import dev.gustavorosa.cpsystem.boleto.dto.BoletoRequest;
import dev.gustavorosa.cpsystem.boleto.model.BankType;

public interface BankBoletoStrategy {
    BankApiResponse generateBoleto(BoletoRequest request);

    /**
     * Makes sure the boleto can no longer be paid. Does nothing if it is already closed at the bank.
     *
     * @throws dev.gustavorosa.cpsystem.boleto.exception.BoletoCancellationException if it may still be payable
     */
    void cancelBoleto(String bankBoletoId);

    BankType getSupportedBank();
}
