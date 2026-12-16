#!/usr/bin/env bash
# Rejoue toute la chaîne depuis un terminal (Mac/Linux). Usage : ./run.sh
# Variables facultatives : PGHOST, PGPORT, PGUSER (par défaut : connexion locale, utilisateur courant).
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p resultats
psql -d postgres -v ON_ERROR_STOP=1 -f migrations/run_all.sql
