# Desenvolvimento local

Requisitos: Java 21, Node.js 20.9 ou mais recente e Docker, para o banco.

```mermaid
flowchart LR
    nav(["Navegador"]) --> fe["npm run dev<br/>localhost:3000"]
    nav -->|"localhost:8080/v1"| be["mvnw spring-boot:run<br/>perfil local"]
    be --> db[("PostgreSQL<br/>localhost:5432")]
    be --> mock["Boletos simulados"]
```

## 1. Banco

O `postgres` do Compose não publica porta, então use um container próprio para desenvolvimento:

```bash
docker run -d --name cp-dev-db -p 127.0.0.1:5432:5432 \
  -e POSTGRES_DB=cobranca -e POSTGRES_USER=dev -e POSTGRES_PASSWORD=dev \
  -v cp_dev_data:/var/lib/postgresql/data postgres:16-alpine
```

## 2. Backend

```bash
cd backend
export SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/cobranca
export SPRING_DATASOURCE_USERNAME=dev
export SPRING_DATASOURCE_PASSWORD=dev
export SPRING_JPA_SHOW_SQL=true
./mvnw spring-boot:run -Dspring-boot.run.profiles=local
```

O Flyway cria as tabelas na primeira execução. O login do perfil `local` está em `application-local.yml`.

> Use `-Dspring-boot.run.profiles`, e não `-Dspring.profiles.active`: esta última não chega à aplicação, que sobe sem perfil. Confirme no log: `The following 1 profile is active: "local"`.

## 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

Sem `NEXT_PUBLIC_API_URL`, o frontend já usa `http://localhost:8080/v1`.

## Perfis do Spring

| Perfil | Boletos | Login e JWT | Uso |
|---|---|---|---|
| `local` | Mock | Fixos no código | Desenvolvimento |
| `dev` | Inter, a menos que `BANK_MOCK_ENABLED=true` | Fixos no código | Desenvolvimento |
| `sandbox` | Inter sandbox | Variáveis de ambiente | Testar a integração |
| `prod` | Inter produção | Variáveis de ambiente | Produção |

Nunca use `local` ou `dev` em um servidor público, porque o login e o segredo do JWT estão no repositório.

## Comandos

| Onde | Comando | Função |
|---|---|---|
| `backend/` | `./mvnw test` | Todos os testes |
| `backend/` | `./mvnw test -Dtest=Classe#metodo` | Um teste |
| `backend/` | `./mvnw clean package` | Gera o JAR |
| `frontend/` | `npm run lint` | ESLint |
| `frontend/` | `npm run build` | Build de produção |

## Stack completa com Docker

```bash
cp env.example .env     # preencha os valores
docker compose up -d --build
```

O `nginx.conf` atende em HTTPS com o domínio de produção e exige certificados em `nginx/ssl/`. Para o dia a dia, prefira o modo acima.

## Convenções

- **Banco:** toda mudança de esquema é uma migration nova. Nunca edite uma já aplicada.
- **API no frontend:** toda chamada passa por `lib/api.ts`.
- **Interface:** use os componentes shadcn/ui de `components/ui/`. Para adicionar: `npx shadcn@latest add <componente>`.
