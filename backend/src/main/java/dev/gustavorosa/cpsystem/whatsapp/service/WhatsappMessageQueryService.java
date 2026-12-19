package dev.gustavorosa.cpsystem.whatsapp.service;

import dev.gustavorosa.cpsystem.model.Payment;
import dev.gustavorosa.cpsystem.model.PaymentGroup;
import dev.gustavorosa.cpsystem.repository.PaymentRepository;
import dev.gustavorosa.cpsystem.service.ClientService;
import dev.gustavorosa.cpsystem.whatsapp.dto.WhatsappMessagesResponse;
import dev.gustavorosa.cpsystem.whatsapp.dto.WhatsappMessagesResponse.Item;
import dev.gustavorosa.cpsystem.whatsapp.model.MessageDirection;
import dev.gustavorosa.cpsystem.whatsapp.model.WhatsappMessage;
import dev.gustavorosa.cpsystem.whatsapp.repository.WhatsappMessageRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

/** Listing of WhatsApp message metadata of a client's contracts. Messages without a payment group are never returned. */
@Service
@RequiredArgsConstructor
public class WhatsappMessageQueryService {

    public static final int DEFAULT_SIZE = 50;
    public static final int MAX_SIZE = 500;

    private final ClientService clientService;
    private final WhatsappMessageRepository messageRepository;
    private final PaymentRepository paymentRepository;

    /**
     * Paged listing, newest first. A paymentGroupId that does not belong to the client simply yields an empty page.
     * size is capped at {@link #MAX_SIZE}; size &lt; 1 or page &lt; 0 or from &gt; to are rejected.
     */
    public WhatsappMessagesResponse list(Long clientId, LocalDate from, LocalDate to, Long paymentGroupId,
                                         MessageDirection direction, int page, int size) {
        if (from.isAfter(to)) {
            throw new IllegalArgumentException("'from' must be on or before 'to'");
        }
        if (page < 0) {
            throw new IllegalArgumentException("'page' must be >= 0");
        }
        if (size < 1) {
            throw new IllegalArgumentException("'size' must be >= 1");
        }
        int effectiveSize = Math.min(size, MAX_SIZE);
        clientService.findClientById(clientId);

        Instant fromInstant = from.atStartOfDay(WhatsappStatsService.ZONE).toInstant();
        Instant toInstant = to.plusDays(1).atStartOfDay(WhatsappStatsService.ZONE).toInstant();

        Page<WhatsappMessage> result = messageRepository.findPageByClient(
                clientId, fromInstant, toInstant, paymentGroupId, direction, PageRequest.of(page, effectiveSize));
        List<Item> items = toItems(result.getContent());
        return new WhatsappMessagesResponse(clientId, from, to, page, effectiveSize,
                result.getTotalElements(), result.getTotalPages(), items);
    }

    /** Every message of the period, oldest first (used by the monthly report). */
    public List<Item> listAllChronological(Long clientId, LocalDate from, LocalDate to) {
        clientService.findClientById(clientId);
        Instant fromInstant = from.atStartOfDay(WhatsappStatsService.ZONE).toInstant();
        Instant toInstant = to.plusDays(1).atStartOfDay(WhatsappStatsService.ZONE).toInstant();
        return toItems(messageRepository.findByClientAndPeriod(clientId, fromInstant, toInstant));
    }

    private List<Item> toItems(List<WhatsappMessage> messages) {
        Set<Long> groupIds = new HashSet<>();
        for (WhatsappMessage m : messages) {
            if (m.getPaymentGroup() != null) groupIds.add(m.getPaymentGroup().getId());
        }
        Map<Long, String> payerNames = new HashMap<>();
        if (!groupIds.isEmpty()) {
            for (Object[] row : paymentRepository.findPayerNamesByGroupIds(groupIds)) {
                payerNames.putIfAbsent((Long) row[0], (String) row[1]);
            }
        }
        List<Item> items = new ArrayList<>(messages.size());
        for (WhatsappMessage m : messages) {
            PaymentGroup g = m.getPaymentGroup();
            if (g == null) continue;
            items.add(new Item(m.getId(), g.getId(), g.getGroupName(), payerNames.get(g.getId()), m.getPhone(),
                    m.getDirection(), m.getStatus(), m.getSentAt(), m.getDeliveredAt(), m.getReadAt()));
        }
        return items;
    }
}
