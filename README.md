# CPSystem

Sistema de gestão de cobranças para uma assessoria: cadastro de clientes e contratos, controle de parcelas, cálculo de multa e juros, boletos pelo Banco Inter, acompanhamento de contatos por WhatsApp e relatórios em PDF.

## Arquitetura

```mermaid
flowchart LR
    user(["Navegador"]) -->|HTTPS| nginx["Nginx"]
    nginx --> frontend["Frontend<br/>Next.js"]
    nginx -->|"/api"| backend["Backend<br/>Spring Boot"]
    backend --> db[("PostgreSQL")]
    backend --> inter["Banco Inter"]
    wa["WhatsApp"] <--> evo["Evolution API"]
    evo -->|webhook| backend
    logs["Promtail, Loki<br/>e Grafana"] -.->|"coleta logs"| backend
```

| Camada | Tecnologias |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui |
| Backend | Java 21, Spring Boot 4, Spring Security, JPA, Flyway |
| Dados | PostgreSQL 16 |
| Integrações | Banco Inter, Evolution API |
| Infraestrutura | Docker Compose, Nginx, GitHub Actions, GHCR, Loki e Grafana |

Diagramas completos em [docs/arquitetura.md](docs/arquitetura.md).

## Começar

Com o PostgreSQL rodando e as variáveis de banco definidas ([passo a passo](docs/desenvolvimento.md)):

```bash
cd backend && ./mvnw spring-boot:run -Dspring-boot.run.profiles=local
```

```bash
cd frontend && npm install && npm run dev
```

Acesse `http://localhost:3000`. No perfil `local`, os boletos são simulados.

## Documentação

| Quero... | Documento |
|---|---|
| Entender o sistema e os fluxos | [Arquitetura](docs/arquitetura.md) |
| Rodar na minha máquina | [Desenvolvimento](docs/desenvolvimento.md) |
| Instalar, atualizar ou migrar a VPS | [Deploy](docs/deploy.md) |
| Consultar os endpoints | [API](docs/api.md) |
| Configurar boletos | [Boletos](docs/boletos.md) |
| Configurar o WhatsApp | [WhatsApp](docs/whatsapp.md) |
| Fazer ou restaurar backup | [Backup](docs/backup.md) |
| Consultar logs | [Observabilidade](observability/README.md) |

## Estrutura

```
backend/         API Spring Boot
frontend/        Interface Next.js
nginx/           Proxy reverso e certificados TLS
certs/           Certificado do Banco Inter (fora do Git)
observability/   Configuração do Loki e do Promtail
scripts/         Deploy, backup, TLS e WhatsApp
docs/            Documentação
```

## Licença

Proprietário. Todos os direitos reservados.
