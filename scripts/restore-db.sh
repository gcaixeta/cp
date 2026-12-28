#!/bin/bash

#############################################
# CPSystem - PostgreSQL Restore from AWS S3
# 
# Este script restaura backups do banco de 
# dados PostgreSQL a partir do S3
#############################################

set -eo pipefail  # Sai em erro, inclusive dentro de pipes

# ==========================================
# CARREGAR VARIÁVEIS DE AMBIENTE
# ==========================================

# Determinar o diretório raiz do projeto
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

# Carregar arquivo .env se existir
if [ -f "$PROJECT_ROOT/.env" ]; then
    echo "[INFO] Carregando variáveis de $PROJECT_ROOT/.env"
    # Carregar apenas variáveis específicas necessárias para restore
    export $(grep -E "^(POSTGRES_|DB_|AWS_|S3_)" "$PROJECT_ROOT/.env" | grep -v '^#' | xargs)
elif [ -f "$PROJECT_ROOT/env.production" ]; then
    echo "[INFO] Carregando variáveis de $PROJECT_ROOT/env.production"
    export $(grep -E "^(POSTGRES_|DB_|AWS_|S3_)" "$PROJECT_ROOT/env.production" | grep -v '^#' | xargs)
fi

# ==========================================
# CONFIGURAÇÕES - AJUSTE CONFORME NECESSÁRIO
# ==========================================

# AWS S3
S3_BUCKET="${S3_BUCKET:-cpsystem-backups-dev}"
AWS_REGION="${AWS_REGION:-us-east-1}"

# PostgreSQL
DB_CONTAINER="${DB_CONTAINER:-cpsystem-db}"
BACKEND_CONTAINER="${BACKEND_CONTAINER:-cpsystem-backend}"
DB_NAME="${DB_NAME:-${POSTGRES_DB:-cobranca}}"
DB_USER="${DB_USER:-${POSTGRES_USER:-gustavo}}"
DB_PASSWORD="${DB_PASSWORD:-${POSTGRES_PASSWORD:-139150}}"

# Restore settings
RESTORE_DIR="${RESTORE_DIR:-/tmp/cpsystem-restore}"
LOG_FILE="${LOG_FILE:-/var/log/cpsystem-restore.log}"

# Cores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# ==========================================
# FUNÇÕES
# ==========================================

log() {
    echo -e "[$(date +'%Y-%m-%d %H:%M:%S')] $1" | tee -a "$LOG_FILE"
}

error() {
    echo -e "${RED}[$(date +'%Y-%m-%d %H:%M:%S')] ERROR: $1${NC}" | tee -a "$LOG_FILE"
    exit 1
}

info() {
    echo -e "${BLUE}$1${NC}"
}

success() {
    echo -e "${GREEN}$1${NC}"
}

warning() {
    echo -e "${YELLOW}$1${NC}"
}

check_dependencies() {
    log "Verificando dependências..."
    
    # Verificar Docker
    if ! command -v docker &> /dev/null; then
        error "Docker não está instalado"
    fi
    
    # Verificar AWS CLI
    if ! command -v aws &> /dev/null; then
        error "AWS CLI não está instalado. Instale com: sudo apt install awscli"
    fi
    
    # Verificar container PostgreSQL
    if [ "$(docker inspect -f '{{.State.Running}}' "$DB_CONTAINER" 2>/dev/null)" != "true" ]; then
        error "Container PostgreSQL '$DB_CONTAINER' não está rodando"
    fi
    
    log "Dependências verificadas ✓"
}

create_restore_dir() {
    if [ ! -d "$RESTORE_DIR" ]; then
        mkdir -p "$RESTORE_DIR"
        log "Diretório de restore criado: $RESTORE_DIR"
    fi
}

