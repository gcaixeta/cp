package dev.gustavorosa.cpsystem.exception;

/** The operation does not apply to the current situation of the payment. The message is shown to the user. */
public class PaymentOperationException extends RuntimeException {
    public PaymentOperationException(String message) {
        super(message);
    }
}
