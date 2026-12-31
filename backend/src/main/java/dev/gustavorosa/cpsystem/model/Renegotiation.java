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

    @Column(name = "total_value", nullable = false)
    private BigDecimal totalValue;

    @Column(length = 400)
    private String reason;
}
