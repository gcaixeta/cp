package dev.gustavorosa.cpsystem.portal;

import dev.gustavorosa.cpsystem.model.*;
import dev.gustavorosa.cpsystem.portal.dto.*;
import dev.gustavorosa.cpsystem.portal.service.*;
import dev.gustavorosa.cpsystem.portal.service.PortalService.Basis;
import dev.gustavorosa.cpsystem.repository.*;
import dev.gustavorosa.cpsystem.service.ClientService;
import dev.gustavorosa.cpsystem.whatsapp.repository.WhatsappMessageRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.lang.reflect.RecordComponent;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class PortalServiceTest {

    private final ClientService clientService = mock(ClientService.class);
    private final PaymentRepository payments = mock(PaymentRepository.class);
    private final PaymentGroupRepository groups = mock(PaymentGroupRepository.class);
    private final WhatsappMessageRepository messages = mock(WhatsappMessageRepository.class);
    private final PortalService service =
            new PortalService(clientService, payments, groups, messages);

    private final Client client = Client.builder().id(42L).name("Autoescola").build();
    private final PaymentGroup group = PaymentGroup.builder().id(5L).client(client).groupName("Aulas").build();
    /** Months far from today, so the result does not depend on the day the test runs. */
    private final YearMonth past = YearMonth.now().minusMonths(3);
    private final YearMonth future = YearMonth.now().plusMonths(3);

    @BeforeEach
    void setUp() {
        when(clientService.findClientById(42L)).thenReturn(client);
    }

    private Payment payment(long id, LocalDate due, PaymentStatus status, String value) {
        return Payment.builder().id(id).client(client).paymentGroup(group).payerName("Pedro")
                .installmentNumber(1).totalInstallments(3).dueDate(due).paymentStatus(status)
                .originalValue(new BigDecimal(value)).observation("nota interna").closedReason("motivo interno").build();
    }

    private void due(YearMonth month, Payment... list) {
        when(payments.findByClientIdAndDueDateBetween(42L, month.atDay(1), month.atEndOfMonth())).thenReturn(List.of(list));
    }

    private void paid(YearMonth month, Payment... list) {
        when(payments.findByClientIdAndPaymentDateBetween(42L, month.atDay(1), month.atEndOfMonth())).thenReturn(List.of(list));
    }

    @Test
    void summary_separatesReceivedReceivableLateAndNextMonth() {
        Payment paidLate = payment(1, past.minusMonths(1).atDay(5), PaymentStatus.PAID_LATE, "100");
        paidLate.setOverdueValue(new BigDecimal("103"));
        paid(past, paidLate, payment(2, past.atDay(5), PaymentStatus.PAID, "50"));
        // still PENDING because the nightly job has not run
        due(past, payment(3, past.atDay(5), PaymentStatus.PENDING, "200"),
                payment(4, past.atDay(6), PaymentStatus.RENEGOTIATED, "999"),
                payment(5, past.atDay(6), PaymentStatus.CANCELED, "999"));
        due(past.plusMonths(1), payment(6, past.plusMonths(1).atDay(5), PaymentStatus.OVERDUE, "999"));

        PortalSummaryResponse s = service.summary(42L, past);

        assertEquals(0, new BigDecimal("153").compareTo(s.received().value()));
        assertEquals(1, s.receivable().count());
        assertEquals(s.receivable(), s.overdue());
        assertEquals(0, s.nextMonth().count());
    }

    @Test
    void summary_futureMonth_countsOpenInstallmentsAsNotLate() {
        due(future, payment(1, future.atDay(5), PaymentStatus.PENDING, "200"));
        due(future.plusMonths(1), payment(2, future.plusMonths(1).atDay(5), PaymentStatus.PENDING, "80"));

        PortalSummaryResponse s = service.summary(42L, future);

        assertEquals(0, new BigDecimal("200").compareTo(s.receivable().value()));
        assertEquals(0, s.overdue().count());
        assertEquals(0, new BigDecimal("80").compareTo(s.nextMonth().value()));
    }

    @Test
    void payments_putsOpenOnesFirst() {
        due(future, payment(1, future.atDay(1), PaymentStatus.PAID, "1"), payment(2, future.atDay(2), PaymentStatus.CANCELED, "1"),
                payment(3, future.atDay(20), PaymentStatus.PENDING, "1"));

        assertEquals(List.of(3L, 1L, 2L),
                service.payments(42L, future, Basis.DUE).stream().map(PortalPaymentResponse::id).toList());
    }

    @Test
    void payments_tellHowManyContactsTheContractHad() {
        due(future, payment(1, future.atDay(1), PaymentStatus.PENDING, "1"));
        assertEquals(0, service.payments(42L, future, Basis.DUE).get(0).contactCount());

        when(messages.countPortalContacts(42L, Set.of(5L))).thenReturn(List.<Object[]>of(new Object[]{5L, 3L}));
        assertEquals(3, service.payments(42L, future, Basis.DUE).get(0).contactCount());
    }

    @Test
    void payments_tellTheTerminationFeeFromAnInstallment() {
        Payment fee = payment(1, future.atDay(1), PaymentStatus.PENDING, "90");
        fee.setCreatedByTermination(new ContractTermination());
        due(future, fee, payment(2, future.atDay(2), PaymentStatus.PENDING, "1"));

        assertEquals(List.of(true, false),
                service.payments(42L, future, Basis.DUE).stream().map(PortalPaymentResponse::terminationFee).toList());
    }

    @Test
    void contractOfAnotherClient_isNotFound_andNothingIsRead() {
        when(groups.findById(5L)).thenReturn(Optional.of(group));

        assertThrows(ClientAccessException.class, () -> service.contract(99L, 5L));
        verify(payments, never()).findByPaymentGroupId(any());

        when(payments.findByPaymentGroupId(eq(5L))).thenReturn(List.of(payment(1, future.atDay(1), PaymentStatus.PENDING, "1")));
        assertEquals("Pedro", service.contract(42L, 5L).payerName());
    }

    @Test
    void internalNotesNeverReachTheClient() {
        String text = PortalPaymentResponse.from(payment(1, past.atDay(1), PaymentStatus.CANCELED, "1"), LocalDate.now(), 0).toString();
        assertFalse(text.contains("interno") || text.contains("interna"));
        Set<String> fields = new HashSet<>();
        for (RecordComponent c : PortalPaymentResponse.class.getRecordComponents()) fields.add(c.getName());
        assertTrue(Collections.disjoint(fields, Set.of("observation", "closedReason", "payerPhone", "payerDocument")));
    }
}
