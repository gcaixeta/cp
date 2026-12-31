package dev.gustavorosa.cpsystem.model;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Cancellation of a contract with a termination fee, which is charged as a new payment. */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "contract_terminations")
public class ContractTermination {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "payment_group", nullable = false)
    private PaymentGroup paymentGroup;

    @Column(name = "termination_date", nullable = false)
    private LocalDate terminationDate;

    /** What the fee was calculated on. */
    @Column(name = "base_value", nullable = false)
    private BigDecimal baseValue;

    @Column(name = "fee_rate", nullable = false, precision = 10, scale = 4)
    private BigDecimal feeRate;

    @Column(name = "fee_value", nullable = false)
    private BigDecimal feeValue;
}
