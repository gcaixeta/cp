# API

Em produção, o Nginx publica a API em `/api` e remove esse prefixo: `https://dominio/api/v1/client` chega ao backend como `/v1/client`. Em desenvolvimento, acesse direto `http://localhost:8080/v1/client`.

Todos os endpoints exigem `Authorization: Bearer <token>`, exceto os marcados como públicos.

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
| `POST` | `/v1/client` | Cria |
| `PUT` | `/v1/client/{id}` | Atualiza |
| `DELETE` | `/v1/client/{id}` | Cancela no banco os boletos em aberto e exclui o cliente com seus contratos |
| `GET` | `/v1/clients/{id}/whatsapp-stats` | Estatísticas de contato. Filtros: `from`, `to` |
| `GET` | `/v1/clients/{id}/whatsapp-messages` | Histórico paginado. Filtros: `from`, `to`, `paymentGroupId`, `direction`, `page`, `size` (máximo 500) |

As rotas de WhatsApp usam `clients`, no plural. As datas seguem `AAAA-MM-DD`; sem elas, vale o mês atual.

## Contratos

| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/v1/payment-group` | Lista. Filtro: `clientId` |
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
| `401` | Login incorreto, JWT ausente, inválido ou expirado, ou token do webhook inválido |
| `404` | Parcela inexistente |
| `409` | A parcela já tem boleto |
| `502` | O banco não confirmou o cancelamento de um boleto; nada foi excluído |
| `500` | Falha ao gerar boleto, boleto inexistente ou erro inesperado |
