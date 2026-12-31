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
| Banco do cliente sem suporte (Itaú, Bradesco, Banco do Brasil) | O contrato é criado e o boleto fica com `ERROR` |
| Faltam dados do pagador | O contrato é criado, sem registro de boleto; o motivo fica no log |
| Boleto emitido, mas a consulta do código de barras falha | Fica `GENERATED` sem código de barras. Não é `ERROR` para evitar uma segunda cobrança |

Ao excluir um contrato ou cliente, os boletos em aberto são cancelados antes no banco. Se o banco não confirmar, a exclusão é interrompida; os que já foram cancelados ficam como `CANCELLED` e não são enviados de novo na próxima tentativa.

O `bank_boleto_id` guarda o `codigoSolicitacao` do Inter, usado para localizar a cobrança no banco.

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
- **O endereço do pagador não é enviado**, porque o sistema não o cadastra. O SDK oficial do Inter envia endereço, cidade, UF e CEP, e o banco provavelmente recusará a emissão sem eles.
- A integração segue o [SDK oficial](https://github.com/inter-co/pj-sdk-python), mas ainda não foi testada com credenciais reais. Valide no sandbox antes de usar em produção.

## Adicionar um banco

1. Crie uma classe `@Component` que implemente `BankBoletoStrategy`, em `boleto/service/strategy/`.
2. Retorne o `BankType` correspondente em `getSupportedBank()`. A `BankStrategyFactory` a registra sozinha.
3. Adicione as configurações em `application-*.yaml` e no `docker-compose.yml`.

O banco é escolhido pelo campo **banco** do cadastro do cliente. Se estiver vazio ou não for reconhecido, usa o Inter.
