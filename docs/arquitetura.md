# Arquitetura

Os diagramas usam [Mermaid](https://mermaid.js.org/), que o GitHub renderiza direto na página. Ao mudar um fluxo no código, atualize o diagrama no mesmo PR.

- [Visão geral](#visão-geral)
- [Do commit à produção](#do-commit-à-produção)
- [Backend por dentro](#backend-por-dentro)
- [Modelo de dados](#modelo-de-dados)
- [Fluxos](#fluxos): [autenticação](#autenticação), [área do cliente](#área-do-cliente), [status da parcela](#status-da-parcela), [atualização de atrasos](#atualização-diária-de-atrasos), [boletos](#geração-de-boletos), [WhatsApp](#monitoramento-do-whatsapp), [relatório](#relatório-mensal)

## Visão geral

Tudo roda em uma VPS, com Docker Compose. Só o Nginx fica exposto à internet.

```mermaid
flowchart TB
    user(["Navegador"])
    phone(["Celular da cobrança"])
    admin(["Administrador"])
    wa["WhatsApp"]
    inter["API do Banco Inter"]
    s3[("AWS S3<br/>backups")]

    subgraph vps["VPS: Docker Compose, rede cpsystem-network"]
        nginx["nginx<br/>80 e 443, TLS"]

        subgraph app["Aplicação"]
            frontend["frontend<br/>Next.js :3000"]
            backend["backend<br/>Spring Boot :8080"]
            db[("postgres<br/>PostgreSQL 16")]
        end

        subgraph evo["WhatsApp"]
            evolution["evolution-api<br/>127.0.0.1:8081"]
            evodb[("evolution-postgres")]
            redis[("evolution-redis")]
        end

        subgraph obs["Logs"]
            promtail["promtail"]
            loki[("loki")]
            grafana["grafana<br/>127.0.0.1:3001"]
        end
    end

    user -->|HTTPS| nginx
    nginx -->|"/"| frontend
    nginx -->|"/api/* sem o prefixo /api"| backend
    backend --> db
    backend -->|"OAuth2 + mTLS"| inter
    db -.->|"backup-db.sh via cron"| s3

    phone <--> wa
    wa <--> evolution
    evolution -->|"webhook com X-Webhook-Token"| backend
    evolution --> evodb
    evolution --> redis

    admin -->|"túnel SSH"| grafana
    admin -->|"túnel SSH"| evolution
    promtail -->|"logs de todos os containers"| loki
    grafana --> loki
```

| Serviço | Imagem | Função | Acesso externo |
|---|---|---|---|
| `nginx` | `nginx:alpine` | TLS e roteamento | Portas 80 e 443 |
| `frontend` | `ghcr.io/gcaixeta/cp-frontend` | Interface web | Pelo Nginx |
| `backend` | `ghcr.io/gcaixeta/cp-backend` | API, regras de negócio e jobs | Pelo Nginx, em `/api` |
| `postgres` | `postgres:16-alpine` | Banco da aplicação | Nenhum |
| `evolution-api` | `evoapicloud/evolution-api` | Ponte com o WhatsApp (não oficial) | Túnel SSH, 8081 |
| `evolution-postgres` | `postgres:16-alpine` | Banco da Evolution API | Nenhum |
| `evolution-redis` | `redis:7-alpine` | Cache da Evolution API | Nenhum |
| `promtail` | `grafana/promtail` | Coleta de logs | Nenhum |
| `loki` | `grafana/loki` | Armazenamento de logs | Nenhum |
| `grafana` | `grafana/grafana` | Consulta de logs | Túnel SSH, 3001 |

## Do commit à produção

A VPS não compila nada: só baixa imagens prontas. O passo a passo está em [deploy.md](deploy.md).

```mermaid
flowchart LR
    dev(["Desenvolvedor"]) -->|"merge na main"| repo["GitHub"]
    repo --> actions["GitHub Actions<br/>docker.yml<br/>testes e build"]
    actions -->|"build backend"| ghcr[("GHCR<br/>tags latest e SHA")]
    actions -->|"build frontend"| ghcr
    ghcr -->|"docker-manage.sh deploy"| vps["VPS"]
    env["Só na VPS:<br/>.env, certs/, nginx/ssl/"] --> vps
```

## Backend por dentro

```mermaid
flowchart TB
    http(["Requisição HTTP"]) --> sec["JwtAuthenticationFilter<br/>SecurityConfig"]
    sec --> ctrl["Controllers<br/>api, boleto, whatsapp, security"]
    cron(["Agendador<br/>02:00 e 02:30"]) --> job["UpdatePaymentStatusJob"]

    ctrl --> svc["Services<br/>Client, PaymentGroup, Payment"]
    ctrl --> report["ReportService"]
    ctrl --> wsvc["WhatsappEventService<br/>WhatsappStatsService<br/>WhatsappMessageQueryService"]
    ctrl --> bsvc["BoletoService"]
    ctrl -->|"disparo manual"| job

    svc --> bsvc
    svc --> calc["OverdueCalculator"]
    job --> calc
    report --> calc
    report --> wsvc
    report --> pdf["PdfReportGenerator"]

    bsvc --> factory["BankStrategyFactory"]
    factory --> interS["InterBoletoStrategy"]
    factory --> mockS["MockBoletoStrategy"]

    svc --> repo["Repositories (JPA)"]
    bsvc --> repo
    wsvc --> repo
    job --> repo
    report --> repo
    repo --> db[("PostgreSQL")]
    interS --> inter["API do Banco Inter"]
```

Pacotes em `backend/src/main/java/dev/gustavorosa/cpsystem/`:

| Pacote | Conteúdo |
|---|---|
| `api/` | Controllers de clientes, contratos, parcelas, relatórios e jobs, com seus DTOs |
| `boleto/` | Geração de boletos, com uma estratégia por banco |
| `whatsapp/` | Webhook, estatísticas e histórico de mensagens |
| `security/` | Login, JWT e regras de acesso |
| `scheduled/` | Job diário de atrasos |
| `service/`, `model/`, `repository/` | Regras de negócio, entidades e acesso a dados |
| `exception/` | Conversão de exceções em respostas HTTP |

No frontend, `lib/api.ts` concentra as chamadas à API, `lib/auth.ts` cuida do token e `components/auth-guard.tsx` protege as páginas. As telas da CP seguem os mesmos blocos:

- `components/ui/` são os componentes do shadcn/ui; `components/page.tsx`, `filters.tsx`, `payment-status.tsx` e `date-field.tsx` montam as telas com eles.
- `lib/use-load.ts` carrega os dados de cada tela e trata erro e nova tentativa; `lib/dates.ts` e `lib/payments.ts` concentram datas e situação da parcela.
- `/payment-groups/{id}` mostra o contrato inteiro. Com `?renegotiate=1` ou `?cancel=1`, já abre a renegociação ou o cancelamento.
- As marcações da tela Hoje e do aviso do próximo mês ficam só no navegador (`lib/use-marks.ts`): não vão para o servidor nem aparecem em outro aparelho.

## Modelo de dados

```mermaid
erDiagram
    clients ||--o{ payment_groups : "tem contratos"
    clients ||--o{ payments : "recebe"
    clients ||--o{ client_accesses : "é consultado por"
    payment_groups ||--o{ payments : "divide em parcelas"
    payments ||--o| boletos : "pode ter"
    payment_groups ||--o{ renegotiations : "tem acordos"
    renegotiations |o--o{ payments : "substitui e cria"
    payment_groups ||--o{ contract_terminations : "cancelado com multa"
    contract_terminations |o--o{ payments : "cancela e cobra"
    payment_groups |o--o{ whatsapp_messages : "registra contatos"

    clients {
        bigint id PK
        varchar name
        varchar document UK
        varchar bank "define o banco do boleto"
        decimal late_fee_rate
        decimal monthly_interest_rate
        date contract_end_date "contrato com a CP"
    }
    client_accesses {
        bigint id PK
        bigint client_id FK
        varchar name
        varchar email UK
        varchar password_hash
        varchar invite_token_hash UK
        boolean blocked
        int session_version
    }
    payment_groups {
        bigint id PK
        bigint client_id FK
        varchar group_name
        varchar payer_document
        varchar payer_phone
        varchar payer_phone_e164 "casa com o WhatsApp"
        int total_installments
        decimal late_fee_rate
        decimal monthly_interest_rate
    }
    payments {
        bigint id PK
        bigint client_id FK
        bigint payment_group FK
        varchar payer_name
        int installment_number
        decimal original_value
        decimal overdue_value "com multa e juros"
        date due_date
        date payment_date
        varchar payment_status
        bigint closed_by_renegotiation FK
        bigint created_by_renegotiation FK
        date closed_at
        varchar closed_reason
        date expected_payment_date
    }
    boletos {
        bigint id PK
        bigint payment_id FK, UK
        varchar bank_type
        varchar bank_boleto_id UK
        varchar digitable_line
        varchar status
        text error_message
    }
    whatsapp_messages {
        bigint id PK
        varchar external_id UK
        bigint payment_group_id FK
        varchar phone
        varchar direction "OUT ou IN"
        varchar status "SENT, DELIVERED ou READ"
        timestamptz sent_at
    }
```

- **Cliente** é o credor, que contrata a assessoria. **Pagador** é o devedor, e seus dados ficam no contrato e nas parcelas.
- As taxas são frações: `0.02` equivale a 2%.
- O esquema é controlado pelo Flyway, em `backend/src/main/resources/db/migration/`. Nunca edite uma migration já aplicada: crie outra.

## Fluxos

### Autenticação

A CP tem um único usuário, definido por `AUTH_USER_EMAIL` e `AUTH_USER_PASSWORD`. Os clientes têm acessos próprios, descritos em [Área do cliente](#área-do-cliente).

```mermaid
sequenceDiagram
    actor U as Usuário
    participant F as Frontend
    participant B as Backend

    U->>F: E-mail e senha
    F->>B: POST /v1/auth/login
    B-->>F: JWT e tempo de expiração
    F->>F: Guarda no localStorage

    F->>B: Requisição com Bearer token
    alt Token válido
        B-->>F: Dados
    else Token expirado
        B-->>F: 401
        F->>B: POST /v1/auth/refresh com o token expirado
        B-->>F: Novo JWT
        F->>B: Repete a requisição
    else Token inválido
        B-->>F: 401
        F->>U: Volta para o login
    end
```

O `AuthGuard` faz a mesma renovação ao abrir uma página ou voltar para a aba. Um token expirado pode ser renovado por até 30 dias (`JWT_REFRESH_WINDOW_MS`); depois disso, é preciso entrar de novo. Para encerrar todas as sessões, troque o `JWT_SECRET`.

São públicos apenas `/v1/auth/**`, `/actuator/health` e `/v1/whatsapp/webhook`. Este último exige o header `X-Webhook-Token`.

### Área do cliente

```mermaid
sequenceDiagram
    actor CP
    participant B as Backend
    actor P as Pessoa do cliente

    CP->>B: Cria o acesso
    B-->>CP: Convite, válido por 7 dias
    CP->>P: Envia o link pelo WhatsApp
    P->>B: Token do convite, e-mail e senha
    B-->>P: JWT do acesso
    P->>B: GET /v1/portal/...
    B->>B: Confere se o acesso não foi bloqueado
    B-->>P: Dados só daquele cliente
```

- A sessão do cliente só abre `/v1/portal/**`. Todo endpoint novo nasce fechado para ela (`SecurityConfig`).
- O cliente é descoberto pela sessão. Nenhum endpoint de `/v1/portal` aceita o id do cliente.
- O acesso é conferido no banco a cada requisição. Bloquear ou trocar a senha aumenta `session_version` e encerra as sessões abertas.
- O banco guarda só o hash do convite e da senha.
- As telas ficam em `/cliente`, com sessão própria no navegador (`lib/client-auth.ts`), separada da sessão da CP.
- O link do convite é `https://<domínio>/cliente/convite#<inviteToken>`. O token vai depois do `#` porque esse trecho não chega ao servidor e, assim, não aparece nos logs.
- `components/portal/` não lê a sessão: recebe do `PortalShell` de onde vêm os dados (`api`) e o caminho das telas (`basePath`).
- A CP cria, renova e bloqueia o acesso em Clientes, no cadastro de cada um. "Ver como o cliente" abre as mesmas telas em `/clients/{id}/preview`, com a sessão da CP.
- Se um telefone tem contratos com dois clientes, os contatos dele não aparecem para nenhum dos dois, porque não há como saber de qual dívida tratam.

### Status da parcela

```mermaid
stateDiagram-v2
    [*] --> PENDING: contrato criado
    [*] --> OVERDUE: criada já vencida
    PENDING --> OVERDUE: job diário, após o vencimento
    PENDING --> PAID: paga até o vencimento
    OVERDUE --> PAID_LATE: paga com atraso
    PENDING --> RENEGOTIATED: acordo
    OVERDUE --> RENEGOTIATED: acordo
    PENDING --> CANCELED: cancelada
    OVERDUE --> CANCELED: cancelada
    PAID --> PENDING: pagamento desfeito
    PAID_LATE --> OVERDUE: pagamento desfeito
```

- Desfazer um pagamento recalcula o status pela data de vencimento: se ela já passou, a parcela volta como `OVERDUE`.
- Editar datas de uma parcela também recalcula o status.
- Se o vencimento cai em dia não útil, a parcela pode ser paga sem multa até o [próximo dia útil](#dias-úteis).
- As datas seguem sempre o horário de São Paulo, qualquer que seja o fuso do servidor.
- `RENEGOTIATED` e `CANCELED` são só histórico: não aceitam edição nem baixa, e não entram nos totais. Reabrir recalcula o status pela data.

### Atualização diária de atrasos

```mermaid
flowchart TB
    c1(["02:00, horário de São Paulo"]) --> s1["Parcelas PENDING após o último<br/>dia para pagar viram OVERDUE"]
    c2(["02:30, horário de São Paulo"]) --> s2["Busca as parcelas OVERDUE"]
    btn(["Botão nas configurações<br/>POST /v1/jobs/recalculate-overdue-interest"]) --> s1
    btn -->|"em seguida"| s2
    s2 --> calc["Calcula multa e juros<br/>com as taxas do contrato"]
    calc --> ch{"Valor ou data mudou?"}
    ch -->|Sim| save["Grava overdue_value<br/>e overdue_value_date"]
    ch -->|Não| skip["Mantém como está"]
```

```
valor atualizado = original + (original × multa) + (original × juros mensal ÷ 30 × dias de atraso)
```

Os juros são simples, e os dias de atraso contam a partir do último dia para pagar (veja [Dias úteis](#dias-úteis)). Exemplo: R$ 1.000,00 com multa de 2%, juros de 1% ao mês e 15 dias de atraso resulta em 1.000 + 20 + 5 = **R$ 1.025,00**.

### Dias úteis

Quando o vencimento cai em fim de semana ou feriado, a parcela pode ser paga até o próximo dia útil sem multa nem juros. O vencimento do contrato não muda: a API devolve os dois, em `dueDate` e `effectiveDueDate`. Status, multa, juros, relatório e estatísticas do WhatsApp usam o segundo.

- Exemplo: vencimento no sábado. Pagamento na segunda é `PAID`; na quarta, são 2 dias de atraso.
- `BusinessCalendar` contém os feriados nacionais e os municipais de Patrocínio (MG): 7 de abril, Corpus Christi, 15 de agosto e 8 de setembro. Pontos facultativos, como o Carnaval, contam como dia útil.
- O job diário devolve para `PENDING` a parcela marcada como `OVERDUE` que ainda está no prazo.
- Parcelas já pagas não são alteradas. O relatório usa o valor gravado nelas. Editar uma delas recalcula o status e o valor pela regra atual.

### Renegociação e cancelamento

A renegociação vale para o contrato inteiro. O saldo devedor soma as parcelas atrasadas, com multa e juros até o dia, e as que ainda vão vencer, pelo valor original. O acordo troca todas elas por novas parcelas, numeradas de novo.

- Cada acordo é um registro em `renegotiations`. As parcelas antigas viram `RENEGOTIATED` e apontam para ele em `closed_by_renegotiation`; as novas, em `created_by_renegotiation`.
- O total do acordo pode ser maior ou menor que o saldo devedor. `renegotiations` guarda os dois (`balance_value` e `total_value`), e as novas parcelas somam o total. Se uma delas atrasar, multa e juros incidem sobre o valor dela.
- Boletos emitidos pelo sistema são cancelados antes no banco. Se o banco recusar, nenhuma parcela muda.
- Desfazer o acordo exclui as novas parcelas e devolve as antigas à cobrança. Só é possível enquanto as novas estiverem todas em aberto.
- Cancelar um contrato cancela as parcelas a vencer. As pagas ficam no histórico. Se houver atrasadas, quem cancela decide, caso a caso, se elas continuam em cobrança ou também são canceladas.
- O cancelamento pode ter multa de rescisão: um percentual sobre a soma das parcelas a vencer, sem as atrasadas (`terminationFeeBase`). Ela vira uma cobrança nova, com vencimento próprio, e `contract_terminations` guarda a base, o percentual e o valor. Não conta como parcela do contrato, mas entra no saldo devedor. Se atrasar, tem multa e juros como as parcelas.
- Desfazer um cancelamento com multa de rescisão reabre todas as parcelas canceladas com ela e exclui a multa. Se a multa já foi paga ou renegociada, não é possível. Sem multa, cada parcela é reaberta separadamente.
- Excluir continua apagando tudo.

### Geração de boletos

```mermaid
sequenceDiagram
    participant F as Frontend
    participant G as PaymentGroupService
    participant B as BoletoService
    participant S as Estratégia do banco
    participant I as API do Banco Inter
    participant D as PostgreSQL

    F->>G: POST /v1/payment-group com generateBoletos
    G->>D: Salva contrato e parcelas
    loop Cada parcela
        G->>B: generateBoletoForPayment
        B->>S: generateBoleto
        alt Mock
            S-->>B: Boleto fictício
        else Banco Inter
            S->>I: Token OAuth2, se não houver um válido
            S->>I: POST /cobranca/v3/cobrancas
            I-->>S: codigoSolicitacao ou erro
            S->>I: GET /cobranca/v3/cobrancas/codigo, até 3 vezes
            I-->>S: Código de barras e linha digitável
            S-->>B: Sucesso ou falha
        end
        B->>D: Salva como GENERATED ou ERROR
    end
    G-->>F: 200 OK, mesmo com boletos em ERROR
```

Modos, configuração e limitações em [boletos.md](boletos.md).

### Monitoramento do WhatsApp

O sistema **não envia** mensagens. Ele registra os contatos feitos à mão, pelo celular, com devedores em atraso.

```mermaid
flowchart TB
    msg(["Mensagem enviada ou recebida"]) --> evo["Evolution API"]
    evo -->|"POST /v1/whatsapp/webhook"| tok{"Token confere?"}
    tok -->|Não| r401["401"]
    tok -->|Sim| tipo{"Tipo do evento"}
    tipo -->|"messages.update"| upd["Avança o status da mensagem<br/>SENT, DELIVERED, READ"]
    tipo -->|outro| ign["Ignora"]
    tipo -->|"messages.upsert"| conv{"Conversa individual<br/>com telefone válido?"}
    conv -->|Não| ign
    conv -->|Sim| known{"Mensagem já registrada?"}
    known -->|Sim| upd
    known -->|Não| late{"Telefone é de um contrato<br/>com parcela OVERDUE?"}
    late -->|Não| ign
    late -->|Sim| save["Registra no contrato com<br/>o atraso mais antigo"]
```

Só metadados são gravados: telefone, direção, status e horários. **O texto nunca é armazenado no banco da aplicação.** Configuração em [whatsapp.md](whatsapp.md).

### Relatório mensal

```mermaid
flowchart LR
    req(["GET /v1/report/client/ID/monthly"]) --> rs["ReportService"]
    rs --> a["Parcelas que vencem no mês"]
    rs --> b["Parcelas pagas no mês"]
    rs --> c["Contatos por WhatsApp"]
    a --> pdf["PdfReportGenerator"]
    b --> pdf
    c -->|"se falhar, o relatório<br/>sai sem esta seção"| pdf
    pdf --> out(["PDF"])
```
