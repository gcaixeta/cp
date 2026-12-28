package dev.gustavorosa.cpsystem.whatsapp.controller;

import dev.gustavorosa.cpsystem.whatsapp.dto.WhatsappMessagesResponse;
import dev.gustavorosa.cpsystem.whatsapp.dto.WhatsappStatsResponse;
import dev.gustavorosa.cpsystem.whatsapp.model.MessageDirection;
import dev.gustavorosa.cpsystem.whatsapp.service.WhatsappMessageQueryService;
import dev.gustavorosa.cpsystem.whatsapp.service.WhatsappStatsService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;

@Slf4j
@RestController
@RequestMapping("/v1/clients")
@RequiredArgsConstructor
public class WhatsappStatsController {

    private final WhatsappStatsService statsService;
    private final WhatsappMessageQueryService messageQueryService;

    @GetMapping("/{id}/whatsapp-stats")
    public ResponseEntity<WhatsappStatsResponse> getStats(
            @PathVariable Long id,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {

        LocalDate today = LocalDate.now(WhatsappStatsService.ZONE);
        LocalDate start = from != null ? from : today.withDayOfMonth(1);
        LocalDate end = to != null ? to : (from != null ? start.withDayOfMonth(start.lengthOfMonth()) : today.withDayOfMonth(today.lengthOfMonth()));

        if (start.isAfter(end)) {
            return ResponseEntity.badRequest().build();
        }
        log.info("[WhatsappStatsController] - Stats for client {} from {} to {}", id, start, end);
        return ResponseEntity.ok(statsService.getStats(id, start, end));
    }

    /**
     * Messages of the client's contracts, newest first. Same period rules as /whatsapp-stats.
     * A paymentGroupId not belonging to the client returns an empty page; size is capped at 500; page &lt; 0 or size &lt; 1 returns 400.
     */
    @GetMapping("/{id}/whatsapp-messages")
    public ResponseEntity<WhatsappMessagesResponse> getMessages(
            @PathVariable Long id,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) Long paymentGroupId,
            @RequestParam(required = false) MessageDirection direction,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "" + WhatsappMessageQueryService.DEFAULT_SIZE) int size) {

        LocalDate today = LocalDate.now(WhatsappStatsService.ZONE);
        LocalDate start = from != null ? from : today.withDayOfMonth(1);
        LocalDate end = to != null ? to : (from != null ? start.withDayOfMonth(start.lengthOfMonth()) : today.withDayOfMonth(today.lengthOfMonth()));

        if (start.isAfter(end) || page < 0 || size < 1) {
            return ResponseEntity.badRequest().build();
        }
        log.info("[WhatsappStatsController] - Messages for client {} from {} to {} group {} direction {} page {} size {}",
                id, start, end, paymentGroupId, direction, page, size);
        return ResponseEntity.ok(messageQueryService.list(id, start, end, paymentGroupId, direction, page, size));
    }
}
