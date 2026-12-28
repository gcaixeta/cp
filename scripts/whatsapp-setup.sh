#!/bin/bash

#############################################
# CPSystem - Setup do WhatsApp (Evolution API)
#
# Cria a instância, configura o webhook (com
# X-Webhook-Token) e mostra o QR code de pareamento.
# Idempotente: pode ser executado várias vezes.
#
# Uso: ./scripts/whatsapp-setup.sh [--pair-only]
# Requer: curl, jq (opcional, melhora a saída) e o
# stack rodando (docker compose up -d evolution-api).
#############################################

set -euo pipefail

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; BLUE='\033[0;34m'; NC='\033[0m'

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${ENV_FILE:-$SCRIPT_DIR/../.env}"

if [ ! -f "$ENV_FILE" ]; then
    echo -e "${RED}Arquivo .env não encontrado em $ENV_FILE${NC}"
    exit 1
fi

# Lê somente as variáveis necessárias (sem executar o .env)
get_env() { grep -E "^$1=" "$ENV_FILE" | tail -n1 | cut -d= -f2- | sed -e "s/^['\"]//" -e "s/['\"]$//"; }

EVOLUTION_API_KEY="$(get_env EVOLUTION_API_KEY)"
EVOLUTION_INSTANCE="$(get_env EVOLUTION_INSTANCE)"; EVOLUTION_INSTANCE="${EVOLUTION_INSTANCE:-cp-cobranca}"
EVOLUTION_WEBHOOK_TOKEN="$(get_env EVOLUTION_WEBHOOK_TOKEN)"
EVOLUTION_WEBHOOK_URL="$(get_env EVOLUTION_WEBHOOK_URL)"; EVOLUTION_WEBHOOK_URL="${EVOLUTION_WEBHOOK_URL:-http://backend:8080/v1/whatsapp/webhook}"
# Do host, a API é acessada pela porta publicada em localhost
BASE_URL="${EVOLUTION_BASE_URL:-http://127.0.0.1:8081}"

if [ -z "$EVOLUTION_API_KEY" ] || [ -z "$EVOLUTION_WEBHOOK_TOKEN" ]; then
    echo -e "${RED}Defina EVOLUTION_API_KEY e EVOLUTION_WEBHOOK_TOKEN no .env${NC}"
    exit 1
fi

# $1=método $2=caminho [$3=corpo JSON]; imprime corpo e define HTTP_CODE
api() {
    local out
    out=$(curl -sS -m 30 -w '\n%{http_code}' -X "$1" "$BASE_URL$2" \
        -H "apikey: $EVOLUTION_API_KEY" -H 'Content-Type: application/json' \
        ${3:+-d "$3"}) || { echo -e "${RED}Falha ao conectar em $BASE_URL${NC}" >&2; exit 1; }
    HTTP_CODE="${out##*$'\n'}"
    BODY="${out%$'\n'*}"
}

echo -e "${BLUE}1/3 Verificando instância '$EVOLUTION_INSTANCE'...${NC}"
api GET "/instance/fetchInstances?instanceName=$EVOLUTION_INSTANCE"
if [ "$HTTP_CODE" = "401" ]; then echo -e "${RED}API key inválida${NC}"; exit 1; fi
if [ "$HTTP_CODE" = "200" ] && echo "$BODY" | grep -q "\"$EVOLUTION_INSTANCE\""; then
    echo -e "${GREEN}Instância já existe${NC}"
else
    api POST /instance/create \
        "{\"instanceName\":\"$EVOLUTION_INSTANCE\",\"integration\":\"WHATSAPP-BAILEYS\",\"qrcode\":true}"
    if [ "$HTTP_CODE" -ge 400 ]; then echo -e "${RED}Erro ao criar instância ($HTTP_CODE): $BODY${NC}"; exit 1; fi
    echo -e "${GREEN}Instância criada${NC}"
fi

echo -e "${BLUE}2/3 Configurando webhook...${NC}"
api POST "/webhook/set/$EVOLUTION_INSTANCE" "$(cat <<JSON
{"webhook":{"enabled":true,"url":"$EVOLUTION_WEBHOOK_URL","headers":{"X-Webhook-Token":"$EVOLUTION_WEBHOOK_TOKEN","Content-Type":"application/json"},"byEvents":false,"base64":false,"events":["MESSAGES_UPSERT","MESSAGES_UPDATE"]}}
JSON
)"
if [ "$HTTP_CODE" -ge 400 ]; then echo -e "${RED}Erro ao configurar webhook ($HTTP_CODE): $BODY${NC}"; exit 1; fi
echo -e "${GREEN}Webhook configurado -> $EVOLUTION_WEBHOOK_URL${NC}"

echo -e "${BLUE}3/3 Estado da conexão...${NC}"
api GET "/instance/connectionState/$EVOLUTION_INSTANCE"
if echo "$BODY" | grep -q '"state":"open"'; then
    echo -e "${GREEN}WhatsApp já conectado. Nada a parear.${NC}"
    exit 0
fi

api GET "/instance/connect/$EVOLUTION_INSTANCE"
QR_FILE="$(mktemp --suffix=.png)"
if command -v jq >/dev/null; then
    CODE="$(echo "$BODY" | jq -r '.code // empty')"
    PAIR="$(echo "$BODY" | jq -r '.pairingCode // empty')"
    echo "$BODY" | jq -r '.base64 // empty' | sed 's#^data:image/png;base64,##' | base64 -d > "$QR_FILE" 2>/dev/null || true
    [ -n "$PAIR" ] && echo -e "${YELLOW}Código de pareamento: $PAIR${NC}"
    if [ -n "$CODE" ] && command -v qrencode >/dev/null; then qrencode -t ANSIUTF8 "$CODE"; fi
    [ -s "$QR_FILE" ] && echo -e "QR code salvo em: ${YELLOW}$QR_FILE${NC}"
fi

cat <<MSG

${YELLOW}Pareamento:${NC}
  1. No celular: WhatsApp > Aparelhos conectados > Conectar um aparelho.
  2. Escaneie o QR code acima/arquivo PNG (expira em ~60s; rode o script de novo para gerar outro)
     ou abra o Manager em http://127.0.0.1:8081/manager (via túnel SSH: ssh -L 8081:localhost:8081 usuario@vps).
  3. Rode o script novamente: deve informar "WhatsApp já conectado".
MSG
