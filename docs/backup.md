# Backup e restauração

`scripts/backup-db.sh` gera um dump do banco da aplicação, compacta e envia ao S3.

```mermaid
flowchart LR
    cron(["cron"]) --> dump["pg_dump + gzip"]
    dump --> local["/tmp/cpsystem-backups"]
    local --> s3[("AWS S3")]
    s3 --> clean["Remove os antigos:<br/>3 dias local, 7 dias no S3"]
```

**Não entram no backup:** o banco da Evolution API, a sessão do WhatsApp, o `.env` e os certificados. Guarde o `.env` e os certificados em outro local seguro.

## Problemas conhecidos dos scripts

> - **`restore-db.sh` não funciona:** ele monta errado o nome do arquivo e falha no download, antes de alterar o banco. Use a [restauração manual](#restaurar).
> - **`backup-db.sh` não detecta falha do `pg_dump`:** um dump vazio pode ser enviado como se estivesse correto. [Confira o conteúdo](#conferir).
> - **`RETENTION_DAYS` e `LOCAL_RETENTION_DAYS` do `.env` são ignorados:** defina-os na linha do cron se quiser mudar os padrões.

## Configurar

1. Crie um bucket S3 privado e um usuário IAM com esta permissão:

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [{
       "Effect": "Allow",
       "Action": ["s3:PutObject", "s3:GetObject", "s3:ListBucket", "s3:DeleteObject"],
       "Resource": ["arn:aws:s3:::SEU-BUCKET", "arn:aws:s3:::SEU-BUCKET/*"]
     }]
   }
   ```

2. Na VPS, instale a AWS CLI e execute `aws configure`.
3. Preencha `S3_BUCKET`, `AWS_REGION`, `DB_NAME`, `DB_USER` e `DB_PASSWORD` no `.env`.
4. Crie o arquivo de log e teste:

   ```bash
   sudo touch /var/log/cpsystem-backup.log
   sudo chown "$USER" /var/log/cpsystem-backup.log
   ./scripts/backup-db.sh
   ```

5. Agende com `crontab -e`, ajustando o caminho:

   ```
   0 3 * * * /home/USUARIO/cp/scripts/backup-db.sh >> /var/log/cpsystem-backup.log 2>&1
   ```

O `scripts/INSTALL-BACKUP.sh` faz esses passos de forma interativa.

## Conferir

```bash
gunzip -c /tmp/cpsystem-backups/ARQUIVO.sql.gz | tail -n 5
```

Um dump completo tem `PostgreSQL database dump complete` no final.

## Restaurar

**Isto apaga os dados atuais do banco.** Faça um backup antes.

```bash
# 1. Baixar e conferir
aws s3 ls s3://SEU-BUCKET/
aws s3 cp s3://SEU-BUCKET/ARQUIVO.sql.gz .
gunzip -c ARQUIVO.sql.gz | tail -n 5

# 2. Parar o backend e recriar o banco
docker compose stop backend
docker exec cpsystem-db sh -c \
  'dropdb -U "$POSTGRES_USER" --force "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'

# 3. Restaurar
gunzip -c ARQUIVO.sql.gz | docker exec -i cpsystem-db sh -c \
  'psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'

# 4. Subir o backend
docker compose start backend
```

Se o usuário do banco for diferente do original, a restauração falha com `role ... does not exist`. Nesse caso, gere o dump com `pg_dump --no-owner`, como em [Migrar de servidor](deploy.md#migrar-de-servidor).
