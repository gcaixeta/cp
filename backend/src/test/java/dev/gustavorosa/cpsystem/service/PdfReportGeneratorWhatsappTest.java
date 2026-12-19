package dev.gustavorosa.cpsystem.service;

import dev.gustavorosa.cpsystem.api.response.MonthlyReportData;
import dev.gustavorosa.cpsystem.model.Client;
import dev.gustavorosa.cpsystem.whatsapp.dto.WhatsappStatsResponse;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PdfReportGeneratorWhatsappTest {

    private final PdfReportGenerator generator = new PdfReportGenerator();

    private MonthlyReportData data(WhatsappStatsResponse stats) {
        Client c = new Client();
        c.setName("Cliente Teste");
        return new MonthlyReportData(c, 3, 2026, 0, 0, 0, 0, 0, 0, 0, 0, 0,
                BigDecimal.ZERO, BigDecimal.ZERO, 0, List.of(), stats);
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
}
