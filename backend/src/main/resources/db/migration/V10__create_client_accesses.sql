-- Acesso de uma pessoa à área do cliente, só para consulta. Um cliente pode ter vários.
CREATE TABLE client_accesses (
    id BIGSERIAL PRIMARY KEY,
    client_id BIGINT NOT NULL,
    name VARCHAR(100) NOT NULL,
    -- Informados pela própria pessoa no primeiro acesso
    email VARCHAR(100) UNIQUE,
    password_hash VARCHAR(100),
    -- Só o hash do convite é guardado; o link aparece uma única vez, ao ser gerado
    invite_token_hash VARCHAR(64) UNIQUE,
    invite_expires_at TIMESTAMP WITH TIME ZONE,
    blocked BOOLEAN NOT NULL DEFAULT FALSE,
    -- Aumenta quando a senha muda ou o acesso é bloqueado, o que encerra as sessões abertas
    session_version INTEGER NOT NULL DEFAULT 0,
    failed_logins INTEGER NOT NULL DEFAULT 0,
    locked_until TIMESTAMP WITH TIME ZONE,
    last_login_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_client_accesses_client FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
);

CREATE INDEX idx_client_accesses_client ON client_accesses(client_id);
