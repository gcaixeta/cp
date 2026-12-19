package dev.gustavorosa.cpsystem.whatsapp.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;

@Data
@ConfigurationProperties(prefix = "whatsapp")
public class WhatsappProperties {
    private String apiUrl;
    private String apiKey;
    private String instance;
    private String webhookToken;
}
