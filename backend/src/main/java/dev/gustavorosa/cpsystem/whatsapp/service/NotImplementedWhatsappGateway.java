package dev.gustavorosa.cpsystem.whatsapp.service;

import org.springframework.stereotype.Service;

/** Placeholder until automatic sending via Evolution API is implemented. */
@Service
public class NotImplementedWhatsappGateway implements WhatsappGateway {

    @Override
    public void sendText(String phone, String text) {
        throw new UnsupportedOperationException("Automatic WhatsApp sending is not implemented yet");
    }
}
