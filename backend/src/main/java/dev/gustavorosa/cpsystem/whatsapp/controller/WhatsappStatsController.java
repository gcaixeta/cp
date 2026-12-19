package dev.gustavorosa.cpsystem.whatsapp.controller;

import dev.gustavorosa.cpsystem.whatsapp.dto.WhatsappStatsResponse;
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
}
