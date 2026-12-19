package dev.gustavorosa.cpsystem.service;

import dev.gustavorosa.cpsystem.api.response.MonthlyReportData;
import dev.gustavorosa.cpsystem.model.Client;
import dev.gustavorosa.cpsystem.whatsapp.dto.WhatsappMessagesResponse;
import dev.gustavorosa.cpsystem.whatsapp.dto.WhatsappStatsResponse;
import dev.gustavorosa.cpsystem.whatsapp.model.MessageDirection;
import dev.gustavorosa.cpsystem.whatsapp.model.MessageStatus;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PdfReportGeneratorWhatsappTest {

    private final PdfReportGenerator generator = new PdfReportGenerator();

    private MonthlyReportData data(WhatsappStatsResponse stats) {
        return data(stats, null);
    }

    private MonthlyReportData data(WhatsappStatsResponse stats, List<WhatsappMessagesResponse.Item> msgs) {
        Client c = new Client();
        c.setName("Cliente Teste");
        return new MonthlyReportData(c, 3, 2026, 0, 0, 0, 0, 0, 0, 0, 0, 0,
                BigDecimal.ZERO, BigDecimal.ZERO, 0, List.of(), stats, msgs);
    }

    private static boolean isPdf(byte[] b) {
        return b.length > 4 && new String(b, 0, 4).equals("%PDF");
    }

    @Test
    void generatesWithoutWhatsappData() {
        assertTrue(isPdf(generator.generate(data(null))));
    }

    @Test
    void generatesWithEmptyWhatsappData() {
        assertTrue(isPdf(generator.generate(data(
                WhatsappStatsResponse.empty(1L, LocalDate.of(2026, 3, 1), LocalDate.of(2026, 3, 31))))));
    }

    @Test
    void generatesWithWhatsappData() {
        var summary = new WhatsappStatsResponse.Summary(5, 4, 3, 2, 1, 2, 50.0, 7200L, 1);
        var row = new WhatsappStatsResponse.ContractStats(1L, "Contrato A", "Maria", 5, 4, 3, 2,
                LocalDate.of(2026, 3, 5), LocalDate.of(2026, 3, 9), 22L, 1);
        var stats = new WhatsappStatsResponse(1L, LocalDate.of(2026, 3, 1), LocalDate.of(2026, 3, 31),
                summary, List.of(row));
        assertTrue(isPdf(generator.generate(data(stats))));
        assertEquals(true, summary.hasMessages());
    }

    private static WhatsappMessagesResponse.Item item(long id, long group, MessageDirection d, Instant sent) {
        boolean out = d == MessageDirection.OUT;
        return new WhatsappMessagesResponse.Item(id, group, "Contrato " + group, "Devedor " + group, "5534999040411",
                d, out ? MessageStatus.READ : MessageStatus.DELIVERED, sent,
                out ? sent.plusSeconds(30) : null, out ? sent.plusSeconds(600) : null);
    }

    private static int pageCount(byte[] pdf) {
        String s = new String(pdf, java.nio.charset.StandardCharsets.ISO_8859_1);
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("/Type\\s*/Page[^s]").matcher(s);
        int n = 0;
        while (m.find()) n++;
        return n;
    }

    @Test
    void generatesWithEmptyHistory() {
        assertTrue(isPdf(generator.generate(data(null, List.of()))));
    }

    @Test
    void generatesWithHistory() {
        Instant t = Instant.parse("2026-03-05T13:00:00Z");
        var msgs = List.of(
                item(1, 1, MessageDirection.OUT, t),
                item(2, 1, MessageDirection.IN, t.plusSeconds(3600)),
                item(3, 2, MessageDirection.OUT, t.plusSeconds(7200)));
        assertTrue(isPdf(generator.generate(data(null, msgs))));
    }

    @Test
    void historySpansMultiplePagesWith150Messages() {
        Instant t = Instant.parse("2026-03-01T12:00:00Z");
        List<WhatsappMessagesResponse.Item> msgs = new ArrayList<>();
        for (int i = 0; i < 150; i++) {
            msgs.add(item(i + 1, 1 + (i % 2), i % 3 == 0 ? MessageDirection.IN : MessageDirection.OUT, t.plusSeconds(i * 3600L)));
        }
        byte[] withHistory = generator.generate(data(null, msgs));
        byte[] without = generator.generate(data(null));
        assertTrue(isPdf(withHistory));
        assertTrue(pageCount(withHistory) >= pageCount(without) + 3,
                "pages with history " + pageCount(withHistory) + " vs " + pageCount(without));
    }
}
