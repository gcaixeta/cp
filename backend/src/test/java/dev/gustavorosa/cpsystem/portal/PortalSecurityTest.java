package dev.gustavorosa.cpsystem.portal;

import dev.gustavorosa.cpsystem.api.controller.ClientController;
import dev.gustavorosa.cpsystem.exception.GlobalExceptionHandler;
import dev.gustavorosa.cpsystem.portal.controller.ClientAccessController;
import dev.gustavorosa.cpsystem.portal.controller.ClientAuthController;
import dev.gustavorosa.cpsystem.portal.controller.PortalController;
import dev.gustavorosa.cpsystem.portal.service.ClientAccessService;
import dev.gustavorosa.cpsystem.portal.service.ClientPrincipal;
import dev.gustavorosa.cpsystem.portal.service.PortalService;
import dev.gustavorosa.cpsystem.security.AuthController;
import dev.gustavorosa.cpsystem.security.JwtAuthenticationFilter;
import dev.gustavorosa.cpsystem.security.JwtTokenProvider;
import dev.gustavorosa.cpsystem.security.SecurityConfig;
import dev.gustavorosa.cpsystem.service.ClientService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import jakarta.servlet.Filter;

import java.util.List;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Runs the real security chain: a client must reach nothing but their own area. */
@SpringJUnitWebConfig(PortalSecurityTest.Config.class)
@TestPropertySource(properties = {
        "jwt.secret=test_secret_key_minimum_32_characters_long", "jwt.expiration-ms=3600000",
        "jwt.refresh-window-ms=2592000000", "auth.user.email=cp@example.com", "auth.user.password=x"})
class PortalSecurityTest {

    @Configuration
    @EnableWebMvc
    @Import({SecurityConfig.class, JwtAuthenticationFilter.class, JwtTokenProvider.class, GlobalExceptionHandler.class,
            AuthController.class, ClientController.class, ClientAuthController.class, ClientAccessController.class,
            PortalController.class})
    static class Config {
    }

    @MockitoBean ClientAccessService accessService;
    @MockitoBean PortalService portalService;
    @MockitoBean ClientService clientService;
    @Autowired JwtTokenProvider tokens;
    @Autowired WebApplicationContext context;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context)
                .addFilters(context.getBean("springSecurityFilterChain", Filter.class)).build();
        when(accessService.authenticate(7L, 1)).thenReturn(Optional.of(new ClientPrincipal(7L, 42L)));
        when(portalService.payments(any(), any(), any())).thenReturn(List.of());
    }

    private String client() {
        return "Bearer " + tokens.generateClientToken(7L, 1);
    }

    private String admin() {
        return "Bearer " + tokens.generateToken("cp@example.com");
    }

    @ParameterizedTest
    @CsvSource({
            "GET,/v1/client", "GET,/v1/client/42", "DELETE,/v1/client/42", "GET,/v1/client/42/access",
            "POST,/v1/client/42/access/7/unblock", "GET,/v1/client/42/portal-preview/summary",
            "GET,/v1/payment", "GET,/v1/payment/all", "PATCH,/v1/payment/1/mark-as-paid", "GET,/v1/payment-group",
            "GET,/v1/report/client/42/monthly", "GET,/v1/clients/42/whatsapp-messages", "GET,/v1/boletos/payment/1",
            "POST,/v1/jobs/recalculate-overdue-interest", "GET,/v1/test", "GET,/v1/anything-added-later"})
    void client_isRefusedOutsideTheirArea(String method, String path) throws Exception {
        mvc.perform(request(HttpMethod.valueOf(method), path).header("Authorization", client()))
                .andExpect(status().isForbidden());
        verifyNoInteractions(clientService);
    }

    @Test
    void client_alwaysGetsTheirOwnData_whateverTheRequestSays() throws Exception {
        mvc.perform(get("/v1/portal/payments?clientId=99").header("Authorization", client())).andExpect(status().isOk());

        verify(portalService).payments(eq(42L), any(), any());
        verifyNoMoreInteractions(portalService);
    }

    @Test
    void admin_reachesTheSystemButNotTheClientSession() throws Exception {
        mvc.perform(get("/v1/client").header("Authorization", admin())).andExpect(status().isOk());
        mvc.perform(get("/v1/client/42/portal-preview/payments").header("Authorization", admin())).andExpect(status().isOk());
        mvc.perform(get("/v1/portal/payments").header("Authorization", admin())).andExpect(status().isForbidden());
    }

    @Test
    void blockedOrOldSession_andUnknownEmail_areRefused() throws Exception {
        String old = "Bearer " + tokens.generateClientToken(7L, 0);
        mvc.perform(get("/v1/portal/summary").header("Authorization", old)).andExpect(status().isUnauthorized());
        mvc.perform(get("/v1/portal/summary")).andExpect(status().isUnauthorized());
        String stranger = "Bearer " + tokens.generateToken("other@example.com");
        mvc.perform(get("/v1/client").header("Authorization", stranger)).andExpect(status().isUnauthorized());
    }

    @Test
    void refresh_doesNotTurnAClientIntoAdmin_norRevivesABlockedAccess() throws Exception {
        JwtTokenProvider expired = new JwtTokenProvider();
        ReflectionTestUtils.setField(expired, "jwtSecret", "test_secret_key_minimum_32_characters_long");
        ReflectionTestUtils.setField(expired, "jwtExpirationMs", -1000L);

        String client = "Bearer " + expired.generateClientToken(7L, 1);
        mvc.perform(post("/v1/auth/refresh").header("Authorization", client)).andExpect(status().isUnauthorized());
        mvc.perform(post("/v1/auth/client/refresh").header("Authorization", client)).andExpect(status().isOk());

        String old = "Bearer " + expired.generateClientToken(7L, 0);
        mvc.perform(post("/v1/auth/client/refresh").header("Authorization", old)).andExpect(status().isUnauthorized());
        String admin = "Bearer " + expired.generateToken("cp@example.com");
        mvc.perform(post("/v1/auth/client/refresh").header("Authorization", admin)).andExpect(status().isUnauthorized());
        mvc.perform(post("/v1/auth/client/refresh")).andExpect(status().isUnauthorized());
    }
}
