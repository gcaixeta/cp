# Deploy

As imagens são geradas pelo GitHub Actions e publicadas no GHCR. A VPS só baixa e executa. O desenho está em [arquitetura.md](arquitetura.md#do-commit-à-produção).

- [Primeira instalação](#primeira-instalação)
- [Atualizar](#atualizar) e [voltar versão](#voltar-versão)
- [Migrar de servidor](#migrar-de-servidor)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Problemas comuns](#problemas-comuns)

## Primeira instalação

```mermaid
flowchart LR
    a["1. Arquivos"] --> b["2. .env e certificado<br/>do Inter"] --> c["3. DNS"] --> d["4. TLS"] --> e["5. Deploy"] --> f["6. Renovação, backup<br/>e WhatsApp"]
```

A VPS precisa do Docker com o plugin Compose e das portas 80 e 443 abertas, inclusive no firewall do provedor.

### 1. Arquivos

O código não é necessário, só a configuração:

```bash
git clone --filter=blob:none --sparse git@github.com:gcaixeta/cp.git cp
cd cp
git sparse-checkout set nginx observability scripts certs docs
```

Se o repositório for privado, cadastre uma deploy key de leitura.

> O nome da pasta vira prefixo dos volumes (`cp_postgres_data`). Em uma pasta com outro nome, o banco sobe **vazio**. Para não depender disso, defina `COMPOSE_PROJECT_NAME=cp` no `.env`.

### 2. Configuração

```bash
cp env.example .env
chmod 600 .env
nano .env
```

Veja as [variáveis](#variáveis-de-ambiente). Para emitir boletos, coloque o certificado em `certs/inter-cert.p12` ([detalhes](boletos.md#produção-com-docker)). Sem as credenciais, use `BANK_MOCK_ENABLED=true`.

### 3. DNS

| Tipo | Nome | Valor |
|---|---|---|
| A | `@` | IP da VPS (`curl -4 ifconfig.me`) |
| CNAME | `www` | `cpassessoriaecobranca.com` |

Confira com `dig +short cpassessoriaecobranca.com @1.1.1.1`. O domínio está fixo em `nginx/nginx.conf`, `scripts/copy-ssl-certs.sh` e `scripts/certbot-deploy-hook.sh`; para usar outro, altere os três e também `ALLOWED_ORIGINS`.

### 4. Certificado TLS

```bash
sudo apt install certbot
sudo certbot certonly --standalone \
  -d cpassessoriaecobranca.com -d www.cpassessoriaecobranca.com \
  --pre-hook  "docker stop cpsystem-nginx || true" \
  --post-hook "docker start cpsystem-nginx || true"
./scripts/copy-ssl-certs.sh
```

Na primeira vez, ignore o aviso `No such container`. O Nginx não sobe sem os arquivos em `nginx/ssl/`.

### 5. Deploy

```bash
docker login ghcr.io -u gcaixeta     # se as imagens forem privadas; token com read:packages
./scripts/docker-manage.sh deploy
curl -I https://cpassessoriaecobranca.com
```

### 6. Depois de subir

- **Renovação do TLS:** confira `PROJECT_DIR` em `scripts/certbot-deploy-hook.sh` e instale o hook:

  ```bash
  sudo install -m 755 scripts/certbot-deploy-hook.sh /etc/letsencrypt/renewal-hooks/deploy/cp-nginx.sh
  sudo certbot renew --dry-run
  ```

- **Backup:** [backup.md](backup.md)
- **WhatsApp:** [whatsapp.md](whatsapp.md)
- **Logs:** [observability/README.md](../observability/README.md)

## Atualizar

Espere o workflow **Docker** terminar no GitHub e execute na VPS:

```bash
git pull
./scripts/docker-manage.sh deploy
```

```mermaid
flowchart TB
    a["Valida o .env"] --> b["Baixa backend e frontend"]
    b --> c["Recria o que mudou"]
    c --> d["Reinicia o Nginx"]
    d --> e{"Backend saudável<br/>em até 3 min?"}
    e -->|Sim| ok(["Concluído"])
    e -->|Não| log["Mostra os logs e sai com erro"]
    a -->|"variável ausente"| stop(["Para sem alterar nada"])
    b -->|"falha no download"| stop
```

Não use `start` nem `rebuild` na VPS: eles compilam as imagens e precisam do código.

## Voltar versão

```bash
./scripts/docker-manage.sh deploy <sha-completo-do-commit>
```

Vale só para essa execução. Para fixar a versão, defina `IMAGE_TAG` no `.env`. As migrations do banco **não** são desfeitas.

## Migrar de servidor

```mermaid
sequenceDiagram
    participant V as Servidor antigo
    participant N as Servidor novo
    participant D as DNS

    Note over N: Instale os passos 1 e 2
    V->>V: Para o backend
    V->>N: Dump do banco
    N->>N: Restaura e confere
    D->>D: Aponta para o servidor novo
    N->>N: Gera o TLS e faz o deploy
    Note over V: Desligue só depois de conferir
```

No servidor antigo:

```bash
docker compose stop backend
docker exec cpsystem-db sh -c 'pg_dump --no-owner -U "$POSTGRES_USER" -d "$POSTGRES_DB"' | gzip > migracao.sql.gz
gunzip -c migracao.sql.gz | tail -n 5     # deve ter "dump complete"
scp migracao.sql.gz usuario@servidor-novo:~/cp/
```

No servidor novo, suba só o banco com `docker compose up -d postgres` e siga a [restauração manual](backup.md#manualmente) a partir do passo 2, sem o último comando: o deploy sobe o backend. O WhatsApp precisa ser pareado de novo.

## Variáveis de ambiente

O modelo completo é o [`env.example`](../env.example). Sem as obrigatórias, o Compose não sobe.

| Variável | Obrigatória | Observação |
|---|---|---|
| `POSTGRES_PASSWORD` | Sim | Mudar aqui não troca a senha de um banco já criado |
| `POSTGRES_DB`, `POSTGRES_USER` | Recomendada | Só valem na criação do banco |
| `SPRING_DATASOURCE_PASSWORD` | Sim | Igual a `POSTGRES_PASSWORD` |
| `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME` | Recomendada | Devem combinar com `POSTGRES_DB` e `POSTGRES_USER` |
| `AUTH_USER_EMAIL`, `AUTH_USER_PASSWORD` | Sim | Login do sistema |
| `JWT_SECRET` | Sim | Mínimo de 32 caracteres: `openssl rand -base64 32` |
| `ALLOWED_ORIGINS` | Recomendada | Domínios do site, separados por vírgula |
| `EVOLUTION_API_KEY`, `EVOLUTION_DB_PASSWORD` | Sim | [WhatsApp](whatsapp.md) |
| `EVOLUTION_WEBHOOK_TOKEN` | Para o WhatsApp | Sem ele, todos os eventos são recusados |
| `GRAFANA_ADMIN_PASSWORD` | Sim | Só vale na primeira execução do Grafana |
| `BANK_MOCK_ENABLED`, `INTER_*` | Para boletos | [Boletos](boletos.md) |
| `IMAGE_TAG` | Não | Padrão `latest` |
| `SPRING_PROFILES_ACTIVE` | Não | Mantenha `prod` |

`NEXT_PUBLIC_API_URL` é fixada no build da imagem. Alterá-la na VPS não tem efeito.

## Problemas comuns

| Sintoma | Causa provável |
|---|---|
| `Defina X no .env` | Variável obrigatória ausente |
| `denied` ou `unauthorized` ao baixar | Falta `docker login ghcr.io`, ou o workflow ainda não publicou a imagem |
| Erro 502 | Backend iniciando ou parado: `docker compose logs --tail=100 backend` |
| Nginx reiniciando | Faltam os arquivos em `nginx/ssl/` |
| `password authentication failed` | A senha do `.env` difere da usada na criação do banco |
| Sistema sem dados após mover a pasta | O nome do projeto mudou: veja `COMPOSE_PROJECT_NAME` |
