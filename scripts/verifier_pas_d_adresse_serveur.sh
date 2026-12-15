#!/usr/bin/env bash
# Échoue si une adresse IPv4 publique apparaît dans un fichier suivi par Git.
# Autorisé : 127.x, 0.0.0.0, réseaux privés (10.x, 192.168.x, 172.16-31.x), 255.x, et les numéros de version type 1.2.3.4 en lock files.
set -uo pipefail
cd "$(git rev-parse --show-toplevel)"
FOUND=$(git ls-files -z | xargs -0 grep -InE '(^|[^0-9.])([0-9]{1,3}\.){3}[0-9]{1,3}([^0-9.]|$)' -- 2>/dev/null \
  | grep -vE 'package-lock\.json|pnpm-lock\.yaml|yarn\.lock|\.min\.|^scripts/verifier_pas_d_adresse_serveur\.sh' \
  | grep -vE '(^|[^0-9.])(127\.[0-9]+\.[0-9]+\.[0-9]+|0\.0\.0\.0|255\.[0-9.]+|10\.[0-9]+\.[0-9]+\.[0-9]+|192\.168\.[0-9]+\.[0-9]+|172\.(1[6-9]|2[0-9]|3[01])\.[0-9]+\.[0-9]+)([^0-9.]|$)' || true)
if [ -n "$FOUND" ]; then
  echo "Adresse(s) IP publique(s) trouvée(s) : un serveur ne doit jamais être désigné par son IP dans Git."
  echo "$FOUND"; exit 1
fi
echo "OK : aucune adresse IP publique dans le dépôt."
