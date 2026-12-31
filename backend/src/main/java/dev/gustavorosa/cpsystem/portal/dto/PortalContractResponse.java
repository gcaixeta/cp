package dev.gustavorosa.cpsystem.portal.dto;

import java.util.List;

/** A payer's contract with every installment, oldest due date first. */
public record PortalContractResponse(Long id, String contractName, String payerName, List<PortalPaymentResponse> payments) {
}
