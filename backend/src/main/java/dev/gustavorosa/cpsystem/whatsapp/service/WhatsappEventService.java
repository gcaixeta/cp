package dev.gustavorosa.cpsystem.whatsapp.service;

import com.fasterxml.jackson.databind.JsonNode;
import dev.gustavorosa.cpsystem.repository.PaymentGroupRepository;
import dev.gustavorosa.cpsystem.repository.PaymentRepository;
import dev.gustavorosa.cpsystem.whatsapp.model.MessageDirection;
import dev.gustavorosa.cpsystem.whatsapp.model.MessageOrigin;
import dev.gustavorosa.cpsystem.whatsapp.model.MessageStatus;
import dev.gustavorosa.cpsystem.whatsapp.model.WhatsappMessage;
import dev.gustavorosa.cpsystem.whatsapp.repository.WhatsappMessageRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * Processes Evolution API v2 webhook payloads (messages.upsert / messages.update).
 * Only metadata is stored; message text is never read or persisted.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class WhatsappEventService {

    private final WhatsappMessageRepository messageRepository;
    private final PaymentRepository paymentRepository;
    private final PaymentGroupRepository paymentGroupRepository;

    @Transactional
    public void handle(JsonNode root) {
        if (root == null || !root.isObject()) {
            log.debug("WhatsApp webhook ignored: payload is not an object");
            return;
        }
        String event = text(root.get("event"));
        String normalized = event == null ? "" : event.toLowerCase().replace('_', '.');
        switch (normalized) {
            case "messages.upsert" -> items(root.get("data")).forEach(this::handleUpsert);
            case "messages.update" -> items(root.get("data")).forEach(this::handleUpdate);
            default -> log.debug("WhatsApp webhook ignored: event '{}'", event);
        }
    }

    private void handleUpsert(JsonNode item) {
        JsonNode key = item.path("key");
        String externalId = text(key.get("id"));
        if (externalId == null) {
            log.debug("WhatsApp upsert ignored: unknown shape {}", item);
            return;
        }
        String jid = resolveJid(key, item);
        if (jid == null || isGroupOrBroadcast(jid)) {
            log.debug("WhatsApp upsert ignored: group/broadcast/unresolvable jid '{}'", jid);
            return;
        }
        Optional<String> phone = PhoneNormalizer.normalize(jid);
        if (phone.isEmpty()) {
            log.debug("WhatsApp upsert ignored: invalid phone in jid '{}'", jid);
            return;
        }

        MessageStatus status = mapStatus(item.get("status")).orElse(MessageStatus.SENT);
        Optional<WhatsappMessage> existing = messageRepository.findByExternalId(externalId);
        if (existing.isPresent()) {
            advance(existing.get(), status);
            messageRepository.save(existing.get());
            return;
        }

        Set<String> variants = PhoneNormalizer.variants(phone.get());
        List<Long> groupIds = paymentRepository.findOverdueGroupIdsByPhones(variants);
        if (groupIds.isEmpty()) {
            log.debug("WhatsApp upsert ignored: no overdue payment group for phone");
            return;
        }
        // list is ordered by oldest overdue due date, then group id
        Long groupId = groupIds.get(0);

        Instant now = Instant.now();
        Instant sentAt = parseTimestamp(item.get("messageTimestamp")).orElse(now);
        WhatsappMessage message = WhatsappMessage.builder()
                .externalId(externalId)
                .phone(phone.get())
                .paymentGroup(paymentGroupRepository.getReferenceById(groupId))
                .direction(key.path("fromMe").asBoolean(false) ? MessageDirection.OUT : MessageDirection.IN)
                .status(MessageStatus.SENT)
                .origin(MessageOrigin.MANUAL)
                .sentAt(sentAt)
                .build();
        advance(message, status);
        messageRepository.save(message);
    }

    private void handleUpdate(JsonNode item) {
        String externalId = firstNonNull(text(item.get("keyId")), text(item.path("key").get("id")), text(item.get("messageId")));
        Optional<MessageStatus> status = mapStatus(item.get("status"));
        if (externalId == null || status.isEmpty()) {
            log.debug("WhatsApp update ignored: unknown shape {}", item);
            return;
        }
        messageRepository.findByExternalId(externalId).ifPresentOrElse(message -> {
            advance(message, status.get());
            messageRepository.save(message);
        }, () -> log.debug("WhatsApp update ignored: message {} not tracked", externalId));
    }

    /** Advances status monotonically (SENT -> DELIVERED -> READ), filling delivered_at/read_at. */
    private void advance(WhatsappMessage message, MessageStatus target) {
        if (target.ordinal() <= message.getStatus().ordinal()) {
            return;
        }
        Instant now = Instant.now();
        message.setStatus(target);
        if (target.ordinal() >= MessageStatus.DELIVERED.ordinal() && message.getDeliveredAt() == null) {
            message.setDeliveredAt(now);
        }
        if (target == MessageStatus.READ && message.getReadAt() == null) {
            message.setReadAt(now);
        }
    }

    private String resolveJid(JsonNode key, JsonNode item) {
        String jid = text(key.get("remoteJid"));
        if (jid == null) {
            jid = text(item.get("remoteJid"));
        }
        if (jid != null && jid.endsWith("@lid")) {
            // new WhatsApp addressing: real phone number may be exposed in an alternate field
            return firstNonNull(text(key.get("remoteJidAlt")), text(key.get("senderPn")), text(item.get("senderPn")));
        }
        return jid;
    }

    private boolean isGroupOrBroadcast(String jid) {
        return jid.endsWith("@g.us") || jid.endsWith("@broadcast") || jid.startsWith("status@");
    }

    static Optional<MessageStatus> mapStatus(JsonNode node) {
        String raw = text(node);
        if (raw == null) {
            return Optional.empty();
        }
        return switch (raw.toUpperCase()) {
            case "PENDING", "SERVER_ACK", "SENT", "1", "2" -> Optional.of(MessageStatus.SENT);
            case "DELIVERY_ACK", "DELIVERED", "3" -> Optional.of(MessageStatus.DELIVERED);
            case "READ", "PLAYED", "4", "5" -> Optional.of(MessageStatus.READ);
            default -> Optional.empty(); // ERROR, DELETED, unknown
        };
    }

    /** Accepts number, numeric string, or protobuf Long object {low, high}; seconds or millis. */
    static Optional<Instant> parseTimestamp(JsonNode node) {
        if (node == null || node.isNull()) {
            return Optional.empty();
        }
        long value;
        if (node.isNumber()) {
            value = node.asLong();
        } else if (node.isTextual()) {
            try {
                value = Long.parseLong(node.asText().trim());
            } catch (NumberFormatException e) {
                return Optional.empty();
            }
        } else if (node.isObject() && node.has("low")) {
            value = node.path("low").asLong() & 0xFFFFFFFFL | (node.path("high").asLong() << 32);
        } else {
            return Optional.empty();
        }
        if (value <= 0) {
            return Optional.empty();
        }
        return Optional.of(value > 100_000_000_000L ? Instant.ofEpochMilli(value) : Instant.ofEpochSecond(value));
    }

    private static List<JsonNode> items(JsonNode data) {
        List<JsonNode> result = new ArrayList<>();
        if (data == null || data.isNull()) {
            return result;
        }
        if (data.isArray()) {
            data.forEach(result::add);
        } else if (data.path("messages").isArray()) {
            data.path("messages").forEach(result::add);
        } else if (data.isObject()) {
            result.add(data);
        }
        return result;
    }

    private static String text(JsonNode node) {
        if (node == null || node.isNull() || node.isContainerNode()) {
            return null;
        }
        String value = node.asText();
        return value == null || value.isBlank() ? null : value;
    }

    @SafeVarargs
    private static <T> T firstNonNull(T... values) {
        for (T v : values) {
            if (v != null) {
                return v;
            }
        }
        return null;
    }
}
