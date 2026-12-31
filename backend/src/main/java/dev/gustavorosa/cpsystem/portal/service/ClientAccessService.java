package dev.gustavorosa.cpsystem.portal.service;

import dev.gustavorosa.cpsystem.portal.dto.*;
import dev.gustavorosa.cpsystem.portal.model.ClientAccess;
import dev.gustavorosa.cpsystem.portal.repository.ClientAccessRepository;
import dev.gustavorosa.cpsystem.service.ClientService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/** Invites, passwords and blocking of the people who access the client area. */
@Service
@RequiredArgsConstructor
public class ClientAccessService {

    static final Duration INVITE_VALIDITY = Duration.ofDays(7);
    static final int MAX_FAILED_LOGINS = 5;
    static final Duration LOCK_DURATION = Duration.ofMinutes(15);
    static final int MIN_PASSWORD_LENGTH = 8;
    /** BCrypt limit. */
    static final int MAX_PASSWORD_BYTES = 72;

    private final ClientAccessRepository repository;
    private final ClientService clientService;
    private final PasswordEncoder passwordEncoder;
    private final SecureRandom random = new SecureRandom();

    @Transactional(readOnly = true)
    public List<ClientAccessResponse> list(Long clientId) {
        return repository.findByClientIdOrderByIdAsc(clientId).stream().map(ClientAccessResponse::from).toList();
    }

    @Transactional
    public InviteResponse create(Long clientId, String name) {
        ClientAccess access = ClientAccess.builder()
                .client(clientService.findClientById(clientId))
                .name(name.trim())
                .build();
        return issueInvite(access);
    }

    /** New link, for an expired invite or a forgotten password. The previous link stops working. */
    @Transactional
    public InviteResponse renewInvite(Long clientId, Long accessId) {
        ClientAccess access = find(clientId, accessId);
        if (access.isBlocked()) {
            throw new ClientAccessException(HttpStatus.CONFLICT, "Este acesso está bloqueado. Desbloqueie-o antes de gerar um link.");
        }
        return issueInvite(access);
    }

    /** Takes effect at once: open sessions and pending links stop working. */
    @Transactional
    public ClientAccessResponse block(Long clientId, Long accessId) {
        ClientAccess access = find(clientId, accessId);
        access.setBlocked(true);
        access.endSessions();
        clearInvite(access);
        return ClientAccessResponse.from(repository.save(access));
    }

    @Transactional
    public ClientAccessResponse unblock(Long clientId, Long accessId) {
        ClientAccess access = find(clientId, accessId);
        access.setBlocked(false);
        return ClientAccessResponse.from(repository.save(access));
    }

    @Transactional
    public InviteDetailsResponse inviteDetails(String token) {
        ClientAccess access = findByInvite(token);
        return new InviteDetailsResponse(access.getClient().getName(), access.getName(), access.getEmail());
    }

    /** Sets the password and uses up the invite. */
    @Transactional
    public ClientAccess acceptInvite(AcceptInviteRequest request) {
        ClientAccess access = findByInvite(request.token());
        validatePassword(request.password());

        if (access.getEmail() == null) {
            if (request.email() == null || request.email().isBlank()) {
                throw new ClientAccessException(HttpStatus.BAD_REQUEST, "Informe seu e-mail.");
            }
            String email = normalizeEmail(request.email());
            if (repository.existsByEmail(email)) {
                throw new ClientAccessException(HttpStatus.CONFLICT, "Este e-mail já é usado em outro acesso.");
            }
            access.setEmail(email);
        }

        access.setPasswordHash(passwordEncoder.encode(request.password()));
        access.endSessions();
        clearInvite(access);
        registerLogin(access);
        return repository.save(access);
    }

    /**
     * Empty for any refusal, so that the answer does not reveal which emails exist or are locked.
     * Does not throw: the failed attempt must be saved.
     */
    @Transactional
    public Optional<ClientAccess> login(String email, String password) {
        Optional<ClientAccess> found = repository.lockByEmail(normalizeEmail(email));
        if (found.isEmpty()) {
            passwordEncoder.encode("same work as a real check"); // keeps the response time similar
            return Optional.empty();
        }

        ClientAccess access = found.get();
        boolean matches = password.getBytes(StandardCharsets.UTF_8).length <= MAX_PASSWORD_BYTES
                && passwordEncoder.matches(password, access.getPasswordHash());
        Instant now = Instant.now();
        if (access.isBlocked() || (access.getLockedUntil() != null && now.isBefore(access.getLockedUntil()))) {
            return Optional.empty();
        }
        if (!matches) {
            access.setFailedLogins(access.getFailedLogins() + 1);
            if (access.getFailedLogins() >= MAX_FAILED_LOGINS) {
                access.setLockedUntil(now.plus(LOCK_DURATION));
                access.setFailedLogins(0);
            }
            repository.save(access);
            return Optional.empty();
        }
        registerLogin(access);
        return Optional.of(repository.save(access));
    }

    /** The access behind a session, only while the session is still valid. */
    @Transactional(readOnly = true)
    public Optional<ClientPrincipal> authenticate(Long accessId, int sessionVersion) {
        return repository.findById(accessId)
                .filter(a -> !a.isBlocked() && a.getSessionVersion() == sessionVersion)
                .map(a -> new ClientPrincipal(a.getId(), a.getClient().getId()));
    }

    private InviteResponse issueInvite(ClientAccess access) {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        access.setInviteTokenHash(hash(token));
        access.setInviteExpiresAt(Instant.now().plus(INVITE_VALIDITY));
        ClientAccess saved = repository.save(access);
        return new InviteResponse(ClientAccessResponse.from(saved), token, saved.getInviteExpiresAt());
    }

    private ClientAccess find(Long clientId, Long accessId) {
        return repository.findByIdAndClientId(accessId, clientId)
                .orElseThrow(() -> new ClientAccessException(HttpStatus.NOT_FOUND, "Acesso não encontrado."));
    }

    private ClientAccess findByInvite(String token) {
        return repository.lockByInviteTokenHash(hash(token))
                .filter(a -> !a.isBlocked() && Instant.now().isBefore(a.getInviteExpiresAt()))
                .orElseThrow(() -> new ClientAccessException(HttpStatus.GONE,
                        "Este link venceu ou já foi usado. Peça um novo à CP Assessoria."));
    }

    private void registerLogin(ClientAccess access) {
        access.setFailedLogins(0);
        access.setLockedUntil(null);
        access.setLastLoginAt(Instant.now());
    }

    private void clearInvite(ClientAccess access) {
        access.setInviteTokenHash(null);
        access.setInviteExpiresAt(null);
    }

    private void validatePassword(String password) {
        if (password.length() < MIN_PASSWORD_LENGTH) {
            throw new ClientAccessException(HttpStatus.BAD_REQUEST, "A senha deve ter pelo menos 8 caracteres.");
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
            throw new ClientAccessException(HttpStatus.BAD_REQUEST, "A senha é longa demais.");
        }
    }

    private static String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    static String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
