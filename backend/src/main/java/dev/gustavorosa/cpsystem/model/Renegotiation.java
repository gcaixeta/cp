package dev.gustavorosa.cpsystem.model;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;

/** An agreement that replaced everything open in a contract by new installments. */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "renegotiations")
public class Renegotiation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "payment_group", nullable = false)
    private PaymentGroup paymentGroup;

    @Column(name = "agreement_date", nullable = false)
    private LocalDate agreementDate;

    /** What was owed on the day, late fee and interest included. */
    @Column(name = "balance_value", nullable = false)
    private BigDecimal balanceValue;

    /** What was agreed; may be more or less than the balance. */
    @Column(name = "total_value", nullable = false)
    private BigDecimal totalValue;

    /** Rates of the installments of the agreement, instead of the contract's. */
    @Column(name = "late_fee_rate", precision = 10, scale = 4)
    private BigDecimal lateFeeRate;

    @Column(name = "monthly_interest_rate", precision = 10, scale = 4)
    private BigDecimal monthlyInterestRate;

    @Column(length = 400)
    private String reason;
}