# Preenche BACKUP_LIST com os nomes dos arquivos, do mais recente ao mais antigo
list_backups() {
    local listing
    listing=$(aws s3 ls "s3://${S3_BUCKET}/" --region "$AWS_REGION") \
        || error "Falha ao listar o bucket S3: $S3_BUCKET"
    
    mapfile -t BACKUP_LIST < <(echo "$listing" | awk '$4 ~ /^cpsystem-backup-.*\.sql\.gz$/ {print $4}' | sort -r)
    
    if [ ${#BACKUP_LIST[@]} -eq 0 ]; then
        error "Nenhum backup encontrado no bucket S3: $S3_BUCKET"
    fi
}

# Mostra o menu e guarda a escolha em SELECTED_BACKUP
select_backup() {
    info "\nBackups disponíveis em s3://${S3_BUCKET}/ (mais recente primeiro):"
    local i
    for i in "${!BACKUP_LIST[@]}"; do
        printf "%3d) %s\n" "$((i + 1))" "${BACKUP_LIST[$i]}"
    done
    
    echo ""
    local choice
    read -r -p "Digite o número do backup (ou 'q' para sair): " choice
    
    if [[ "$choice" =~ ^[Qq]$ ]]; then
        log "Restore cancelado pelo usuário"
        exit 0
    fi
    
    if ! [[ "$choice" =~ ^[1-9][0-9]{0,5}$ ]] || [ "$choice" -gt "${#BACKUP_LIST[@]}" ]; then
        error "Seleção inválida"
    fi
    
    SELECTED_BACKUP="${BACKUP_LIST[$((choice - 1))]}"
}

download_backup() {
    local backup_filename="$1"
    local local_path="${RESTORE_DIR}/${backup_filename}"
    local s3_path="s3://${S3_BUCKET}/${backup_filename}"
    
    log "Baixando backup do S3..."
    log "Origem: $s3_path"
    log "Destino: $local_path"
    
    if aws s3 cp "$s3_path" "$local_path" --region "$AWS_REGION"; then
        log "Download concluído com sucesso ✓"
        CURRENT_RESTORE_PATH="$local_path"
    else
        error "Falha ao baixar backup do S3"
    fi
}

verify_backup() {
    local backup_path="$1"
    
    log "Verificando integridade do backup..."
    
    # Testar se o arquivo gzip é válido
    if ! gzip -t "$backup_path" 2>/dev/null; then
        error "Arquivo de backup está corrompido!"
    fi
    
    # O pg_dump grava esta linha só quando termina com sucesso
    if ! gunzip -c "$backup_path" | tail -n 20 | grep "PostgreSQL database dump complete" > /dev/null; then
        error "Backup incompleto: o dump não chegou ao fim. Nada foi alterado."
    fi
    
    success "Arquivo de backup válido ✓"
}

confirm_restore() {
    warning "\n=========================================="
    warning "ATENÇÃO: OPERAÇÃO DESTRUTIVA"
    warning "=========================================="
    warning "Esta operação irá:"
    warning "1. DROPAR o banco de dados atual"
    warning "2. Recriar o banco de dados"
    warning "3. Restaurar os dados do backup"
    warning "\nTodos os dados atuais serão PERDIDOS!"
    warning "==========================================\n"
    
    read -p "Tem certeza que deseja continuar? Digite 'RESTAURAR' para confirmar: " confirmation
    
    if [ "$confirmation" != "RESTAURAR" ]; then
        log "Restore cancelado pelo usuário"
        exit 0
    fi
    
    log "Confirmação recebida. Prosseguindo com restore..."
}

perform_restore() {
    local backup_path="$1"
    
    log "Iniciando restore do banco de dados..."
    
    # Parar o backend, para que nada seja gravado durante o restore
    local backend_was_running=false
    if [ "$(docker inspect -f '{{.State.Running}}' "$BACKEND_CONTAINER" 2>/dev/null)" = "true" ]; then
        log "Parando o backend..."
        docker stop "$BACKEND_CONTAINER" > /dev/null
        backend_was_running=true
    fi
    
    # Dropar e recriar banco
    log "Recriando banco de dados..."
    docker exec "$DB_CONTAINER" psql -U "$DB_USER" -d postgres -c "DROP DATABASE IF EXISTS \"$DB_NAME\" WITH (FORCE);" || error "Falha ao dropar banco de dados"
    docker exec "$DB_CONTAINER" psql -U "$DB_USER" -d postgres -c "CREATE DATABASE \"$DB_NAME\";" || error "Falha ao criar banco de dados"
    
    # Restaurar backup
    log "Restaurando dados do backup..."
    if gunzip -c "$backup_path" | docker exec -i "$DB_CONTAINER" psql -q -v ON_ERROR_STOP=1 -U "$DB_USER" -d "$DB_NAME" > /dev/null; then
        success "Restore concluído com sucesso ✓"
    else
        error "Falha ao restaurar backup. O banco está incompleto e o backend continua parado."
    fi
    
    if [ "$backend_was_running" = true ]; then
        log "Iniciando o backend..."
        docker start "$BACKEND_CONTAINER" > /dev/null
    fi
}

verify_restore() {
    log "Verificando restore..."
    
    # Verificar se o banco existe e tem tabelas
    local table_count=$(docker exec "$DB_CONTAINER" psql -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null | xargs)
    
    if [ "$table_count" -gt 0 ]; then
        success "Banco de dados restaurado com $table_count tabela(s) ✓"
        return 0
    else
        warning "Atenção: Banco de dados restaurado mas nenhuma tabela encontrada"
        return 1
    fi
}

cleanup() {
    log "Limpando arquivos temporários..."
    rm -f "$CURRENT_RESTORE_PATH"
    log "Limpeza concluída ✓"
}

show_summary() {
    local backup_filename="$1"
    
    info "\n==================== RESUMO ===================="
    success "Restore concluído com sucesso!"
    info "Backup restaurado: $backup_filename"
    info "Banco de dados: $DB_NAME"
    info "Container: $DB_CONTAINER"
    info "================================================\n"
}

# ==========================================
# MAIN
# ==========================================

main() {
    log "=========================================="
    log "Iniciando processo de restore"
    log "=========================================="
    
    # Verificações iniciais
    check_dependencies
    create_restore_dir
    
    # Escolher o backup
    list_backups
    select_backup
    backup_filename="$SELECTED_BACKUP"
    log "Backup selecionado: $backup_filename"
    
    # Confirmar operação
    confirm_restore
    
    # Download do backup
    download_backup "$backup_filename"
    backup_path="$CURRENT_RESTORE_PATH"
    
    # Verificar integridade
    verify_backup "$backup_path"
    
    # Realizar restore
    perform_restore "$backup_path"
    
    # Verificar restore
    verify_restore
    
    # Limpeza
    cleanup
    
    # Resumo
    show_summary "$backup_filename"
    
    log "=========================================="
    
    exit 0
}

# Executar
main "$@"
