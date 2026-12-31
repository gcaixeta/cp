package dev.gustavorosa.cpsystem.portal;

import dev.gustavorosa.cpsystem.model.Client;
import dev.gustavorosa.cpsystem.portal.dto.AcceptInviteRequest;
import dev.gustavorosa.cpsystem.portal.dto.ClientAccessResponse;
import dev.gustavorosa.cpsystem.portal.dto.InviteResponse;
import dev.gustavorosa.cpsystem.portal.model.ClientAccess;
import dev.gustavorosa.cpsystem.portal.repository.ClientAccessRepository;
import dev.gustavorosa.cpsystem.portal.service.ClientAccessException;
import dev.gustavorosa.cpsystem.portal.service.ClientAccessService;
import dev.gustavorosa.cpsystem.service.ClientService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.time.Instant;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class ClientAccessServiceTest {

    private final ClientAccessRepository repository = mock(ClientAccessRepository.class);
    private final ClientService clientService = mock(ClientService.class);
    private final ClientAccessService service =
            new ClientAccessService(repository, clientService, new BCryptPasswordEncoder(4));
    /** The single row of the "table". */
    private ClientAccess row;

    @BeforeEach
    void setUp() {
        when(clientService.findClientById(42L)).thenReturn(Client.builder().id(42L).name("Autoescola").build());
        when(repository.save(any())).thenAnswer(i -> {
            row = i.getArgument(0);
            row.setId(7L);
            return row;
        });
        when(repository.findByIdAndClientId(7L, 42L)).thenAnswer(i -> Optional.ofNullable(row));
        when(repository.findById(7L)).thenAnswer(i -> Optional.ofNullable(row));
        when(repository.lockByInviteTokenHash(any())).thenAnswer(i ->
                Optional.ofNullable(row).filter(r -> i.getArgument(0).equals(r.getInviteTokenHash())));
        when(repository.lockByEmail(any())).thenAnswer(i ->
                Optional.ofNullable(row).filter(r -> i.getArgument(0).equals(r.getEmail())));
    }

    private InviteResponse accepted() {
        InviteResponse invite = service.create(42L, "Ana");
        service.acceptInvite(new AcceptInviteRequest(invite.inviteToken(), " Ana@Example.com ", "senha-boa"));
        return invite;
    }

    @Test
    void invite_worksOnceAndIsNotStoredInPlainText() {
        InviteResponse invite = service.create(42L, "Ana");
        assertNotEquals(invite.inviteToken(), row.getInviteTokenHash());
        assertFalse(invite.toString().contains(invite.inviteToken()));
        AcceptInviteRequest request = new AcceptInviteRequest(invite.inviteToken(), "ana@example.com", "senha-boa");

        service.acceptInvite(request);

        assertThrows(ClientAccessException.class, () -> service.acceptInvite(request));
        assertTrue(service.login("ANA@example.com", "senha-boa").isPresent());
    }

    @Test
    void expiredInvite_isRefused() {
        InviteResponse invite = service.create(42L, "Ana");
        row.setInviteExpiresAt(Instant.now().minusSeconds(1));

        assertThrows(ClientAccessException.class, () -> service.inviteDetails(invite.inviteToken()));
    }

    @Test
    void weakPasswordOrRepeatedEmail_keepsTheInviteUsable() {
        InviteResponse invite = service.create(42L, "Ana");
        String token = invite.inviteToken();
        assertThrows(ClientAccessException.class, () -> service.acceptInvite(new AcceptInviteRequest(token, "a@b.com", "curta")));
        when(repository.existsByEmail("a@b.com")).thenReturn(true);
        assertThrows(ClientAccessException.class, () -> service.acceptInvite(new AcceptInviteRequest(token, "a@b.com", "senha-boa")));

        assertEquals("Autoescola", service.inviteDetails(token).clientName());
    }

    @Test
    void newLink_replacesThePasswordButNotTheEmail_andEndsOldSessions() {
        accepted();
        int oldVersion = row.getSessionVersion();
        String token = service.renewInvite(42L, 7L).inviteToken();

        service.acceptInvite(new AcceptInviteRequest(token, "outro@example.com", "senha-nova"));

        assertEquals("ana@example.com", row.getEmail());
        assertTrue(service.authenticate(7L, oldVersion).isEmpty());
        assertTrue(service.login("ana@example.com", "senha-boa").isEmpty());
        assertTrue(service.login("ana@example.com", "senha-nova").isPresent());
    }

    @Test
    void block_endsSessionsLoginsAndLinks() {
        accepted();
        int version = row.getSessionVersion();
        String pending = service.renewInvite(42L, 7L).inviteToken();

        assertEquals(ClientAccessResponse.Status.BLOCKED, service.block(42L, 7L).status());

        assertTrue(service.authenticate(7L, version).isEmpty());
        assertTrue(service.login("ana@example.com", "senha-boa").isEmpty());
        assertThrows(ClientAccessException.class, () -> service.inviteDetails(pending));
        assertThrows(ClientAccessException.class, () -> service.renewInvite(42L, 7L));
        service.unblock(42L, 7L);
        assertTrue(service.login("ana@example.com", "senha-boa").isPresent());
        assertTrue(service.authenticate(7L, version).isEmpty());
    }

    @Test
    void fiveWrongPasswords_lockEvenTheRightOneForAWhile() {
        accepted();
        for (int i = 0; i < 5; i++) {
            assertTrue(service.login("ana@example.com", "errada").isEmpty());
        }
        assertTrue(service.login("ana@example.com", "senha-boa").isEmpty());

        row.setLockedUntil(Instant.now().minusSeconds(1));
        assertTrue(service.login("ana@example.com", "senha-boa").isPresent());
    }

    @Test
    void accessOfAnotherClient_isNotFound() {
        accepted();
        assertThrows(ClientAccessException.class, () -> service.block(99L, 7L));
    }
}
