package dev.gustavorosa.cpsystem.whatsapp.service;

import dev.gustavorosa.cpsystem.model.Payment;
import dev.gustavorosa.cpsystem.model.PaymentStatus;
import dev.gustavorosa.cpsystem.repository.PaymentRepository;
import dev.gustavorosa.cpsystem.service.ClientService;
import dev.gustavorosa.cpsystem.whatsapp.dto.WhatsappStatsResponse;
import dev.gustavorosa.cpsystem.whatsapp.dto.WhatsappStatsResponse.ContractStats;
import dev.gustavorosa.cpsystem.whatsapp.dto.WhatsappStatsResponse.Summary;
import dev.gustavorosa.cpsystem.whatsapp.model.MessageDirection;
import dev.gustavorosa.cpsystem.whatsapp.model.MessageStatus;
import dev.gustavorosa.cpsystem.whatsapp.model.WhatsappMessage;
import dev.gustavorosa.cpsystem.whatsapp.repository.WhatsappMessageRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * Collection statistics of WhatsApp contacts with debtors of a client.
 *
 * <p>Definitions (period [from, to] inclusive, days in America/Sao_Paulo):
 * <ul>
 *   <li>sent = OUT messages; delivered = OUT with status >= DELIVERED (READ counts as delivered);
 *       read = OUT with status READ; replies = IN messages.</li>
 *   <li>debtors contacted = distinct payment groups with at least one OUT in the period.</li>
 *   <li>debtors overdue = distinct groups having a non-canceled installment that was late on at least one day
 *       of [from, min(to, today)] (late days of an installment: effectiveDueDate+1 .. paymentDate, or open-ended if unpaid),
 *       united with the contacted groups (a debtor we contacted is by definition in collection).</li>
 *   <li>coverage = contacted / overdue * 100 (null if no overdue debtor).</li>
 *   <li>average response time = for each IN, time since the latest previous OUT of the same group (even before the
 *       period); IN without previous OUT are ignored; null if none.</li>
 *   <li>installments paid after contact = PAID/PAID_LATE installments of contacted groups, paymentDate in the period
 *       and on/after the day of the group's first OUT in the period.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
public class WhatsappStatsService {

    public static final ZoneId ZONE = ZoneId.of("America/Sao_Paulo");

    private final ClientService clientService;
    private final WhatsappMessageRepository messageRepository;
    private final PaymentRepository paymentRepository;

    public WhatsappStatsResponse getStats(Long clientId, LocalDate from, LocalDate to) {
        if (from.isAfter(to)) {
            throw new IllegalArgumentException("'from' must be on or before 'to'");
        }
        clientService.findClientById(clientId); // 404-style failure for unknown clients

        Instant fromInstant = from.atStartOfDay(ZONE).toInstant();
        Instant toInstant = to.plusDays(1).atStartOfDay(ZONE).toInstant();

        List<WhatsappMessage> messages = messageRepository.findByClientAndPeriod(clientId, fromInstant, toInstant);
        LocalDate today = LocalDate.now(ZONE);
        LocalDate refDate = to.isBefore(today) ? to : today;

        Map<Long, Instant> lastOutBefore = new HashMap<>();
        for (Object[] row : messageRepository.findLastOutBefore(clientId, fromInstant)) {
            lastOutBefore.put((Long) row[0], (Instant) row[1]);
        }
        List<Payment> payments = paymentRepository.findForCollectionStats(clientId, from, to);
        return aggregate(clientId, from, to, refDate, messages, lastOutBefore, payments);
    }

