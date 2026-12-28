# API

Em produção, o Nginx publica a API em `/api` e remove esse prefixo: `https://dominio/api/v1/client` chega ao backend como `/v1/client`. Em desenvolvimento, acesse direto `http://localhost:8080/v1/client`.

Todos os endpoints exigem `Authorization: Bearer <token>`, exceto os marcados como públicos.

## Autenticação

| Método | Endpoint | Descrição |
|---|---|---|
| `POST` | `/v1/auth/login` | Público. Recebe `email` e `password`, devolve o JWT |
| `POST` | `/v1/auth/refresh` | Público. Troca um token **já expirado** por um novo |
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
| `DELETE` | `/v1/client/{id}` | Exclui |
| `GET` | `/v1/clients/{id}/whatsapp-stats` | Estatísticas de contato. Filtros: `from`, `to` |
| `GET` | `/v1/clients/{id}/whatsapp-messages` | Histórico paginado. Filtros: `from`, `to`, `paymentGroupId`, `direction`, `page`, `size` (máximo 500) |

As rotas de WhatsApp usam `clients`, no plural. As datas seguem `AAAA-MM-DD`; sem elas, vale o mês atual.

## Contratos

| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/v1/payment-group` | Lista. Filtro: `clientId` |
| `POST` | `/v1/payment-group` | Cria o contrato e as parcelas. Com `generateBoletos: true`, gera os boletos |
| `DELETE` | `/v1/payment-group/{id}` | Exclui o contrato e as parcelas |

## Parcelas

| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/v1/payment` | Parcelas do mês, com os atrasos do mesmo contrato agrupados. Filtros: `clientId`, `status`, `month`, `year` |
| `GET` | `/v1/payment/all` | Todas, sem filtro |
| `PUT` | `/v1/payment/{id}` | Atualiza valor, datas ou observação |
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
| `400` | Cliente inexistente, lista de clientes vazia ou parâmetros inválidos em relatórios e WhatsApp |
| `401` | Login incorreto ou token do webhook inválido |
| `403` | Token JWT ausente, inválido ou expirado |
| `404` | Parcela inexistente |
| `409` | A parcela já tem boleto |
| `500` | Falha ao gerar boleto, boleto inexistente ou erro inesperado |
