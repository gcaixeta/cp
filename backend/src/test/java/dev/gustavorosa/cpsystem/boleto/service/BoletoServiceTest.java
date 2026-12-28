package dev.gustavorosa.cpsystem.boleto.service;

import dev.gustavorosa.cpsystem.boleto.dto.BankApiResponse;
import dev.gustavorosa.cpsystem.boleto.dto.BoletoRequest;
import dev.gustavorosa.cpsystem.boleto.dto.BoletoResponse;
import dev.gustavorosa.cpsystem.boleto.model.BankType;
import dev.gustavorosa.cpsystem.boleto.repository.BoletoRepository;
import dev.gustavorosa.cpsystem.boleto.service.strategy.BankBoletoStrategy;
import dev.gustavorosa.cpsystem.boleto.service.strategy.BankStrategyFactory;
import dev.gustavorosa.cpsystem.model.Client;
import dev.gustavorosa.cpsystem.model.Payment;
import dev.gustavorosa.cpsystem.model.PaymentGroup;
import dev.gustavorosa.cpsystem.repository.PaymentRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class BoletoServiceTest {

    @Mock
    private BoletoRepository boletoRepository;
    @Mock
    private PaymentRepository paymentRepository;
    @Mock
    private BankBoletoStrategy interStrategy;

    private BoletoService service;

    @BeforeEach
    void setUp() {
        when(interStrategy.getSupportedBank()).thenReturn(BankType.INTER);
        service = new BoletoService(boletoRepository, paymentRepository, new BankStrategyFactory(List.of(interStrategy)));

        Client client = Client.builder().lateFeeRate(new BigDecimal("0.10")).monthlyInterestRate(new BigDecimal("0.10")).build();
        PaymentGroup group = PaymentGroup.builder().client(client)
                .lateFeeRate(new BigDecimal("0.02")).monthlyInterestRate(new BigDecimal("0.01")).build();
        Payment payment = Payment.builder().id(1L).client(client).paymentGroup(group).payerName("Payer")
                .payerDocument("12345678901").originalValue(BigDecimal.TEN).dueDate(LocalDate.now()).build();
        when(paymentRepository.findById(1L)).thenReturn(Optional.of(payment));
        when(boletoRepository.save(any())).thenAnswer(i -> i.getArgument(0));
    }

    @Test
    void unsupportedBank_shouldBeRecordedAsError_insteadOfThrowing() {
        BoletoResponse response = service.generateBoletoForPayment(1L, BankType.ITAU);

        assertEquals("ERROR", response.status());
        assertTrue(response.errorMessage().contains("ITAU"));
    }

    @Test
    void boleto_shouldUseContractRates_notClientRates() {
        when(interStrategy.generateBoleto(any())).thenReturn(BankApiResponse.builder().success(true).build());

        service.generateBoletoForPayment(1L, BankType.INTER);

        ArgumentCaptor<BoletoRequest> request = ArgumentCaptor.forClass(BoletoRequest.class);
        verify(interStrategy).generateBoleto(request.capture());
        assertEquals(new BigDecimal("0.02"), request.getValue().getLateFeeRate());
        assertEquals(new BigDecimal("0.01"), request.getValue().getMonthlyInterestRate());
    }
}
