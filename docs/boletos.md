# Boletos

Os boletos podem ser gerados na criação do contrato (opção "Gerar boletos automaticamente") ou depois, pela [API](api.md#boletos). O fluxo está em [arquitetura.md](arquitetura.md#geração-de-boletos).

## Modos

```mermaid
flowchart TB
    start(["Backend inicia"]) --> q{"bank.mock.enabled"}
    q -->|true| mock["MockBoletoStrategy<br/>boleto fictício"]
    q -->|"false ou ausente"| inter["InterBoletoStrategy"]
    inter --> p{"Perfil"}
    p -->|sandbox| sb["API sandbox"]
    p -->|prod| pr["API de produção"]
```

| Modo | Como ativar | Credenciais | Boleto pagável |
|---|---|---|---|
| Mock | Perfil `local`, ou `BANK_MOCK_ENABLED=true` | Não | Não |
| Sandbox | Perfil `sandbox` | De sandbox | Não |
| Produção | Perfil `prod` | De produção | Sim |

Sem perfil ou com `dev`, defina `BANK_MOCK_ENABLED=true`; caso contrário, o backend usa a estratégia real.

## Credenciais do Banco Inter

No [portal do desenvolvedor](https://developers.bancointer.com.br/), crie uma aplicação com os escopos `boleto-cobranca.read` e `boleto-cobranca.write` e obtenha o Client ID, o Client Secret e o certificado. A aplicação espera um arquivo PKCS12 (`.p12`).

### Produção, com Docker

1. Copie o certificado para `certs/inter-cert.p12`, na raiz do projeto. Ele é montado em `/certs` e precisa ser legível pelo usuário do container.
2. Preencha no `.env`:

   ```bash
   BANK_MOCK_ENABLED=false
   INTER_CLIENT_ID=...
   INTER_CLIENT_SECRET=...
   INTER_CERTIFICATE_PATH=file:/certs/inter-cert.p12
   INTER_CERTIFICATE_PASSWORD=...
   ```

3. Aplique com `./scripts/docker-manage.sh deploy`.

Se o certificado faltar, o backend sobe assim mesmo e registra `Certificado do Banco Inter não encontrado` no log.

### Sandbox, com Maven

O `docker-compose.yml` não repassa as variáveis `INTER_SANDBOX_*`, então use o sandbox direto pelo Maven:

```bash
cd backend
export INTER_SANDBOX_CLIENT_ID=...
export INTER_SANDBOX_CLIENT_SECRET=...
export INTER_SANDBOX_CERTIFICATE_PATH=file:/caminho/inter-sandbox-cert.p12
export INTER_SANDBOX_CERTIFICATE_PASSWORD=...
./mvnw spring-boot:run -Dspring-boot.run.profiles=sandbox
```

As variáveis de banco também são necessárias: veja [desenvolvimento.md](desenvolvimento.md).

## Quando algo falha

| Situação | Resultado |
|---|---|
| O banco recusa ou está fora do ar | O contrato é criado e o boleto fica com `ERROR` e a mensagem do erro |
| Banco do cliente sem suporte (Itaú, Bradesco, Banco do Brasil) | Erro 500, e **o contrato não é criado** |

Para tentar de novo um boleto com `ERROR`:

```bash
curl -X POST http://localhost:8080/v1/boletos/payment/123/retry \
  -H "Authorization: Bearer $TOKEN"
```

Para listar as falhas:

```bash
docker exec cpsystem-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c \
  "SELECT payment_id, error_message, created_at FROM boletos WHERE status = '"'ERROR'"' ORDER BY id DESC LIMIT 20;"'
```

## Limitações

- O frontend ainda não mostra o boleto: código de barras e PDF só estão disponíveis pela API.
- O pagamento do boleto não é detectado. A parcela precisa ser marcada como paga manualmente.
- Multa e juros do boleto vêm do cadastro do **cliente**, enquanto o valor em atraso do sistema usa as taxas do **contrato**. Se forem diferentes, os valores divergem.
- Teste no sandbox antes de emitir em produção. O código espera `nossoNumero` na resposta da emissão, e isso precisa ser confirmado com a versão atual da API do banco.

## Adicionar um banco

1. Crie uma classe `@Component` que implemente `BankBoletoStrategy`, em `boleto/service/strategy/`.
2. Retorne o `BankType` correspondente em `getSupportedBank()`. A `BankStrategyFactory` a registra sozinha.
3. Adicione as configurações em `application-*.yaml` e no `docker-compose.yml`.

O banco é escolhido pelo campo **banco** do cadastro do cliente. Se estiver vazio ou não for reconhecido, usa o Inter.
