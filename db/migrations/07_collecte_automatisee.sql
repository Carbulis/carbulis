-- =====================================================================
-- DATACarbu - Script 07 : collecte automatisée des prix
-- Ajoute, SANS toucher aux données : un index sur le journal des collectes
-- et un compte dédié au collecteur (droits minimaux : il lit les stations,
-- ajoute des relevés de prix et tient le journal, rien d'autre).
-- Rejouable. À lancer connecté à la base datacarbu, après 01 à 03 :
--     \i migrations/07_collecte_automatisee.sql
-- Si 01 est rejoué (le schéma est recréé), rejouer aussi ce script.
-- Aucun mot de passe dans ce fichier : le définir dans psql (saisie masquée) :
--     \password datacarbu_collecte
-- =====================================================================
\set ON_ERROR_STOP on
SET search_path TO datacarbu;

-- 1. Le journal est surtout lu par source, de la plus récente à la plus ancienne
--    (suivi de la collecte, surveillance quotidienne).
CREATE INDEX IF NOT EXISTS ix_collecte_source_date ON collecte_api (source, date_debut DESC);

-- 2. Compte du collecteur
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'datacarbu_collecte') THEN
    CREATE ROLE datacarbu_collecte LOGIN;
  END IF;
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO datacarbu_collecte', current_database());
END $$;

GRANT USAGE  ON SCHEMA datacarbu TO datacarbu_collecte;
GRANT SELECT ON station, carburant TO datacarbu_collecte;
-- Relevés : INSERT seulement (jamais d'UPDATE ni de DELETE, voir 01).
-- SELECT est nécessaire pour comparer avec le dernier relevé connu.
GRANT SELECT, INSERT ON releve_prix TO datacarbu_collecte;
GRANT SELECT, INSERT, UPDATE ON collecte_api TO datacarbu_collecte;
GRANT USAGE ON SEQUENCE collecte_api_id_collecte_seq TO datacarbu_collecte;

-- Garde-fous : une requête bloquée ne doit pas retenir la collecte suivante
ALTER ROLE datacarbu_collecte SET search_path = datacarbu;
ALTER ROLE datacarbu_collecte SET statement_timeout = '120s';
