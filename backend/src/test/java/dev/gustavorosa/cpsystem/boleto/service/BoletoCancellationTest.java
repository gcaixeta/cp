package dev.gustavorosa.cpsystem.boleto.service;

import dev.gustavorosa.cpsystem.boleto.exception.BoletoCancellationException;
import dev.gustavorosa.cpsystem.boleto.model.BankType;
import dev.gustavorosa.cpsystem.boleto.model.Boleto;
import dev.gustavorosa.cpsystem.boleto.model.BoletoStatus;
import dev.gustavorosa.cpsystem.boleto.repository.BoletoRepository;
import dev.gustavorosa.cpsystem.boleto.service.strategy.BankBoletoStrategy;
import dev.gustavorosa.cpsystem.boleto.service.strategy.BankStrategyFactory;
import dev.gustavorosa.cpsystem.repository.PaymentRepository;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

class BoletoCancellationTest {

    private final BoletoRepository repository = mock(BoletoRepository.class);
    private final BankBoletoStrategy strategy = mock(BankBoletoStrategy.class);

    private BoletoService service() {
        when(strategy.getSupportedBank()).thenReturn(BankType.INTER);
        return new BoletoService(repository, mock(PaymentRepository.class), new BankStrategyFactory(List.of(strategy)));
    }

    private static Boleto boleto(String bankId) {
        return Boleto.builder().bankType(BankType.INTER).bankBoletoId(bankId).status(BoletoStatus.GENERATED).build();
    }

    @Test
    void shouldStopAtFirstFailure_keepingThoseAlreadyCancelled() {
        Boleto first = boleto("a");
        Boleto second = boleto("b");
        when(repository.findByPayment_PaymentGroup_IdAndStatus(1L, BoletoStatus.GENERATED)).thenReturn(List.of(first, second));
        BoletoService service = service();
        doThrow(new BoletoCancellationException("banco")).when(strategy).cancelBoleto("b");

        assertThrows(BoletoCancellationException.class, () -> service.cancelBoletosOfPaymentGroup(1L));

        assertEquals(BoletoStatus.CANCELLED, first.getStatus());
        assertEquals(BoletoStatus.GENERATED, second.getStatus());
        verify(repository).save(first);
        verify(repository, never()).save(second);
    }
}
