package dev.gustavorosa.cpsystem.portal.service;

import lombok.Getter;
import org.springframework.http.HttpStatus;

/** Refused operation on a client access. The message is shown to the user. */
@Getter
public class ClientAccessException extends RuntimeException {

    private final HttpStatus status;

    public ClientAccessException(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }
}
