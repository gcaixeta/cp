package dev.gustavorosa.cpsystem.boleto.service.strategy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.gustavorosa.cpsystem.boleto.dto.BankApiResponse;
import dev.gustavorosa.cpsystem.boleto.dto.BoletoRequest;
import dev.gustavorosa.cpsystem.boleto.exception.BoletoCancellationException;
import dev.gustavorosa.cpsystem.boleto.exception.BoletoGenerationException;
import dev.gustavorosa.cpsystem.boleto.model.BankType;
import dev.gustavorosa.cpsystem.whatsapp.service.PhoneNormalizer;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;

@Slf4j
@ConditionalOnProperty(name = "bank.mock.enabled", havingValue = "false", matchIfMissing = true)
@Component
public class InterBoletoStrategy implements BankBoletoStrategy {
    
    @Value("${bank.inter.api.url}")
    private String apiUrl;
    
    @Value("${bank.inter.api.oauth-url}")
    private String oauthUrl;
    
    @Value("${bank.inter.client.id}")
    private String clientId;
    
    @Value("${bank.inter.client.secret}")
    private String clientSecret;
    
    @Value("${bank.inter.scopes}")
    private String scopes;
    
    private static final int FETCH_ATTEMPTS = 3;
    
    /** Situations in which the boleto can no longer be paid. */
    private static final Set<String> CLOSED_SITUATIONS =
        Set.of("RECEBIDO", "MARCADO_RECEBIDO", "CANCELADO", "EXPIRADO", "FALHA_EMISSAO");
    
    /** Wait between queries while the bank is still processing the boleto. */
    long fetchIntervalMs = 1000;
    
    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    
    private String cachedAccessToken;
    private long tokenExpirationTime;
    
    public InterBoletoStrategy(
        @Qualifier("interRestClient") RestClient restClient,
        ObjectMapper objectMapper
    ) {
        this.restClient = restClient;
        this.objectMapper = objectMapper;
    }
    
    @Override
    public BankApiResponse generateBoleto(BoletoRequest request) {
        try {
            log.info("Gerando boleto no Banco Inter para payment {}", request.getPaymentId());
            
            // 1. Obter token OAuth2
            String accessToken = getAccessToken();
            
            // 2. Montar payload específico do Banco Inter
            Map<String, Object> payload = buildInterPayload(request);
            
            // 3. Fazer requisição para API do Inter
            String responseBody = restClient.post()
                .uri(apiUrl + "/cobranca/v3/cobrancas")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                .header(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE)
                .body(payload)
                .retrieve()
                .body(String.class);
            
            // 4. A emissão é assíncrona: a resposta traz só o código da solicitação
            JsonNode codeNode = objectMapper.readTree(responseBody).get("codigoSolicitacao");
            if (codeNode == null || codeNode.asText().isBlank()) {
                throw new BoletoGenerationException("Resposta do Banco Inter sem codigoSolicitacao");
            }
            return fetchIssuedBoleto(codeNode.asText(), responseBody, accessToken);
            
        } catch (Exception e) {
            log.error("Erro ao gerar boleto no Banco Inter para payment {}", request.getPaymentId(), e);
            return BankApiResponse.builder()
                .success(false)
                .errorMessage("Erro ao gerar boleto: " + e.getMessage())
                .build();
        }
    }
    
    private String getAccessToken() {
        // Verificar se o token em cache ainda é válido
        if (cachedAccessToken != null && System.currentTimeMillis() < tokenExpirationTime) {
            return cachedAccessToken;
        }
        
        try {
            log.info("Obtendo novo token OAuth2 do Banco Inter");
            
            // As credenciais vão no corpo do formulário
            MultiValueMap<String, String> body = new LinkedMultiValueMap<>();
            body.add("client_id", clientId);
            body.add("client_secret", clientSecret);
            body.add("grant_type", "client_credentials");
            body.add("scope", scopes);
            
            // Fazer requisição OAuth2
            String responseBody = restClient.post()
                .uri(oauthUrl)
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(body)
                .retrieve()
                .body(String.class);
            
            // Parsear resposta
            JsonNode jsonResponse = objectMapper.readTree(responseBody);
            cachedAccessToken = jsonResponse.get("access_token").asText();
            int expiresIn = jsonResponse.get("expires_in").asInt();
            
            // Renovar token 5 minutos antes de expirar
            tokenExpirationTime = System.currentTimeMillis() + ((expiresIn - 300) * 1000L);
            
            log.info("Token OAuth2 obtido com sucesso. Válido por {} segundos", expiresIn);
            return cachedAccessToken;
            
        } catch (Exception e) {
            log.error("Erro ao obter token OAuth2 do Banco Inter", e);
            throw new BoletoGenerationException("Erro ao autenticar com Banco Inter", e);
        }
    }
    
