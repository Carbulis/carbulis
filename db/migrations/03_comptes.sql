-- =====================================================================
-- DATACarbu - Script 03 : comptes utilisateurs
-- Aucun mot de passe n'est écrit dans ce fichier ni passé en ligne de commande.
-- Après ce script, définir chaque mot de passe dans psql (saisie masquée) :
--     \password datacarbu_admin
--     \password datacarbu_lecture
-- À lancer connecté à la base datacarbu, après 01 et 02 :  \i migrations/03_comptes.sql
-- Si 01 est rejoué (le schéma est recréé), rejouer aussi ce script.
-- =====================================================================
\set ON_ERROR_STOP on

-- Rejouable : on supprime les comptes s'ils existent déjà
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'datacarbu_lecture') THEN
    EXECUTE 'REASSIGN OWNED BY datacarbu_lecture TO CURRENT_USER';
    EXECUTE 'DROP OWNED BY datacarbu_lecture';
    EXECUTE 'DROP ROLE datacarbu_lecture';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'datacarbu_admin') THEN
    EXECUTE 'REASSIGN OWNED BY datacarbu_admin TO CURRENT_USER';
    EXECUTE 'DROP OWNED BY datacarbu_admin';
    EXECUTE 'DROP ROLE datacarbu_admin';
  END IF;
END $$;

-- 1. Compte administrateur : tous les droits sur le schéma datacarbu
CREATE ROLE datacarbu_admin LOGIN;
GRANT ALL PRIVILEGES ON SCHEMA datacarbu TO datacarbu_admin;
GRANT ALL PRIVILEGES ON ALL TABLES    IN SCHEMA datacarbu TO datacarbu_admin;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA datacarbu TO datacarbu_admin;
ALTER DEFAULT PRIVILEGES IN SCHEMA datacarbu GRANT ALL PRIVILEGES ON TABLES    TO datacarbu_admin;
ALTER DEFAULT PRIVILEGES IN SCHEMA datacarbu GRANT ALL PRIVILEGES ON SEQUENCES TO datacarbu_admin;

-- 2. Compte en lecture seule : analyses et futurs agents IA
CREATE ROLE datacarbu_lecture LOGIN;
GRANT USAGE  ON SCHEMA datacarbu TO datacarbu_lecture;
GRANT SELECT ON ALL TABLES IN SCHEMA datacarbu TO datacarbu_lecture;
ALTER DEFAULT PRIVILEGES IN SCHEMA datacarbu GRANT SELECT ON TABLES TO datacarbu_lecture;
-- Garde-fous : session en lecture seule, requêtes limitées à 30 s
ALTER ROLE datacarbu_lecture SET default_transaction_read_only = on;
ALTER ROLE datacarbu_lecture SET statement_timeout = '30s';
ALTER ROLE datacarbu_lecture SET search_path = datacarbu;
ALTER ROLE datacarbu_admin   SET search_path = datacarbu;

-- 3. Une base propre à l'accès : seuls les comptes explicitement autorisés s'y connectent
REVOKE CONNECT ON DATABASE datacarbu FROM PUBLIC;
GRANT  CONNECT ON DATABASE datacarbu TO datacarbu_admin, datacarbu_lecture;
