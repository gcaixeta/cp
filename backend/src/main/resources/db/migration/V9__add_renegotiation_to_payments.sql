-- Parcela criada em uma renegociação aponta para a parcela original, que é mantida.
ALTER TABLE payments ADD COLUMN renegotiated_from BIGINT;
ALTER TABLE payments ADD CONSTRAINT fk_payment_renegotiated_from
    FOREIGN KEY (renegotiated_from) REFERENCES payments(id) ON DELETE SET NULL;
CREATE INDEX idx_payments_renegotiated_from ON payments(renegotiated_from);

-- Quando e por que a parcela foi renegociada ou cancelada.
ALTER TABLE payments ADD COLUMN closed_at DATE;
ALTER TABLE payments ADD COLUMN closed_reason VARCHAR(400);

-- Previsão de pagamento informada pelo pagador.
ALTER TABLE payments ADD COLUMN expected_payment_date DATE;
