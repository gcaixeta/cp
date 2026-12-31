package dev.gustavorosa.cpsystem.boleto.service.strategy;

import dev.gustavorosa.cpsystem.boleto.exception.BoletoCancellationException;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.gustavorosa.cpsystem.boleto.dto.BankApiResponse;
import dev.gustavorosa.cpsystem.boleto.dto.BoletoRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.client.ExpectedCount;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

/** Field names follow Banco Inter's official SDK (github.com/inter-co/pj-sdk-python). */
class InterBoletoStrategyTest {

    private static final String API = "https://inter.test";
    private static final String BILLING = API + "/cobranca/v3/cobrancas";

    private MockRestServiceServer server;
    private InterBoletoStrategy strategy;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        strategy = new InterBoletoStrategy(builder.build(), new ObjectMapper());
        strategy.fetchIntervalMs = 0;
        ReflectionTestUtils.setField(strategy, "apiUrl", API);
        ReflectionTestUtils.setField(strategy, "oauthUrl", API + "/oauth/v2/token");
        ReflectionTestUtils.setField(strategy, "clientId", "id");
        ReflectionTestUtils.setField(strategy, "clientSecret", "s&cret");
        ReflectionTestUtils.setField(strategy, "scopes", "boleto-cobranca.read boleto-cobranca.write");

        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("client_id", "id");
        form.add("client_secret", "s&cret");
        form.add("grant_type", "client_credentials");
        form.add("scope", "boleto-cobranca.read boleto-cobranca.write");
        server.expect(requestTo(API + "/oauth/v2/token")).andExpect(content().formData(form))
                .andRespond(withSuccess("{\"access_token\":\"tok\",\"expires_in\":3600}", MediaType.APPLICATION_JSON));
    }

    private void expectIssue() {
        server.expect(requestTo(BILLING)).andExpect(method(HttpMethod.POST))
                .andExpect(header("Authorization", "Bearer tok"))
                .andExpect(jsonPath("$.numDiasAgenda").value(60))
                .andExpect(jsonPath("$.pagador.cpfCnpj").value("12345678901"))
                .andExpect(jsonPath("$.pagador.tipoPessoa").value("FISICA"))
                .andExpect(jsonPath("$.pagador.ddd").value("11"))
                .andExpect(jsonPath("$.pagador.telefone").value("987654321"))
                .andExpect(jsonPath("$.multa.codigo").value("PERCENTUAL"))
                .andExpect(jsonPath("$.multa.taxa").value(2.0))
                .andRespond(withSuccess("{\"codigoSolicitacao\":\"abc\"}", MediaType.APPLICATION_JSON));
    }

    private BankApiResponse generate() {
        return strategy.generateBoleto(BoletoRequest.builder().paymentId(1L).amount(BigDecimal.TEN)
                .dueDate(LocalDate.of(2027, 1, 10)).payerName("Payer").payerDocument("123.456.789-01")
                .payerPhone("(11) 98765-4321").lateFeeRate(new BigDecimal("0.02")).build());
    }

    @Test
    void shouldIssueAndFetchBoleto_waitingWhileBankProcesses() {
        expectIssue();
        server.expect(requestTo(BILLING + "/abc")).andRespond(
                withSuccess("{\"cobranca\":{\"situacao\":\"EM_PROCESSAMENTO\"}}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(BILLING + "/abc")).andRespond(withSuccess(
                "{\"cobranca\":{\"situacao\":\"A_RECEBER\"},\"boleto\":{\"nossoNumero\":\"9\",\"codigoBarras\":\"077\",\"linhaDigitavel\":\"0779\"}}",
                MediaType.APPLICATION_JSON));

        BankApiResponse response = generate();

        assertTrue(response.isSuccess(), response.getErrorMessage());
        assertEquals("abc", response.getBankBoletoId());
        assertEquals("077", response.getBarcode());
        assertEquals("0779", response.getDigitableLine());
        server.verify();
    }

    @Test
    void shouldNotReportError_whenIssuedButQueryFails_toAvoidChargingTwice() {
        expectIssue();
        server.expect(ExpectedCount.times(3), requestTo(BILLING + "/abc")).andRespond(withServerError());

        BankApiResponse response = generate();

        assertTrue(response.isSuccess());
        assertEquals("abc", response.getBankBoletoId());
        assertNull(response.getBarcode());
    }

    @Test
    void shouldReportError_whenBankRejects() {
        server.expect(requestTo(BILLING)).andRespond(withBadRequest().body("{\"title\":\"cep obrigatorio\"}"));

        BankApiResponse response = generate();

        assertFalse(response.isSuccess());
        assertTrue(response.getErrorMessage().contains("cep obrigatorio"));
    }

    @Test
    void shouldReportError_whenIssueFailsAtBank() {
        expectIssue();
        server.expect(requestTo(BILLING + "/abc")).andRespond(
                withSuccess("{\"cobranca\":{\"situacao\":\"FALHA_EMISSAO\"}}", MediaType.APPLICATION_JSON));

        assertFalse(generate().isSuccess());
    }

    private void expectSituation(String situation) {
        server.expect(requestTo(BILLING + "/abc")).andExpect(method(HttpMethod.GET)).andRespond(
                withSuccess("{\"cobranca\":{\"situacao\":\"" + situation + "\"}}", MediaType.APPLICATION_JSON));
    }

    @Test
    void cancel_shouldCancelOpenBoletoAtBank() {
        expectSituation("ATRASADO");
        server.expect(requestTo(BILLING + "/abc/cancelar")).andExpect(method(HttpMethod.POST))
                .andExpect(header("Authorization", "Bearer tok"))
                .andExpect(jsonPath("$.motivoCancelamento").isNotEmpty())
                .andRespond(withAccepted());

        strategy.cancelBoleto("abc");

        server.verify();
    }

    @Test
    void cancel_shouldDoNothing_whenAlreadyClosedAtBank() {
        expectSituation("CANCELADO");

        strategy.cancelBoleto("abc");

        server.verify();
    }

    @Test
    void cancel_shouldFail_whenBankRefuses() {
        expectSituation("A_RECEBER");
        server.expect(requestTo(BILLING + "/abc/cancelar")).andRespond(withServerError());

        assertThrows(BoletoCancellationException.class, () -> strategy.cancelBoleto("abc"));
    }

    @Test
    void cancel_shouldNotCallBank_forMockBoleto() {
        strategy.cancelBoleto("MOCK-1-1-ABC"); // any request would fail: nothing is expected besides the token
    }

    @Test
    void mock_shouldRefuseToCancelRealBoleto() {
        assertThrows(BoletoCancellationException.class, () -> new MockBoletoStrategy().cancelBoleto("abc"));
    }
}
