# Monitoramento do WhatsApp

Registra os contatos feitos manualmente com devedores em atraso. O sistema não envia mensagens nem grava o texto delas no banco da aplicação. O fluxo está em [arquitetura.md](arquitetura.md#monitoramento-do-whatsapp).

> A Evolution API **não é oficial** e simula o WhatsApp Web. Há risco de bloqueio do número.

## Configurar

1. Preencha no `.env`. Gere cada valor com `openssl rand -hex 32`:

   ```bash
   EVOLUTION_API_KEY=...
   EVOLUTION_WEBHOOK_TOKEN=...
   EVOLUTION_DB_PASSWORD=...
   ```

2. Suba os serviços com `./scripts/docker-manage.sh deploy`.
3. No servidor, execute `./scripts/whatsapp-setup.sh`. Ele cria a instância, configura o webhook e gera o QR code. Pode ser repetido sem problema. Requer `curl`; com `jq` e `qrencode`, o QR aparece no terminal.

## Parear o celular

```mermaid
sequenceDiagram
    actor A as Administrador
    participant S as whatsapp-setup.sh
    participant E as Evolution API
    participant C as Celular

    A->>S: Executa na VPS
    S->>E: Cria a instância e o webhook
    S->>E: Pede a conexão
    E-->>S: QR code, válido por cerca de 60 s
    A->>C: Aparelhos conectados, Conectar aparelho
    C->>E: Lê o QR code
    A->>S: Executa de novo
    S-->>A: WhatsApp já conectado
```

Se preferir ler o QR no navegador, abra um túnel e acesse `http://localhost:8081/manager`:

```bash
ssh -L 8081:localhost:8081 usuario@vps
```

## Manutenção

- **Desconectou:** execute o script e pareie de novo.
- **Não apague** o volume `evolution_instances`: ele guarda a sessão.
- **Atualizar a versão:** mude `EVOLUTION_IMAGE_TAG` e teste antes, porque o formato do webhook pode mudar.

## Uma mensagem não apareceu?

Ela só é registrada se todas estas condições forem verdadeiras:

- a conversa é individual, não de grupo;
- o telefone do contrato é um número brasileiro válido e igual ao da conversa (com ou sem o nono dígito);
- o contrato tinha uma parcela `OVERDUE` **no momento da mensagem**. O status muda no job das 02:00, então uma parcela vencida ontem só conta depois dele.