    /** Pure aggregation; messages must be ordered by sentAt ascending. */
    WhatsappStatsResponse aggregate(Long clientId, LocalDate from, LocalDate to, LocalDate refDate,
                                    List<WhatsappMessage> messages, Map<Long, Instant> lastOutBefore,
                                    List<Payment> payments) {
        Map<Long, GroupAcc> groups = new LinkedHashMap<>();
        long totalResponseSeconds = 0;
        long responseCount = 0;

        for (WhatsappMessage m : messages) {
            if (m.getPaymentGroup() == null) continue;
            GroupAcc g = groups.computeIfAbsent(m.getPaymentGroup().getId(),
                    id -> new GroupAcc(m.getPaymentGroup().getGroupName(), lastOutBefore.get(id)));
            if (m.getDirection() == MessageDirection.OUT) {
                g.sent++;
                if (m.getStatus() != null && m.getStatus().compareTo(MessageStatus.DELIVERED) >= 0) g.delivered++;
                if (m.getStatus() == MessageStatus.READ) g.read++;
                if (g.firstOut == null) g.firstOut = m.getSentAt();
                g.lastOut = m.getSentAt();
            } else {
                g.replies++;
                if (g.lastOut != null) {
                    long s = Math.max(0, ChronoUnit.SECONDS.between(g.lastOut, m.getSentAt()));
                    totalResponseSeconds += s;
                    responseCount++;
                }
            }
            // lastOut is only the in-period OUT tracker; a pre-period OUT is used as fallback for replies
            if (m.getDirection() == MessageDirection.IN && g.lastOut == null && g.previousOut != null) {
                long s = Math.max(0, ChronoUnit.SECONDS.between(g.previousOut, m.getSentAt()));
                totalResponseSeconds += s;
                responseCount++;
            }
        }

        Set<Long> contacted = new HashSet<>();
        groups.forEach((id, g) -> { if (g.sent > 0) contacted.add(id); });

        // Overdue debtors
        Set<Long> overdue = new HashSet<>(contacted);
        for (Payment p : payments) {
            if (p.getPaymentGroup() != null && wasLateInPeriod(p, from, refDate)) {
                overdue.add(p.getPaymentGroup().getId());
            }
        }

        // Conversion
        Map<Long, Integer> paidAfterContact = new HashMap<>();
        for (Payment p : payments) {
            if (p.getPaymentGroup() == null || p.getPaymentDate() == null) continue;
            if (p.getPaymentStatus() != PaymentStatus.PAID && p.getPaymentStatus() != PaymentStatus.PAID_LATE) continue;
            if (p.getPaymentDate().isBefore(from) || p.getPaymentDate().isAfter(to)) continue;
            GroupAcc g = groups.get(p.getPaymentGroup().getId());
            if (g == null || g.firstOut == null) continue;
            if (!p.getPaymentDate().isBefore(g.firstOut.atZone(ZONE).toLocalDate())) {
                paidAfterContact.merge(p.getPaymentGroup().getId(), 1, Integer::sum);
            }
        }

        Map<Long, String> payerNames = new HashMap<>();
        if (!groups.isEmpty()) {
            for (Object[] row : paymentRepository.findPayerNamesByGroupIds(groups.keySet())) {
                payerNames.putIfAbsent((Long) row[0], (String) row[1]);
            }
        }

        List<ContractStats> rows = new ArrayList<>();
        groups.forEach((id, g) -> {
            LocalDate first = g.firstOut == null ? null : g.firstOut.atZone(ZONE).toLocalDate();
            LocalDate last = g.lastOut == null ? null : g.lastOut.atZone(ZONE).toLocalDate();
            Long daysSince = last == null ? null : Math.max(0, ChronoUnit.DAYS.between(last, refDate));
            rows.add(new ContractStats(id, g.groupName, payerNames.get(id), g.sent, g.delivered, g.read, g.replies,
                    first, last, daysSince, paidAfterContact.getOrDefault(id, 0)));
        });
        rows.sort(Comparator.comparing(ContractStats::lastContact, Comparator.nullsLast(Comparator.reverseOrder()))
                .thenComparing(ContractStats::paymentGroupId));

        long sent = rows.stream().mapToLong(ContractStats::messagesSent).sum();
        long delivered = rows.stream().mapToLong(ContractStats::messagesDelivered).sum();
        long read = rows.stream().mapToLong(ContractStats::messagesRead).sum();
        long replies = rows.stream().mapToLong(ContractStats::repliesReceived).sum();
        int paid = rows.stream().mapToInt(ContractStats::installmentsPaidAfterContact).sum();
        Double coverage = overdue.isEmpty() ? null : contacted.size() * 100.0 / overdue.size();
        Long avg = responseCount == 0 ? null : Math.round((double) totalResponseSeconds / responseCount);

        return new WhatsappStatsResponse(clientId, from, to,
                new Summary(sent, delivered, read, replies, contacted.size(), overdue.size(), coverage, avg, paid),
                rows);
    }

    /** True if some day of [from, refDate] is a late day of the installment (effectiveDueDate+1 .. paymentDate, or open-ended). */
    static boolean wasLateInPeriod(Payment p, LocalDate from, LocalDate refDate) {
        if (p.getPaymentStatus() == PaymentStatus.CANCELED || p.getDueDate() == null) return false;
        LocalDate firstLate = p.getEffectiveDueDate().plusDays(1);
        if (firstLate.isAfter(refDate)) return false;
        // A renegotiated installment stopped being late on the day of the agreement
        LocalDate pay = p.getPaymentStatus() == PaymentStatus.RENEGOTIATED ? p.getClosedAt() : p.getPaymentDate();
        if (pay == null) {
            return p.getPaymentStatus() != PaymentStatus.PAID && p.getPaymentStatus() != PaymentStatus.PAID_LATE;
        }
        return p.isLateOn(pay) && !pay.isBefore(from);
    }

    private static final class GroupAcc {
        final String groupName;
        final Instant previousOut;
        long sent, delivered, read, replies;
        Instant firstOut, lastOut;

        GroupAcc(String groupName, Instant previousOut) {
            this.groupName = groupName;
            this.previousOut = previousOut;
        }
    }
}
