package dev.gustavorosa.cpsystem.service;

import dev.gustavorosa.cpsystem.api.request.CreatePaymentGroupRequest;
import dev.gustavorosa.cpsystem.api.request.UpdatePaymentGroupRequest;
import dev.gustavorosa.cpsystem.api.response.PaymentGroupDetailsResponse;
import dev.gustavorosa.cpsystem.api.response.PaymentGroupResponse;
import dev.gustavorosa.cpsystem.boleto.model.BankType;
import dev.gustavorosa.cpsystem.boleto.service.BoletoService;
import dev.gustavorosa.cpsystem.exception.PaymentNotFoundException;
import dev.gustavorosa.cpsystem.model.Client;
import dev.gustavorosa.cpsystem.model.Payment;
import dev.gustavorosa.cpsystem.model.PaymentGroup;
import dev.gustavorosa.cpsystem.model.PaymentStatus;
import dev.gustavorosa.cpsystem.model.factory.PaymentGroupFactory;
import dev.gustavorosa.cpsystem.repository.PaymentGroupRepository;
import dev.gustavorosa.cpsystem.repository.PaymentRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;

@Slf4j
@Service
public class PaymentGroupService {

    @Autowired
    private PaymentRepository paymentRepository;
    @Autowired
    private PaymentGroupRepository paymentGroupRepository;
    @Autowired
    private PaymentGroupFactory paymentGroupFactory;
    @Autowired
    private BoletoService boletoService;

