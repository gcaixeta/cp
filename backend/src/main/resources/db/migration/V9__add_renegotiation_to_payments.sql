-- Acordo sobre todo o saldo em aberto de um contrato.
CREATE TABLE renegotiations (
    id BIGSERIAL PRIMARY KEY,
    payment_group BIGINT NOT NULL,
    agreement_date DATE NOT NULL,
    -- O total acordado pode ser maior ou menor que o saldo devedor do dia.
    balance_value DECIMAL(12,2) NOT NULL,
    total_value DECIMAL(12,2) NOT NULL,
    reason VARCHAR(400),

    CONSTRAINT fk_renegotiation_payment_group
        FOREIGN KEY (payment_group) REFERENCES payment_groups(id) ON DELETE CASCADE
);
CREATE INDEX idx_renegotiations_payment_group ON renegotiations(payment_group);

-- As parcelas substituídas são mantidas (closed_by), e as do acordo apontam para ele (created_by).
ALTER TABLE payments ADD COLUMN closed_by_renegotiation BIGINT;
ALTER TABLE payments ADD COLUMN created_by_renegotiation BIGINT;
ALTER TABLE payments ADD CONSTRAINT fk_payment_closed_by_renegotiation
    FOREIGN KEY (closed_by_renegotiation) REFERENCES renegotiations(id) ON DELETE SET NULL;
ALTER TABLE payments ADD CONSTRAINT fk_payment_created_by_renegotiation
    FOREIGN KEY (created_by_renegotiation) REFERENCES renegotiations(id) ON DELETE SET NULL;
CREATE INDEX idx_payments_closed_by_renegotiation ON payments(closed_by_renegotiation);
CREATE INDEX idx_payments_created_by_renegotiation ON payments(created_by_renegotiation);

-- Quando e por que a parcela foi renegociada ou cancelada.
ALTER TABLE payments ADD COLUMN closed_at DATE;
ALTER TABLE payments ADD COLUMN closed_reason VARCHAR(400);

-- Previsão de pagamento informada pelo pagador.
ALTER TABLE payments ADD COLUMN expected_payment_date DATE;

-- Cancelamento de contrato com multa de rescisão. A multa é cobrada em uma nova parcela (created_by).
CREATE TABLE contract_terminations (
    id BIGSERIAL PRIMARY KEY,
    payment_group BIGINT NOT NULL,
    termination_date DATE NOT NULL,
    -- Soma das parcelas a vencer canceladas, sobre a qual a multa foi calculada.
    base_value DECIMAL(12,2) NOT NULL,
    fee_rate DECIMAL(10,4) NOT NULL,
    fee_value DECIMAL(12,2) NOT NULL,

    CONSTRAINT fk_contract_termination_payment_group
        FOREIGN KEY (payment_group) REFERENCES payment_groups(id) ON DELETE CASCADE
);
CREATE INDEX idx_contract_terminations_payment_group ON contract_terminations(payment_group);

ALTER TABLE payments ADD COLUMN closed_by_termination BIGINT;
ALTER TABLE payments ADD COLUMN created_by_termination BIGINT;
ALTER TABLE payments ADD CONSTRAINT fk_payment_closed_by_termination
    FOREIGN KEY (closed_by_termination) REFERENCES contract_terminations(id) ON DELETE SET NULL;
ALTER TABLE payments ADD CONSTRAINT fk_payment_created_by_termination
    FOREIGN KEY (created_by_termination) REFERENCES contract_terminations(id) ON DELETE SET NULL;
CREATE INDEX idx_payments_closed_by_termination ON payments(closed_by_termination);
CREATE INDEX idx_payments_created_by_termination ON payments(created_by_termination);
