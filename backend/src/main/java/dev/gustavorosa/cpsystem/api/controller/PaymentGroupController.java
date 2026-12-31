package dev.gustavorosa.cpsystem.api.controller;

import dev.gustavorosa.cpsystem.api.request.CancelPaymentGroupRequest;
import dev.gustavorosa.cpsystem.api.request.CreatePaymentGroupRequest;
import dev.gustavorosa.cpsystem.api.request.RenegotiateRequest;
import dev.gustavorosa.cpsystem.api.request.UpdatePaymentGroupRequest;
import jakarta.validation.Valid;
import dev.gustavorosa.cpsystem.api.response.PaymentGroupDetailsResponse;
import dev.gustavorosa.cpsystem.api.response.PaymentGroupResponse;
import dev.gustavorosa.cpsystem.api.response.PaymentResponse;
import dev.gustavorosa.cpsystem.service.PaymentGroupService;
import dev.gustavorosa.cpsystem.service.PaymentRenegotiationService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("v1/payment-group")
@Slf4j
public class PaymentGroupController {

    @Autowired
    private PaymentGroupService paymentGroupService;

    @Autowired
    private PaymentRenegotiationService renegotiationService;

    @GetMapping
    public List<PaymentGroupResponse> findAllPaymentGroups(@RequestParam(required = false) Long clientId) {
        log.info("[Entry - PaymentGroupController.findAllPaymentGroups] - Listing payment groups, clientId={}", clientId);
        List<PaymentGroupResponse> groups = paymentGroupService.findAllPaymentGroups(clientId);
        log.info("[Exit - PaymentGroupController.findAllPaymentGroups] - Found {} payment groups", groups.size());
        return groups;
    }

    @GetMapping("/{id}")
    public PaymentGroupDetailsResponse findPaymentGroup(@PathVariable Long id) {
        log.info("[Entry - PaymentGroupController.findPaymentGroup] - Fetching payment group with id: {}", id);
        PaymentGroupDetailsResponse details = paymentGroupService.findPaymentGroupDetails(id);
        log.info("[Exit - PaymentGroupController.findPaymentGroup] - Payment group {} has {} payments", id, details.payments().size());
        return details;
    }

    @PutMapping("/{id}")
    public PaymentGroupResponse updatePaymentGroup(@PathVariable Long id, @Valid @RequestBody UpdatePaymentGroupRequest request) {
        log.info("[Entry - PaymentGroupController.updatePaymentGroup] - Updating payment group with id: {}", id);
        PaymentGroupResponse updated = paymentGroupService.updatePaymentGroup(id, request);
        log.info("[Exit - PaymentGroupController.updatePaymentGroup] - Payment group updated successfully");
        return updated;
    }

    @PostMapping("/{id}/renegotiate")
    public List<PaymentResponse> renegotiate(@PathVariable Long id, @Valid @RequestBody RenegotiateRequest request) {
        log.info("[Entry - PaymentGroupController.renegotiate] - Renegotiating payment group {}: {}", id, request);
        List<PaymentResponse> installments = renegotiationService.renegotiate(id, request);
        log.info("[Exit - PaymentGroupController.renegotiate] - Payment group {} now has {} new installments", id, installments.size());
        return installments;
    }

    @PostMapping("/{id}/cancel")
    public ResponseEntity<Void> cancelPaymentGroup(@PathVariable Long id, @Valid @RequestBody CancelPaymentGroupRequest request) {
        log.info("[Entry - PaymentGroupController.cancelPaymentGroup] - Cancelling payment group with id: {}", id);
        renegotiationService.cancelPaymentGroup(id, request);
        log.info("[Exit - PaymentGroupController.cancelPaymentGroup] - Payment group cancelled successfully");
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deletePaymentGroup(@PathVariable Long id) {
        log.info("[Entry - PaymentGroupController.deletePaymentGroup] - Deleting payment group with id: {}", id);
        paymentGroupService.deletePaymentGroup(id);
        log.info("[Exit - PaymentGroupController.deletePaymentGroup] - Payment group deleted successfully");
        return ResponseEntity.noContent().build();
    }

    @PostMapping
    public ResponseEntity<Void> createPaymentGroup(@Valid @RequestBody CreatePaymentGroupRequest request) {
        log.info("[Entry - PaymentGroupController.createPaymentGroup] - Creating payment group: {}", request);
        paymentGroupService.createPaymentGroup(request);
        log.info("[Exit - PaymentGroupController.createPaymentGroup] - Payment group created successfully");
        return ResponseEntity.ok().build();
    }
}
