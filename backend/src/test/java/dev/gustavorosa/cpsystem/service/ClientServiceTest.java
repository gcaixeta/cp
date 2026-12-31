package dev.gustavorosa.cpsystem.service;

import dev.gustavorosa.cpsystem.api.response.ContractExpirationResponse;
import dev.gustavorosa.cpsystem.boleto.service.BoletoService;
import dev.gustavorosa.cpsystem.boleto.exception.BoletoCancellationException;
import dev.gustavorosa.cpsystem.api.request.UpdateClientRequest;
import dev.gustavorosa.cpsystem.exception.NoClientFoundException;
import dev.gustavorosa.cpsystem.model.Client;
import dev.gustavorosa.cpsystem.repository.ClientRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ClientServiceTest {

    @Mock
    private ClientRepository clientRepository;

    @Mock
    private BoletoService boletoService;

    @InjectMocks
    private ClientService clientService;

    @Test
    void findClientById_shouldReturnClient_whenIdExists() {
        Client client = new Client();
        client.setId(1L);
        when(clientRepository.findById(1L)).thenReturn(Optional.of(client));

        Client result = clientService.findClientById(1L);

        assertNotNull(result);
        assertEquals(1L, result.getId());
    }

    @Test
    void findClientById_shouldThrowException_whenIdDoesNotExist() {
        when(clientRepository.findById(1L)).thenReturn(Optional.empty());

        assertThrows(NoClientFoundException.class, () -> clientService.findClientById(1L));
    }

    @Test
    void updateClient_shouldUpdateOnlyProvidedFields() {
        Client existingClient = new Client();
        existingClient.setId(1L);
        existingClient.setName("Old Name");
        existingClient.setAddress("Old Address");

        UpdateClientRequest request = new UpdateClientRequest(
                "new name", 
                null, 
                null, 
                null, 
                null, 
                BigDecimal.valueOf(2.0), 
                null,
                null,
                null
        );

        when(clientRepository.findById(1L)).thenReturn(Optional.of(existingClient));
        when(clientRepository.save(any(Client.class))).thenAnswer(i -> i.getArguments()[0]);

        Client updated = clientService.updateClient(1L, request);

        assertEquals("New Name", updated.getName()); // Title Case
        assertEquals("Old Address", updated.getAddress()); // Kept old
        assertEquals(BigDecimal.valueOf(2.0), updated.getLateFeeRate()); // Updated
    }

    @Test
    void deleteClient_shouldDeleteNothing_whenBoletoCannotBeCancelled() {
        when(clientRepository.findById(1L)).thenReturn(Optional.of(new Client()));
        doThrow(new BoletoCancellationException("banco")).when(boletoService).cancelBoletosOfClient(1L);

        assertThrows(BoletoCancellationException.class, () -> clientService.deleteClient(1L));

        verify(clientRepository, never()).delete(any());
    }

    private static Client clientUntil(LocalDate contractEndDate) {
        return Client.builder().id(1L).name("Autoescola").contractEndDate(contractEndDate).build();
    }

    @ParameterizedTest
    @CsvSource({
            "2027-06-01, 2027-05-30",
            "2027-07-31, 2027-06-30",
            "2027-03-15, 2027-02-28",
            "2028-03-15, 2028-02-29",
            "2027-01-10, 2026-12-30"})
    void contractNoticeDate_shouldBeDay30OfPreviousMonth(LocalDate end, LocalDate notice) {
        assertEquals(notice, clientUntil(end).getContractNoticeDate());
    }

    @Test
    void findContractExpirations_shouldListFromNoticeDateOn_andKeepExpired() {
        LocalDate today = LocalDate.now();
        when(clientRepository.findByContractEndDateIsNotNullOrderByContractEndDate()).thenReturn(
                List.of(clientUntil(today.minusMonths(3)), clientUntil(today), clientUntil(today.plusMonths(3))));

        var result = clientService.findContractExpirations();

        assertEquals(List.of(true, false), result.stream().map(ContractExpirationResponse::expired).toList());
    }

    @Test
    void updateClient_shouldKeepOrClearContractEndDate() {
        LocalDate end = LocalDate.of(2027, 6, 1);
        Client client = clientUntil(end);
        when(clientRepository.findById(1L)).thenReturn(Optional.of(client));
        when(clientRepository.save(client)).thenReturn(client);

        clientService.updateClient(1L, new UpdateClientRequest(null, null, null, null, null, null, null, null, null));
        assertEquals(end, client.getContractEndDate());

        clientService.updateClient(1L, new UpdateClientRequest(null, null, null, null, null, null, null, null, true));
        assertNull(client.getContractEndDate());
    }
}
