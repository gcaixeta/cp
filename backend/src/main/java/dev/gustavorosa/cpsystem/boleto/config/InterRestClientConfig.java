package dev.gustavorosa.cpsystem.boleto.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.Resource;
import org.springframework.http.client.ClientHttpRequestFactory;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

import javax.net.ssl.KeyManagerFactory;
import javax.net.ssl.SSLContext;
import java.io.InputStream;
import java.net.http.HttpClient;
import java.security.KeyStore;
import java.time.Duration;

@Slf4j
@Configuration
@ConditionalOnProperty(name = "bank.mock.enabled", havingValue = "false", matchIfMissing = true)
public class InterRestClientConfig {
    
    @Value("${bank.inter.certificate.path}")
    private Resource certificatePath;
    
    @Value("${bank.inter.certificate.password}")
    private String certificatePassword;
    
    @Bean(name = "interRestClient")
    public RestClient interRestClient() {
        try {
            SSLContext sslContext = createSSLContext();
            ClientHttpRequestFactory requestFactory = createRequestFactory(sslContext);
            
            return RestClient.builder()
                .requestFactory(requestFactory)
                .build();
        } catch (Exception e) {
            log.error("Erro ao configurar RestClient para Banco Inter", e);
            // Retorna um RestClient padrão caso o certificado não esteja configurado
            return RestClient.builder().build();
        }
    }
    
    private SSLContext createSSLContext() throws Exception {
        if (certificatePath == null || !certificatePath.exists()) {
            log.warn("Certificado do Banco Inter não encontrado. Usando configuração padrão.");
            return SSLContext.getDefault();
        }
        
        KeyStore keyStore = KeyStore.getInstance("PKCS12");
        try (InputStream inputStream = certificatePath.getInputStream()) {
            keyStore.load(inputStream, certificatePassword.toCharArray());
        }
        
        KeyManagerFactory keyManagerFactory = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
        keyManagerFactory.init(keyStore, certificatePassword.toCharArray());
        
        // null trust managers: the server is validated against Java's default CAs.
        // The .p12 only holds our client certificate.
        SSLContext sslContext = SSLContext.getInstance("TLS");
        sslContext.init(keyManagerFactory.getKeyManagers(), null, null);
        
        return sslContext;
    }
    
    private ClientHttpRequestFactory createRequestFactory(SSLContext sslContext) {
        // The certificate applies to this client only, not to every HTTPS call of the application
        HttpClient httpClient = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .sslContext(sslContext)
            .connectTimeout(Duration.ofSeconds(10))
            .build();
        
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(httpClient);
        factory.setReadTimeout(Duration.ofSeconds(30));
        return factory;
    }
}
