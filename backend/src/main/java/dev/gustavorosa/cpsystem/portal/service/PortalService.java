package dev.gustavorosa.cpsystem.portal.service;

import dev.gustavorosa.cpsystem.model.Payment;
import dev.gustavorosa.cpsystem.model.PaymentGroup;
import dev.gustavorosa.cpsystem.portal.dto.*;
import dev.gustavorosa.cpsystem.portal.dto.PortalSummaryResponse.Total;
import dev.gustavorosa.cpsystem.repository.PaymentGroupRepository;
import dev.gustavorosa.cpsystem.repository.PaymentRepository;
import dev.gustavorosa.cpsystem.service.ClientService;
import dev.gustavorosa.cpsystem.whatsapp.model.WhatsappMessage;
import dev.gustavorosa.cpsystem.whatsapp.repository.WhatsappMessageRepository;
import dev.gustavorosa.cpsystem.whatsapp.service.WhatsappStatsService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.*;
import java.util.stream.Collectors;

/** Read-only queries of the client area. Every one of them is restricted to the given client. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class PortalService {

    /** Which installments belong to a month: the ones due in it or the ones paid in it. */
    public enum Basis { DUE, PAID }

    static final int CONTACTS_PAGE_SIZE = 50;

    private final ClientService clientService;
    private final PaymentRepository paymentRepository;
    private final PaymentGroupRepository paymentGroupRepository;
    private final WhatsappMessageRepository messageRepository;

    public PortalSummaryResponse summary(Long clientId, YearMonth month) {
        LocalDate today = LocalDate.now();
        List<Payment> open = dueIn(clientId, month).stream().filter(Payment::isOpen).toList();
        List<Payment> late = open.stream().filter(p -> p.isLateOn(today)).toList();
        List<Payment> next = dueIn(clientId, month.plusMonths(1)).stream()
                .filter(p -> p.isOpen() && !p.isLateOn(today)).toList();
        return new PortalSummaryResponse(clientService.findClientById(clientId).getName(),
                month.getMonthValue(), month.getYear(),
                total(paidIn(clientId, month), today), total(open, today), total(late, today), total(next, today));
    }

    /** Late first, then open, then paid, then renegotiated or cancelled; oldest due date first in each. */
    public List<PortalPaymentResponse> payments(Long clientId, YearMonth month, Basis basis) {
        LocalDate today = LocalDate.now();
        List<Payment> payments = basis == Basis.PAID ? paidIn(clientId, month) : dueIn(clientId, month);
        return toResponses(clientId, payments, today).stream()
                .sorted(Comparator.comparingInt(PortalService::order)
                        .thenComparing(PortalPaymentResponse::dueDate)
                        .thenComparing(PortalPaymentResponse::id))
                .toList();
    }

    /** A contract of another client gets the same answer as one that does not exist. */
    public PortalContractResponse contract(Long clientId, Long contractId) {
        PaymentGroup group = paymentGroupRepository.findById(contractId)
                .filter(g -> g.getClient().getId().equals(clientId))
                .orElseThrow(() -> new ClientAccessException(HttpStatus.NOT_FOUND, "Contrato não encontrado."));
        LocalDate today = LocalDate.now();
        List<PortalPaymentResponse> payments = toResponses(clientId, paymentRepository.findByPaymentGroupId(contractId), today).stream()
                .sorted(Comparator.comparing(PortalPaymentResponse::dueDate).thenComparing(PortalPaymentResponse::id))
                .toList();
        String payerName = payments.isEmpty() ? null : payments.get(0).payerName();
        return new PortalContractResponse(group.getId(), group.getGroupName(), payerName, payments);
    }

    /** Contacts of a month, or of the whole history when {@code month} is null. */
    public PortalContactsResponse contacts(Long clientId, YearMonth month, Long contractId, int page) {
        if (page < 0) {
            throw new ClientAccessException(HttpStatus.BAD_REQUEST, "Página inválida.");
        }
        Instant from = month == null ? Instant.EPOCH
                : month.atDay(1).atStartOfDay(WhatsappStatsService.ZONE).toInstant();
        Instant to = month == null ? Instant.now().plusSeconds(86_400)
                : month.plusMonths(1).atDay(1).atStartOfDay(WhatsappStatsService.ZONE).toInstant();
        Page<WhatsappMessage> result = messageRepository.findPortalPage(
                clientId, from, to, contractId, PageRequest.of(page, CONTACTS_PAGE_SIZE));

        Set<Long> groupIds = result.getContent().stream().map(m -> m.getPaymentGroup().getId()).collect(Collectors.toSet());
        Map<Long, String> payerNames = new HashMap<>();
        if (!groupIds.isEmpty()) {
            for (Object[] row : paymentRepository.findPayerNamesByGroupIds(groupIds)) {
                payerNames.putIfAbsent((Long) row[0], (String) row[1]);
            }
        }
        List<PortalContactsResponse.Contact> items = result.getContent().stream()
                .map(m -> new PortalContactsResponse.Contact(m.getId(), m.getPaymentGroup().getId(),
                        payerNames.get(m.getPaymentGroup().getId()), m.getDirection(), m.getStatus(),
                        m.getSentAt(), m.getDeliveredAt(), m.getReadAt()))
                .toList();
        return new PortalContactsResponse(page, result.getTotalPages(), result.getTotalElements(), items);
    }

    private List<PortalPaymentResponse> toResponses(Long clientId, List<Payment> payments, LocalDate today) {
        Set<Long> groupIds = payments.stream().map(p -> p.getPaymentGroup().getId()).collect(Collectors.toSet());
        Map<Long, Long> contacts = groupIds.isEmpty() ? Map.of()
                : messageRepository.countPortalContacts(clientId, groupIds).stream()
                        .collect(Collectors.toMap(row -> (Long) row[0], row -> (Long) row[1]));
        return payments.stream()
                .map(p -> PortalPaymentResponse.from(p, today, contacts.getOrDefault(p.getPaymentGroup().getId(), 0L)))
                .toList();
    }

    private List<Payment> dueIn(Long clientId, YearMonth month) {
        return paymentRepository.findByClientIdAndDueDateBetween(clientId, month.atDay(1), month.atEndOfMonth());
    }

    private List<Payment> paidIn(Long clientId, YearMonth month) {
        return paymentRepository.findByClientIdAndPaymentDateBetween(clientId, month.atDay(1), month.atEndOfMonth())
                .stream().filter(p -> !p.isOpen() && !p.isClosed()).toList();
    }

    private static Total total(List<Payment> payments, LocalDate today) {
        BigDecimal value = payments.stream()
                .map(p -> PortalPaymentResponse.currentValue(p, today))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return new Total(payments.size(), value);
    }

    private static int order(PortalPaymentResponse p) {
        return switch (p.status()) {
            case OVERDUE -> 0;
            case PENDING -> 1;
            case PAID, PAID_LATE -> 2;
            case RENEGOTIATED, CANCELED -> 3;
        };
    }
}
