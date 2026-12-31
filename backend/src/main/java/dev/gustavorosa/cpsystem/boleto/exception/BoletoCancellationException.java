package dev.gustavorosa.cpsystem.boleto.exception;

public class BoletoCancellationException extends RuntimeException {
    public BoletoCancellationException(String message) {
        super(message);
    }

    public BoletoCancellationException(String message, Throwable cause) {
        super(message, cause);
    }
}
