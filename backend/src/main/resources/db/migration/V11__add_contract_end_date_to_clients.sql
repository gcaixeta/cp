-- Vencimento do contrato entre a CP e o cliente. Vazio quando não foi informado.
ALTER TABLE clients ADD COLUMN contract_end_date DATE;
