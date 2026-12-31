package dev.gustavorosa.cpsystem.portal.controller;

import dev.gustavorosa.cpsystem.portal.dto.*;
import dev.gustavorosa.cpsystem.portal.service.ClientAccessService;
import dev.gustavorosa.cpsystem.portal.service.PortalService;
import dev.gustavorosa.cpsystem.portal.service.PortalService.Basis;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.time.YearMonth;
import java.util.List;

/** The CP's side: who can access each client's area, and a preview of what they see. */
@RestController
@RequestMapping("/v1/client/{clientId}")
@RequiredArgsConstructor
public class ClientAccessController {

    private final ClientAccessService accessService;
    private final PortalService portalService;

    @GetMapping("/access")
    public List<ClientAccessResponse> list(@PathVariable Long clientId) {
        return accessService.list(clientId);
    }

    @PostMapping("/access")
    @ResponseStatus(HttpStatus.CREATED)
    public InviteResponse create(@PathVariable Long clientId, @Valid @RequestBody CreateClientAccessRequest request) {
        return accessService.create(clientId, request.name());
    }

    @PostMapping("/access/{accessId}/invite")
    public InviteResponse renewInvite(@PathVariable Long clientId, @PathVariable Long accessId) {
        return accessService.renewInvite(clientId, accessId);
    }

    @PostMapping("/access/{accessId}/block")
    public ClientAccessResponse block(@PathVariable Long clientId, @PathVariable Long accessId) {
        return accessService.block(clientId, accessId);
    }

    @PostMapping("/access/{accessId}/unblock")
    public ClientAccessResponse unblock(@PathVariable Long clientId, @PathVariable Long accessId) {
        return accessService.unblock(clientId, accessId);
    }

    @GetMapping("/portal-preview/summary")
    public PortalSummaryResponse summary(@PathVariable Long clientId,
                                         @RequestParam(required = false) @DateTimeFormat(pattern = "yyyy-MM") YearMonth month) {
        return portalService.summary(clientId, PortalController.orCurrent(month));
    }

    @GetMapping("/portal-preview/payments")
    public List<PortalPaymentResponse> payments(@PathVariable Long clientId,
                                                @RequestParam(required = false) @DateTimeFormat(pattern = "yyyy-MM") YearMonth month,
                                                @RequestParam(defaultValue = "DUE") Basis basis) {
        return portalService.payments(clientId, PortalController.orCurrent(month), basis);
    }

    @GetMapping("/portal-preview/contracts/{contractId}")
    public PortalContractResponse contract(@PathVariable Long clientId, @PathVariable Long contractId) {
        return portalService.contract(clientId, contractId);
    }

    @GetMapping("/portal-preview/contacts")
    public PortalContactsResponse contacts(@PathVariable Long clientId,
                                           @RequestParam(required = false) @DateTimeFormat(pattern = "yyyy-MM") YearMonth month,
                                           @RequestParam(required = false) Long contractId,
                                           @RequestParam(defaultValue = "0") int page) {
        return portalService.contacts(clientId, month, contractId, page);
    }
}
