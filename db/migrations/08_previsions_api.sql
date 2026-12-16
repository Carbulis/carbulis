-- =====================================================================
-- DATACarbu - Script 08 : prévisions quotidiennes et accès de l'API
-- Ajoute, SANS toucher aux données existantes : la table des prévisions
-- (alimentée chaque jour par le collecteur) et les droits associés.
-- Rejouable. À lancer connecté à la base datacarbu, après 01 à 03 et 07 :
--     \i migrations/08_previsions_api.sql
-- Si 01 est rejoué (le schéma est recréé), rejouer aussi ce script.
-- L'API (apps/api) se connecte avec le compte datacarbu_lecture (SELECT seulement).
-- =====================================================================
\set ON_ERROR_STOP on
SET search_path TO datacarbu;

-- 1. Une ligne par carburant, par jour de calcul et par jour prévu (7 jours).
--    Recalculer le même jour remplace la prévision du jour (clé primaire).
CREATE TABLE IF NOT EXISTS prevision (
    carburant_id      SMALLINT     NOT NULL REFERENCES carburant (carburant_id),
    date_calcul       DATE         NOT NULL,
    date_cible        DATE         NOT NULL,
    prix_prevu        NUMERIC(5,3) NOT NULL CHECK (prix_prevu > 0),
    prix_bas          NUMERIC(5,3) NOT NULL,   -- borne basse de l'intervalle à 80 %
    prix_haut         NUMERIC(5,3) NOT NULL,   -- borne haute de l'intervalle à 80 %
    tendance          VARCHAR(5)   NOT NULL CHECK (tendance IN ('up','down','flat')),
    confiance         VARCHAR(7)   NOT NULL CHECK (confiance IN ('high','medium','low')),
    nb_jours_utilises SMALLINT     NOT NULL CHECK (nb_jours_utilises > 0),
    id_collecte       BIGINT       REFERENCES collecte_api (id_collecte),
    PRIMARY KEY (carburant_id, date_calcul, date_cible),
    CONSTRAINT ck_prevision_bornes CHECK (prix_bas <= prix_prevu AND prix_prevu <= prix_haut),
    CONSTRAINT ck_prevision_dates  CHECK (date_cible > date_calcul)
);
CREATE INDEX IF NOT EXISTS ix_prevision_recente ON prevision (carburant_id, date_calcul DESC);

-- 2. Collecteur : écrit les prévisions (pas de DELETE) et lit les relevés pour les calculer.
GRANT SELECT, INSERT, UPDATE ON prevision TO datacarbu_collecte;

-- Le compte de lecture est normalement créé par le script 03 ; on le crée ici s'il manque
-- (base de test, ou ordre de scripts différent). Sans mot de passe : \password datacarbu_lecture.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'datacarbu_lecture') THEN
    CREATE ROLE datacarbu_lecture LOGIN;
  END IF;
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO datacarbu_lecture', current_database());
END $$;
GRANT USAGE ON SCHEMA datacarbu TO datacarbu_lecture;

-- 3. API : lecture seule (le compte datacarbu_lecture existe depuis le script 03).
GRANT SELECT ON prevision TO datacarbu_lecture;
GRANT SELECT ON ALL TABLES IN SCHEMA datacarbu TO datacarbu_lecture;
ALTER ROLE datacarbu_lecture SET search_path = datacarbu;
-- Garde-fou : une requête trop longue est coupée, elle ne bloque pas la base.
ALTER ROLE datacarbu_lecture SET statement_timeout = '10s';
