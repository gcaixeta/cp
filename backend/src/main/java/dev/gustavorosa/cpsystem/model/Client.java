package dev.gustavorosa.cpsystem.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "clients")
public class Client {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(nullable = false)
    private String address;

    @Column(length = 15)
    private String phone;

    @Column(nullable = false, length = 14, unique = true)
    private String document;

    @Column(length = 100)
    private String bank;

    @Column(name = "late_fee_rate", precision = 10, scale = 4)
    private BigDecimal lateFeeRate;

    @Column(name = "monthly_interest_rate", precision = 10, scale = 4)
    private BigDecimal monthlyInterestRate;

    /** End of the contract between the CP and this client. */
    @Column(name = "contract_end_date")
    private LocalDate contractEndDate;

    /** Day 30 of the month before the contract ends, or the last day of February. Null without an end date. */
    @JsonIgnore
    public LocalDate getContractNoticeDate() {
        if (contractEndDate == null) {
            return null;
        }
        YearMonth previous = YearMonth.from(contractEndDate).minusMonths(1);
        return previous.atDay(Math.min(30, previous.lengthOfMonth()));
    }

}