    private Map<String, Object> buildInterPayload(BoletoRequest request) {
        Map<String, Object> payload = new HashMap<>();
        
        // Número do documento (identificador único)
        payload.put("seuNumero", String.valueOf(request.getPaymentId()));
        
        // Valor nominal
        payload.put("valorNominal", request.getAmount());
        
        // Data de vencimento (formato YYYY-MM-DD)
        payload.put("dataVencimento", request.getDueDate().format(DateTimeFormatter.ISO_LOCAL_DATE));
        
        // Dias para baixa automática (após vencimento)
        payload.put("numDiasAgenda", 60);
        
        // Dados do pagador
        Map<String, Object> pagador = new HashMap<>();
        String document = request.getPayerDocument().replaceAll("\\D", "");
        pagador.put("cpfCnpj", document);
        pagador.put("tipoPessoa", document.length() == 14 ? "JURIDICA" : "FISICA");
        pagador.put("nome", request.getPayerName());
        PhoneNormalizer.normalize(request.getPayerPhone()).ifPresent(phone -> { // 55 + DDD + número
            pagador.put("ddd", phone.substring(2, 4));
            pagador.put("telefone", phone.substring(4));
        });
        payload.put("pagador", pagador);
        
        // Mensagem no boleto
        if (request.getDescription() != null && !request.getDescription().isEmpty()) {
            Map<String, String> mensagem = new HashMap<>();
            mensagem.put("linha1", request.getDescription());
            payload.put("mensagem", mensagem);
        }
        
        // Multa (se configurada)
        if (request.getLateFeeRate() != null && request.getLateFeeRate().compareTo(BigDecimal.ZERO) > 0) {
            Map<String, Object> multa = new HashMap<>();
            multa.put("codigo", "PERCENTUAL");
            multa.put("taxa", request.getLateFeeRate().multiply(BigDecimal.valueOf(100))); // Converter para percentual
            payload.put("multa", multa);
        }
        
        // Juros/Mora (se configurado)
        if (request.getMonthlyInterestRate() != null && request.getMonthlyInterestRate().compareTo(BigDecimal.ZERO) > 0) {
            Map<String, Object> mora = new HashMap<>();
            mora.put("codigo", "TAXAMENSAL");
            mora.put("taxa", request.getMonthlyInterestRate().multiply(BigDecimal.valueOf(100))); // Converter para percentual
            payload.put("mora", mora);
        }
        
        return payload;
    }
    
    /**
     * Queries the boleto just issued to get its number, barcode and digitable line.
     * From here on the boleto exists at the bank, so a query failure must NOT be reported as an error:
     * a retry would issue a second charge. The request code is always kept as the bank id.
     */
    private BankApiResponse fetchIssuedBoleto(String requestCode, String issueResponse, String accessToken) {
        String rawResponse = issueResponse;
        for (int attempt = 1; attempt <= FETCH_ATTEMPTS; attempt++) {
            try {
                Thread.sleep(fetchIntervalMs);
                String body = restClient.get()
                    .uri(apiUrl + "/cobranca/v3/cobrancas/{codigo}", requestCode)
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                    .retrieve()
                    .body(String.class);
                JsonNode json = objectMapper.readTree(body);
                rawResponse = body;
                
                if ("FALHA_EMISSAO".equals(json.path("cobranca").path("situacao").asText())) {
                    return BankApiResponse.builder()
                        .success(false)
                        .rawResponse(body)
                        .errorMessage("Banco Inter informou falha na emissão (solicitação " + requestCode + ")")
                        .build();
                }
                
                JsonNode boleto = json.path("boleto");
                if (boleto.hasNonNull("linhaDigitavel")) {
                    return BankApiResponse.builder()
                        .success(true)
                        .bankBoletoId(requestCode)
                        .barcode(boleto.path("codigoBarras").asText(null))
                        .digitableLine(boleto.path("linhaDigitavel").asText())
                        .rawResponse(body)
                        .build();
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            } catch (Exception e) {
                log.warn("Falha ao consultar a cobrança {} (tentativa {}): {}", requestCode, attempt, e.getMessage());
            }
        }
        log.warn("Cobrança {} emitida, mas o código de barras ainda não está disponível", requestCode);
        return BankApiResponse.builder()
            .success(true)
            .bankBoletoId(requestCode)
            .rawResponse(rawResponse)
            .build();
    }
    
    @Override
    public void cancelBoleto(String bankBoletoId) {
        if (MockBoletoStrategy.isMockId(bankBoletoId)) {
            return; // fictitious boleto, unknown to the bank
        }
        try {
            String accessToken = getAccessToken();
            String body = restClient.get()
                .uri(apiUrl + "/cobranca/v3/cobrancas/{codigo}", bankBoletoId)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                .retrieve()
                .body(String.class);
            String situation = objectMapper.readTree(body).path("cobranca").path("situacao").asText();
            if (CLOSED_SITUATIONS.contains(situation)) {
                log.info("Cobrança {} já está encerrada no banco ({})", bankBoletoId, situation);
                return;
            }
            restClient.post()
                .uri(apiUrl + "/cobranca/v3/cobrancas/{codigo}/cancelar", bankBoletoId)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("motivoCancelamento", "Cobranca excluida no sistema"))
                .retrieve()
                .toBodilessEntity();
            log.info("Cobrança {} cancelada no Banco Inter", bankBoletoId);
        } catch (Exception e) {
            log.error("Erro ao cancelar a cobrança {} no Banco Inter", bankBoletoId, e);
            throw new BoletoCancellationException("Não foi possível cancelar um boleto no Banco Inter. "
                + "Nada foi alterado. Tente novamente em alguns minutos.", e);
        }
    }
    
    @Override
    public BankType getSupportedBank() {
        return BankType.INTER;
    }
}
