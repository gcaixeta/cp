# API

Em produção, o Nginx publica a API em `/api` e remove esse prefixo: `https://dominio/api/v1/client` chega ao backend como `/v1/client`. Em desenvolvimento, acesse direto `http://localhost:8080/v1/client`.

Todos os endpoints exigem `Authorization: Bearer <token>`, exceto os marcados como públicos. Há dois tipos de sessão: a da CP, que acessa tudo menos `/v1/portal`, e a do cliente, que só acessa `/v1/portal`.

## Autenticação

| Método | Endpoint | Descrição |
|---|---|---|
| `POST` | `/v1/auth/login` | Público. Recebe `email` e `password`, devolve o JWT |
| `POST` | `/v1/auth/refresh` | Público. Troca um token **já expirado**, há no máximo 30 dias, por um novo |
| `GET` | `/v1/auth/validate` | Público. Sempre responde `valid: true`; não serve para validar o token |

```bash
curl -X POST http://localhost:8080/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"voce@exemplo.com","password":"sua-senha"}'
```

## Clientes

| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/v1/client` | Lista |
| `GET` | `/v1/client/{id}` | Detalhe |
| `GET` | `/v1/client/contract-expirations` | Clientes cujo contrato com a CP está para vencer ou já venceu, do mais antigo ao mais novo. Entram no dia 30 do mês anterior (em fevereiro, no último dia) e saem quando o vencimento é alterado |
| `POST` | `/v1/client` | Cria |
| `PUT` | `/v1/client/{id}` | Atualiza os campos enviados. `contractEndDate` é o vencimento do contrato com a CP; para retirá-lo, envie `clearContractEndDate: true` |
| `DELETE` | `/v1/client/{id}` | Cancela no banco os boletos em aberto e exclui o cliente com seus contratos |
| `GET` | `/v1/clients/{id}/whatsapp-stats` | Estatísticas de contato. Filtros: `from`, `to` |
| `GET` | `/v1/clients/{id}/whatsapp-messages` | Histórico paginado. Filtros: `from`, `to`, `paymentGroupId`, `direction`, `page`, `size` (máximo 500) |

As rotas de WhatsApp usam `clients`, no plural. As datas seguem `AAAA-MM-DD`; sem elas, vale o mês atual.

## Acesso dos clientes

Usados pela CP, na ficha do cliente.

| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/v1/client/{id}/access` | Quem tem acesso, com situação (`INVITED`, `ACTIVE`, `BLOCKED`) e última entrada |
| `POST` | `/v1/client/{id}/access` | Cria um acesso para `name` e devolve o `inviteToken`, que só aparece nessa resposta |
| `POST` | `/v1/client/{id}/access/{accessId}/invite` | Novo link, para convite vencido ou senha esquecida. O anterior deixa de valer |
| `POST` | `/v1/client/{id}/access/{accessId}/block` | Bloqueia na hora: encerra as sessões e anula o link pendente |
| `POST` | `/v1/client/{id}/access/{accessId}/unblock` | Desbloqueia. A pessoa entra de novo com a mesma senha |
| `GET` | `/v1/client/{id}/portal-preview/...` | O que o cliente vê. Mesmas consultas e respostas de `/v1/portal/...` |

## Área do cliente

| Método | Endpoint | Descrição |
|---|---|---|
| `POST` | `/v1/auth/client/invite` | Público. Recebe `token` e devolve o nome do cliente e da pessoa. `email` vem preenchido se ela já tem acesso |
| `POST` | `/v1/auth/client/invite/accept` | Público. Recebe `token`, `password` e, no primeiro acesso, `email`. Devolve o JWT |
| `POST` | `/v1/auth/client/login` | Público. Recebe `email` e `password`, devolve o JWT. Cinco erros seguidos bloqueiam a entrada por 15 minutos |
| `POST` | `/v1/auth/client/refresh` | Público. Troca um token de cliente já expirado, se o acesso continuar liberado |
| `GET` | `/v1/portal/summary` | Totais do mês: `received`, `receivable`, `overdue` e `nextMonth` |
| `GET` | `/v1/portal/payments` | Parcelas do mês, primeiro as atrasadas e em aberto. `basis=DUE` (padrão) usa o vencimento, `basis=PAID` a data do pagamento. `contactCount` é o número de contatos do contrato, e `terminationFee` marca a multa de rescisão, que não é uma parcela |
| `GET` | `/v1/portal/contracts/{contractId}` | Todas as parcelas de um contrato |
| `GET` | `/v1/portal/contacts` | Contatos de WhatsApp, 50 por página. Filtros: `month`, `contractId`, `page`. Sem `month`, traz todo o histórico |

