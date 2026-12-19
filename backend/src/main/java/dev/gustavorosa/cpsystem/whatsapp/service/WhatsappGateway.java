package dev.gustavorosa.cpsystem.whatsapp.service;

/** Outbound port for sending WhatsApp messages (reserved for future automatic sending). */
public interface WhatsappGateway {

    /** @param phone canonical E.164 digits without '+' */
    void sendText(String phone, String text);
}
