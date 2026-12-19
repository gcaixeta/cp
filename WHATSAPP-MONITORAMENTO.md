# Monitoramento de WhatsApp (Evolution API)

Monitora as mensagens enviadas manualmente, pelo WhatsApp, a clientes em atraso. A Evolution API (API **não oficial**, baseada em WhatsApp Web) envia webhooks `MESSAGES_UPSERT` e `MESSAGES_UPDATE` ao backend (`POST /v1/whatsapp/webhook`). O texto das mensagens não é armazenado. Há risco de bloqueio do número por ser API não oficial.

## Serviços (docker-compose)

- `evolution-api`: imagem `evoapicloud/evolution-api` (tag em `EVOLUTION_IMAGE_TAG`). Sem porta pública; publicada apenas em `127.0.0.1:8081`.
- `evolution-postgres`: Postgres dedicado (isolado do banco da aplicação).
- `evolution-redis`: cache.
- Volumes: `evolution_instances`, `evolution_postgres_data`, `evolution_redis_data` (a sessão do WhatsApp fica em volume; não apague para não precisar parear de novo).

## Configuração

1. No `.env`, preencha (ver `env.example`): `EVOLUTION_API_KEY`, `EVOLUTION_WEBHOOK_TOKEN`, `EVOLUTION_DB_PASSWORD` (`openssl rand -hex 32`). `EVOLUTION_INSTANCE` padrão: `cp-cobranca`.
2. Suba o stack: `docker compose up -d`.
3. Execute `./scripts/whatsapp-setup.sh` (requer `curl`; `jq` e `qrencode` opcionais). Ele cria a instância, configura o webhook com o header `X-Webhook-Token` e gera o QR code. É idempotente.

O webhook global da Evolution fica desligado porque não permite header customizado; o webhook por instância é configurado pelo script.

## Pareamento

1. No servidor, abra túnel: `ssh -L 8081:localhost:8081 usuario@vps`.
2. Rode o script e escaneie o QR (ou use `http://localhost:8081/manager`) em WhatsApp > Aparelhos conectados > Conectar um aparelho.
3. Rode o script de novo: deve indicar "WhatsApp já conectado".

O QR expira em cerca de 60 segundos; execute o script novamente para gerar outro.

## Observações

- Atualizações da imagem: altere `EVOLUTION_IMAGE_TAG` e teste antes; mudanças de formato do webhook podem afetar o backend.
- Se o WhatsApp desconectar, repita o pareamento.