`month` segue `AAAA-MM`; em `summary` e `payments`, sem ele, vale o mês atual. O cliente vem sempre da sessão, nunca da requisição. As respostas não trazem observações, motivos, telefone nem documento do pagador.

## Contratos

| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/v1/payment-group` | Lista. Filtro: `clientId` |
| `GET` | `/v1/payment-group/{id}` | Detalhe: `contract` (igual ao da lista), `initialBalance` (soma das parcelas de origem, sem acordos nem multa de rescisão) e `payments` (todas as parcelas, por vencimento) |
| `POST` | `/v1/payment-group` | Cria o contrato e as parcelas. Com `generateBoletos: true`, gera os boletos |
| `PUT` | `/v1/payment-group/{id}` | Atualiza `payerName`, `payerPhone` ou `observation` |
| `POST` | `/v1/payment-group/{id}/renegotiate` | Substitui todas as parcelas em aberto por `installments` (`dueDate`, `value`), que devem somar `totalValue`, o total do acordo. Ele pode ser diferente do `totalRemaining`. Opcional: `reason` |
| `POST` | `/v1/payment-group/{id}/cancel` | Cancela as parcelas a vencer e mantém as pagas. Se houver atrasadas, `cancelOverdue` é obrigatório: `true` cancela também as atrasadas, `false` as mantém em cobrança, e sem ele a resposta é `409`. Opcionais: `reason` e a multa de rescisão, com `terminationFeeRate` (fração, `0.10` = 10%, sobre as parcelas a vencer) e `terminationFeeDueDate`, obrigatório quando há multa |
| `DELETE` | `/v1/payment-group/{id}` | Cancela no banco os boletos em aberto e exclui o contrato e as parcelas |

## Parcelas

| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/v1/payment` | Parcelas do mês, com os atrasos do mesmo contrato agrupados. Filtros: `clientId`, `status`, `month`, `year`. `status=PAID` inclui as pagas com atraso |
| `GET` | `/v1/payment/all` | Todas, sem filtro |
| `PUT` | `/v1/payment/{id}` | Corrige valor, datas ou observação, e registra a previsão em `expectedPaymentDate` (`clearExpectedPaymentDate: true` apaga) |
| `POST` | `/v1/payment/{id}/cancel` | Cancela a parcela e mantém o histórico. Opcional: `reason` |
| `POST` | `/v1/payment/{id}/reopen` | Desfaz o cancelamento da parcela (se teve multa de rescisão, o do contrato inteiro) ou, se foi renegociada, o acordo inteiro, enquanto as parcelas dele estiverem em aberto |
| `PATCH` | `/v1/payment/{id}/mark-as-paid` | Marca como paga hoje |
| `PATCH` | `/v1/payment/{id}/revert-to-pending` | Desfaz o pagamento |

## Boletos

| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/v1/boletos/payment/{paymentId}` | Boleto da parcela |
| `POST` | `/v1/boletos/payment/{paymentId}/generate` | Gera. Parâmetro: `bankType` (padrão `INTER`) |
| `POST` | `/v1/boletos/payment/{paymentId}/retry` | Tenta de novo um boleto com `ERROR` |

## Relatórios e jobs

| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/v1/report/client/{clientId}/monthly` | PDF mensal. Obrigatórios: `month`, `year` |
| `POST` | `/v1/jobs/recalculate-overdue-interest` | Executa agora a atualização de atrasos |
| `GET` | `/v1/test` | Mesma ação do endpoint acima, sem retorno. Prefira o outro |

## Integração e monitoramento

| Método | Endpoint | Descrição |
|---|---|---|
| `POST` | `/v1/whatsapp/webhook` | Eventos da Evolution API. Exige `X-Webhook-Token` |
| `GET` | `/actuator/health` | Público. O Nginx o publica sem o prefixo `/api` |

## Erros

| Código | Situação |
|---|---|
| `400` | Cliente inexistente, lista de clientes vazia, dados inválidos no contrato ou parâmetros inválidos em relatórios e WhatsApp |
| `401` | Login incorreto, JWT ausente, inválido ou expirado, acesso de cliente bloqueado, ou token do webhook inválido |
| `403` | Sessão de cliente fora de `/v1/portal`, ou sessão da CP dentro dela |
| `404` | Parcela ou acesso inexistente, ou contrato que não é do cliente |
| `409` | A parcela já tem boleto, ou o e-mail já é usado em outro acesso |
| `410` | Convite vencido ou já usado |
| `502` | O banco não confirmou o cancelamento de um boleto; nada foi excluído |
| `500` | Falha ao gerar boleto, boleto inexistente ou erro inesperado |
