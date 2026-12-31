package dev.gustavorosa.cpsystem.portal.controller;

import dev.gustavorosa.cpsystem.portal.dto.*;
import dev.gustavorosa.cpsystem.portal.model.ClientAccess;
import dev.gustavorosa.cpsystem.portal.service.ClientAccessException;
import dev.gustavorosa.cpsystem.portal.service.ClientAccessService;
import dev.gustavorosa.cpsystem.security.JwtTokenProvider;
import dev.gustavorosa.cpsystem.security.dto.AuthResponse;
import dev.gustavorosa.cpsystem.security.dto.LoginRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

/** Public endpoints of the client area. The invite travels in the body so that it stays out of the access logs. */
@RestController
@RequestMapping("/v1/auth/client")
@RequiredArgsConstructor
public class ClientAuthController {

    private final ClientAccessService accessService;
    private final JwtTokenProvider tokenProvider;

    @PostMapping("/invite")
    public InviteDetailsResponse inviteDetails(@Valid @RequestBody InviteTokenRequest request) {
        return accessService.inviteDetails(request.token());
    }

    @PostMapping("/invite/accept")
    public AuthResponse acceptInvite(@Valid @RequestBody AcceptInviteRequest request) {
        return session(accessService.acceptInvite(request));
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest request) {
        return accessService.login(request.getEmail(), request.getPassword())
                .map(this::session)
                .orElseThrow(() -> new ClientAccessException(HttpStatus.UNAUTHORIZED,
                        "E-mail ou senha incorretos. Depois de 5 tentativas erradas, aguarde 15 minutos."));
    }

    /** Exchanges an expired token for a new one, while the access is still allowed. */
    @PostMapping("/refresh")
    public AuthResponse refresh(@RequestHeader(value = "Authorization", required = false) String header) {
        String token = header != null && header.startsWith("Bearer ") ? header.substring(7) : "";
        return tokenProvider.getClientSessionFromExpiredToken(token)
                .filter(s -> accessService.authenticate(s.accessId(), s.version()).isPresent())
                .map(s -> response(tokenProvider.generateClientToken(s.accessId(), s.version())))
                .orElseThrow(() -> new ClientAccessException(HttpStatus.UNAUTHORIZED, "Sessão encerrada. Entre de novo."));
    }

    private AuthResponse session(ClientAccess access) {
        return response(tokenProvider.generateClientToken(access.getId(), access.getSessionVersion()));
    }

    private AuthResponse response(String token) {
        return new AuthResponse(token, tokenProvider.getExpirationMs());
    }
}