    public List<PaymentGroupResponse> findAllPaymentGroups(Long clientId) {
        List<PaymentGroup> groups;
        if (clientId != null) {
            groups = paymentGroupRepository.findByClientId(clientId);
        } else {
            groups = paymentGroupRepository.findAll();
        }

        return groups.stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public PaymentGroupDetailsResponse findPaymentGroupDetails(Long id) {
        PaymentGroup group = paymentGroupRepository.findById(id)
                .orElseThrow(() -> new PaymentNotFoundException("Contrato não encontrado."));
        List<Payment> payments = paymentRepository.findByPaymentGroupId(id).stream()
                .sorted(Comparator.comparing(Payment::getDueDate).thenComparing(Payment::getId))
                .toList();
        BigDecimal initialBalance = payments.stream()
                .filter(p -> p.getCreatedByRenegotiation() == null && !p.isTerminationFee())
                .map(Payment::getOriginalValue)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return new PaymentGroupDetailsResponse(toResponse(group, payments), initialBalance,
                payments.stream().map(Payment::toResponse).toList());
    }

    private PaymentGroupResponse toResponse(PaymentGroup group) {
        return toResponse(group, paymentRepository.findByPaymentGroupId(group.getId()));
    }

    private PaymentGroupResponse toResponse(PaymentGroup group, List<Payment> payments) {

        int paidInstallments = (int) payments.stream()
                .filter(p -> p.getPaymentStatus() == PaymentStatus.PAID || p.getPaymentStatus() == PaymentStatus.PAID_LATE)
                .filter(p -> !p.isTerminationFee())
                .count();

        String payerName = payments.isEmpty() ? null : payments.get(0).getPayerName();
        // The first one created has the contract's value; installments of an agreement come later
        BigDecimal monthlyValue = payments.stream()
                .min(Comparator.comparing(Payment::getId, Comparator.nullsLast(Comparator.naturalOrder())))
                .map(Payment::getOriginalValue)
                .orElse(BigDecimal.ZERO);
        // A renegotiated installment is counted through the ones that replaced it
        int totalInstallments = (int) payments.stream()
                .filter(p -> p.getPaymentStatus() != PaymentStatus.RENEGOTIATED && !p.isTerminationFee())
                .count();
        int openInstallments = (int) payments.stream().filter(Payment::isOpen).count();
        LocalDate today = LocalDate.now();
        List<Payment> future = payments.stream()
                .filter(p -> p.isOpen() && !p.isTerminationFee() && !p.isLateOn(today)).toList();
        List<Payment> overdue = payments.stream()
                .filter(p -> p.isOpen() && !p.isTerminationFee() && p.isLateOn(today)).toList();
        boolean canceled = future.isEmpty()
                && payments.stream().anyMatch(p -> p.getPaymentStatus() == PaymentStatus.CANCELED);

        BigDecimal totalPaid = payments.stream()
                .filter(p -> p.getPaymentStatus() == PaymentStatus.PAID || p.getPaymentStatus() == PaymentStatus.PAID_LATE)
                .map(p -> p.getOverdueValue() != null ? p.getOverdueValue() : p.getOriginalValue())
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal totalOverdue = payments.stream()
                .filter(p -> p.isOpen() && p.isLateOn(today))
                .map(p -> p.amountDueOn(today))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal totalRemaining = payments.stream()
                .filter(Payment::isOpen)
                .map(p -> p.amountDueOn(today))
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        return new PaymentGroupResponse(
                group.getId(),
                group.getGroupName(),
                payerName,
                group.getClient().getName(),
                group.getClient().getId(),
                group.getPayerDocument(),
                group.getPayerPhone(),
                payments.isEmpty() ? group.getTotalInstallments() : totalInstallments,
                paidInstallments,
                openInstallments,
                future.size(),
                amountDue(future, today),
                overdue.size(),
                amountDue(overdue, today),
                canceled,
                group.getLateFeeRate(),
                group.getMonthlyInterestRate(),
                monthlyValue,
                totalPaid,
                totalOverdue,
                totalRemaining,
                group.getCreationDate(),
                group.getObservation()
        );
    }

    private static BigDecimal amountDue(List<Payment> payments, LocalDate date) {
        return payments.stream().map(p -> p.amountDueOn(date)).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    /** Corrects the payer's data; the new phone is used from now on to match WhatsApp contacts. */
    @Transactional
    public PaymentGroupResponse updatePaymentGroup(Long id, UpdatePaymentGroupRequest request) {
        PaymentGroup group = paymentGroupRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Payment group with id " + id + " not found"));

        if (request.payerPhone() != null) {
            group.setPayerPhone(request.payerPhone().isBlank() ? null : request.payerPhone());
        }
        if (request.observation() != null) {
            group.setObservation(request.observation().isBlank() ? null : request.observation());
        }
        paymentGroupRepository.save(group);

        if (request.payerName() != null) {
            List<Payment> payments = paymentRepository.findByPaymentGroupId(id);
            payments.forEach(p -> p.setPayerName(request.payerName().trim()));
            paymentRepository.saveAll(payments);
        }
        return toResponse(group);
    }

    /** Boletos are cancelled at the bank first: if it refuses, nothing is deleted. */
    @Transactional
    public void deletePaymentGroup(Long id) {
        PaymentGroup group = paymentGroupRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Payment group with id " + id + " not found"));

        boletoService.cancelBoletosOfPaymentGroup(id);

        List<Payment> payments = paymentRepository.findByPaymentGroupId(id);
        paymentRepository.deleteAll(payments);
        paymentGroupRepository.delete(group);
    }

    @Transactional
    public void createPaymentGroup(CreatePaymentGroupRequest request) {
        PaymentGroup newPaymentGroup = paymentGroupFactory.buildPaymentGroup(request);
        paymentGroupRepository.save(newPaymentGroup);

        List<Payment> paymentList = paymentGroupFactory.buildPaymentList(newPaymentGroup, request);
        List<Payment> savedPayments = paymentRepository.saveAll(paymentList);

        // NOVO: Gerar boletos se solicitado
        if (Boolean.TRUE.equals(request.generateBoletos())) {
            BankType bankType = determineBankType(newPaymentGroup.getClient());
            
            log.info("Gerando boletos para {} pagamentos do grupo {}", 
                savedPayments.size(), newPaymentGroup.getId());
            
            savedPayments.forEach(payment -> {
                try {
                    boletoService.generateBoletoForPayment(payment.getId(), bankType);
                    log.info("Boleto gerado com sucesso para payment {}", payment.getId());
                } catch (Exception e) {
                    log.error("Erro ao gerar boleto para payment {}", payment.getId(), e);
                    // Continua sem falhar toda a operação
                }
            });
        }
    }

    private BankType determineBankType(Client client) {
        // Lógica para determinar banco baseado no client.bank
        // Por enquanto, retornar INTER como padrão
        if (client.getBank() != null) {
            String bankName = client.getBank().toUpperCase();
            if (bankName.contains("INTER")) {
                return BankType.INTER;
            } else if (bankName.contains("ITAU") || bankName.contains("ITAÚ")) {
                return BankType.ITAU;
            } else if (bankName.contains("BRADESCO")) {
                return BankType.BRADESCO;
            } else if (bankName.contains("BRASIL")) {
                return BankType.BANCO_DO_BRASIL;
            }
        }
        
        // Padrão: Banco Inter
        return BankType.INTER;
    }
}
