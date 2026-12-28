# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Full-stack payment and billing management system with boleto generation via Banco Inter API. Built with Next.js frontend, Spring Boot backend, and PostgreSQL database, deployed via Docker Compose with Nginx reverse proxy.

## Commands

### Frontend (`frontend/`)

```bash
npm run dev      # Start dev server on localhost:3000
npm run build    # Build optimized bundle
npm run lint     # Run ESLint
```

### Backend (`backend/`)

```bash
# Run with different profiles
./mvnw spring-boot:run -Dspring-boot.run.profiles=local     # Mock mode (no external deps)
./mvnw spring-boot:run -Dspring-boot.run.profiles=dev       # Dev with real DB
./mvnw spring-boot:run -Dspring-boot.run.profiles=sandbox   # Banco Inter sandbox
./mvnw spring-boot:run -Dspring-boot.run.profiles=prod      # Production

./mvnw clean package                        # Build JAR
./mvnw test                                 # Run all tests
./mvnw test -Dtest=ClassName                # Run a single test class
./mvnw test -Dtest=ClassName#methodName     # Run a single test method
```

### Docker (full stack)

Production does not build on the server: `.github/workflows/docker.yml` pushes images to GHCR on `main`, and the VPS runs `./scripts/docker-manage.sh deploy [sha]`. See `docs/deploy.md`.

```bash
docker compose up -d --build   # Start all services
docker compose down            # Stop all services
docker compose logs -f backend  # Tail backend logs
```

## Architecture

```
Nginx (80/443) → Frontend (3000) + Backend (8080) → PostgreSQL
                                  Backend → Banco Inter API (OAuth2/SSL)
WhatsApp ↔ Evolution API → Backend (webhook, monitoring only: nothing is sent)
Promtail → Loki → Grafana (logs of all containers)
```

**Frontend**: Next.js 16 App Router, React 19, Tailwind CSS v4, shadcn/ui (Radix UI), React Hook Form + Zod, TypeScript.

**Backend**: Spring Boot 4, Java 21, Spring Security + JWT (JJWT), Spring Data JPA, Flyway migrations, Maven.

## Key Architectural Patterns

### Backend Layer Structure
```
api/controller/  →  service/  →  repository/ (JPA)  →  PostgreSQL
                                 boleto/service/     →  Banco Inter API
```

- **Strategy Pattern** for boleto generation: `BankStrategyFactory` selects between `InterBoletoStrategy` (real API) and `MockBoletoStrategy` (testing) based on profile/config.
- **DTOs** are strictly separated: `api/request/`, `api/response/`, `boleto/dto/`.
- **Global exception handler** in `exception/` catches and formats all API errors.
- Database schema managed via **Flyway** in `src/main/resources/db/migration/`.

### Domain Model

```
Client (borrower/customer)
  └── PaymentGroup (loan contract: payer, monthly value, total installments)
        └── Payment (individual installment: due date, status, overdue value)
```

`PaymentStatus`: `PENDING` → `PAID` / `PAID_LATE` / `OVERDUE`. A scheduled job runs daily to mark unpaid past-due payments as `OVERDUE` and recalculates `overdueValue` with late fees and interest.

### Frontend API Client
`lib/api.ts` is the single API client — all HTTP calls go through it. It handles auth headers, token refresh on 401 (currently never triggered: the API answers 403), and typed responses. `lib/auth.ts` manages JWT in localStorage. `components/auth-guard.tsx` wraps protected routes.

### UI Components (shadcn/ui)
This project uses **shadcn/ui** as the primary component library. Always follow these rules:
- **Prefer shadcn components** over custom HTML elements for all UI: `Button`, `Input`, `Dialog`, `Table`, `Select`, `Form`, `Card`, `Badge`, `Tooltip`, `DropdownMenu`, etc.
- **Use the `Form` + `FormField` + `FormItem` + `FormControl` + `FormMessage` pattern** (from shadcn) with React Hook Form — never build custom form wrappers.
- **Use `Dialog` / `AlertDialog`** for modals and confirmation prompts instead of custom overlays.
- **Use `Table`, `TableHeader`, `TableBody`, `TableRow`, `TableCell`** for tabular data.
- Components live in `frontend/components/ui/`. If a needed component is not yet installed, add it via `npx shadcn@latest add <component>`.
- Follow the shadcn/ui docs conventions: use `cn()` utility for conditional class merging, and keep variant/size props as-is from the component API.

## Environment Profiles

| Profile | DB | Boleto | Use Case |
|---------|-----|--------|----------|
| `local` | PostgreSQL (via env vars) | Mock (instant, no creds needed) | Local dev |
| `dev` | PostgreSQL | Banco Inter unless `BANK_MOCK_ENABLED=true` | Dev with real DB |
| `sandbox` | PostgreSQL | Banco Inter sandbox | Integration testing |
| `prod` | PostgreSQL | Banco Inter production | Production |

Enable mock boletos explicitly with `BANK_MOCK_ENABLED=true`.

## Key Environment Variables

```
# Database
SPRING_DATASOURCE_URL, SPRING_DATASOURCE_USERNAME, SPRING_DATASOURCE_PASSWORD

# Auth
AUTH_USER_EMAIL, AUTH_USER_PASSWORD
JWT_SECRET, JWT_EXPIRATION_MS

# Frontend
NEXT_PUBLIC_API_URL

# Banco Inter (only for sandbox/prod)
INTER_CLIENT_ID, INTER_CLIENT_SECRET
INTER_CERTIFICATE_PATH, INTER_CERTIFICATE_PASSWORD
BANK_MOCK_ENABLED
```

## Documentation

Human docs live in `docs/` (Portuguese), with Mermaid diagrams in `docs/arquitetura.md`. When changing a flow, endpoint, env var or deploy step, update the matching doc in the same change.

## Important Files

- `frontend/lib/api.ts` — all frontend API calls with TypeScript types
- `backend/src/main/java/dev/gustavorosa/cpsystem/boleto/service/BoletoService.java` — boleto orchestration
- `backend/src/main/java/dev/gustavorosa/cpsystem/boleto/service/strategy/` — bank-specific implementations
- `backend/src/main/resources/db/migration/` — Flyway SQL migrations (never edit existing ones)
- `backend/src/main/resources/application-*.yaml` — profile-specific configs
- `scripts/` — utility scripts for DB backup, restore, docker management, boleto testing
