package dev.gustavorosa.cpsystem.whatsapp.controller;

import dev.gustavorosa.cpsystem.whatsapp.dto.WhatsappMessagesResponse;
import dev.gustavorosa.cpsystem.whatsapp.model.MessageDirection;
import dev.gustavorosa.cpsystem.whatsapp.model.MessageStatus;
import dev.gustavorosa.cpsystem.whatsapp.service.WhatsappMessageQueryService;
import dev.gustavorosa.cpsystem.whatsapp.service.WhatsappStatsService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class WhatsappStatsControllerMessagesTest {

    private final WhatsappMessageQueryService queryService = mock(WhatsappMessageQueryService.class);
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.standaloneSetup(
                new WhatsappStatsController(mock(WhatsappStatsService.class), queryService)).build();
    }

    @Test
    void serializesContractWithIsoInstantsAndNulls() throws Exception {
        var item = new WhatsappMessagesResponse.Item(10L, 1L, "Contrato Teste", "Devedor Teste", "5534999040411",
                MessageDirection.OUT, MessageStatus.READ, Instant.parse("2026-12-19T16:57:58Z"),
                Instant.parse("2026-12-19T16:58:29.670Z"), null);
        when(queryService.list(eq(1L), eq(LocalDate.of(2026, 12, 1)), eq(LocalDate.of(2026, 12, 31)),
                eq(1L), eq(MessageDirection.OUT), eq(0), eq(50)))
                .thenReturn(new WhatsappMessagesResponse(1L, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31),
                        0, 50, 4, 1, List.of(item)));

        mvc.perform(get("/v1/clients/1/whatsapp-messages?from=2026-12-01&to=2026-12-31&paymentGroupId=1&direction=OUT"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.from").value("2026-12-01"))
                .andExpect(jsonPath("$.totalElements").value(4))
                .andExpect(jsonPath("$.items[0].sentAt").value("2026-12-19T16:57:58Z"))
                .andExpect(jsonPath("$.items[0].deliveredAt").value("2026-12-19T16:58:29.670Z"))
                .andExpect(jsonPath("$.items[0].readAt").isEmpty())
                .andExpect(jsonPath("$.items[0].direction").value("OUT"))
                .andExpect(jsonPath("$.items[0].payerName").value("Devedor Teste"));
    }

    @Test
    void invalidParamsReturn400() throws Exception {
        mvc.perform(get("/v1/clients/1/whatsapp-messages?from=2026-12-31&to=2026-12-01")).andExpect(status().isBadRequest());
        mvc.perform(get("/v1/clients/1/whatsapp-messages?page=-1")).andExpect(status().isBadRequest());
        mvc.perform(get("/v1/clients/1/whatsapp-messages?size=0")).andExpect(status().isBadRequest());
        mvc.perform(get("/v1/clients/1/whatsapp-messages?direction=XYZ")).andExpect(status().isBadRequest());
        verifyNoInteractions(queryService);
    }

    @Test
    void defaultsToCurrentMonthAndFirstPage() throws Exception {
        when(queryService.list(any(), any(), any(), any(), any(), anyInt(), anyInt()))
                .thenReturn(new WhatsappMessagesResponse(1L, null, null, 0, 50, 0, 0, List.of()));
        mvc.perform(get("/v1/clients/1/whatsapp-messages")).andExpect(status().isOk());
        LocalDate today = LocalDate.now(WhatsappStatsService.ZONE);
        verify(queryService).list(1L, today.withDayOfMonth(1), today.withDayOfMonth(today.lengthOfMonth()),
                null, null, 0, 50);
    }
}
