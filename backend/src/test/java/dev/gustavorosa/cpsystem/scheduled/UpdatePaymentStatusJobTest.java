package dev.gustavorosa.cpsystem.scheduled;

import dev.gustavorosa.cpsystem.model.Payment;
import dev.gustavorosa.cpsystem.model.PaymentGroup;
import dev.gustavorosa.cpsystem.model.PaymentStatus;
import dev.gustavorosa.cpsystem.repository.PaymentRepository;
import dev.gustavorosa.cpsystem.utils.BusinessCalendar;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UpdatePaymentStatusJobTest {

    @Mock
    private PaymentRepository paymentRepository;

    @InjectMocks
    private UpdatePaymentStatusJob updatePaymentStatusJob;

    @Test
    void updatePaymentOverdueValues_shouldCalculateCorrectFees() {
        // Given
        LocalDate dueDate = lastBusinessDayUpTo(LocalDate.now().minusDays(10));
        long daysLate = ChronoUnit.DAYS.between(dueDate, LocalDate.now());
        PaymentGroup group = PaymentGroup.builder()
                .lateFeeRate(BigDecimal.valueOf(0.02)) // 2% multa
                .monthlyInterestRate(BigDecimal.valueOf(0.03)) // 3% ao mês
                .build();

        Payment payment = Payment.builder()
                .originalValue(BigDecimal.valueOf(100.00))
                .dueDate(dueDate)
                .paymentGroup(group)
                .build();

        when(paymentRepository.findAllOverdueWithGroup()).thenReturn(List.of(payment));

        // When
        updatePaymentStatusJob.updatePaymentOverdueValues();

        // Then
        // Multa: 100 * 0.02 = 2.00
        // Juros: (100 * (0.03 / 30)) = 0.10 por dia de atraso
        BigDecimal expected = new BigDecimal("102.00").add(new BigDecimal("0.10").multiply(BigDecimal.valueOf(daysLate)));

        ArgumentCaptor<List<Payment>> captor = ArgumentCaptor.forClass(List.class);
        verify(paymentRepository).saveAll(captor.capture());
        
        Payment updatedPayment = captor.getValue().get(0);
        assertEquals(0, expected.compareTo(updatedPayment.getOverdueValue()));
        assertEquals(LocalDate.now(), updatedPayment.getOverdueValueDate());
    }

    @Test
    void updatePaymentOverdueValues_shouldCalculateCorrectFees_forClientReportedCase() {
        // Caso reportado pela cliente: original R$ 990,00, multa 2%, juros 10% a.m.
        LocalDate dueDate = lastBusinessDayUpTo(LocalDate.now().minusDays(1));
        long daysLate = ChronoUnit.DAYS.between(dueDate, LocalDate.now());
        PaymentGroup group = PaymentGroup.builder()
                .lateFeeRate(BigDecimal.valueOf(0.02)) // 2% multa
                .monthlyInterestRate(BigDecimal.valueOf(0.10)) // 10% ao mês
                .build();

        Payment payment = Payment.builder()
                .originalValue(new BigDecimal("990.00"))
                .dueDate(dueDate)
                .paymentGroup(group)
                .build();

        when(paymentRepository.findAllOverdueWithGroup()).thenReturn(List.of(payment));

        updatePaymentStatusJob.updatePaymentOverdueValues();

        // Multa: 990,00 * 0,02 = 19,80
        // Juros: 990,00 * (0,10 / 30) = 3,30 por dia de atraso (exato: 99/30)
        // Total com 1 dia: 990,00 + 19,80 + 3,30 = 1013,10
        BigDecimal expected = new BigDecimal("1009.80").add(new BigDecimal("3.30").multiply(BigDecimal.valueOf(daysLate)));
        ArgumentCaptor<List<Payment>> captor = ArgumentCaptor.forClass(List.class);
        verify(paymentRepository).saveAll(captor.capture());

        Payment updatedPayment = captor.getValue().get(0);
        assertEquals(0, expected.compareTo(updatedPayment.getOverdueValue()));
    }

    @Test
    void updatePaymentOverdueValues_shouldDoNothing_ifDaysOverdueIsZeroOrLess() {
        Payment payment = Payment.builder()
                .dueDate(LocalDate.now())
                .paymentGroup(new PaymentGroup())
                .build();

        when(paymentRepository.findAllOverdueWithGroup()).thenReturn(List.of(payment));

        updatePaymentStatusJob.updatePaymentOverdueValues();

        verify(paymentRepository, never()).saveAll(anyList());
        assertNull(payment.getOverdueValue());
    }

    @Test
    void updatePaymentStatus_shouldMarkOverdue_onlyPendingPaymentsAlreadyLate() {
        Payment late = unpaid(PaymentStatus.PENDING, LocalDate.now().minusDays(15));
        Payment alreadyOverdue = unpaid(PaymentStatus.OVERDUE, LocalDate.now().minusDays(15));
        when(paymentRepository.findUnpaidDueBefore(LocalDate.now())).thenReturn(List.of(late, alreadyOverdue));

        assertEquals(1, updatePaymentStatusJob.updatePaymentStatus());

        assertEquals(PaymentStatus.OVERDUE, late.getPaymentStatus());
        verify(paymentRepository).saveAll(List.of(late));
    }

    @Test
    void updatePaymentStatus_shouldBringBackToPending_whenStillPayableToday() {
        // Vence hoje: representa a parcela de sábado, marcada como vencida antes da regra de dias úteis
        Payment payment = unpaid(PaymentStatus.OVERDUE, LocalDate.now());
        payment.setOverdueValue(new BigDecimal("102.00"));
        payment.setOverdueValueDate(LocalDate.now());
        when(paymentRepository.findUnpaidDueBefore(LocalDate.now())).thenReturn(List.of(payment));

        assertEquals(0, updatePaymentStatusJob.updatePaymentStatus());

        assertEquals(PaymentStatus.PENDING, payment.getPaymentStatus());
        assertNull(payment.getOverdueValue());
        assertNull(payment.getOverdueValueDate());
        verify(paymentRepository).saveAll(List.of(payment));
    }

    private static Payment unpaid(PaymentStatus status, LocalDate dueDate) {
        return Payment.builder().paymentStatus(status).dueDate(dueDate).build();
    }

    private static LocalDate lastBusinessDayUpTo(LocalDate date) {
        LocalDate day = date;
        while (!BusinessCalendar.isBusinessDay(day)) {
            day = day.minusDays(1);
        }
        return day;
    }
}
