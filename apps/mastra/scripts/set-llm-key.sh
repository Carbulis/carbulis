#!/bin/bash
# Écrit la clé Mistral copiée dans le presse-papiers vers apps/mastra/.env (ignoré par Git).
# La clé n'est jamais affichée. Usage : copier la clé, puis `bash scripts/set-llm-key.sh`.
set -euo pipefail
cd "$(dirname "$0")/.."
key="$(pbpaste)"
if [[ "$key" == *$'\n'* || "$key" =~ [[:space:]] || ${#key} -lt 20 || ${#key} -gt 100 ]]; then
  echo "ERREUR : le presse-papiers ne contient pas une clé (une seule ligne, sans espace, 20 à 100 caractères)."
  echo "Retournez sur Mistral, cliquez sur « Copier la clé », puis relancez ce script."
  exit 1
fi
umask 077
printf 'LLM_API_KEY=%s\n' "$key" > .env
echo "OK : .env créé (${#key} caractères). La clé n'est pas affichée."
