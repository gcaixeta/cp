package dev.gustavorosa.cpsystem.repository;

import dev.gustavorosa.cpsystem.model.ContractTermination;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ContractTerminationRepository extends JpaRepository<ContractTermination, Long> {
}
