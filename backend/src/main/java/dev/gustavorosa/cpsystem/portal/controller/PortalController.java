package dev.gustavorosa.cpsystem.portal.controller;

import dev.gustavorosa.cpsystem.portal.dto.*;
import dev.gustavorosa.cpsystem.portal.service.ClientPrincipal;
import dev.gustavorosa.cpsystem.portal.service.PortalService;
import dev.gustavorosa.cpsystem.portal.service.PortalService.Basis;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.YearMonth;
import java.util.List;

/** What a client sees about their own collections. Takes no client id: it comes from the session. */
@RestController
@RequestMapping("/v1/portal")
@RequiredArgsConstructor
public class PortalController {

    private final PortalService portalService;

    @GetMapping("/summary")
    public PortalSummaryResponse summary(@AuthenticationPrincipal ClientPrincipal user,
                                         @RequestParam(required = false) @DateTimeFormat(pattern = "yyyy-MM") YearMonth month) {
        return portalService.summary(user.clientId(), orCurrent(month));
    }

    @GetMapping("/payments")
    public List<PortalPaymentResponse> payments(@AuthenticationPrincipal ClientPrincipal user,
                                                @RequestParam(required = false) @DateTimeFormat(pattern = "yyyy-MM") YearMonth month,
                                                @RequestParam(defaultValue = "DUE") Basis basis) {
        return portalService.payments(user.clientId(), orCurrent(month), basis);
    }

    @GetMapping("/contracts/{contractId}")
    public PortalContractResponse contract(@AuthenticationPrincipal ClientPrincipal user, @PathVariable Long contractId) {
        return portalService.contract(user.clientId(), contractId);
    }

    @GetMapping("/contacts")
    public PortalContactsResponse contacts(@AuthenticationPrincipal ClientPrincipal user,
                                           @RequestParam(required = false) @DateTimeFormat(pattern = "yyyy-MM") YearMonth month,
                                           @RequestParam(required = false) Long contractId,
                                           @RequestParam(defaultValue = "0") int page) {
        return portalService.contacts(user.clientId(), month, contractId, page);
    }

    static YearMonth orCurrent(YearMonth month) {
        return month == null ? YearMonth.now() : month;
    }
}
