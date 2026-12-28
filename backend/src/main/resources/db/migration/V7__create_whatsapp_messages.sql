CREATE TABLE whatsapp_messages (
    id BIGSERIAL PRIMARY KEY,
    external_id VARCHAR(100) NOT NULL UNIQUE,
    phone VARCHAR(20) NOT NULL,
    payment_group_id BIGINT,
    direction VARCHAR(10) NOT NULL,
    status VARCHAR(20) NOT NULL,
    origin VARCHAR(20) NOT NULL DEFAULT 'MANUAL',
    sent_at TIMESTAMP WITH TIME ZONE NOT NULL,
    delivered_at TIMESTAMP WITH TIME ZONE,
    read_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_whatsapp_messages_payment_group FOREIGN KEY (payment_group_id)
        REFERENCES payment_groups(id) ON DELETE SET NULL
);

CREATE INDEX idx_whatsapp_messages_group_sent_at ON whatsapp_messages(payment_group_id, sent_at);
CREATE INDEX idx_whatsapp_messages_phone ON whatsapp_messages(phone);

ALTER TABLE payment_groups ADD COLUMN payer_phone_e164 VARCHAR(20);

-- Best-effort backfill: canonical E.164 without '+' (55 + DDD + 9 + 8 digits for mobiles)
UPDATE payment_groups pg
SET payer_phone_e164 = CASE
    WHEN length(s.n) = 11 AND substr(s.n, 3, 1) = '9' THEN '55' || s.n
    WHEN length(s.n) = 10 AND substr(s.n, 3, 1) BETWEEN '6' AND '9' THEN '55' || substr(s.n, 1, 2) || '9' || substr(s.n, 3)
    WHEN length(s.n) = 10 AND substr(s.n, 3, 1) BETWEEN '2' AND '5' THEN '55' || s.n
    WHEN length(s.n) = 13 AND substr(s.n, 1, 2) = '55' AND substr(s.n, 5, 1) = '9' THEN s.n
    WHEN length(s.n) = 12 AND substr(s.n, 1, 2) = '55' AND substr(s.n, 5, 1) BETWEEN '6' AND '9' THEN substr(s.n, 1, 4) || '9' || substr(s.n, 5)
    WHEN length(s.n) = 12 AND substr(s.n, 1, 2) = '55' AND substr(s.n, 5, 1) BETWEEN '2' AND '5' THEN s.n
    ELSE NULL
END
FROM (
    SELECT id, ltrim(regexp_replace(payer_phone, '[^0-9]', '', 'g'), '0') AS n
    FROM payment_groups
    WHERE payer_phone IS NOT NULL
) s
WHERE pg.id = s.id;

CREATE INDEX idx_payment_groups_payer_phone_e164 ON payment_groups(payer_phone_e164);
